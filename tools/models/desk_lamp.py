"""Generate the articulated desk lamp in public/models."""

import sys
from math import cos, radians, sin

sys.dont_write_bytecode = True

from desk_glb import Material, Model, X, Y, add, length, mul, sub, unit


BRASS = Material("brass", "c69853", .33, 1)
PAINT = Material("paint", "243e34", .35, .3)
LINING = Material("shade_inner", "eee3c8", .6)
BULB = Material("bulb", "fff3df", .19, emissive="ffc68a")

TILT = radians(20)
SHADE_AXIS = (0, -cos(TILT), sin(TILT))
BULB_CENTER = (0, .40, .26)
BULB_DEPTH = .048
SHADE_TOP = sub(BULB_CENTER, mul(SHADE_AXIS, BULB_DEPTH))
SHADE_PROFILE = [
    (0, .0145), (.004, .0178), (.013, .0224), (.031, .0354),
    (.064, .0577), (.083, .0678), (.093, .0719), (.096, .0726),
    (.098, .0715), (.098, .0699),
    (.095, .0694), (.083, .0660), (.064, .0558), (.031, .0335),
    (.013, .0205), (.005, .0160), (.004, .0141),
]


def lamp():
    model = Model("lamp")
    model.revolve(BRASS, [
        (0, .0805), (.0035, .085), (.014, .085),
        (.016, .083), (.023, .077), (.025, .0700), (.025, 0),
    ], 24)
    foot = (0, .054, -.017)
    elbow = (0, .281, .034)
    head = (0, .428, .208)
    model.revolve(BRASS, [
        (0, .024), (.003, .024), (.0055, .020), (.012, .015),
        (.018, .013), (.023, .013), (.025, .0105),
    ], 16, center=(0, .024, foot[2]), end=True)

    # Two tubes with thicker pressed ends, and transverse friction pivots.
    for start, stop in [(foot, elbow), (elbow, head)]:
        delta = sub(stop, start)
        span = length(delta)
        model.revolve(BRASS, [
            (.008, .0083), (.018, .0083), (.022, .0065),
            (span - .024, .0056), (span - .020, .0072), (span - .007, .0072),
        ], 16, center=start, axis=unit(delta))

    for center, radius, half in [(foot, .013, .011), (elbow, .014, .012), (head, .0105, .010)]:
        model.revolve(BRASS, [
            (-half, .0064), (-half, radius - .0015), (-half + .0015, radius),
            (half - .0015, radius), (half, radius - .0015), (half, .0064),
        ], 16, center=center, axis=X, reference=Y)
        for hand in (-1, 1):
            axis = mul(X, hand)
            model.revolve(BRASS, [
                (half - .0002, .0065), (half + .0010, .0065), (half + .0024, .0048),
            ], 12, center=center, axis=axis, reference=Y, end=True)

    connector = sub(SHADE_TOP, head)
    model.revolve(BRASS, [(.006, .0052), (.010, .0064), (length(connector), .0064)],
                  16, center=head, axis=unit(connector), end=True)

    # A small switch on the base faces the front of the desk.
    switch = (.041, .0247, .047)
    model.revolve(BRASS, [(0, .0077), (.0013, .0080), (.0027, .0066), (.0027, 0)],
                  12, center=switch)
    model.revolve(BRASS, [(0, .0030), (.0072, .0019), (.0085, .0014)], 12,
                  center=add(switch, (0, .002, 0)), axis=(0, .94, .342), end=True)

    # The shade and bulb rotate together about the fixed end of the connector.
    shade = Model("shadePivot")
    shade.revolve(BRASS, [(-.006, .0105), (-.0045, .0147),
                          (-.001, .0161), (.0035, .0161), (.005, .0143)],
                  20, axis=SHADE_AXIS, start=True)
    # The rim turns back into a separate, cream-colored reflector shell.
    sides = 20
    materials = [PAINT] * (sides * 9) + [LINING] * (sides * (len(SHADE_PROFILE) - 10))
    shade.revolve(materials, SHADE_PROFILE, sides, axis=SHADE_AXIS)
    shade.revolve(BRASS, [(.007, .0147), (.012, .0146), (.014, .0121),
                          (.026, .0121), (.028, .0103), (.028, 0)],
                  16, axis=SHADE_AXIS)
    bulb = mul(SHADE_AXIS, BULB_DEPTH)
    shade.revolve(BULB, [
        (-.022, .0093), (-.016, .0115), (-.011, .0167), (-.0055, .0203),
        (0, .0213), (.0065, .0202), (.0130, .0168), (.0185, .0107), (.0215, 0),
    ], 20, center=bulb, axis=SHADE_AXIS)
    shade.markers.append(("bulb", bulb))
    model.children.append((shade, SHADE_TOP))
    return model


if __name__ == "__main__":
    path = lamp().write()
    print(f"{path.name}: {path.stat().st_size:,} B")
