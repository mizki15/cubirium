import sys
from pathlib import Path
from xml.etree import ElementTree


ICON_DIR = Path(__file__).resolve().parents[2] / "src" / "kai" / "ui" / "icons"
EXPECTED_NAMES = set("""
view build fullscreen camera ai close site check warn wait pause play paw move
trash house lamp rabbit clock sprout gear book back next hill water level raise
dig broadleaf conifer flower axe path-dirt path-gravel path-cobble path-plank
path-brick rect ellipse brush eraser export import key-copy mouse-left
mouse-right mouse-middle mouse-wheel mouse
""".split())
MAX_BYTES = 1500
SVG_NS = "{http://www.w3.org/2000/svg}"
ROOT_ATTRIBUTES = {
    "viewBox": "0 0 24 24",
    "fill": "none",
    "stroke": "currentColor",
    "stroke-width": "1.5",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
}


def main():
    expected = {f"{name}.svg" for name in EXPECTED_NAMES}
    entries = {path.name: path for path in ICON_DIR.iterdir()}
    errors = [f"Missing: {name}" for name in sorted(expected - entries.keys())]
    errors.extend(f"Unexpected: {name}" for name in sorted(entries.keys() - expected))

    sizes = []
    for name in sorted(entries.keys() & expected):
        try:
            data = entries[name].read_bytes()
            root = ElementTree.fromstring(data)
        except (OSError, ElementTree.ParseError) as error:
            errors.append(f"{name}: {error}")
            continue
        size = len(data)
        sizes.append(size)
        if size > MAX_BYTES:
            errors.append(f"{name}: {size} bytes exceeds the {MAX_BYTES}-byte limit")
        if root.tag != f"{SVG_NS}svg" or any(root.get(key) != value
                                            for key, value in ROOT_ATTRIBUTES.items()):
            errors.append(f"{name}: incorrect SVG namespace, viewBox, or stroke attributes")
        if "width" in root.attrib or "height" in root.attrib:
            errors.append(f"{name}: width and height must be omitted from <svg>")
    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1

    print(f"Checked {len(sizes)} SVGs. Largest: {max(sizes)} bytes (limit: {MAX_BYTES}).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
