import type { Page, WebSocketRoute } from "@playwright/test";

type Row = Record<string, unknown>;
type Change = { event: string; schema: string; table: string };
type Binding = Change & { id: number; topic: string; joinRef: string; socket: WebSocketRoute };

/** Stands in for the live connection of the backend: tells the page what others just did. */
export async function liveUpdates(page: Page) {
  let bindings: Binding[] = [];
  let sockets: WebSocketRoute[] = [];
  let lastId = 0;

  await page.routeWebSocket(/\/realtime\/v1\/websocket/, (socket) => {
    sockets.push(socket);
    socket.onMessage((text) => {
      const [joinRef, ref, topic, event, payload] = JSON.parse(String(text)) as [
        string,
        string,
        string,
        string,
        { config?: { postgres_changes?: Change[] } },
      ];
      let response = {};
      if (event === "phx_join") {
        const added = (payload.config?.postgres_changes ?? []).map((change) => ({
          ...change,
          id: ++lastId,
        }));
        bindings.push(...added.map((change) => ({ ...change, topic, joinRef, socket })));
        response = { postgres_changes: added };
      }
      if (event === "phx_leave") bindings = bindings.filter((known) => known.topic !== topic);
      socket.send(JSON.stringify([joinRef, ref, topic, "phx_reply", { status: "ok", response }]));
    });
  });

  return {
    /** How many parts of the page listen to a table right now. */
    listeners: (table: string) => bindings.filter((known) => known.table === table).length,
    send(type: "INSERT" | "UPDATE" | "DELETE", table: string, record: Row) {
      for (const { id, topic, joinRef, socket, ...known } of bindings) {
        if (known.table !== table || !["*", type].includes(known.event)) continue;
        const data = {
          schema: "public",
          table,
          type,
          commit_timestamp: new Date().toISOString(),
          columns: [],
          errors: null,
          ...(type === "DELETE" ? { old_record: { id: record.id } } : { record }),
        };
        socket.send(
          JSON.stringify([joinRef, null, topic, "postgres_changes", { ids: [id], data }]),
        );
      }
    },
    /** The connection breaks; the page has to build a new one by itself. */
    async drop() {
      const open = sockets;
      sockets = [];
      bindings = [];
      for (const socket of open) await socket.close({ code: 1012 });
    },
  };
}
