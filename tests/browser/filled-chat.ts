import { deflateSync } from "node:zlib";
import type { Route } from "@playwright/test";

type Row = Record<string, unknown>;
type Person = { id: string; name: string };

const minute = 60_000;
const day = 86_400_000;
const id = (group: number, index: number) =>
  `00000000-0000-4000-8${String(group).padStart(3, "0")}-${String(index).padStart(12, "0")}`;
const room = (index: number) => id(20, index);
const conversation = (index: number) => id(21, index);

const longText = `Kurzer Plan für Samstag, damit alle Bescheid wissen:

1. Treffpunkt 8:30 Uhr am Parkplatz hinter der Sporthalle, nicht vorne am Haupteingang.
2. Erst 20 Minuten locker einlaufen, danach drei Runden mit Liegestützen, Kniebeugen und Plank.
3. Wer mag, bleibt noch auf einen Kaffee. Friederike bringt Brötchen mit, bitte bis Donnerstagabend sagen, ob ihr dabei seid.

Und denkt an warme Sachen für danach, letztes Mal haben alle gefroren.`;

/** What was said in the busiest room; numbers stand for the person, 0 is the test account. */
const lines: [who: number, text: string, more?: Row][] = [
  [1, "Guten Morgen zusammen"],
  [1, "Wer ist am Samstag dabei?"],
  [2, "Ich!"],
  [3, "Bin auch dabei, wenn der Wecker mitspielt"],
  [0, "Klar, ich komme"],
  [1, longText],
  [4, "👍"],
  [5, "Super Plan, danke dir!", { reply: 5 }],
  [0, "Ich bringe die Matten mit. Wie viele brauchen wir denn ungefähr?"],
  [2, "Fünf sollten reichen", { reply: 8 }],
  [
    2,
    "Falls es regnet: https://www.wetter.example/deutschland/hamburg/blankenese/vorhersage/samstag?stunden=alle&ansicht=ausfuehrlich",
  ],
  [3, "Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichenverordnung"],
  [0, "😂😂"],
  [0, "Neuer Bestwert heute: 42 Liegestütze am Stück", { edited_at: true }],
  [1, "Stark!", { reply: 13 }],
  [4, "Hier noch das Foto von letzter Woche", { image: "Gruppenfoto Elbstrand.png" }],
  [5, "Sehr schön geworden"],
  [
    2,
    "**Wichtig:** Halle ist ab 10 Uhr belegt.\n- Matten bitte vorher zusammenräumen\n- Schlüssel an Emre geben",
  ],
];

function messages(me: Person, people: Person[]): Row[] {
  const everybody = [me, ...people];
  const now = Date.now();
  const list: Row[] = [];
  const add = (target: Row, user: Person, content: string, at: number, more: Row = {}) => {
    const { reply, image, edited_at, ...rest } = more;
    const scope = target.room_id ? `room-${target.room_id}` : `conv-${target.conversation_id}`;
    list.push({
      id: id(22, list.length + 1),
      room_id: null,
      conversation_id: null,
      user_id: user.id,
      content,
      created_at: new Date(at).toISOString(),
      edited_at: edited_at ? new Date(at + minute).toISOString() : null,
      reply_to_id: reply === undefined ? null : id(22, Number(reply) + 1),
      attachment_url: image ? `${user.id}/${scope}/${id(23, list.length + 1)}.png` : null,
      attachment_type: image ? "image/png" : null,
      attachment_name: image ?? null,
      attachment_size: image ? 48_213 : null,
      ...target,
      ...rest,
    });
  };
  lines.forEach(([who, text, more], index) => {
    const at = now - (index < 5 ? 2 * day : index < 10 ? day : 40 * minute) + index * minute;
    add({ room_id: room(1) }, everybody[who], text, at, more);
  });
  for (let index = 0; index < 70; index++)
    add(
      { room_id: room(2) },
      everybody[index % 4],
      index % 7 === 0
        ? `Runde ${index + 1} geschafft, morgen geht es weiter.`
        : `Runde ${index + 1}`,
      now - (70 - index) * 47 * minute,
    );
  const [mia, jonas, leonie] = people;
  add(
    { conversation_id: conversation(1) },
    mia,
    "Hast du die Rezepte schon probiert?",
    now - 3 * day,
  );
  add(
    { conversation_id: conversation(1) },
    me,
    "Ja, die Linsensuppe war richtig gut",
    now - 3 * day + minute,
  );
  add({ conversation_id: conversation(1) }, mia, "", now - 90 * minute, {
    image: "Linsensuppe.png",
  });
  add(
    { conversation_id: conversation(1) },
    mia,
    "Heute gleich noch einmal gekocht. Magst du am Sonntag vorbeikommen? Ich mache wieder viel zu viel und allein schaffe ich das nie.",
    now - 89 * minute,
  );
  add({ conversation_id: conversation(2) }, jonas, "Revanche?", now - 6 * minute);
  add({ conversation_id: conversation(3) }, me, "Bis morgen, Leonie!", now - 9 * day);
  return list;
}

export function chatTables(me: Person, people: Person[]): Record<string, Row[]> {
  const created = (days: number) => new Date(Date.now() - days * day).toISOString();
  const rooms = [
    ["Frühsport Blankenese", "Absprachen für den Samstag"],
    ["Runden zählen", null],
    ["Rezepte, Einkaufslisten und alles rund ums gemeinsame Kochen", "Was gibt es heute?"],
    ["Leerer Raum", null],
  ];
  return {
    rooms: rooms.map(([name, description], index) => ({
      id: room(index + 1),
      name,
      description,
      created_by: me.id,
      created_at: created(60 - index),
    })),
    conversations: people.slice(0, 3).map((_, index) => ({ id: conversation(index + 1) })),
    messages: messages(me, people),
    message_reactions: [
      [6, 0, "👍"],
      [6, 2, "👍"],
      [6, 3, "👍"],
      [6, 4, "❤️"],
      [14, 1, "🔥"],
      [14, 2, "🔥"],
      [14, 3, "💪"],
      [14, 4, "👏"],
      [14, 5, "🎉"],
      [16, 0, "❤️"],
    ].map(([message, who, emoji], index) => ({
      id: id(24, index + 1),
      message_id: id(22, Number(message)),
      user_id: [me, ...people][Number(who)].id,
      emoji,
    })),
  };
}

export const chatFunctions = (people: Person[]) => ({
  get_my_dms: ({ messages }: Record<string, Row[]>) =>
    people.slice(0, 3).map((person, index) => ({
      conversation_id: conversation(index + 1),
      other_id: person.id,
      other_name: person.name,
      other_avatar_url: null,
      last_message_at: messages
        .filter((entry) => entry.conversation_id === conversation(index + 1))
        .at(-1)?.created_at,
      is_friend: true,
    })),
  get_chat_display_names: ({ profiles }: Record<string, Row[]>, { p_user_ids }: Row) =>
    profiles
      .filter((entry) => (p_user_ids as string[]).includes(String(entry.id)))
      .map((entry) => ({ user_id: entry.id, display_name: entry.display_name })),
  get_or_create_dm: (_: Record<string, Row[]>, { p_other }: Row) =>
    conversation(people.findIndex((person) => person.id === p_other) + 1),
});

/** A plain picture with a sky and a beach, so that images have a size and something to see. */
function picture(width: number, height: number) {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    let crc = ~0;
    for (const byte of body) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    const size = Buffer.alloc(4);
    size.writeUInt32BE(data.length);
    const check = Buffer.alloc(4);
    check.writeUInt32BE(~crc >>> 0);
    return Buffer.concat([size, body, check]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const rows = Buffer.concat(
    Array.from({ length: height }, (_, y) => {
      const share = y / height;
      const color = share < 0.6 ? [110 + share * 150, 160 + share * 90, 215] : [214, 190, 140];
      return Buffer.concat([Buffer.alloc(1), Buffer.alloc(width * 3, Buffer.from(color))]);
    }),
  );
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Signs the addresses of chat images and delivers them. */
export function answerStorage(route: Route, headers: Record<string, string>) {
  const request = route.request();
  if (request.method() === "GET")
    return route.fulfill({ body: picture(640, 480), contentType: "image/png", headers });
  const { paths = [] } = (request.postDataJSON() ?? {}) as { paths?: string[] };
  return route.fulfill({
    json: paths.map((path) => ({
      path,
      error: null,
      signedURL: `/object/sign/chat/${path}?token=t`,
    })),
    headers,
  });
}
