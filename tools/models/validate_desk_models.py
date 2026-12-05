"""Check the published GLBs and the desk model budgets without npm packages."""

import json
import sys
from collections import Counter
from math import hypot, isclose, isfinite
from struct import calcsize, iter_unpack, unpack_from

sys.dont_write_bytecode = True

from desk_glb import OUTPUT, add, cross, dot, length, linear_rgb, mul, sub
from desk_lamp import BULB_CENTER, BULB_DEPTH, SHADE_AXIS, SHADE_TOP


# Radius limit in meters and exact material slots, including differently tinted slots.
CLUTTER = {
    "mug": (.065, "ceramic coffee"),
    "books": (.16, "cover cover cover page"),
    "notebook": (.19, "paper steel"),
    "pencils": (.10, "paint paint wood graphite rubber steel"),
    "succulent": (.06, "terracotta soil leaf"),
    "sticky_notes": (.055, "paper"),
    "scissors": (.095, "steel plastic"),
    "glasses": (.08, "steel glass"),
}
LAMP_MATERIALS = "brass paint shade_inner bulb"
EPSILON = 1e-7


def require(condition, problem):
    if not condition:
        raise ValueError(problem)


def unpack_glb(data):
    require(len(data) >= 28, "incomplete GLB")
    require(unpack_from("<4sII", data) == (b"glTF", 2, len(data)), "invalid GLB header")
    json_size, tag = unpack_from("<I4s", data, 12)
    require(tag == b"JSON" and json_size % 4 == 0 and 28 + json_size <= len(data),
            "invalid JSON chunk")
    bin_size, tag = unpack_from("<I4s", data, 20 + json_size)
    require(tag == b"BIN\0" and bin_size % 4 == 0 and 28 + json_size + bin_size == len(data),
            "invalid BIN chunk")
    doc = json.loads(data[20:20 + json_size])
    require(doc["asset"]["version"] == "2.0", "invalid glTF asset version")
    require(doc["buffers"] == [{"byteLength": bin_size}], "invalid internal buffer declaration")
    require(not any(key in doc for key in ("images", "textures", "samplers", "animations", "cameras",
                                          "skins", "extensions", "extensionsUsed", "extensionsRequired")),
            "unexpected images, animation, cameras, skins or extensions")
    return doc, data[28 + json_size:]


def read_accessors(doc, binary):
    views = []
    for view in doc["bufferViews"]:
        offset, size = view["byteOffset"], view["byteLength"]
        require(view["buffer"] == 0 and "byteStride" not in view and offset >= 0
                and offset % 4 == 0 and size > 0 and offset + size <= len(binary), "invalid buffer view")
        views.append((offset, offset + size))
    for left, right in zip(sorted(views), sorted(views)[1:]):
        require(left[1] <= right[0], "overlapping buffer views")

    result = []
    for acc in doc["accessors"]:
        formats = {("VEC3", 5126): ("<3f", 34962), ("SCALAR", 5123): ("<H", 34963)}
        fmt, target = formats[acc["type"], acc["componentType"]]
        i = acc["bufferView"]
        require(0 <= i < len(views) and doc["bufferViews"][i]["target"] == target,
                "invalid accessor buffer view")
        start, stop = views[i]
        offset = acc.get("byteOffset", 0)
        size = acc["count"] * calcsize(fmt)
        require(acc["count"] > 0 and offset >= 0 and offset % (4 if target == 34962 else 2) == 0
                and start + offset + size <= stop and "sparse" not in acc and not acc.get("normalized"),
                "invalid accessor range")
        values = list(iter_unpack(fmt, binary[start + offset:start + offset + size]))
        require(all(isfinite(value) for row in values for value in row), "non-finite accessor values")
        for key, bounds in (("min", min), ("max", max)):
            if key in acc:
                require(acc[key] == [bounds(col) for col in zip(*values)], f"inaccurate accessor {key}")
        result.append(values)
    return result


def validate_meshes(doc, accessors, offsets):
    names = [material["name"] for material in doc["materials"]]
    positions_by_material = {}
    triangles = 0
    used_materials = set()
    for mesh_id, mesh in enumerate(doc["meshes"]):
        primitive, = mesh["primitives"]
        material = primitive["material"]
        require(primitive.get("mode", 4) == 4 and 0 <= material < len(names),
                "mesh must use triangles and one material slot")
        used_materials.add(material)
        require(set(primitive["attributes"]) == {"POSITION", "NORMAL"}, "unexpected geometry attributes")
        p, n, i = (primitive["attributes"]["POSITION"], primitive["attributes"]["NORMAL"],
                   primitive["indices"])
        require(all(0 <= j < len(accessors) for j in (p, n, i)), "invalid primitive accessor")
        require({"min", "max"} <= doc["accessors"][p].keys(), "POSITION bounds are required")
        positions, normals = accessors[p], accessors[n]
        require(len(positions) == len(normals) and all(len(v) == 3 for v in positions + normals),
                "incompatible POSITION and NORMAL accessors")
        require(all(isclose(length(v), 1, abs_tol=EPSILON) for v in normals), "non-unit normal")
        indices = [index for index, in accessors[i]]
        require(len(indices) % 3 == 0 and set(indices) == set(range(len(positions))),
                "invalid indices or unused vertices")
        for a, b, c in zip(indices[::3], indices[1::3], indices[2::3]):
            face = cross(sub(positions[b], positions[a]), sub(positions[c], positions[a]))
            require(length(face) > 1e-14, "degenerate triangle")
            require(dot(face, add(normals[a], add(normals[b], normals[c]))) > 0,
                    "triangle winding disagrees with vertex normals")
        if mesh_id in offsets:
            positions = [add(p, offsets[mesh_id]) for p in positions]
        positions_by_material.setdefault(names[material], []).extend(positions)
        triangles += len(indices) // 3
    require(used_materials == set(range(len(names))), "materials must all be used")
    return positions_by_material, triangles


def validate_lamp(positions, materials):
    pbr = {m["name"]: m["pbrMetallicRoughness"] for m in materials}
    require(pbr["brass"]["metallicFactor"] == 1 and .25 <= pbr["brass"]["roughnessFactor"] <= .4,
            "invalid brass factors")
    require((pbr["paint"]["metallicFactor"], pbr["paint"]["roughnessFactor"]) == (.3, .35)
            and (pbr["shade_inner"]["metallicFactor"], pbr["shade_inner"]["roughnessFactor"]) == (0, .6),
            "invalid shade factors")
    bulb = next(m for m in materials if m["name"] == "bulb")
    require(bulb["emissiveFactor"] == linear_rgb("ffc68a") and "extensions" not in bulb,
            "invalid bulb emission")

    center_ring = [p for p in positions["bulb"] if abs(dot(sub(p, BULB_CENTER), SHADE_AXIS)) < EPSILON]
    require(center_ring, "bulb geometry lacks its middle section")
    for samples, coordinate in zip(zip(*center_ring), BULB_CENTER):
        require(abs((min(samples) + max(samples)) / 2 - coordinate) < EPSILON,
                "marker is displaced from the bulb geometry")

    inner_profile = {}
    for p in positions["shade_inner"]:
        relative = sub(p, SHADE_TOP)
        depth = dot(relative, SHADE_AXIS)
        inner_profile.setdefault(round(depth, 6), []).append(length(sub(relative, mul(SHADE_AXIS, depth))))
    depth = dot(sub(BULB_CENTER, SHADE_TOP), SHADE_AXIS)
    for p in positions["bulb"]:
        relative = sub(p, SHADE_TOP)
        axial = dot(relative, SHADE_AXIS)
        before = max((t for t in inner_profile if t <= axial), default=None)
        after = min((t for t in inner_profile if t >= axial), default=None)
        require(before is not None and after is not None, "bulb extends beyond the shade")
        fraction = (axial - before) / (after - before) if before != after else 0
        # The lining is polygonal, so test against the inscribed radius of the 20-sided section.
        radius = .987 * ((1 - fraction) * min(inner_profile[before]) + fraction * min(inner_profile[after]))
        require(length(sub(relative, mul(SHADE_AXIS, axial))) < radius, "bulb intersects the lining")
    require(min(inner_profile) < depth < max(inner_profile), "marker lies outside the shade depth")
    rim = [p for p in positions["shade_inner"] if
           abs(dot(sub(p, SHADE_TOP), SHADE_AXIS) - max(inner_profile)) < EPSILON]
    require(max(p[1] for p in rim) < min(p[1] for p in positions["bulb"]), "rim does not cover the bulb")


def lamp_offsets(doc):
    nodes = doc["nodes"]
    mesh_count = len(doc["meshes"])
    require(len(nodes) == mesh_count + 2, "expected a shade pivot and a bulb marker")
    bulb, pivot = nodes[mesh_count:]
    require(bulb == {"name": "bulb", "translation": list(mul(SHADE_AXIS, BULB_DEPTH))}, "invalid bulb marker")
    require(pivot["name"] == "shadePivot" and pivot["translation"] == list(SHADE_TOP), "invalid shade pivot")
    children = pivot["children"]
    roots = doc["scenes"][0]["nodes"]
    require(mesh_count in children and mesh_count + 1 in roots, "bulb and pivot must be in the scene hierarchy")
    require(sorted(roots + children) == list(range(len(nodes))), "unexpected shade children")
    meshes = [nodes[i]["mesh"] for i in children if i != mesh_count]
    materials = [doc["meshes"][i]["primitives"][0]["material"] for i in meshes]
    require(Counter(doc["materials"][i]["name"] for i in materials) == Counter(LAMP_MATERIALS.split()),
            "shade, liner, socket and bulb must rotate together")
    return {mesh: SHADE_TOP for mesh in meshes}


def validate_file(name, max_radius, expected_materials):
    path = OUTPUT / f"desk_{name}.glb"
    data = path.read_bytes()
    doc, binary = unpack_glb(data)
    names = [material["name"] for material in doc["materials"]]
    require(Counter(names) == Counter(expected_materials.split()), "unexpected material slots")
    for material in doc["materials"]:
        require(not any("texture" in field.lower() for field in material)
                and not any("texture" in field.lower() for field in material["pbrMetallicRoughness"]),
                "material uses a texture")
    if name in {"notebook", "sticky_notes", "succulent"}:
        material_name, color = {"notebook": ("paper", "ffffff"), "sticky_notes": ("paper", "f6e27a"),
                                "succulent": ("leaf", "6f9a86")}[name]
        material = next(m for m in doc["materials"] if m["name"] == material_name)
        require(material["pbrMetallicRoughness"]["baseColorFactor"] == [*linear_rgb(color), 1],
                "wrong paper or leaf tint")
    if name in {"books", "pencils"}:
        tinted = "cover" if name == "books" else "paint"
        colors = {tuple(m["pbrMetallicRoughness"]["baseColorFactor"])
                  for m in doc["materials"] if m["name"] == tinted}
        require(len(colors) == names.count(tinted), "missing distinct cover or pencil colors")

    nodes, meshes = doc["nodes"], doc["meshes"]
    require(doc["scene"] == 0 and len(doc["scenes"]) == 1, "invalid default scene")
    if name != "lamp":
        require(doc["scenes"] == [{"nodes": list(range(len(nodes)))}], "unexpected clutter scene hierarchy")
    for i, node in enumerate(nodes[:len(meshes)]):
        require(set(node) == {"mesh", "name"} and node["mesh"] == i and node["name"] != "bulb",
                "geometry must be baked into the mesh, with distinct bulb and mesh names")
    offsets = lamp_offsets(doc) if name == "lamp" else {}
    by_material, triangles = validate_meshes(doc, read_accessors(doc, binary), offsets)
    positions = [p for part in by_material.values() for p in part]
    low, high = [tuple(bound(c) for c in zip(*positions)) for bound in (min, max)]
    radius = max(hypot(x, z) for x, _, z in positions)
    require(0 <= low[1] <= EPSILON and high[1] > 0, "model does not sit on Y=0")
    require(all(lo < 0 < hi for lo, hi in ((low[0], high[0]), (low[2], high[2]))),
            "origin lies outside the footprint")
    if name in {"mug", "books", "notebook", "succulent", "sticky_notes", "lamp"}:
        contact = [p for p in positions if p[1] <= EPSILON]
        for axis in (0, 2):
            coordinates = [p[axis] for p in contact]
            require(abs(min(coordinates) + max(coordinates)) < EPSILON, "off-center base")
    if name == "lamp":
        require(triangles <= 4_000 and len(data) <= 300_000, "lamp budget exceeded")
        require(isclose(high[1], .45, abs_tol=.01) and isclose(high[0] - low[0], .17, abs_tol=.001),
                "wrong lamp height or base diameter")
        validate_lamp(by_material, doc["materials"])
    else:
        require(len(nodes) == len(meshes), "unexpected empty model nodes")
        require(radius <= max_radius + EPSILON, "footprint radius exceeded")
        require(300 <= triangles <= 1_200 and len(data) <= 40_000, "clutter budget exceeded")
    return triangles, len(data), radius, list(dict.fromkeys(names)), sub(high, low)


def main():
    models = {**CLUTTER, "lamp": (None, LAMP_MATERIALS)}
    files = json.loads((OUTPUT / "models.json").read_text(encoding="utf-8"))["files"]
    total_triangles = total_size = 0
    for name, (radius, materials) in models.items():
        try:
            require(files.count(f"desk_{name}.glb") == 1, "missing or duplicated manifest entry")
            triangles, size, actual_radius, names, dimensions = validate_file(name, radius, materials)
        except (KeyError, TypeError, IndexError, ValueError) as error:
            raise SystemExit(f"desk_{name}.glb: {error}") from error
        total_triangles += triangles
        total_size += size
        dims = " x ".join(f"{m * 1_000:.1f}" for m in dimensions)
        print(f"desk_{name}.glb: {triangles:,} triangles, {size:,} B, radius {actual_radius * 1_000:.2f} mm, "
              f"{dims} mm (X x Y x Z), {', '.join(names)}")
        if name == list(CLUTTER)[-1]:
            require(total_triangles <= 6_000 and total_size <= 250_000, "total clutter budget exceeded")
            print(f"Clutter subtotal: {total_triangles:,} triangles, {total_size:,} B")
    print(f"Total: {total_triangles:,} triangles, {total_size:,} B")


if __name__ == "__main__":
    main()
