"""Check KosKita V4 exports with Python 3.10+ and no extra packages."""

import json, struct, sys, math
from pathlib import Path


def check(condition, msg):
    if not condition:
        raise ValueError(msg)


def inspect(path):
    data = path.read_bytes()
    magic, version, size, n, kind = struct.unpack_from("<4sIII4s", data)
    check(
        (magic, version, size, kind) == (b"glTF", 2, len(data), b"JSON"),
        "invalid header",
    )
    g = json.loads(data[20 : 20 + n])
    length, tag = struct.unpack_from("<I4s", data, 20 + n)
    buf = memoryview(data)[28 + n :]
    check(
        tag == b"BIN\0"
        and len(buf) == length
        and len(g["buffers"]) == 1
        and "uri" not in g["buffers"][0],
        "expected embedded buffer",
    )
    check(
        g.get("images")
        and all("bufferView" in x and "uri" not in x for x in g["images"]),
        "missing embedded texture",
    )

    def values(i):
        a = g["accessors"][i]
        v = g["bufferViews"][a["bufferView"]]
        dt = struct.Struct(
            "<"
            + {5126: "f", 5125: "I", 5123: "H", 5121: "B"}[a["componentType"]]
            * {"SCALAR": 1, "VEC3": 3, "VEC4": 4}[a["type"]]
        )
        start = v.get("byteOffset", 0)
        step = v.get("byteStride", dt.size)
        for j in range(a["count"]):
            off = start + a.get("byteOffset", 0) + step * j
            check(off + dt.size <= start + v["byteLength"], "invalid accessor")
            row = dt.unpack_from(buf, off)
            check(all(map(math.isfinite, row)), "nonfinite number")
            yield row

    check(bool(g.get("skins")), "missing V4 skin")
    joints = g["skins"][0]["joints"]
    nodes = g["nodes"]
    names = {nodes[j]["name"] for j in joints}
    expected = {"Head", "Spine", "Hips"} | {
        s + n
        for s in ("Left", "Right")
        for n in ("Arm", "ForeArm", "Hand", "UpLeg", "Leg", "Foot")
    }
    check(names == expected and len(joints) == 15, "incorrect V4 skeleton")
    check(any(o.get("skin") == 0 and "mesh" in o for o in nodes), "skin not connected")
    tris = 0
    for mesh in g["meshes"]:
        for p in mesh["primitives"]:
            att = p["attributes"]
            count = g["accessors"][att["POSITION"]]["count"]
            check(
                p.get("mode", 4) == 4
                and all(
                    g["accessors"][att[k]]["count"] == count
                    for k in ("WEIGHTS_0", "JOINTS_0")
                ),
                "bad skin attributes",
            )
            idx = g["accessors"][p["indices"]]["count"]
            check(
                idx % 3 == 0 and all(x[0] < count for x in values(p["indices"])),
                "invalid triangles",
            )
            tris += idx // 3
            for w, j in zip(values(att["WEIGHTS_0"]), values(att["JOINTS_0"])):
                check(
                    min(w) >= 0 and abs(sum(w) - 1) < 0.001 and max(j) < len(joints),
                    "invalid bone weights",
                )
    clips = {a["name"]: a for a in g["animations"]}
    for name in ("Idle", "Walk"):
        a = clips[name]
        moving = set()
        for c in a["channels"]:
            target = c["target"]
            node = target["node"]
            s = a["samplers"][c["sampler"]]
            times = [r[0] for r in values(s["input"])]
            frames = list(values(s["output"]))
            check(
                node in joints
                and len(times) == len(frames)
                and all(y > x for x, y in zip(times, times[1:])),
                "invalid keyframes",
            )
            check(math.dist(frames[0], frames[-1]) < 0.002, "loop seam " + name)
            if any(math.dist(frames[0], f) > 0.001 for f in frames):
                moving.add(nodes[node]["name"])
        check(
            moving and (name != "Walk" or {"LeftUpLeg", "RightUpLeg"} <= moving),
            "missing motion " + name,
        )
    print(
        path,
        "OK",
        tris,
        "triangles",
        size,
        "bytes",
        sorted(clips),
        "WARN budget" if tris > 30000 or size > 2097152 else "",
    )


if len(sys.argv) < 2:
    sys.exit("Pass GLB files to validate")
failed = False
for arg in sys.argv[1:]:
    try:
        inspect(Path(arg))
    except Exception as e:
        failed = True
        print(arg, "FAIL", repr(e), file=sys.stderr)
sys.exit(int(failed))
