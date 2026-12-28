"""Step 2 of the Neonhain art pack: photographs, then everything in one file.

Usage: python3 -I pack-neonhain-art.py <Microsoft-Rocketbox> <fitout textures> <step 1 folder> <target.bin>
People and dogs: Microsoft Rocketbox (MIT). Walls: Poly Haven (CC0) through the npm package fitout-assets.
Needs Pillow and numpy. File layout: "NHA1", JSON length, JSON, then the parts it lists.
"""
import glob, io, json, os, struct, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image, ImageFilter

rocket, walls, step, target = sys.argv[1:5]
here = os.path.dirname(os.path.abspath(sys.argv[0]))
cast = json.load(open(os.path.join(here, "neonhain-people.json")))
meta = json.load(open(os.path.join(step, "people.json")))
geometry = open(os.path.join(step, "people.geometry"), "rb").read()
parts, size = [geometry], len(geometry)


def put(data):
    global size
    pad = b"\0" * (-len(data) % 4)
    at = [size, len(data)]
    parts.append(data + pad)
    size += len(data) + len(pad)
    return at


def encode(image, quality):
    out = io.BytesIO()
    image.save(out, "WEBP", quality=quality, method=4)
    return out.getvalue()


def webp(image, quality):
    return put(encode(image, quality))


def find(folder, kind):
    hit = glob.glob(os.path.join(rocket, "Assets", folder, "Textures", f"*_{kind}*.tga"))
    return Image.open(hit[0]) if hit else None


def flat_edges(image):
    """Hair strands keep their own colour below the cut, so mipmaps show no dark rim."""
    rgba = image.convert("RGBA")
    a = np.asarray(rgba)
    mask = (a[..., 3] > 40)
    soft = lambda x, r: np.asarray(Image.fromarray(x.astype(np.uint8)).filter(ImageFilter.BoxBlur(r))).astype(np.float32)
    col = a[..., :3] * mask[..., None]
    out = a[..., :3].astype(np.float32) * mask[..., None]
    filled = mask.copy()
    for r in (2, 6, 18, 50):
        w = soft(mask * 255, r) / 255
        c = soft(col, r) / np.maximum(w, 0.02)[..., None]
        take = ~filled & (w > 0.02)
        out[take] = c[take]
        filled |= take
    return Image.fromarray(np.concatenate([np.clip(out, 0, 255), a[..., 3:]], -1).astype(np.uint8), "RGBA")


def soft(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def stubble(image):
    """Three-day beard on the face picture: short dark hairs over jaw, chin and upper lip."""
    a = np.asarray(image).astype(np.float32)
    h, w = a.shape[:2]
    v, u = np.mgrid[0:h, 0:w].astype(np.float32)
    u, v = (u + 0.5) / w, (v + 0.5) / h
    side = np.abs(u - 0.5)
    cheek = np.interp(side, [0, 0.05, 0.1, 0.15, 0.19], [0.43, 0.42, 0.43, 0.41, 0.37])
    jaw = soft(cheek - 0.015, cheek + 0.03, v) * (1 - soft(0.52, 0.565, v)) * (1 - soft(0.18, 0.21, side))
    lip = soft(0.362, 0.374, v) * (1 - soft(0.385, 0.392, v)) * (1 - soft(0.045, 0.06, side))
    mouth = 1 - soft(0.8, 1.15, np.hypot(side / 0.052, (v - 0.406) / 0.02))
    area = np.clip(np.maximum(jaw, lip * 0.85) - mouth, 0, 1)
    noise = np.random.default_rng(7).random((h, w)).astype(np.float32)
    hairs = Image.fromarray((noise * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))
    hairs = np.asarray(hairs).astype(np.float32) / 255
    hairs = soft(0.44, 0.62, hairs)
    patch = Image.fromarray((np.random.default_rng(3).random((h // 24, w // 24)) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)
    amount = area * (0.2 + 0.45 * hairs) * (0.8 + 0.4 * np.asarray(patch).astype(np.float32) / 255)
    ink = np.array([62, 44, 33], np.float32)
    return Image.fromarray(np.clip(a + (ink - a) * amount[..., None], 0, 255).astype(np.uint8))


def matching_skin(body, head):
    """Arms take over the skin tone of the face."""
    a, f = (np.asarray(x).astype(np.float32) for x in (body, head))
    h, w = f.shape[:2]
    face = f[int(h * 0.2) : int(h * 0.26), int(w * 0.44) : int(w * 0.56)].reshape(-1, 3).mean(0)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    skin = soft(18, 45, r - g) * soft(40, 70, r - b) * soft(110, 150, r)
    tone = (a * skin[..., None]).reshape(-1, 3).sum(0) / skin.sum()
    return Image.fromarray(np.clip(a * (1 + (face / tone - 1) * skin[..., None]), 0, 255).astype(np.uint8))


def plain_shirt(body):
    """The print on the chest gives way to the cloth above it."""
    w, h = body.size
    at = lambda u0, v0, u1, v1: tuple(int(x) for x in (u0 * w, v0 * h, u1 * w, v1 * h))
    x0, y0, x1, y1 = at(0.415, 0.525, 0.605, 0.68)
    cloth = body.crop((x0, y0 - int(0.32 * h), x1, y1 - int(0.32 * h)))
    old = np.asarray(body.crop((x0, y0, x1, y1))).astype(np.float32)
    ring = np.concatenate([old[:8].reshape(-1, 3), old[-8:].reshape(-1, 3)]).mean(0)
    new = np.asarray(cloth).astype(np.float32)
    new = np.clip(new * (ring / new.reshape(-1, 3).mean(0)), 0, 255)
    vv, uu = np.mgrid[0 : old.shape[0], 0 : old.shape[1]].astype(np.float32)
    edge = np.minimum(np.minimum(uu, old.shape[1] - 1 - uu), np.minimum(vv, old.shape[0] - 1 - vv))
    mix = soft(0, 22, edge)[..., None]
    out = body.copy()
    out.paste(Image.fromarray((old + (new - old) * mix).astype(np.uint8)), (x0, y0))
    return out


def portrait(name):
    if name in cast["dogs"]:
        color = Image.open(glob.glob(os.path.join(rocket, "Assets/Animals", cast["dogs"][name], "Textures/*_color.tga"))[0])
        bump = Image.open(glob.glob(os.path.join(rocket, "Assets/Animals", cast["dogs"][name], "Textures/*_bump.tga"))[0]).convert("L")
        color = color.convert("RGB").resize((1024, 512), Image.LANCZOS)
        h = np.asarray(bump.resize((512, 256), Image.LANCZOS)).astype(np.float32) / 255
        dx, dy = np.gradient(h, axis=1) * 3, np.gradient(h, axis=0) * 3
        n = np.stack([-dx, dy, np.ones_like(h)], -1)
        n /= np.linalg.norm(n, axis=-1, keepdims=True)
        relief = Image.fromarray(((n * 0.5 + 0.5) * 255).astype(np.uint8))
    else:
        source = cast["people"][name]
        body, face = (source, source) if isinstance(source, str) else (source["body"], source["head"])
        folder = {"body": "Avatars/" + body, "head": "Avatars/" + face}
        color = Image.new("RGBA", (2048, 1024), (0, 0, 0, 255))
        relief = Image.new("RGB", (1024, 512), (128, 128, 255))
        extra = find(folder["head"], "opacity_color")
        helmet = find(folder["head"], "helmet_color")
        for kind, box in (("body", (0, 0, 1024, 1024)), ("head", (1024, 0, 1024, 704))):
            x, y, w, h = box
            skin = find(folder[kind], kind + "_color").convert("RGB")
            if name == cast["hero"]:
                face_picture = find(folder["head"], "head_color").convert("RGB")
                skin = stubble(skin.resize((1024, 1024), Image.LANCZOS)) if kind == "head" else matching_skin(plain_shirt(skin), face_picture)
            color.paste(skin.resize((w, h), Image.LANCZOS), (x, y))
            relief.paste(find(folder[kind], kind + "_normal").convert("RGB").resize((w // 2, h // 2), Image.LANCZOS), (x // 2, y // 2))
        if extra is not None:
            color.paste(flat_edges(extra.resize((1024, 320), Image.LANCZOS)), (1024, 704))
        elif helmet is not None:
            color.paste(helmet.convert("RGB").resize((1024, 320), Image.LANCZOS), (1024, 704))
            relief.paste(find(folder["head"], "helmet_normal").convert("RGB").resize((512, 160), Image.LANCZOS), (512, 352))
    return [encode(color, 80), encode(relief, 72)]


with ProcessPoolExecutor() as pool:
    for person, images in zip(meta["people"].values(), pool.map(portrait, list(meta["people"]))):
        person["color"], person["relief"] = [put(x) for x in images]

# The avatar wears its guns; turn them so that the grip is the origin, +z the muzzle and +y up.
FRAMES = {
    "pistol": ([-0.045, 1.225, 0.2145], [0, -1, 0], [1, 0, 0]),
    "shotgun": ([-0.143, 1.502, -0.165], [0.248, -0.969, 0], [0.969, 0.248, 0]),
    "machinegun": ([-0.2035, 0.825, -0.070], [0, -0.988, -0.155], [0, -0.155, 0.988]),
}
geometry = parts[0] = bytearray(geometry)
for kind, gun in meta["guns"].items():
    origin, forward, up = (np.array(x, np.float64) for x in FRAMES[kind])
    turn = np.stack([np.cross(up, forward), up, forward])
    at, length = gun["verts"]
    v = np.frombuffer(geometry, np.float32, length // 4, at).reshape(-1, 8).copy()
    v[:, :3] = (v[:, :3] - origin) @ turn.T
    v[:, 3:6] = v[:, 3:6] @ turn.T
    geometry[at : at + length] = v.astype(np.float32).tobytes()
    top = v[v[:, 2] > v[:, 2].max() - 0.02]
    gun["muzzle"] = [round(float(x), 4) for x in (top[:, 0].mean(), top[:, 1].mean(), top[:, 2].max())]
    gun["color"] = webp(find("Avatars/" + cast["guns"], kind + "_color").convert("RGB").resize((512, 512), Image.LANCZOS), 82)

# Brick keeps its photographed colour, divided by the mean, so every house can still have its own tint.
wall = lambda name, k: np.asarray(Image.open(os.path.join(walls, f"{name}_{k}.png")).convert("RGB").resize((512, 512), Image.LANCZOS)).astype(np.float32)
def tint(name):
    c = wall(name, 0)
    return np.clip(c / c.reshape(-1, 3).mean(0) * 118, 0, 255)
def pair(a, b):
    return np.concatenate([wall(a, 1)[..., :2], wall(b, 1)[..., :2]], -1).astype(np.uint8)
def relief_pair(a, b):
    # Two opaque halves: a canvas would mix an alpha channel into the other values.
    both = pair(a, b)
    return [webp(Image.fromarray(np.dstack([x, x[..., :1] * 0 + 128]).astype(np.uint8)), 92) for x in (both[..., :2], both[..., 2:])]
def photo(name):
    return webp(Image.fromarray(tint(name).astype(np.uint8)), 86)


meta["walls"] = {
    "edge": 512,
    "brick": photo("wall.brick-red"),
    "pale": photo("wall.brick-white"),
    "stone": photo("wall.stone"),
    "paving": photo("floor.stone"),
    "relief": relief_pair("wall.brick-red", "wall.plaster-clay"),
    "relief2": relief_pair("wall.brick-white", "floor.stone"),
}

text = json.dumps(meta, separators=(",", ":")).encode()
text += b" " * (-len(text) % 4)
with open(target, "wb") as f:
    f.write(b"NHA1" + struct.pack("<I", len(text)) + text)
    for p in parts:
        f.write(p)
print(target, round(os.path.getsize(target) / 1e6, 2), "MB")
