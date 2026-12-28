// Step 1 of the Neonhain art pack: geometry, skeletons and motion.
// Usage: node pack-neonhain-people.mjs <Microsoft-Rocketbox> <output folder>
// Needs three and meshoptimizer next to the script or in NODE_PATH; neither is an app dependency.
// Source: Microsoft Rocketbox, MIT licence, https://github.com/microsoft/Microsoft-Rocketbox
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const element = () => ({
  style: {},
  addEventListener() {},
  removeEventListener() {},
  setAttribute() {},
});
globalThis.window = globalThis;
globalThis.self = globalThis;
globalThis.document = { createElementNS: element, createElement: element };
console.warn = () => {};
const need = createRequire(path.join(process.env.PACK_MODULES ?? process.cwd(), "x.js"));
const load = (id) => import(pathToFileURL(need.resolve(id)));
const T = await load("three");
const { FBXLoader } = await load("three/examples/jsm/loaders/FBXLoader.js");
const { MeshoptSimplifier } = await load("meshoptimizer");
await MeshoptSimplifier.ready;

const [root, out] = process.argv.slice(2);
const loader = new FBXLoader();
const read = (file) => {
  const b = fs.readFileSync(path.join(root, "Assets", file));
  const scene = loader.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), "");
  scene.updateMatrixWorld(true);
  return scene;
};

// The first name is the bone that moves; the others follow it.
const HUMAN = [
  ["Bip01"],
  ["Pelvis"],
  ["Spine"],
  ["Spine1"],
  ["Spine2"],
  ["Neck"],
  ["Head"],
  ["MJaw", "LMouthBottom", "MBottomLip", "MTongue", "RMouthBottom"],
  ...["L", "R"].flatMap((s) => [
    [`${s}_Clavicle`],
    [`${s}_UpperArm`],
    [`${s}_Forearm`],
    [`${s}_Hand`],
    [`${s}_Finger0`, `${s}_Finger01`, `${s}_Finger02`],
    [`${s}_Finger2`, `${s}_Finger1`, `${s}_Finger3`, `${s}_Finger4`],
    [
      `${s}_Finger21`,
      `${s}_Finger22`,
      `${s}_Finger11`,
      `${s}_Finger12`,
      `${s}_Finger31`,
      `${s}_Finger32`,
      `${s}_Finger41`,
      `${s}_Finger42`,
    ],
  ]),
  ...["L", "R"].flatMap((s) => [[`${s}_Thigh`], [`${s}_Calf`], [`${s}_Foot`], [`${s}_Toe0`]]),
];
const DOG = [
  ["Bip01"],
  ["Pelvis"],
  ["Spine"],
  ["Spine1"],
  ["Spine2"],
  ["Neck"],
  ["Neck1"],
  ["Neck2"],
  ["Head"],
  ["Xtra_Mouth"],
  ...["L", "R"].flatMap((s) => [
    [`${s}_Clavicle`],
    [`${s}_UpperArm`],
    [`${s}_Forearm`],
    [`${s}_Hand`, `${s}_Finger0`],
  ]),
  ...["L", "R"].flatMap((s) => [[`${s}_Thigh`], [`${s}_Calf`], [`${s}_Foot`, `${s}_Toe0`]]),
  ["Tail"],
  ["Tail1"],
  ["Tail2"],
  ["Tail3"],
];
const plain = (name) => name.replace(/^(Bip01|beagle|dog)_/, "");
const bonesOf = (scene) => {
  const map = new Map();
  scene.traverse((n) => n.isBone && map.set(plain(n.name), n));
  return map;
};
// Biped keeps the thighs on the spine; hanging them on the pelvis leaves their offset constant.
function rig(scene, groups) {
  const bones = bonesOf(scene);
  const index = new Map();
  groups.forEach((g, i) => g.forEach((n) => index.set(n, i)));
  const parents = groups.map(([name]) => {
    if (/_Thigh$/.test(name)) return groups.findIndex((g) => g[0] === "Pelvis");
    let p = bones.get(name).parent;
    while (
      p?.isBone &&
      !(index.has(plain(p.name)) && groups[index.get(plain(p.name))][0] === plain(p.name))
    )
      p = p.parent;
    return p?.isBone ? index.get(plain(p.name)) : -1;
  });
  return { bones, index, parents };
}
const local = (bones, groups, parents, i) => {
  const m = bones.get(groups[i][0]).matrixWorld.clone();
  if (parents[i] >= 0) m.premultiply(bones.get(groups[parents[i]][0]).matrixWorld.clone().invert());
  const p = new T.Vector3(),
    q = new T.Quaternion(),
    s = new T.Vector3();
  m.decompose(p, q, s);
  return { p, q };
};

const blobs = [];
let size = 0;
const put = (typed) => {
  const b = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
  const at = size;
  const pad = (4 - (b.length % 4)) % 4;
  blobs.push(b, Buffer.alloc(pad));
  size += b.length + pad;
  return [at, b.length];
};
const meta = {
  bones: { human: HUMAN.map((g) => g[0]), dog: DOG.map((g) => g[0]) },
  people: {},
  clips: {},
  guns: {},
};

// Atlas: body left, face top right, hair or helmet bottom right (see the texture step).
const REGION = {
  body: [0, 0, 0.5, 1],
  head: [0.5, 0, 0.5, 0.6875],
  extra: [0.5, 0.6875, 0.5, 0.3125],
  all: [0, 0, 1, 1],
};
const skinOf = (scene) => {
  let mesh;
  scene.traverse((n) => n.isSkinnedMesh && (mesh = n));
  return mesh;
};
// Resting world matrices of the moving bones, in metres.
const restOf = (scene, groups) => {
  const bones = bonesOf(scene);
  return groups.map(([name]) => {
    const m = bones.get(name).matrixWorld.clone();
    const e = m.elements;
    const r = new T.Matrix4().extractRotation(m);
    return r.setPosition(e[12] * 0.01, e[13] * 0.01, e[14] * 0.01);
  });
};
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Stronger arms, shoulders, chest and neck. Depends on place and weights only, so seams stay shut. */
function muscle(amount, rest) {
  const at = (name) =>
    new T.Vector3().setFromMatrixPosition(rest[HUMAN.findIndex((g) => g[0] === name)]);
  const limbs = [];
  for (const s of ["L", "R"]) {
    const [shoulder, elbow, hand] = ["UpperArm", "Forearm", "Hand"].map((n) => at(`${s}_${n}`));
    const [hip, knee, foot] = ["Thigh", "Calf", "Foot"].map((n) => at(`${s}_${n}`));
    const bone = (n) => HUMAN.findIndex((g) => g[0] === `${s}_${n}`);
    limbs.push([bone("UpperArm"), shoulder, elbow, (t) => 0.13 + 0.15 * Math.sin(Math.PI * t)]);
    limbs.push([
      bone("Forearm"),
      elbow,
      hand,
      (t) => 0.13 * (1 - smooth(0.45, 1, t)) + 0.07 * Math.sin(Math.PI * t),
    ]);
    limbs.push([bone("Thigh"), hip, knee, (t) => 0.06 * Math.sin(Math.PI * t)]);
    limbs.push([bone("Calf"), knee, foot, (t) => 0.05 * Math.sin(Math.PI * t)]);
  }
  const chest = at("Spine2"),
    neck = at("Neck"),
    trunk = new Set(
      HUMAN.flatMap((g, i) => (/^(Spine|Spine1|Spine2|Neck|[LR]_Clavicle)$/.test(g[0]) ? [i] : [])),
    );
  return (v, weights) => {
    const move = new T.Vector3();
    for (const [b, w] of weights) {
      const limb = limbs.find((l) => l[0] === b);
      if (limb) {
        const [, from, to, swell] = limb;
        const axis = to.clone().sub(from);
        const t = v.clone().sub(from).dot(axis) / axis.lengthSq();
        const out = v.clone().sub(from.clone().addScaledVector(axis, t));
        move.addScaledVector(out, w * swell(Math.min(1, Math.max(0, t))));
      } else if (trunk.has(b)) {
        // Widest at the chest, almost nothing at the waist and slightly thicker at the neck.
        const high =
          smooth(chest.y - 0.2, chest.y + 0.05, v.y) *
          (1 - 0.35 * smooth(neck.y - 0.05, neck.y + 0.05, v.y));
        move.x += v.x * w * 0.085 * high;
        move.z += (v.z - chest.z) * w * 0.1 * high;
      }
    }
    v.addScaledVector(move, amount);
  };
}
function character(id, source, groups, skip = /machinegun|shotgun|pistol|equipment/) {
  const file = source.body ?? source;
  const scene = read(file);
  const mesh = skinOf(scene);
  const { index, parents } = rig(scene, groups);
  const head = groups.findIndex((x) => x[0] === "Head");
  const world = mesh.matrixWorld;
  const strength = cast.build[id];
  const bulk = strength ? muscle(strength, restOf(scene, groups)) : null;
  const seen = new Map();
  const verts = [];
  const parts = { body: [], head: [] };
  const v = new T.Vector3(),
    n = new T.Vector3();
  // A head from another figure is bound to the resting bones of this body first.
  const donor = source.head ? read(source.head) : null;
  const sources = donor
    ? [
        [scene, (kind) => kind === "body"],
        [donor, (kind) => kind !== "body"],
      ]
    : [[scene, () => true]];
  for (const [from, wanted] of sources) {
    const part = skinOf(from);
    const g = part.geometry;
    const place = part.matrixWorld;
    const normalWorld = new T.Matrix3().getNormalMatrix(place);
    const bindBones = part.skeleton.bones.map((b) => index.get(plain(b.name)));
    const here = restOf(scene, groups);
    const rebind =
      from === scene
        ? null
        : restOf(from, groups).map((m, k) => here[k].clone().multiply(m.clone().invert()));
    for (const group of g.groups.length
      ? g.groups
      : [{ start: 0, count: g.attributes.position.count, materialIndex: 0 }]) {
      const name = [].concat(part.material)[group.materialIndex].name;
      if (skip.test(name)) continue;
      const kind =
        groups === DOG
          ? "all"
          : /_body$/.test(name)
            ? "body"
            : /_head$/.test(name)
              ? "head"
              : "extra";
      if (!wanted(kind)) continue;
      const [u0, v0, uw, vh] = REGION[kind];
      for (let i = group.start; i < group.start + group.count; i += 1) {
        v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(place).multiplyScalar(0.01);
        n.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(normalWorld).normalize();
        const w = new Map();
        for (let k = 0; k < 4; k += 1) {
          const weight = g.attributes.skinWeight.getComponent(i, k);
          if (weight <= 0) continue;
          const b = bindBones[g.attributes.skinIndex.getComponent(i, k)] ?? head;
          w.set(b, (w.get(b) ?? 0) + weight);
        }
        const list = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4);
        const total = list.reduce((a, b) => a + b[1], 0) || 1;
        if (rebind) {
          const p = v.clone(),
            d = n.clone();
          v.set(0, 0, 0);
          n.set(0, 0, 0);
          for (const [b, x] of list) {
            v.addScaledVector(p.clone().applyMatrix4(rebind[b]), x / total);
            n.addScaledVector(d.clone().transformDirection(rebind[b]), x / total);
          }
          n.normalize();
        }
        bulk?.(
          v,
          list.map(([b, x]) => [b, x / total]),
        );
        let rest = 255;
        const ids = [0, 0, 0, 0],
          ws = [0, 0, 0, 0];
        list.forEach(([b, x], k) => {
          ids[k] = b;
          ws[k] = Math.min(rest, Math.round((x / total) * 255));
          rest -= ws[k];
        });
        ws[0] += rest;
        const tu = u0 + uw * Math.min(0.999, Math.max(0.001, g.attributes.uv.getX(i)));
        const tv = v0 + vh * (1 - Math.min(0.999, Math.max(0.001, g.attributes.uv.getY(i))));
        const row = [
          ...[v.x, v.y, v.z].map((c) => Math.round(c * 12000)),
          kind === "extra" ? 1 : kind === "head" ? 2 : 0,
          ...[n.x, n.y, n.z].map((c) => Math.round(c * 127)),
          0,
          Math.round(tu * 65535),
          Math.round(tv * 65535),
          ...ids,
          ...ws,
        ];
        const key = row.join();
        if (!seen.has(key)) {
          seen.set(key, verts.length);
          verts.push(row);
        }
        parts[kind === "body" || kind === "all" ? "body" : "head"].push(seen.get(key));
      }
    }
  }
  const buffer = new DataView(new ArrayBuffer(verts.length * 24));
  verts.forEach((r, i) => {
    const o = i * 24;
    for (let k = 0; k < 4; k += 1) buffer.setInt16(o + k * 2, r[k], true);
    for (let k = 0; k < 4; k += 1) buffer.setInt8(o + 8 + k, r[4 + k]);
    buffer.setUint16(o + 12, r[8], true);
    buffer.setUint16(o + 14, r[9], true);
    for (let k = 0; k < 8; k += 1) buffer.setUint8(o + 16 + k, r[10 + k]);
  });
  const positions = new Float32Array(verts.flatMap((r) => r.slice(0, 3).map((c) => c / 12000)));
  const far = (list) => {
    if (!list.length) return [];
    const [simple] = MeshoptSimplifier.simplify(
      new Uint32Array(list),
      positions,
      3,
      Math.ceil(list.length / 15) * 3,
      0.02,
      [],
    );
    return [...simple];
  };
  const order = [parts.body, parts.head, far(parts.body), far(parts.head)];
  const rest = groups.map((_, i) => local(rig(scene, groups).bones, groups, parents, i));
  const inverse = groups.map(([name]) => {
    const k = mesh.skeleton.bones.findIndex((b) => plain(b.name) === name);
    const m =
      k >= 0
        ? mesh.skeleton.boneInverses[k]
            .clone()
            .multiply(mesh.bindMatrix)
            .multiply(world.clone().invert())
        : rig(scene, groups).bones.get(name).matrixWorld.clone().invert();
    // Centimetres to metres on the mesh side; bones stay in centimetres until here.
    const e = m.elements;
    const r = new T.Matrix4().extractRotation(m);
    r.setPosition(e[12] * 0.01, e[13] * 0.01, e[14] * 0.01);
    return r.elements;
  });
  meta.people[id] = {
    kind: groups === DOG ? "dog" : "human",
    parents,
    verts: put(new Uint8Array(buffer.buffer)),
    index: put(new Uint16Array(order.flat())),
    counts: order.map((o) => o.length),
    rest: rest.map(({ p, q }) => [
      ...p.toArray().map((x) => +(x * 0.01).toFixed(5)),
      ...q.toArray().map((x) => +x.toFixed(5)),
    ]),
    inverse: put(new Float32Array(inverse.flatMap((e) => [...e]))),
    height: Math.max(...verts.map((r) => r[1])) / 12000,
  };
  console.log(id, "v", verts.length, "tri", order.map((o) => o.length / 3).join("/"));
}

function clip(id, file, fps = 15, limit = 6) {
  const scene = read(`Animations/all_animations_max_motextr_${file}.max.fbx`);
  const { bones, parents } = rig(
    scene,
    HUMAN.map((g) => (bonesOf(scene).has(g[0]) ? g : ["Head"])),
  );
  const mixer = new T.AnimationMixer(scene);
  const take = scene.animations[0];
  mixer.clipAction(take).play();
  const length = Math.min(limit, take.duration);
  const frames = Math.max(2, Math.round(length * fps) + 1);
  const quats = new Int16Array(frames * HUMAN.length * 4);
  const moves = new Float32Array(frames * 3);
  for (let f = 0; f < frames; f += 1) {
    mixer.setTime(Math.min(take.duration - 1e-4, (f / (frames - 1)) * length));
    scene.updateMatrixWorld(true);
    HUMAN.forEach(([name], i) => {
      if (!bones.has(name)) return void (quats[(f * HUMAN.length + i) * 4 + 3] = 32767);
      const { p, q } = local(bones, HUMAN, parents, i);
      quats.set(
        q.toArray().map((x) => Math.round(x * 32767)),
        (f * HUMAN.length + i) * 4,
      );
      if (i === 0)
        moves.set(
          p.toArray().map((x) => x * 0.01),
          f * 3,
        );
    });
  }
  const speed =
    Math.hypot(moves[(frames - 1) * 3] - moves[0], moves[(frames - 1) * 3 + 2] - moves[2]) / length;
  meta.clips[id] = {
    frames,
    length: +length.toFixed(4),
    speed: +speed.toFixed(3),
    quats: put(quats),
    moves: put(moves),
  };
  console.log("clip", id, frames, length.toFixed(2), "m/s", speed.toFixed(2));
}

function guns(file) {
  const scene = read(file);
  let mesh;
  scene.traverse((n) => n.isSkinnedMesh && (mesh = n));
  const g = mesh.geometry;
  for (const kind of ["pistol", "shotgun", "machinegun"]) {
    const list = [];
    for (const group of g.groups) {
      if (![].concat(mesh.material)[group.materialIndex].name.endsWith(kind)) continue;
      for (let i = group.start; i < group.start + group.count; i += 1) {
        const v = new T.Vector3()
          .fromBufferAttribute(g.attributes.position, i)
          .applyMatrix4(mesh.matrixWorld);
        const n = new T.Vector3()
          .fromBufferAttribute(g.attributes.normal, i)
          .transformDirection(mesh.matrixWorld);
        list.push(
          v.x * 0.01,
          v.y * 0.01,
          v.z * 0.01,
          n.x,
          n.y,
          n.z,
          g.attributes.uv.getX(i),
          1 - g.attributes.uv.getY(i),
        );
      }
    }
    meta.guns[kind] = { verts: put(new Float32Array(list)), count: list.length / 8 };
    const axis = (k) =>
      [
        Math.min(...list.filter((_, i) => i % 8 === k)),
        Math.max(...list.filter((_, i) => i % 8 === k)),
      ].map((x) => x.toFixed(2));
    console.log("gun", kind, list.length / 24, axis(0), axis(1), axis(2));
  }
}

const cast = JSON.parse(fs.readFileSync(new URL("./neonhain-people.json", import.meta.url)));
// A person is one folder, or a body and a head from two folders.
const avatar = (file) => file && `Avatars/${file}/Export/${file.split("/")[1]}.fbx`;
for (const [id, file] of Object.entries(cast.people))
  character(
    id,
    typeof file === "string" ? avatar(file) : { body: avatar(file.body), head: avatar(file.head) },
    HUMAN,
  );
for (const [id, file] of Object.entries(cast.dogs))
  character(id, `Animals/${file}/Export/${file}.fbx`, DOG);
for (const [id, [file, limit]] of Object.entries(cast.clips)) clip(id, file, 15, limit);
guns(`Avatars/${cast.guns}/Export/${cast.guns.split("/")[1]}.fbx`);
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "people.geometry"), Buffer.concat(blobs));
fs.writeFileSync(path.join(out, "people.json"), JSON.stringify(meta));
console.log("geometry", (size / 1e6).toFixed(2), "MB");
