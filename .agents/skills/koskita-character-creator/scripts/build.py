import bpy as b, math as m, mathutils as mu
from math import sin, cos, pi
import argparse, json, sys
from pathlib import Path
import numpy as np

parser = argparse.ArgumentParser()
parser.add_argument("--out", type=Path, required=True)
parser.add_argument("--config", type=Path)
parser.add_argument("--draft", action="store_true")
parser.add_argument("--no-preview", action="store_true")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
out = args.out.resolve()
out.mkdir(exist_ok=True, parents=True)
settings = json.loads(args.config.read_text()) if args.config else {}
unknown = set(settings) - {"name", "colors", "atlas", "hair_volume"}
if unknown:
    raise ValueError(f"Unknown settings {unknown}")
volume = float(settings.get("hair_volume", 1))
if not 0.75 <= volume <= 1.25:
    raise ValueError("hair_volume range 0.75 to 1.25")
texture = (
    args.config.resolve().parent / settings["atlas"]
    if "atlas" in settings
    else Path(__file__).resolve().parents[1] / "assets/atlas.png"
)
model = str(out / "character.glb")
preview = str(out / "preview.png")
if Path(model).exists() or Path(preview).exists():
    raise FileExistsError("Use a fresh output directory")
b.ops.wm.read_factory_settings(use_empty=True)
S = b.context.scene
M = {}
for k, c in zip(
    "shHweibtTjJacru",
    [
        "EA995F",
        "231B1B",
        "302527",
        "FFFCED",
        "371D20",
        "75432A",
        "140F19",
        "285351",
        "34625E",
        "252535",
        "363443",
        "FFF1CB",
        "E2BF90",
        "DC6156",
        "AE593A",
    ],
):
    c = settings.get("colors", {}).get(k, c)
    a = b.data.materials.new(k)
    a.diffuse_color = [(int(c[i : i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)] + [1]
    a.roughness = 0.78
    M[k] = a


def finish(o, k):
    o.data.materials.append(M[k])
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def ball(k, x, y, z, a, d, h, r=0, n=12):
    b.ops.mesh.primitive_uv_sphere_add(
        segments=n, ring_count=n // 2 + 2, location=(x, y, z)
    )
    o = b.context.object
    o.scale = (a, d, h)
    o.rotation_euler.y = r
    return finish(o, k)


def mesh(k, v, f):
    a = b.data.meshes.new(k)
    a.from_pydata(v, [], f)
    a.update()
    o = b.data.objects.new(k, a)
    S.collection.objects.link(o)
    return finish(o, k)


atlas = b.data.images.load(str(texture))
if tuple(atlas.size) != (936, 896):
    raise ValueError("Expected a 936x896 UV atlas")
atlas.pack()
mat = b.data.materials.new("Portrait")
mat.use_nodes = True
nodes = mat.node_tree.nodes
t = nodes.new("ShaderNodeTexImage")
t.image = atlas
shader = nodes.get("Principled BSDF")
mat.node_tree.links.new(t.outputs[0], shader.inputs["Base Color"])
shader.inputs["Roughness"].default_value = 0.86
M["p"] = mat


def uv(o, fn):
    a = o.data
    layer = a.uv_layers.new()
    for p in a.polygons:
        for i in p.loop_indices:
            x, y, z = a.vertices[a.loops[i].vertex_index].co
            u, v = fn(x, y, 900 - z, p.center.y)
            layer.data[i].uv = ((u - 600) / 936, (944 - v) / 896)


def B(k, x, y, z, a, d, h, r=0, n=12):
    return ball(k, x, y, 900 - z, a, d, h, r, n)


def L(k, rows, n=20, fn=None, warp=None, pow=1):
    V = []
    F = []
    for z, x, y, a, d in reversed(rows):
        for i in range(n):
            ang = i * 2 * pi / n
            f = lambda a: m.copysign(abs(a) ** pow, a)
            u = x + a * f(sin(ang))
            v = y - d * f(cos(ang))
            w = z
            if warp:
                u, v, w = warp(u, v, w, ang)
            V.append((u, v, 900 - w))
    for j in range(len(rows) - 1):
        for i in range(n):
            p = j * n + i
            q = j * n + (i + 1) % n
            F.append((p, q, q + n, p + n))
    F.extend([list(reversed(range(n))), list(range(len(V) - n, len(V)))])
    o = mesh(k, V, F)
    if fn:
        uv(o, fn)
    return o


def tube(k, P, n=9, steps=3, depth=1):
    P = [np.array(p, dtype=float) for p in P]
    A = [P[0]] + P + [P[-1]]
    Q = []
    for i in range(len(P) - 1):
        a, c, d, e = A[i : i + 4]
        for t in np.arange(steps) / steps:
            Q.append(
                c
                + 0.5
                * t
                * (
                    d
                    - a
                    + t * (2 * a - 5 * c + 4 * d - e + t * (3 * c - a - 3 * d + e))
                )
            )
    Q.append(P[-1])
    V = []
    F = []
    vec = mu.Vector((0, 1, 0))
    for i, p in enumerate(Q):
        x, y, z, r = p
        h = Q[min(i + 1, len(Q) - 1)] - Q[max(i - 1, 0)]
        axis = mu.Vector((h[0], h[1], -h[2])).normalized()
        if abs(axis.dot(vec)) > 0.98:
            vec = mu.Vector((1, 0, 0))
        side = axis.cross(vec).normalized()
        vec = side.cross(axis).normalized()
        for j in range(n):
            a = j * 2 * pi / n
            V.append(
                mu.Vector((x, y, 900 - z))
                + float(r) * (cos(a) * vec * depth + sin(a) * side)
            )
            if i:
                u = (i - 1) * n + j
                v = (i - 1) * n + (j + 1) % n
                F.append((u, v, v + n, u + n))
    F.extend([list(reversed(range(n))), list(range(len(V) - n, len(V)))])
    return mesh(k, V, F)


def clamp(x, a, d):
    return min(max(x, a), d)


def face(x, y, z, c):
    u = abs(x)
    v = clamp(z, 122, 229)
    limit = np.interp(v, [122, 139, 185, 210, 222, 229], [16, 39, 46, 41, 30, 19])
    if y > 0:
        u = 42
    if u > 37:
        u = min(u, 39)
    if v < 151:
        v = 151
    if v < 155 and u > 36:
        u = 39
        v = 156
    if y > 0:
        return 797 + m.copysign(36, x), 190
    if u > 36 and v > 196:
        v = 196
    return 797 + m.copysign(min(limit, u), x), v


def nose(x, y, z, t):
    if y < 0:
        y -= 10 * m.exp(-((x / 6) ** 2) - ((z - 189) / 5) ** 2) + 3 * m.exp(
            -((x / 7) ** 2) - ((z - 181) / 12) ** 2
        )
    return x, y, z


L(
    "p",
    [
        (100, 0, 0, 20, 24),
        (114, 0, 0, 43, 43),
        (130, 0, 0, 51, 52),
        (135, 0, 0, 52, 53),
        (140, 0, 0, 53, 54),
        (145, 0, 0, 54, 55),
        (150, 0, 0, 54, 55),
        (165, 0, 0, 54, 56),
        (177, 0, 0, 54, 56),
        (183, 0, 0, 54, 56),
        (187, 0, 0, 54, 56),
        (190, 0, 0, 54, 56),
        (194, 0, 0, 54, 56),
        (200, 0, -1, 52, 55),
        (210, 0, -3, 48, 51),
        (220, 0, -6, 41, 45),
        (230, 0, -11, 29, 35),
        (236, 0, -15, 17, 24),
        (239, 0, -16, 5, 9),
    ],
    64,
    face,
    nose,
    0.94,
)
L("s", [(212, 0, 2, 25, 25), (252, 0, 2, 23, 24), (280, 0, 2, 29, 29)])
for s in [-1, 1]:
    B("s", s * 53, -1, 194, 16, 12, 19, s * 0.39, 20)
    B("u", s * 56, -11, 194, 8, 2, 12, s * 0.4)
    B("s", s * 52, -12, 197, 5, 2, 8)


# hair cap and swept locks
def sweep(x, y, z, a):
    h = (z - 74) / 154
    phase = a + 0.69 * h + 0.12 * sin(6 * h)
    r = sin(pi * h) ** 0.8 * (
        3.6 * sin(7 * phase) + 1.6 * sin(11 * phase + 0.8) + 0.55 * sin(18 * phase)
    )
    return x + r * sin(a), y - r * cos(a), z + max(0, h - 0.7) * 2 * sin(3 * a)


L(
    "h",
    [
        (74, 1, 8, 3, 4),
        (78, 0, 9, 25, 24),
        (85, -2, 10, 42, 40),
        (97, -3, 12, 54, 52),
        (111, -3, 13, 61, 58),
        (127, -2, 14, 65, 61),
        (143, -1, 16, 64, 60),
        (157, 0, 18, 60, 55),
        (170, 0, 21, 55, 48),
        (182, 0, 25, 50, 40),
        (195, 0, 28, 46, 35),
        (207, 0, 30, 40, 29),
        (216, 0, 28, 35, 25),
        (222, 0, 26, 31, 21),
        (228, 0, 23, 25, 17),
    ],
    64,
    warp=sweep,
)
# profile from crown to nape
profile = np.array(
    [
        (73, 6, 6, 9),
        (79, 30, 30, 10),
        (93, 51, 50, 12),
        (110, 62, 59, 14),
        (134, 65, 62, 16),
        (154, 62, 58, 18),
        (170, 56, 51, 21),
        (185, 52, 43, 24),
        (201, 46, 35, 27),
        (217, 37, 27, 28),
        (229, 28, 19, 25),
        (233, 23, 15, 23),
    ]
)


def point(a, z, r):
    w, d, y = [np.interp(z, profile[:, 0], v) for v in profile.T[1:]]
    return ((w + r) * sin(a), y + (d + r) * cos(a), 900 - z)


def locks(n, offset, start, end, twist, amp, width):
    V = []
    F = []
    for j in range(n):
        base = (j + offset) * 2 * pi / n
        if cos(base) < -0.36:
            continue
        startj = start + 2 * sin(j * 3.7)
        endj = end + 6 * sin(j * 2.2) - max(0, 1 - cos(base)) * max(0, end - 164) * 0.83
        for i in range(15):
            u = i / 14
            z = startj + (endj - startj) * u
            mid = (
                base
                + twist * (u - 0.65)
                + 0.092 * sin(6 * u + 0.74 * j)
                + 0.09 * sin(j * 4) * u
            )
            for l in range(9):
                t = (l - 4) / 4
                a = mid + t * pi / n * width * (1 - 0.80 * u**5)
                rise = (1 - t * t) ** 0.72 * sin(pi * u) ** 0.54
                r = -5 + volume * (amp + 2) * rise + 1.3 * sin(4 * j) * rise
                V.append(point(a, z + 4 * t * sin(pi * u), r))
                if i * l:
                    p = len(V) - 1
                    F.append((p - 10, p - 9, p, p - 1))
    o = mesh("H", V, F)


locks(17, 0.15, 130, 222, -0.22, 10, 1.32)
locks(13, 0.5, 87, 193, 0.42, 15, 1.3)
locks(11, 0.3, 82, 151, -0.67, 15, 1.4)
B("h", 0, 0, 121, 59, 53, 36, n=24)
for s in [-1, 1]:
    tube(
        "h",
        [
            (s * 38, -23, 117, 16),
            (s * 53, -23, 142, 11),
            (s * 51, -21, 167, 6),
            (s * 49, -18, 190, 0.6),
        ],
        12,
        4,
    )
for j in range(3):
    tube(
        "H" if j == 1 else "h",
        [
            (26, -12 + j * 11, 116, 10),
            (37, -37 + j * 12, 98, 16),
            (14, -44 + j * 14, 86 + j * 4, 16),
            (-18, -44 + j * 11, 104 + j * 6, 18),
            (-51, -28 + j * 9, 120 + j * 8, 16),
            (-61, -9 + j * 8, 130 + j * 10, 2),
        ],
        14,
        5,
    )
tube(
    "H",
    [
        (32, -36, 120, 5),
        (19, -52, 101, 14),
        (1, -58, 107, 16),
        (-24, -56, 121, 12),
        (-53, -42, 124, 1),
    ],
    16,
    6,
)
tube(
    "h",
    [
        (33, -39, 119, 5),
        (21, -47, 93, 11),
        (-3, -55, 93, 10),
        (-41, -43, 115, 12),
        (-62, -25, 120, 1),
    ],
    12,
    5,
)
tube(
    "H",
    [(28, -31, 124, 5), (46, -40, 119, 13), (60, -31, 127, 14), (64, -16, 157, 1)],
    14,
    5,
)


# torso
def body(x, y, z, c):
    if c > 0:
        return 1350 - x * 0.93, clamp(z, 284, 501)
    return 794 + x * 0.94, clamp(z, 275, 495)


L(
    "p",
    [
        (265, 0, 0, 30, 26),
        (268, 0, 0, 48, 36),
        (273, 0, 0, 79, 44),
        (285, 0, 0, 89, 49),
        (312, 0, 0, 90, 51),
        (360, 0, 0, 77, 53),
        (410, 0, 0, 77, 55),
        (470, 0, 0, 86, 60),
        (496, 0, 0, 88, 61),
        (501, 0, 0, 86, 60),
    ],
    36,
    body,
    pow=0.82,
)
for s in [-1, 1]:
    # front shirt flaps
    V = []
    F = []
    for i, (z, r, d, g) in enumerate(
        [
            (262, 45, 37, 19),
            (279, 78, 49, 16),
            (301, 85, 52, 16),
            (361, 77, 54, 19),
            (420, 78, 57, 22),
            (482, 86, 62, 26),
            (516, 88, 62, 28),
            (518, 87, 61, 29),
        ]
    ):
        for j in range(11):
            q = j / 10
            x = g + (r - g) * q
            y = -d * max(0, 1 - (x / r) ** 2.45) ** 0.41 - 2
            V.append((s * x, y, 900 - z + q**2 * max(0, z - 476) * 0.5))
            if i * j:
                u = i * 11 + j
                f = (u - 12, u - 1, u, u - 11)
                F.append(f if s > 0 else f[::-1])
    o = mesh("p", V, F)
    uv(o, lambda x, y, z, c: (794 + x * 0.94, clamp(z, 282, 488)))
    tube(
        "T",
        [
            (s * 35, -17, 250, 10),
            (s * 28, -36, 263, 10),
            (s * 22, -47, 274, 6),
            (s * 44, -47, 289, 0.7),
        ],
        9,
        4,
        0.5,
    )
    tube(
        "t",
        [(s * 25, -19, 245, 3), (s * 36, -29, 261, 9), (s * 43, -42, 286, 1)],
        10,
        4,
        0.5,
    )
    L(
        "t",
        [
            (278, s * 75, 0, 9, 14),
            (285, s * 79, 0, 17, 23),
            (301, s * 82, 0, 24, 31),
            (328, s * 88, 0, 27, 34),
            (365, s * 96, 0, 29, 34),
            (390, s * 101, 0, 31, 33),
            (423, s * 107, 0, 27, 29),
        ],
        20,
    )
    L(
        "T",
        [
            (404, s * 108, 0, 26, 30),
            (407, s * 108, 0, 32, 34),
            (414, s * 109, 0, 33, 35),
            (432, s * 112, 0, 33, 34),
            (438, s * 112, 0, 30, 32),
            (440, s * 112, 0, 26, 28),
        ],
        20,
        warp=lambda x, y, z, t: (x, y, z - s * 8 * sin(t)),
    )
    L(
        "s",
        [
            (421, s * 112, 0, 22, 23),
            (452, s * 116, -1, 20, 21),
            (486, s * 123, -4, 16, 17),
            (507, s * 126, -6, 14, 15),
            (522, s * 126, -7, 18, 19),
            (542, s * 129, -8, 16, 20),
            (553, s * 130, -9, 12, 17),
        ],
        18,
    )
    for j in range(4):
        y = -22 + 9 * j
        z = 588 - abs(j - 1) * 4
        tube(
            "s",
            [
                (s * (125 + 3 * j), y, 539, 6),
                (s * (126 + 3 * j), y, 555, 6),
                (s * (121 + 3 * j), y, z - 10, 5.4),
                (s * (111 + 3 * j), y, z - 2, 5),
                (s * (108 + 3 * j), y, z, 1),
            ],
            9,
            3,
        )
    tube(
        "s",
        [
            (s * 120, -14, 516, 8),
            (s * 110, -19, 534, 8),
            (s * 102, -22, 555, 6),
            (s * 101, -22, 561, 1),
        ],
        10,
    )
    L(
        "j",
        [
            (477, s * 39, 0, 39, 46),
            (510, s * 40, 0, 41, 51),
            (541, s * 40, 1, 42, 49),
            (595, s * 43, 1, 38, 43),
            (645, s * 47, -2, 32, 37),
            (660, s * 48, -3, 33, 37),
            (679, s * 49, 0, 35, 37),
            (734, s * 52, 4, 33, 36),
            (803, s * 55, 2, 27, 30),
            (831, s * 55, 2, 25, 28),
        ],
        20,
    )
    L(
        "J",
        [
            (815, s * 55, 2, 26, 29),
            (817, s * 55, 2, 28, 31),
            (831, s * 55, 2, 28, 31),
            (835, s * 55, 2, 26, 29),
        ],
        16,
    )
    B("s", s * 55, 0, 836, 19, 21, 19)

    def foot(x, y, z, t):
        return x - s * y * 0.22, y, z

    L(
        "a",
        [
            (839, s * 55, 1, 19, 24),
            (843, s * 55, 0, 25, 31),
            (851, s * 55, -4, 28, 37),
            (860, s * 55, -11, 30, 45),
            (867, s * 55, -22, 31, 56),
            (873, s * 55, -28, 32, 62),
            (881, s * 55, -29, 33, 63),
            (889, s * 55, -29, 33, 63),
        ],
        24,
        warp=foot,
        pow=0.76,
    )
    L(
        "c",
        [
            (882, s * 55, -29, 33, 63),
            (884, s * 55, -29, 34, 64),
            (897, s * 55, -29, 34, 64),
            (900, s * 55, -29, 33, 63),
        ],
        24,
        warp=foot,
        pow=0.76,
    )
    for i in range(4):
        y = -36 - i * 8
        z = 842 + i * 5.9
        tube(
            "w",
            [
                (
                    s * (55 - y * 0.22) + j,
                    y + 2 * abs(j) / 16,
                    z + 3 * (j / 16) ** 2,
                    2.3,
                )
                for j in [-18, 0, 18]
            ],
            7,
        )
L(
    "j",
    [
        (470, 0, 0, 74, 43),
        (514, 0, 0, 79, 50),
        (536, 0, 0, 73, 46),
        (557, 0, 1, 29, 31),
    ],
    22,
)
for s in [-1, 1]:
    tube(
        "H",
        [
            (s * 12, -54, 140, 1.8),
            (s * 19, -53, 138, 4.1),
            (s * 31, -49, 139, 3.8),
            (s * 40, -42, 147, 0.65),
        ],
        10,
        4,
        0.65,
    )
    tube(
        "t",
        [
            (s * 31, -28, 260, 9),
            (s * 28, 1, 253, 10),
            (s * 22, 22, 251, 10),
            (0, 30, 251, 10),
        ],
        10,
        4,
    )
L("t", [(251, 0, 13, 29, 22), (263, 0, 13, 33, 25), (276, 0, 9, 44, 30)], 24)
b.ops.object.select_all(action="SELECT")
b.context.view_layer.objects.active = next(iter(S.objects))
b.ops.object.convert(target="MESH")
b.context.view_layer.update()


def fade(x, a, b):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


for ob in S.objects:
    pts = [ob.matrix_world @ v.co for v in ob.data.vertices]
    X = sum(p.x for p in pts) / len(pts)
    Z = 900 - sum(p.z for p in pts) / len(pts)
    side = "Left" if X > 0 else "Right"
    for v, p in zip(ob.data.vertices, pts):
        z = 900 - p.z
        if Z < 238:
            W = {"Head": 1}
        elif abs(X) > 87 and 270 < Z < 600:
            a = fade(z, 280, 330)
            e = fade(z, 374, 435)
            w = fade(z, 496, 526)
            W = {
                "Spine": 1 - a,
                side + "Arm": a - e,
                side + "ForeArm": e - w,
                side + "Hand": w,
            }
        elif Z > 570:
            a = fade(z, 487, 565)
            e = fade(z, 607, 704)
            w = fade(z, 824, 845) if Z < 840 else 1
            W = {
                "Hips": 1 - a,
                side + "UpLeg": a - e,
                side + "Leg": e - w,
                side + "Foot": w,
            }
        else:
            a = fade(z, 224, 260)
            e = fade(z, 365, 492)
            W = {"Head": 1 - a, "Spine": a - e, "Hips": e}
        for name, w in W.items():
            if w > 0:
                (ob.vertex_groups.get(name) or ob.vertex_groups.new(name=name)).add(
                    [v.index], w, "REPLACE"
                )
b.ops.object.join()
o = b.context.object
o.name = settings.get("name", "Pemilik Pria Cozy")
b.ops.object.transform_apply(location=True, rotation=True, scale=True)
o.scale = (0.0021,) * 3
b.ops.object.transform_apply(location=False, rotation=False, scale=True)
b.ops.object.armature_add(enter_editmode=True)
rig = b.context.object
rig.name = "Pemilik"
bones = rig.data.edit_bones
bones.remove(bones[0])


def bone(n, x, y, z, parent=None):
    t = bones.new(n)
    t.head = (x * 0.0021, y * 0.0021, (900 - z) * 0.0021)
    t.tail = t.head + mu.Vector((0, 0, 0.09))
    if parent:
        t.parent = bones[parent]


bone("Hips", 0, 0, 514)
bone("Spine", 0, 0, 447, "Hips")
bone("Head", 0, 0, 242, "Spine")
sides = [("Left", 1), ("Right", -1)]
for n, s in sides:
    bone(n + "Arm", s * 78, 0, 307, "Spine")
    bone(n + "ForeArm", s * 105, 0, 405, n + "Arm")
    bone(n + "Hand", s * 126, -6, 514, n + "ForeArm")
    bone(n + "UpLeg", s * 40, 0, 516, "Hips")
    bone(n + "Leg", s * 48, -3, 656, n + "UpLeg")
    bone(n + "Foot", s * 55, 0, 839, n + "Leg")
b.ops.object.mode_set(mode="OBJECT")
o.parent = rig
o.modifiers.new("Skin", "ARMATURE").object = rig
S.render.fps = 30
rig.animation_data_create()
for clip, N in [("Idle", 96), ("Walk", 26)]:
    act = b.data.actions.new(clip)
    act.use_fake_user = True
    rig.animation_data.action = act
    for f in range(N + 1):

        def rot(n, x=0, y=0, z=0):
            p = rig.pose.bones[n]
            p.rotation_mode = "XYZ"
            p.rotation_euler = tuple(map(m.radians, [x, y, z]))
            p.keyframe_insert("rotation_euler", frame=f)

        q = 2 * pi * f / N
        c = cos(q)
        d = sin(q)
        walk = clip == "Walk"
        rot("Hips", 0, 4 * c if walk else 0.7 * d, 1.2 * d if walk else 0.3 * c)
        rot(
            "Spine",
            4 + cos(q * 2) if walk else 1.1 * d,
            -9 * c if walk else -1.8 * d,
            -2 * d if walk else -0.6 * c,
        )
        rot(
            "Head",
            -3 if walk else -1.3 * d,
            4 * c if walk else 5 * sin(q + 0.4),
            0.7 * c,
        )
        for n, s in sides:
            lift = max(0, -d * s)
            knee = 5 + 7 * max(0, d * s) + 43 * lift**2
            hip = -24 * s * c - 0.51 * knee
            rot(n + "UpLeg", hip if walk else 0)
            rot(n + "Leg", knee if walk else 0)
            rot(n + "Foot", -hip - knee + lift * 16 if walk else 0)
            rot(
                n + "Arm",
                s * 21 * c + 4 if walk else 3 + s * 1.6 * d,
                0,
                s * (2 if walk else 0.8 * d),
            )
            rot(n + "ForeArm", -13 + 6 * s * c if walk else -7 + d)
            rot(n + "Hand")
        b.context.view_layer.update()
        low = min(
            (
                rig.pose.bones[n + "Foot"].matrix
                @ rig.data.bones[n + "Foot"].matrix_local.inverted()
                @ mu.Vector((s * 0.115, y, 0))
            ).z
            for n, s in sides
            for y in [-0.17, 0.05]
        )
        p = rig.pose.bones["Hips"]
        p.location = (0.014 * d if walk else 0, -low, 0)
        p.keyframe_insert("location", frame=f)
rig.animation_data.action = None
for p in rig.pose.bones:
    p.matrix_basis.identity()
S.frame_start = 0
S.frame_end = 96
b.ops.export_scene.gltf(
    filepath=model, export_animation_mode="ACTIONS", export_force_sampling=True
)
if not args.no_preview:
    b.ops.wm.read_factory_settings(use_empty=True)
    S = b.context.scene
    b.ops.import_scene.gltf(filepath=model)
    obj = next(o for o in S.objects if o.type == "MESH")
    for pos, rot in [(-0.88, 0), (0, 1.57), (0.88, 3.14159)]:
        o = obj.copy()
        o.parent = None
        o.modifiers.clear()
        S.collection.objects.link(o)
        o.location.x = pos
        o.rotation_mode = "XYZ"
        o.rotation_euler.z += rot
    b.data.objects.remove(obj, do_unlink=True)
    S.render.engine = "CYCLES"
    S.cycles.use_denoising = False
    S.cycles.samples = 6 if args.draft else 48
    S.world = b.data.worlds.new("Sky")
    S.world.color = (0.95, 0.83, 0.72)

    def aim(o):
        o.rotation_euler = (
            (mu.Vector((0, 0, 0.88)) - o.location).to_track_quat("-Z", "Y").to_euler()
        )

    b.ops.object.camera_add(location=(0, -6, 1.92))
    S.camera = b.context.object
    aim(S.camera)
    S.camera.data.type = "ORTHO"
    S.camera.data.ortho_scale = 2.66
    for pos, en in [((-2, -3, 4), 220), ((2, 1, 3), 190)]:
        b.ops.object.light_add(type="AREA", location=pos)
        o = b.context.object
        aim(o)
        o.data.energy = en
        o.data.shape = "DISK"
        o.data.size = 3
    S.render.resolution_x = 1200
    S.render.resolution_y = 900
    S.render.filepath = preview
    b.ops.render.render(write_still=True)
