import type { Page } from "@playwright/test";
import { fromJSON, type SerovalJSON } from "seroval";
import type {
  MiraGatewayActivity,
  MiraGatewayDevice,
  MiraGatewaySnapshot,
} from "../../src/lib/mira-device-control.server";

const off = {
  status: "keine",
  programme: "keine",
  fenster: "keine",
  eingaben: "keine",
  bildschirm: "keine",
  dateien: "keine",
  einstellungen: "keine",
  audio: "keine",
} as const;
const base = {
  agentVersion: "1.0.0",
  createdAt: "2026-11-02T09:30:00.000Z",
  revokedAt: null,
  fingerprint: "3f9ac04e77b1d2589a6be0c4413f82d6",
};
export const PC: MiraGatewayDevice = {
  ...base,
  deviceId: "pc-1",
  name: "Arbeitszimmer",
  platform: "windows",
  online: true,
  permissions: {
    ...off,
    status: "lesen",
    programme: "steuern",
    fenster: "steuern",
    bildschirm: "steuern",
    dateien: "steuern",
    audio: "steuern",
  },
};
export const PHONE: MiraGatewayDevice = {
  ...base,
  deviceId: "phone-1",
  name: "Mein Handy",
  platform: "android",
  online: true,
  permissions: { ...off, status: "lesen", audio: "steuern" },
};
const PIXEL =
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=";

type Request = { action: string; toolId?: string } & Record<string, unknown>;

/** A gateway that keeps its state here and writes down everything it was asked to do. */
export async function fillDevices(
  page: Page,
  devices: MiraGatewayDevice[],
  answer: (
    request: Request,
  ) => Record<string, unknown> | Promise<Record<string, unknown>> = () => ({
    status: "ok",
    detail: "ok",
  }),
) {
  const asked: Request[] = [];
  const activity: MiraGatewayActivity[] = [
    {
      id: "a1",
      at: "2026-12-01T10:00:00.000Z",
      kind: "aktion",
      deviceId: "pc-1",
      toolId: "programme.starten",
      status: "ok",
      detail: null,
    },
  ];
  const state: MiraGatewaySnapshot = {
    configured: true,
    reachable: true,
    devices: structuredClone(devices),
    activity: devices.length ? activity : [],
    emergencyStopActive: false,
    gatewayUrl: "wss://geraete.alo.example",
  };
  let screen: string | null = null;
  await page.route("**/_serverFn/**", async (route) => {
    const request = route.request();
    const reply = (result: unknown) => route.fulfill({ json: { result, context: {} } });
    if (request.method() === "GET") {
      const id = new URL(request.url()).pathname.split("/").at(-1)!;
      const name = Buffer.from(id, "base64").toString();
      if (name.includes("miraDeviceControlState")) return reply(state);
      if (name.includes("miraDeviceScreenFrame"))
        return reply({
          active: screen !== null,
          sessionId: screen,
          frameBase64: screen && PIXEL,
          capturedAt: screen && "2026-12-01T10:00:00.000Z",
        });
      return route.fallback();
    }
    const body = request.postData();
    const data = body && (fromJSON(JSON.parse(body) as SerovalJSON) as { data?: Request }).data;
    if (!data || typeof data.action !== "string") return route.fallback();
    asked.push(data);
    const nothing = { ok: true, detail: null, message: null, reason: null, sessionId: null };
    if (data.action === "pairing-code")
      return reply({
        action: data.action,
        code: "482915",
        deviceName: data.name,
        platform: data.platform,
        expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
      });
    if (data.action === "not-aus") state.emergencyStopActive = data.active === true;
    if (data.action === "revoke")
      state.devices = state.devices.filter(({ deviceId }) => deviceId !== data.deviceId);
    if (data.action === "permissions")
      state.devices.find(({ deviceId }) => deviceId === data.deviceId)!.permissions =
        data.permissions as MiraGatewayDevice["permissions"];
    if (data.action === "screen") screen = data.active ? "screen-1" : null;
    return reply({
      ...nothing,
      action: data.action,
      dispatched: data.action === "dispatch" ? true : null,
      sessionId: screen,
      status: null,
      ...(data.action === "dispatch" ? await answer(data) : {}),
    });
  });
  return { asked, state };
}
