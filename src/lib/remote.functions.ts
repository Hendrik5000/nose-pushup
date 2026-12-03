// Alo-Fernbedienung Phase 1 (Alo 1.260) — Serverfunktionen.
// Alle Zugriffe laufen serverseitig mit der Service-Role-Verbindung; der Client
// berührt die Tabelle `device_commands` nie direkt. Existiert die Tabelle noch
// nicht (Owner-Schritt in Lovable, siehe docs/alo-fernbedienung.md), antworten
// alle Funktionen ehrlich mit `available: false` statt zu scheitern.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  ALO_REMOTE_ROUTES,
  aloRemoteRouteLabel,
  isAloRemoteRoute,
  REMOTE_COMMAND_HELLO,
  REMOTE_COMMAND_OPEN,
  type RemoteCommandRow,
  type RemoteDeviceSummary,
} from "@/lib/alo-remote";

const DEVICE_ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/;

/** PostgREST-Fehlercode für „Tabelle existiert nicht“. */
function isMissingRelationError(error: unknown): boolean {
  return !!error && typeof error === "object" && (error as { code?: unknown }).code === "42P01";
}

type RemoteAvailability = { available: boolean };

function validateRemoteDeviceId(input: unknown): string {
  const deviceId = String((input as { deviceId?: unknown } | null)?.deviceId ?? "").trim();
  if (!DEVICE_ID_PATTERN.test(deviceId)) {
    throw new Error("Ungültige Geräte-Kennung");
  }
  return deviceId;
}

export const registerRemoteDevice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => {
    const deviceId = validateRemoteDeviceId(input);
    const label = String((input as { label?: unknown } | null)?.label ?? "")
      .trim()
      .slice(0, 40);
    if (!label) throw new Error("Geräte-Name fehlt");
    return { deviceId, label };
  })
  .handler(async ({ data, context }): Promise<RemoteAvailability & { ok: boolean }> => {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { error } = await supabaseAdmin.from("device_commands" as never).insert({
        user_id: context.userId,
        device_id: data.deviceId,
        command: REMOTE_COMMAND_HELLO,
        payload: { label: data.label },
        status: "done",
      } as never);
      if (error) {
        if (isMissingRelationError(error)) return { available: false, ok: false };
        return { available: true, ok: false };
      }
      return { available: true, ok: true };
    } catch {
      return { available: false, ok: false };
    }
  });

export const listRemoteDevices = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(
    async ({ context }): Promise<RemoteAvailability & { devices: RemoteDeviceSummary[] }> => {
      try {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin
          .from("device_commands" as never)
          .select("device_id, payload, created_at" as never)
          .eq("user_id" as never, context.userId)
          .eq("command" as never, REMOTE_COMMAND_HELLO)
          .order("created_at" as never, { ascending: false })
          .limit(60);
        if (error) {
          if (isMissingRelationError(error)) return { available: false, devices: [] };
          return { available: true, devices: [] };
        }
        const rows = (data ?? []) as unknown as Array<{
          device_id: string;
          payload: { label?: string } | null;
          created_at: string | null;
        }>;
        const byDevice = new Map<string, RemoteDeviceSummary>();
        for (const row of rows) {
          if (!row.device_id || byDevice.has(row.device_id)) continue;
          byDevice.set(row.device_id, {
            deviceId: row.device_id,
            label: String(row.payload?.label ?? "").slice(0, 40) || "Gerät",
            lastSeen: row.created_at,
          });
        }
        return { available: true, devices: [...byDevice.values()].slice(0, 12) };
      } catch {
        return { available: false, devices: [] };
      }
    },
  );

export const sendRemoteCommand = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => {
    const deviceId = validateRemoteDeviceId(input);
    const route = (input as { route?: unknown } | null)?.route;
    if (!isAloRemoteRoute(route)) {
      throw new Error("Unbekannter Alo-Bereich");
    }
    return { deviceId, route };
  })
  .handler(
    async ({ data, context }): Promise<RemoteAvailability & { ok: boolean; pushed: boolean }> => {
      try {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error } = await supabaseAdmin.from("device_commands" as never).insert({
          user_id: context.userId,
          device_id: data.deviceId,
          command: REMOTE_COMMAND_OPEN,
          payload: { route: data.route },
          status: "pending",
        } as never);
        if (error) {
          if (isMissingRelationError(error)) return { available: false, ok: false, pushed: false };
          return { available: true, ok: false, pushed: false };
        }

        // Zusätzlich eine Push-Benachrichtigung mit Deep-Link: Tipp der
        // Benachrichtigung auf irgendeinem Gerät öffnet den Befehl dort (der
        // Service-Worker öffnet payload.url bereits, siehe public/sw.js).
        let pushed = false;
        try {
          const { sendPushNotification } = await import("./push-notifications.server");
          await sendPushNotification(context.userId, {
            title: "Alo-Fernbedienung",
            body: `Befehl gesendet: ${aloRemoteRouteLabel(data.route)} öffnen`,
            url: data.route,
            tag: "alo-remote",
          });
          pushed = true;
        } catch {
          pushed = false;
        }
        return { available: true, ok: true, pushed };
      } catch {
        return { available: false, ok: false, pushed: false };
      }
    },
  );

export const claimRemoteCommands = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => ({ deviceId: validateRemoteDeviceId(input) }))
  .handler(async ({ data, context }): Promise<RemoteAvailability & { routes: string[] }> => {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: rows, error } = await supabaseAdmin
        .from("device_commands" as never)
        .select("id, command, payload" as never)
        .eq("user_id" as never, context.userId)
        .eq("device_id" as never, data.deviceId)
        .eq("status" as never, "pending")
        .order("created_at" as never, { ascending: true })
        .limit(5);
      if (error) {
        if (isMissingRelationError(error)) return { available: false, routes: [] };
        return { available: true, routes: [] };
      }
      const pending = (rows ?? []) as unknown as Array<{
        id: string;
        command: string;
        payload: RemoteCommandRow["payload"];
      }>;
      const routes = pending
        .filter(
          (row) => row.command === REMOTE_COMMAND_OPEN && isAloRemoteRoute(row.payload?.route),
        )
        .map((row) => row.payload?.route as string);
      // Nicht ausführbare Zeilen trotzdem abräumen, damit sie nicht kleben.
      if (pending.length > 0) {
        await supabaseAdmin
          .from("device_commands" as never)
          .update({ status: "done" } as never)
          .in("id" as never, pending.map((row) => row.id) as never);
      }
      return { available: true, routes };
    } catch {
      return { available: false, routes: [] };
    }
  });

/** Für Tests/Doku: die kuratierte Zellliste (echte Routen). */
export const REMOTE_ROUTE_CATALOG = ALO_REMOTE_ROUTES;
