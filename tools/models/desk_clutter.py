"""Generate the eight untextured desk props in public/models."""

import sys
from math import cos, copysign, pi, sin, tau

sys.dont_write_bytecode = True

from desk_glb import (Material, Model, X, Y, Z, add, axes, between, mul,
                      place, ring_xz, round_rect, section, sub, unit)


CERAMIC = Material("ceramic", "eee7da", 0.22)
COFFEE = Material("coffee", "1a0c05", 0.04)
PAPER = Material("paper", "ffffff", 0.88)
YELLOW_PAPER = Material("paper", "f6e27a", 0.88)
PAGE = Material("page", "ece5d2", 0.9)
STEEL = Material("steel", "c9ccd0", 0.22, 1)
WOOD = Material("wood", "d8b083", 0.7)
GRAPHITE = Material("graphite", "2a2a2c", 0.38, 0.55)
RUBBER = Material("rubber", "e59a92", 0.95)
TERRACOTTA = Material("terracotta", "b4603a", 0.92)
SOIL = Material("soil", "3b2a1e", 1)
LEAF = Material("leaf", "6f9a86", 0.55)
PLASTIC = Material("plastic", "653334", 0.42)
GLASS = Material("glass", "ffffff", 0.04, alpha=0.18)


def mug():
    model = Model("mug")
    # A foot, flared wall and rolled lip lead into the inner wall down to the coffee.
    model.revolve(CERAMIC, [
        (0, 0.0305), (0.002, 0.0330), (0.006, 0.0330), (0.010, 0.0358),
        (0.029, 0.0381), (0.086, 0.0397), (0.093, 0.040), (0.095, 0.0386),
        (0.095, 0.0357), (0.093, 0.0345), (0.0664, 0.0334),
    ], 20)
    model.revolve(COFFEE, [(0.0671, 0.03348), (0.0666, 0.0317), (0.0666, 0)], 20)
    profile = [(.0362, .0757), (.0433, .0769), (.0510, .0752), (.0572, .0707),
               (.0596, .0645), (.0592, .0570), (.0569, .0495), (.0526, .0426),
               (.0470, .0372), (.0406, .0335), (.0355, .0320)]
    radii = [(0.0050 if i in (0, len(profile) - 1) else 0.00435,
              0.0062 if i in (0, len(profile) - 1) else 0.0051) for i in range(len(profile))]
    model.tube(CERAMIC, [(x, y, 0) for x, y in profile], radii, 8, Z)
    return model


def books():
    model = Model("books")
    stack = [(.234, .161, .036, 0, 0, 0, "78332d"),
             (.219, .152, .034, .009, -.003, .13, "2e4561"),
             (.208, .147, .030, -.008, .006, -.105, "475b3e")]
    base = 0
    for width, depth, height, x, z, yaw, color in stack:
        cover = Material("cover", color, 0.78)
        board = .0036
        transform = place(x, base, z, yaw)
        w, d = width / 2, depth / 2

        def outline(inset, corner):
            return round_rect(-w + inset, w - inset, -d + inset, d - inset, corner)

        edge = outline(0, .004)
        bevel = outline(.00065, .0034)
        block_edge = round_rect(-w + .0047, w - .0028, -d + .0026, d - .0026, .0024)
        model.loft(cover, [ring_xz(poly, y) for poly, y in [
            (bevel, 0), (edge, .0007), (edge, board - .0007),
            (bevel, board), (block_edge, board),
        ]], start=base > 0, transform=transform)
        model.loft(cover, [ring_xz(poly, y) for poly, y in [
            (block_edge, height - board), (bevel, height - board),
            (edge, height - board + .0007), (edge, height - .0007), (bevel, height),
        ]], end=True, transform=transform)

        # Omit the side against the binding and both concealed faces under the covers.
        n = len(block_edge)
        page_faces = [[i, j, j + n, i + n] for i in range(n) for j in [(i + 1) % n]
                      if max(block_edge[i][0], block_edge[j][0]) > -w + .0073]
        model.surface(PAGE, ring_xz(block_edge, board) + ring_xz(block_edge, height - board),
                      page_faces, transform)

        spine = [(-w + .0030, board), (-w + .0004, board + .003),
                 (-w - .0011, height * .34), (-w - .0011, height * .66),
                 (-w + .0004, height - board - .003), (-w + .0030, height - board)]
        spine_surface = [(u, v, side * (d - .0017)) for u, v in spine for side in (-1, 1)]
        model.surface(cover, spine_surface,
                      [[i, i + 1, i + 3, i + 2] for i in range(0, len(spine_surface) - 2, 2)],
                      transform)
        for side in (-1, 1):
            vertices = [(u, v, side * (d - .0017)) for u, v in spine]
            vertices.extend([(-w + .0072, height - board, side * (d - .0026)),
                             (-w + .0072, board, side * (d - .0026))])
            face = list(range(len(vertices)))
            # Fan from the straight, inset binding edge to the curved spine.
            face = face[-1:] + face[:-1]
            model.surface(cover, vertices, [face if side == -1 else face[::-1]], transform)
        base += height
    return model


def notebook():
    model = Model("notebook")
    rings = [-.084 + .028 * i for i in range(7)]
    # Slots along the inside edges leave room for the wire to pass through the sheets.
    stations = [(-.105, .0037)]
    for z in rings:
        stations.extend([(z - .0027, .0037), (z, .0078), (z + .0027, .0037)])
    stations.append((.105, .0037))
    for side in (-1, 1):
        vertices = []
        for z, inside in stations:
            curl = (abs(z) / .105) ** 5
            for x, y in [(inside, .0078), (.045, .009 + side * .00045),
                         (.150 - curl * .0011, .0055 + curl * .0018)]:
                vertices.append((side * x, y, z))
        # A row has three samples along X, and consecutive rows progress along Z.
        faces = [[i, i + 3, i + 4, i + 1]
                 for row in range(len(stations) - 1) for i in range(row * 3, row * 3 + 2)]
        if side < 0:
            faces = [face[::-1] for face in faces]
        last = len(vertices) - 3
        boundary = (list(range(3)) + list(range(5, last + 3, 3))
                    + [last + 1, last] + list(range(last - 3, 0, -3)))
        if side > 0:
            boundary.reverse()
        # Side faces run back from the top outline to the table plane.
        floor = len(vertices)
        vertices.extend((vertices[i][0], 0, vertices[i][2]) for i in boundary)
        faces.extend([a, floor + i, floor + (i + 1) % len(boundary), b]
                     for i, a in enumerate(boundary) for b in [boundary[(i + 1) % len(boundary)]])
        model.surface(PAPER, vertices, faces)
    for z in rings:
        path = section((0, .00595, z), X, Y, .0062, .00515, 8, pi / 2)
        model.tube(STEEL, path, [(.00055, .00055)] * len(path), 5, Z, closed=True)
    return model


def pencils():
    model = Model("pencils")
    for yaw, tilt, x, z, color in [(-.24, -.0051, -.0015, 0, "e7b52e"),
                                    (.38, .075, .0015, -.001, "3e704f")]:
        paint = Material("paint", color, .32)
        bands = [
            (-.090, .00305, RUBBER), (-.0893, .00355, RUBBER),
            (-.0800, .00355, RUBBER), (-.0798, .00388, STEEL),
            (-.0781, .00393, STEEL), (-.0776, .00373, STEEL),
            (-.0661, .00373, STEEL), (-.0654, .00392, STEEL),
            (-.0645, .00387, STEEL), (-.0640, .00375, STEEL),
            (-.0638, .00373, paint), (.068, .00373, paint),
            (.0828, .00106, WOOD), (.0894, .00030, GRAPHITE), (.090, 0, GRAPHITE),
        ]
        rings, materials = [], []
        for i, (u, radius, material) in enumerate(bands):
            hexagonal = material == paint
            ring = section((u, 0, 0), Y, Z, radius, radius, 12, pi / 6) if radius else [(u, 0, 0)]
            if hexagonal:
                for j in range(1, 12, 2):
                    _, v, w = between(ring[j - 1], ring[(j + 1) % 12], .5)
                    ring[j] = (u + (.0026 if u > 0 else 0), v, w)
            rings.append(ring)
            if i:
                materials.extend([material] * 12)
        horizontal = place(x, 0, z, yaw)

        def tilted(p):
            u, v, w = p
            return horizontal((cos(tilt) * u - sin(tilt) * v, sin(tilt) * u + cos(tilt) * v, w))

        lift = -min(tilted(p)[1] for ring in rings for p in ring)
        model.loft(materials + [RUBBER], rings, start=True,
                   transform=lambda p: add(tilted(p), (0, lift, 0)))
    return model


def succulent():
    model = Model("succulent")
    model.revolve(TERRACOTTA, [
        (0, .0295), (.0023, .0327), (.0057, .0334), (.008, .0349),
        (.049, .0410), (.051, .0434), (.054, .045), (.061, .045),
        (.063, .0434), (.063, .0406), (.0611, .0390), (.054, .0390),
    ], 16)
    model.revolve(SOIL, [(.0557, .0391), (.0571, .025), (.0577, 0)], 16)

    whorls = [
        (8, .13, .044, .074, .0125, .0051),
        (6, .61, .033, .087, .0102, .0050),
        (4, .35, .018, .100, .0086, .0046),
    ]
    for count, offset, reach, height, width, depth in whorls:
        for i in range(count):
            t = tau * i / count + offset + .06 * sin(i * 2.1)
            radial = (cos(t), 0, sin(t))
            along_edge = (-sin(t), 0, cos(t))
            spread = 1 + .055 * cos(i * 2.9 + offset)
            path = [(.002, .056), (reach * .26, .0615), (reach * .60, .060 + (height - .060) * .43),
                    (reach * .83, .061 + (height - .061) * .76), (reach * spread, height - .0013 * (i % 3))]
            centers = [add(mul(radial, r), (0, y, 0)) for r, y in path]
            rings = [[centers[0]]]
            for k, factor in enumerate((.62, 1, .78), 1):
                tangent = unit(sub(centers[k + 1], centers[k - 1]))
                u, v = axes(tangent, along_edge)
                rings.append(section(centers[k], u, v, width * factor, depth * factor, 6))
            rings.append([centers[-1]])
            model.loft(LEAF, rings)
    return model


def sticky_notes():
    model = Model("sticky_notes")
    # Small grooves along the exposed edges read as stacked sheets at close range.
    profile = [(0, .0377)]
    for i in range(7):
        y = .0007 + .00159 * i
        profile.extend([(y, .038), (y + .00123, .038), (y + .00139, .03778)])
    profile.append((.01182, .0379))
    edges = [[p for i, p in enumerate(round_rect(-r, r, -r, r, .0006)) if i % 3 != 1]
             for _, r in profile]
    model.loft(YELLOW_PAPER, [ring_xz(edge, y) for (y, _), edge in zip(profile, edges)])
    # Show the next sheet below the peeled edge.
    r = profile[-1][1]
    face = [(r, -.012), (-r, -.012), *[p for p in edges[-1] if p[1] > 0]]
    model.surface(YELLOW_PAPER, ring_xz(face, profile[-1][0]), [list(range(len(face)))])

    stations = [-.0379, -.026, -.012, .003, .018, .030, .0379]
    widths = [-.0379, -.024, 0, .022, .033, .0379]
    vertices = []
    for z in stations:
        lift = max(0, (z + .010) / .0479)
        for x in widths:
            corner = (x + .0379) / .0758
            # The front right corner rises more than the rest of the free edge.
            vertices.append((x - .00065 * lift ** 2, .01198 + lift ** 2 * (.0006 + .00242 * corner ** 3),
                             z - .0008 * lift ** 3 * corner))
    stride = len(widths)
    faces = [[i, i + stride, i + stride + 1, i + 1]
             for row in range(len(stations) - 1) for i in range(row * stride, row * stride + stride - 1)]
    model.surface(YELLOW_PAPER, vertices, faces)
    # The floating part of the peeled sheet is visible from below the curl.
    model.surface(YELLOW_PAPER, [(x, y - .00012, z) for x, y, z in vertices],
                  [face[::-1] for face in faces[3 * (stride - 1):]])
    return model


def scissors():
    model = Model("scissors")
    pivot_x = -.015
    for hand in (-1, 1):
        pose = place(pivot_x, 0, 0, hand * .168)
        low = .0021 if hand == -1 else .0052
        profile = [(-.029, -.0034, .0034), (-.012, -.0043, .0052),
                   (-.002, -.0075, .0075), (.012, -.0058, .0059),
                   (.059, -.0043, .0038), (.091, -.0029, .0018),
                   (.1015, -.0009, -.00015)]
        rings = []
        for x, back, edge in profile:
            bevel = min(.0017, (edge - back) * .36)
            thickness = .0031 if x < .015 else (.00225 if x < .09 else .00135)
            high = low + thickness
            cross_section = [(high, back + bevel * .34), (high, edge - bevel),
                             (low + thickness * .33, edge), (low + thickness * .15, edge),
                             (low, edge - bevel * .55), (low, back + bevel * .32),
                             (low + thickness * .21, back), (high - thickness * .19, back)]
            ring = [(x, y, z * hand) for y, z in cross_section]
            rings.append(ring if hand > 0 else ring[::-1])
        model.loft(STEEL, rings, end=True, transform=pose)

        grip_x, grip_z = -.046, .0108 * hand
        width = .0118 if hand < 0 else .0105
        path = [pose((grip_x + (.0195 if hand < 0 else .0185) * cos(a),
                      .0054, grip_z + width * sin(a)))
                for a in (tau * i / 14 for i in range(14))]
        model.tube(PLASTIC, path, [(.0054, .00445)] * len(path), 6, Y, closed=True)
        neck = [pose((x, y, z * hand)) for x, y, z in [
            (-.034, .0054, .0087), (-.025, .0055, .0055),
            (-.019, .0056, .0030), (-.014, .0056, .0018),
        ]]
        model.tube(PLASTIC, neck, [(.0052, .0050), (.0048, .0050), (.0040, .0045),
                                   (.0037, .0040)], 6, Y, end=True)
    model.revolve(STEEL, [(.0080, .0048), (.0088, .0049), (.0097, .0043),
                          (.0102, .0029), (.0102, 0)], 12, center=(pivot_x, 0, 0))
    return model


def glasses():
    model = Model("glasses")

    def face_height(z):
        return .0038 + .096 * (z + .019)

    for hand in (-1, 1):
        center = .033 * hand
        outline = []
        for i in range(16):
            a = tau * i / 16
            u, v = cos(a), sin(a)
            x = .0286 * copysign(abs(u) ** .83, u)
            z = -.0198 * copysign(abs(v) ** .84, v) - .050 * hand * x
            outline.append((x, z))
        frame = [(center + x, face_height(z), z) for x, z in outline]
        model.tube(STEEL, frame, [(.00108, .00116)] * len(frame), 5, Y, closed=True)
        lens = [(center + x * .98, face_height(z * .98), z * .98) for x, z in outline]
        model.loft(GLASS, [[(center, face_height(0) - .0005, 0)], lens,
                          [(center, face_height(0) + .00115, 0)]])

        # Hinges sit at the temples, whose folded ends cross behind the lenses.
        model.revolve(STEEL, [(0, .00165), (.0005, .0021), (.0034, .0021),
                              (.0040, .00155)], 8,
                      center=(hand * .0623, .0047, -.003), end=True)
        path = [(hand * x, y, z) for x, y, z in [
            (.0643, .0070, -.003), (.0636, .0085, .0046), (.0578, .0096, .0103),
            (.039, .0105, .0154), (.010, .0117, .0204), (-.015, .0124, .0214),
            (-.0346, .0111, .0187), (-.0436, .0093, .0130),
        ]]
        if hand > 0:
            path = [(x, y + .0019, z - .004) for x, y, z in path]
        model.tube(STEEL, path, [(.00114, .00125), (.00117, .00124), (.00115, .0011),
                                 (.00088, .00094), (.00083, .00089), (.00103, .00112),
                                 (.00115, .00119), (.00082, .00092)], 5, Y, end=True)
        support = [(hand * x, y, z) for x, y, z in [
            (.0090, .0053, .0038), (.0084, .0080, .0053), (.0114, .0095, .0093),
        ]]
        model.tube(STEEL, support, [(.00065, .00070), (.00064, .00070),
                                    (.00105, .00195)], 5, Y, end=True)

    bridge = [(-.0067, .0053, -.005), (-.0046, .0069, -.0086), (0, .0077, -.0102),
              (.0046, .0069, -.0086), (.0067, .0053, -.005)]
    model.tube(STEEL, bridge, [(.00092, .00104)] * len(bridge), 5, Y)
    model.ground()
    return model


BUILDERS = (mug, books, notebook, pencils, succulent, sticky_notes, scissors, glasses)


if __name__ == "__main__":
    for build in BUILDERS:
        path = build().write()
        print(f"{path.name}: {path.stat().st_size:,} B")
