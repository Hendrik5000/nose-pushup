"""Pack the attributed source sedan for Neonhain; run offline with Blender (factory startup, autoexec disabled)."""
import base64
import hashlib
import json
import math
import struct
import sys
from pathlib import Path

import bpy
from mathutils import Vector

SOURCE_SHA256 = "7f68fc4cf82d8e222e295365c52484ae637da8171c79bd50e04889c712e8d3d5"
if "--" not in sys.argv or len(sys.argv[sys.argv.index("--") + 1:]) != 2:
    raise SystemExit("Pass input FBX and output JSON after --.")
source, out = map(Path, sys.argv[sys.argv.index("--") + 1:])
if hashlib.sha256(source.read_bytes()).hexdigest() != SOURCE_SHA256:
    raise SystemExit("Unexpected source FBX; use the pinned, attributed asset.")
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.fbx(filepath=str(source.resolve()))
meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
body = next(obj for obj in meshes if obj.name == "Sedan Body")
wheels = [obj for obj in meshes if obj.name.startswith("Wheel_")]
if len(wheels) != 4:
    raise SystemExit("Expected four wheels.")

def bounds(obj):
    pts = [obj.matrix_world @ v.co for v in obj.data.vertices]
    return [[min(p[i] for p in pts), max(p[i] for p in pts)] for i in range(3)]

def mid(pair):
    return sum(pair) / 2

wheel_bounds = [(obj, bounds(obj)) for obj in wheels]
front = max(mid(b[1]) for _, b in wheel_bounds)
rear = min(mid(b[1]) for _, b in wheel_bounds)
track = sum(abs(mid(b[0])) for _, b in wheel_bounds) / 4
ground = min(b[2][0] for _, b in wheel_bounds)
radius = sum((b[2][1] - b[2][0]) / 2 for _, b in wheel_bounds) / 4
body_box = bounds(body)
body_mid = mid(body_box[0])
f = 2.62 / (front - rear)
sx = min(0.91 / track, 1.066 / max(abs(x - body_mid) for x in body_box[0]))
sy = 0.335 / radius

def game_vec(x, y, z):
    between = (y - mid([rear, front])) * f
    if y > front:
        between = 1.31 + (y-front) / max(0.12, body_box[1][1]-front) * 0.82
    elif y < rear:
        between = -1.31 + (y-rear) / max(0.12, rear-body_box[1][0]) * 0.82
    return (sx * (x - body_mid), 0.005 + (z - ground) * sy, between)

wheel_pos, wheel_box = max(wheel_bounds, key=lambda pair: mid(pair[1][0]))
wheel_center = list(map(mid, wheel_box))

def wheel_vec(x, y, z):
    wx, wy, wz = wheel_center
    return ((x - wx) * 0.93, (z - wz) * sy, (y - wy) * sy)

def packed(obj, transform, is_wheel):
    mesh = obj.data
    if hasattr(mesh, "calc_normals_split"):
        mesh.calc_normals_split()
    mesh.calc_loop_triangles()
    normals = obj.matrix_world.to_3x3().inverted_safe().transposed()
    vertices, remap, indices = [], {}, []
    for tri in mesh.loop_triangles:
        source_material = obj.material_slots[tri.material_index].material.name.split(".")[0].lower()
        points = [transform(*(obj.matrix_world @ mesh.vertices[mesh.loops[index].vertex_index].co)) for index in tri.loops]
        cz = sum(q[2] for q in points)/3
        cy = sum(q[1] for q in points)/3
        cx = sum(q[0] for q in points)/3
        if is_wheel:
            palette = 6 if math.hypot(cy,cz) < 0.235 and cx > 0 else 5
        else:
            palette = {"body": 0, "glass": 1, "wheel": 4}.get(source_material, 4)
            if source_material == "optics":
                palette = 2 if cz > 1.53 else 3 if cz < -1.48 else 4
        # The axis remapping changes handedness: convert winding as well as coordinates.
        for j in (0, 2, 1):
            index = tri.loops[j]
            n = mesh.corner_normals[index].vector if hasattr(mesh, "corner_normals") else mesh.loops[index].normal
            x, y, z = (normals @ n).normalized()
            scales = (0.93, sy, sy) if is_wheel else (sx, sy, f)
            normal = Vector((x/scales[0], z/scales[1], y/scales[2])).normalized()
            v = (*[round(value*4096) for value in points[j]], *[round(value*127) for value in normal], palette)
            if v not in remap:
                remap[v] = len(vertices)
                vertices.append(v)
            indices.append(remap[v])
    if not 0 < len(vertices) < 65536 or not len(indices) % 3 == 0:
        raise SystemExit("Unexpected mesh dimensions.")
    data = struct.pack("<HH",len(vertices),len(indices)) + b"".join(struct.pack("<hhhbbbB",*v) for v in vertices)
    data += struct.pack("<" + "H"*len(indices), *indices)
    return dict(data=base64.b64encode(data).decode("ascii"), vertices=len(vertices), triangles=len(indices)//3, bytes=len(data))

report = dict(body=packed(body, game_vec, False), wheel=packed(wheel_pos, wheel_vec, True))
out.write_text(json.dumps(report), encoding="utf-8")
print("SEDAN_PACK", {key:{k:v for k,v in value.items() if k != "data"} for key,value in report.items()})
