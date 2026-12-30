import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isValidDartScore } from "@/lib/darts-board";
import {
  normalizeDartsDuelCode,
  parseDartsDuelCreated,
  parseDartsDuelJoin,
  parseDartsDuelRoom,
  type DartsDuelRoom,
} from "@/lib/darts-duel";

function isAnonymous(value: unknown): boolean {
  return value === true || value === "true";
}

async function assertDartsAdmin(
  claims: { is_anonymous?: unknown },
  checkRole: () => PromiseLike<{ data: unknown; error: unknown }>,
): Promise<void> {
  if (isAnonymous(claims.is_anonymous))
    throw new Error("Das Dart-1v1 ist nur für Admins verfügbar.");
  const { data, error } = await checkRole();
  if (error || data !== true) throw new Error("Das Dart-1v1 ist nur für Admins verfügbar.");
}

function rpcMessage(error: { code?: string } | null, fallback: string): string {
  if (error?.code === "PGRST202" || error?.code === "42883") {
    return "Die Online-Lobby ist noch nicht eingerichtet.";
  }
  return fallback;
}

function roomIdInput(input: unknown): { roomId: string } {
  const value = input as { roomId?: unknown } | null;
  const roomId = typeof value?.roomId === "string" ? value.roomId : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(roomId)) {
    throw new Error("Ungültige Lobby-ID.");
  }
  return { roomId };
}

export const createDartsDuelRoom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ code: string; room: DartsDuelRoom }> => {
    await assertDartsAdmin(context.claims, () =>
      context.supabase.rpc("has_global_role" as never, { p_role_name: "admin" } as never),
    );
    const { data, error } = await context.supabase.rpc(
      "create_darts_duel_room" as never,
      {} as never,
    );
    if (error) throw new Error(rpcMessage(error, "Die Lobby konnte nicht geöffnet werden."));
    const result = parseDartsDuelCreated(data);
    if (!result) throw new Error("Die Lobby hat eine ungültige Antwort geliefert.");
    return result;
  });

export const joinDartsDuelRoom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const value = input as { code?: unknown } | null;
    const code = normalizeDartsDuelCode(value?.code);
    if (!code) throw new Error("Gib den achtstelligen Lobby-Code ein.");
    return { code };
  })
  .handler(async ({ data, context }): Promise<DartsDuelRoom> => {
    await assertDartsAdmin(context.claims, () =>
      context.supabase.rpc("has_global_role" as never, { p_role_name: "admin" } as never),
    );
    const { data: result, error } = await context.supabase.rpc(
      "join_darts_duel_room" as never,
      { p_code: data.code } as never,
    );
    if (error) throw new Error(rpcMessage(error, "Der Code konnte nicht eingelöst werden."));
    const joined = parseDartsDuelJoin(result);
    if (!joined) throw new Error("Die Lobby hat eine ungültige Antwort geliefert.");
    if (joined.status === "rate_limited") {
      throw new Error("Zu viele Codeversuche. Warte eine Minute und versuche es erneut.");
    }
    if (joined.status === "unavailable") {
      throw new Error("Der Code ist ungültig, abgelaufen oder bereits verwendet.");
    }
    return joined.room;
  });

export const readDartsDuelRoom = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(roomIdInput)
  .handler(async ({ data, context }): Promise<DartsDuelRoom> => {
    await assertDartsAdmin(context.claims, () =>
      context.supabase.rpc("has_global_role" as never, { p_role_name: "admin" } as never),
    );
    const { data: result, error } = await context.supabase.rpc(
      "get_darts_duel_room" as never,
      { p_room_id: data.roomId } as never,
    );
    if (error) throw new Error(rpcMessage(error, "Die Lobby ist nicht mehr verfügbar."));
    const room = parseDartsDuelRoom(result);
    if (!room) throw new Error("Die Lobby hat eine ungültige Antwort geliefert.");
    return room;
  });

export const submitDartsDuelVisit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const value = input as { roomId?: unknown; expectedVersion?: unknown; darts?: unknown } | null;
    const { roomId } = roomIdInput(value);
    if (!Number.isSafeInteger(value?.expectedVersion) || (value?.expectedVersion as number) < 0) {
      throw new Error("Der Spielstand ist veraltet. Bitte warte kurz auf die Synchronisierung.");
    }
    if (
      !Array.isArray(value?.darts) ||
      value.darts.length !== 3 ||
      !value.darts.every(isValidDartScore)
    ) {
      throw new Error("Ein Zug muss genau drei gültige Dartwürfe enthalten.");
    }
    return {
      roomId,
      expectedVersion: value.expectedVersion as number,
      darts: value.darts as [number, number, number],
    };
  })
  .handler(async ({ data, context }): Promise<DartsDuelRoom> => {
    await assertDartsAdmin(context.claims, () =>
      context.supabase.rpc("has_global_role" as never, { p_role_name: "admin" } as never),
    );
    const { data: result, error } = await context.supabase.rpc(
      "submit_darts_duel_visit" as never,
      {
        p_room_id: data.roomId,
        p_expected_version: data.expectedVersion,
        p_darts: data.darts,
      } as never,
    );
    if (error) throw new Error(rpcMessage(error, "Der Wurf konnte nicht synchronisiert werden."));
    const room = parseDartsDuelRoom(result);
    if (!room) throw new Error("Die Lobby hat eine ungültige Antwort geliefert.");
    return room;
  });

export const leaveDartsDuelRoom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(roomIdInput)
  .handler(async ({ data, context }): Promise<DartsDuelRoom> => {
    await assertDartsAdmin(context.claims, () =>
      context.supabase.rpc("has_global_role" as never, { p_role_name: "admin" } as never),
    );
    const { data: result, error } = await context.supabase.rpc(
      "leave_darts_duel_room" as never,
      { p_room_id: data.roomId } as never,
    );
    if (error) throw new Error(rpcMessage(error, "Die Lobby konnte nicht beendet werden."));
    const room = parseDartsDuelRoom(result);
    if (!room) throw new Error("Die Lobby hat eine ungültige Antwort geliefert.");
    return room;
  });
