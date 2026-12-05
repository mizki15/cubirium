"""Small indexed glTF writer and geometry helpers for the desk props."""

from collections import defaultdict
import json
from math import atan2, cos, pi, sin, sqrt, tau
from pathlib import Path
from struct import calcsize, iter_unpack, pack
from typing import NamedTuple


OUTPUT = Path(__file__).resolve().parents[2] / "public" / "models"
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)


def add(a, b):
    return tuple(x + y for x, y in zip(a, b))


def sub(a, b):
    return tuple(x - y for x, y in zip(a, b))


def mul(v, factor):
    return tuple(x * factor for x in v)


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def cross(a, b):
    x, y, z = a
    u, v, w = b
    return y * w - z * v, z * u - x * w, x * v - y * u


def length(v):
    return sqrt(dot(v, v))


def unit(v):
    return mul(v, 1 / length(v))


def between(a, b, t):
    return add(a, mul(sub(b, a), t))


def place(x=0, y=0, z=0, yaw=0):
    c, s = cos(yaw), sin(yaw)

    def transform(p):
        u, v, w = p
        return x + c * u + s * w, y + v, z - s * u + c * w

    return transform


def axes(axis, reference):
    u = unit(sub(reference, mul(axis, dot(axis, reference))))
    return u, cross(axis, u)


def section(center, u, v, size_u, size_v, sides, phase=0):
    return [
        add(center, add(mul(u, size_u * cos(a)), mul(v, size_v * sin(a))))
        for a in (phase + tau * i / sides for i in range(sides))
    ]


def round_rect(x_min, x_max, z_min, z_max, radius):
    """Counterclockwise about +Y, with two small segments on each corner."""
    corners = [(x_max - radius, z_min + radius), (x_min + radius, z_min + radius),
               (x_min + radius, z_max - radius), (x_max - radius, z_max - radius)]
    return [(x + radius * cos(a), z - radius * sin(a))
            for i, (x, z) in enumerate(corners)
            for a in (i * pi / 2 + j * pi / 4 for j in range(3))]


def ring_xz(outline, y):
    return [(x, y, z) for x, z in outline]


def linear_rgb(hex_color):
    def linear(value):
        return value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4

    return [round(linear(int(hex_color[i:i + 2], 16) / 255), 8) for i in (0, 2, 4)]


class Material(NamedTuple):
    name: str
    color: str
    roughness: float
    metalness: float = 0
    alpha: float = 1
    emissive: str | None = None

    def gltf(self):
        result = {"name": self.name, "pbrMetallicRoughness": {
            "baseColorFactor": [*linear_rgb(self.color), self.alpha],
            "roughnessFactor": self.roughness,
            "metallicFactor": self.metalness,
        }}
        if self.alpha < 1:
            result["alphaMode"] = "BLEND"
        if self.emissive is not None:
            result["emissiveFactor"] = linear_rgb(self.emissive)
        return result


def smooth_vertices(vertices, faces):
    """Share normals around connected corners when the dihedral is below 60°."""
    normals = []
    adjacent = {}
    parent = {}

    def root(key):
        while parent[key] != key:
            parent[key] = parent[parent[key]]
            key = parent[key]
        return key

    for face_id, face in enumerate(faces):
        p = vertices[face[0]]
        n = (0, 0, 0)
        for a, b in zip(face[1:], face[2:]):
            n = add(n, cross(sub(vertices[a], p), sub(vertices[b], p)))
        normals.append(unit(n))
        for vertex in face:
            parent[face_id, vertex] = (face_id, vertex)
        for a, b in zip(face, face[1:] + face[:1]):
            edge = (min(a, b), max(a, b))
            if edge in adjacent:
                other = adjacent[edge]
                if dot(normals[face_id], normals[other]) > 0.5 + 1e-9:
                    for vertex in edge:
                        parent[root((face_id, vertex))] = root((other, vertex))
            else:
                adjacent[edge] = face_id

    weighted = defaultdict(lambda: (0, 0, 0))
    for face_id, face in enumerate(faces):
        for i, vertex in enumerate(face):
            p = vertices[vertex]
            a = sub(vertices[face[i - 1]], p)
            b = sub(vertices[face[(i + 1) % len(face)]], p)
            angle = atan2(length(cross(a, b)), dot(a, b))
            key = root((face_id, vertex))
            weighted[key] = add(weighted[key], mul(normals[face_id], angle))
    return {corner: (key[1], unit(weighted[key]))
            for corner in parent for key in (root(corner),)}


class Model:
    def __init__(self, name):
        self.name = name
        self.parts = {}
        self.markers = []
        self.children = []

    def surface(self, material, vertices, faces, transform=None):
        """Add oriented convex faces. A material sequence assigns one per face."""
        vertices = [tuple(p) for p in vertices]
        if transform is not None:
            vertices = [transform(p) for p in vertices]
        if isinstance(material, Material):
            material = [material] * len(faces)
        normals = smooth_vertices(vertices, faces)
        shared = {}
        for face_id, (face, mat) in enumerate(zip(faces, material, strict=True)):
            positions, directions, indices = self.parts.setdefault(mat, ([], [], []))
            face_indices = []
            for vertex in face:
                source, normal = normals[face_id, vertex]
                key = (mat, source, normal)
                if key not in shared:
                    shared[key] = len(positions)
                    positions.append(vertices[source])
                    directions.append(normal)
                face_indices.append(shared[key])
            for a, b in zip(face_indices[1:], face_indices[2:]):
                indices.extend((face_indices[0], a, b))

    def loft(self, material, rings, *, start=False, end=False, closed=False, transform=None):
        """Join ordered rings. A one-vertex ring makes a pointed end or a fan."""
        count = max(map(len, rings))
        vertices, loops, faces = [], [], []
        for ring in rings:
            loops.append(list(range(len(vertices), len(vertices) + len(ring))))
            vertices.extend(ring)
        following = loops[1:] + (loops[:1] if closed else [])
        for a, b in zip(loops, following):
            for i in range(count):
                j = (i + 1) % count
                if len(a) == 1:
                    faces.append([a[0], b[j], b[i]])
                elif len(b) == 1:
                    faces.append([a[i], a[j], b[0]])
                else:
                    faces.append([a[i], a[j], b[j], b[i]])
        if start:
            faces.append(loops[0][::-1])
        if end:
            faces.append(loops[-1])
        self.surface(material, vertices, faces, transform)

    def revolve(self, material, profile, sides, *, center=(0, 0, 0), axis=Y,
                reference=X, phase=0, **options):
        axis = unit(axis)
        u, v = axes(axis, reference)
        rings = []
        for offset, radius in profile:
            p = add(center, mul(axis, offset))
            rings.append(section(p, u, v, radius, radius, sides, phase) if radius else [p])
        self.loft(material, rings, **options)

    def tube(self, material, path, radii, sides, reference, *, closed=False,
             start=False, end=False):
        rings = []
        for i, (p, (radius_u, radius_v)) in enumerate(zip(path, radii, strict=True)):
            before = path[i - 1] if closed else path[max(0, i - 1)]
            after = path[(i + 1) % len(path)] if closed else path[min(i + 1, len(path) - 1)]
            u, v = axes(unit(sub(after, before)), reference)
            rings.append(section(p, u, v, radius_u, radius_v, sides))
        self.loft(material, rings, start=start, end=end, closed=closed)

    def ground(self):
        lowest = min(p[1] for positions, _, _ in self.parts.values() for p in positions)
        for positions, _, _ in self.parts.values():
            positions[:] = [(x, y - lowest, z) for x, y, z in positions]

    def glb(self):
        doc = {"asset": {"version": "2.0", "generator": "Hakoniwa desk models"},
               "scene": 0, "scenes": [{"nodes": []}], "nodes": [], "meshes": [],
               "materials": [], "accessors": [], "bufferViews": [], "buffers": []}
        binary = bytearray()

        def accessor(data, kind, fmt, component, target, bounds=False):
            offset = len(binary)
            binary.extend(data)
            binary.extend(b"\0" * (-len(binary) % 4))
            view = len(doc["bufferViews"])
            doc["bufferViews"].append({"buffer": 0, "byteOffset": offset,
                                       "byteLength": len(data), "target": target})
            info = {"bufferView": view, "componentType": component, "type": kind,
                    "count": len(data) // calcsize(fmt)}
            if bounds:
                columns = list(zip(*iter_unpack(fmt, data)))
                info.update(min=[min(c) for c in columns], max=[max(c) for c in columns])
            doc["accessors"].append(info)
            return len(doc["accessors"]) - 1

        material_ids = {}

        def node(data):
            doc["nodes"].append(data)
            return len(doc["nodes"]) - 1

        def write_parts(model):
            nodes = []
            for mat, (positions, normals, indices) in model.parts.items():
                if mat not in material_ids:
                    material_ids[mat] = len(doc["materials"])
                    doc["materials"].append(mat.gltf())
                p = accessor(b"".join(pack("<3f", *v) for v in positions), "VEC3", "<3f", 5126, 34962, True)
                n = accessor(b"".join(pack("<3f", *v) for v in normals), "VEC3", "<3f", 5126, 34962)
                i = accessor(pack(f"<{len(indices)}H", *indices), "SCALAR", "<H", 5123, 34963)
                index = len(doc["meshes"])
                doc["meshes"].append({"primitives": [{"attributes": {"POSITION": p, "NORMAL": n},
                                                       "indices": i, "material": material_ids[mat]}]})
                nodes.append(node({"name": f"{model.name}_{mat.name}_{index}", "mesh": index}))
            nodes.extend(node({"name": name, "translation": list(p)}) for name, p in model.markers)
            for child, translation in model.children:
                nodes.append(node({"name": child.name, "translation": list(translation),
                                   "children": write_parts(child)}))
            return nodes

        doc["scenes"][0]["nodes"] = write_parts(self)
        doc["buffers"].append({"byteLength": len(binary)})
        encoded = json.dumps(doc, separators=(",", ":"), allow_nan=False).encode("utf-8")
        encoded += b" " * (-len(encoded) % 4)
        return (pack("<4sII", b"glTF", 2, 28 + len(encoded) + len(binary))
                + pack("<I4s", len(encoded), b"JSON") + encoded
                + pack("<I4s", len(binary), b"BIN\0") + binary)

    def write(self):
        path = OUTPUT / f"desk_{self.name}.glb"
        path.write_bytes(self.glb())
        return path
