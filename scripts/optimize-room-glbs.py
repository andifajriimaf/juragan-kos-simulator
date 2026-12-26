#!/usr/bin/env python3
"""Losslessly batch static opaque room-prop primitives.
No topology simplification, texture changes, transforms, rig edits, or material edits.
"""
import argparse
from collections import Counter
import json
from pathlib import Path
import re
import struct

MODELS = ("bed.glb", "fan_room.glb", "chair_eames.glb", "basin.glb")
ATTRIBUTES = {"POSITION": 3, "NORMAL": 3, "TEXCOORD_0": 2}
GENERIC = re.compile(r"^(node|mesh)_\d+$")
INDEX_FORMAT = {5121: "B", 5123: "H", 5125: "I"}


def read(path):
    raw = path.read_bytes()
    magic, version, total = struct.unpack_from("<4sII", raw)
    assert (magic, version, total) == (b"glTF", 2, len(raw))
    length, kind = struct.unpack_from("<I4s", raw, 12)
    assert kind == b"JSON"
    data = json.loads(raw[20:20 + length])
    size, kind = struct.unpack_from("<I4s", raw, 20 + length)
    assert kind == b"BIN\0" and 28 + length + size == len(raw)
    return data, raw[28 + length:]


def view_bytes(j, binary, idx):
    v = j["bufferViews"][idx]
    assert v["buffer"] == 0 and not v.get("byteStride") and not v.get("extensions")
    start = v.get("byteOffset", 0)
    return binary[start:start + v["byteLength"]]


def accessor_bytes(j, binary, idx):
    a = j["accessors"][idx]
    assert not a.get("sparse") and not a.get("normalized") and not a.get("extensions")
    v = view_bytes(j, binary, a["bufferView"])
    n = a["count"] * (struct.calcsize("<" + INDEX_FORMAT[a["componentType"]]) if a["type"] == "SCALAR" else 4 * int(a["type"][-1]))
    start = a.get("byteOffset", 0)
    result = v[start:start + n]
    assert len(result) == n
    return result


def indices(j, binary, p):
    count = j["accessors"][p["attributes"]["POSITION"]]["count"]
    if "indices" not in p:
        return list(range(count))
    a = j["accessors"][p["indices"]]
    values = list(struct.unpack("<" + str(a["count"]) + INDEX_FORMAT[a["componentType"]], accessor_bytes(j, binary, p["indices"])))
    assert all(0 <= value < count for value in values)
    return values


def check_original(j):
    assert len(j["buffers"]) == len(j["scenes"]) == 1
    assert not (j.get("extensionsUsed") or j.get("animations") or j.get("skins"))
    assert sorted(j["scenes"][0]["nodes"]) == list(range(len(j["nodes"])))
    assert sorted(n["mesh"] for n in j["nodes"]) == list(range(len(j["meshes"])))
    for n in j["nodes"]:
        assert set(n) <= {"name", "mesh"}, n
        m = j["meshes"][n["mesh"]]
        assert set(m) <= {"name", "primitives"} and len(m["primitives"]) == 1
        p = m["primitives"][0]
        assert set(p) <= {"attributes", "indices", "material", "mode"} and p.get("mode", 4) == 4
        assert set(p["attributes"]) == set(ATTRIBUTES)
        for key, width in ATTRIBUTES.items():
            a = j["accessors"][p["attributes"][key]]
            assert a["componentType"] == 5126 and a["type"] == f"VEC{width}"


def protected(j, n, p):
    # Keep named meshes (especially Plane001 for premium bedding) and every
    # transparent primitive independent, maintaining its original scene position.
    return not GENERIC.fullmatch(n.get("name", "")) or j["materials"][p["material"]].get("alphaMode", "OPAQUE") != "OPAQUE"


def surface_signature(j, binary):
    """Compare exact per-triangle POSITION/NORMAL/UV bytes, winding, material and protected names."""
    result = Counter()
    for n in j["nodes"]:
        p = j["meshes"][n["mesh"]]["primitives"][0]
        attrs = {k: accessor_bytes(j, binary, p["attributes"][k]) for k in ATTRIBUTES}
        ids = indices(j, binary, p)
        name = n.get("name") if protected(j, n, p) else ""
        assert len(ids) % 3 == 0
        for i in range(0, len(ids), 3):
            tri = b"".join(attrs[k][idx * w * 4:(idx + 1) * w * 4] for idx in ids[i:i+3] for k, w in ATTRIBUTES.items())
            result[(p["material"], name, tri)] += 1
    return result


def optimize(j, binary):
    check_original(j)
    groups = {}
    # Dict order preserves the first slot of each opaque batch and all protected nodes.
    for n in j["nodes"]:
        p = j["meshes"][n["mesh"]]["primitives"][0]
        key = ("node", n["mesh"]) if protected(j, n, p) else ("material", p["material"])
        groups.setdefault(key, []).append((n, p))
    out = {k: v for k, v in j.items() if k not in ("nodes", "meshes", "bufferViews", "accessors", "buffers", "scenes", "images")}
    out.update(nodes=[], meshes=[], bufferViews=[], accessors=[], buffers=[{}])
    payload = bytearray()

    def add_view(data, target=None):
        payload.extend(b"\0" * (-len(payload) % 4))
        v = {"buffer": 0, "byteOffset": len(payload), "byteLength": len(data)}
        if target is not None:
            v["target"] = target
        idx = len(out["bufferViews"])
        out["bufferViews"].append(v)
        payload.extend(data)
        return idx

    def add_accessor(data, a, target):
        a = {k: v for k, v in a.items() if k not in ("bufferView", "byteOffset")}
        a["bufferView"] = add_view(data, target)
        idx = len(out["accessors"])
        out["accessors"].append(a)
        return idx

    if "images" in j:
        out["images"] = []
        for image in j["images"]:
            assert "bufferView" in image
            out["images"].append({**image, "bufferView": add_view(view_bytes(j, binary, image["bufferView"]))})

    for group in groups.values():
        first, first_p = group[0]
        attr_ids = {}
        idxs = []
        offset = 0
        for n, p in group:
            idxs.extend(i + offset for i in indices(j, binary, p))
            offset += j["accessors"][p["attributes"]["POSITION"]]["count"]
        for key in ATTRIBUTES:
            entries = [j["accessors"][p["attributes"][key]] for _, p in group]
            merged = b"".join(accessor_bytes(j, binary, p["attributes"][key]) for _, p in group)
            a = {**entries[0], "count": offset}
            for bound, fn in (("min", min), ("max", max)):
                if bound in a:
                    assert all(bound in entry for entry in entries)
                    a[bound] = [fn(entry[bound][i] for entry in entries) for i in range(ATTRIBUTES[key])]
            attr_ids[key] = add_accessor(merged, a, 34962)
        if len(group) == 1 and "indices" not in first_p:
            primitive = {"attributes": attr_ids, "material": first_p["material"]}
        else:
            component = 5123 if offset <= 65536 else 5125
            idx = add_accessor(struct.pack("<" + str(len(idxs)) + INDEX_FORMAT[component], *idxs), {"count": len(idxs), "componentType": component, "type": "SCALAR"}, 34963)
            primitive = {"attributes": attr_ids, "material": first_p["material"], "indices": idx}
        out["nodes"].append({**first, "mesh": len(out["meshes"])})
        out["meshes"].append({"name": j["meshes"][first["mesh"]]["name"], "primitives": [primitive]})
    out["scenes"] = [{**j["scenes"][0], "nodes": list(range(len(out["nodes"])))}]
    out["buffers"][0]["byteLength"] = len(payload)
    return out, bytes(payload)


def encode(j, binary):
    data = json.dumps(j, ensure_ascii=True, separators=(",", ":")).encode()
    data += b" " * (-len(data) % 4)
    binary += b"\0" * (-len(binary) % 4)
    return struct.pack("<4sII", b"glTF", 2, 28 + len(data) + len(binary)) + struct.pack("<I4s", len(data), b"JSON") + data + struct.pack("<I4s", len(binary), b"BIN\0") + binary


def run(root):
    for name in MODELS:
        path = root / name
        j, binary = read(path)
        before = path.stat().st_size
        new, payload = optimize(j, binary)
        assert surface_signature(j, binary) == surface_signature(new, payload)
        assert new["materials"] == j["materials"]
        for key in ("textures", "samplers"):
            assert new.get(key) == j.get(key)
        for a, b in zip(j.get("images", []), new.get("images", []), strict=True):
            assert {k:v for k,v in a.items() if k != "bufferView"} == {k:v for k,v in b.items() if k != "bufferView"}
            assert view_bytes(j, binary, a["bufferView"]) == view_bytes(new, payload, b["bufferView"])
        # Do not rewrite an already optimized asset.
        if len(new["meshes"]) >= len(j["meshes"]):
            print(f"{name}: no additional batches")
            continue
        raw = encode(new, payload)
        assert len(raw) < before
        path.write_bytes(raw)
        verify_j, verify_binary = read(path)
        assert surface_signature(j, binary) == surface_signature(verify_j, verify_binary)
        print(f"{name}: {len(j['meshes'])} -> {len(new['meshes'])} primitives; {before} -> {len(raw)} bytes; {sum(surface_signature(j, binary).values())} exact triangles")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path, help="Path to public/models/props")
    run(parser.parse_args().root)
