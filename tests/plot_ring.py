"""Visualize one synthetic ring using measured areas and exported contours."""
import json
import math
import sys
import zipfile
from pathlib import Path

from compare_shapes import imagej
from check_exports import close

# First frame of the largest circle in the uniform annular fixture.
root = Path(sys.argv[1])
area_only = imagej(root / "imagej.csv")[0][1, 4]
with_lumen = imagej(root / "filled.csv")[0][1, 4]
for name in ("outer", "star"):
    with zipfile.ZipFile(root / (name + ".zip")) as data:
        objects = json.loads(data.read("contours.json"))
    obj = next(o["measurement"] for o in objects if o["track"] == "T06" and o["day"] == 1)
    if name == "outer":
        fit = obj["circle"]
        assert math.hypot(fit["x"]-245.5, fit["y"]-240.5) < 2
    else:
        mask = obj

svg = ['<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="374" viewBox="0 0 1120 374">',
       '<title>Four measurements of a synthetic annulus</title>',
       '<rect width="1120" height="374" rx="16" fill="#f5f8fa"/>',
       '<g font-family="Segoe UI,Arial,sans-serif">']


def label(x, y, value, size, color="#153348", weight=400, anchor="middle"):
    svg.append(f'<text x="{x}" y="{y}" font-size="{size}" fill="{color}" font-weight="{weight}" '
               f'text-anchor="{anchor}">{value}</text>')


label(26, 40, "Which boundary defines the diameter?", 24, weight=650, anchor="start")
label(1092, 39, "Outer diameter 100 µm    ·    Lumen 55 µm", 18, "#42596b", anchor="end")
colors = ["#3267a4", "#3267a4", "#007868", "#a44526"]
for i, (method, metric, diameter) in enumerate([
        ("ImageJ · Wall only", "Lumen excluded", area_only),
        ("ImageJ · Whole area", "Include Holes enabled", with_lumen),
        ("Outer-edge fit", "Fitted circle diameter", 4*fit["r"]),
        ("StarDist", "Mask equivalent diameter", 4*math.sqrt(mask["pixels"]/math.pi))]):
    x = 146 + i*276
    color = colors[i]
    svg.append(f'<rect x="{x-129}" y="64" width="258" height="290" rx="12" fill="white"/>')
    label(x, 98, method, 19, weight=600)
    svg.append(f'<g transform="translate({x} 194) scale(2.84)">')
    svg.append('<circle r="25" fill="#e2e8ec"/><circle r="13.75" fill="white"/>')
    if i < 2:
        # Reconstruct the generator's footprint and verify it against ImageJ area.
        runs, count = [], 0
        for y in range(-25, 26):
            for col in range(-25, 26):
                if (0 if i else 13.75**2) <= col**2+y**2 < 25**2:
                    runs.append(f"M{col-.5} {y-.5}h1v1h-1z")
                    count += 1
        close(4*math.sqrt(count/math.pi), diameter)
        svg.append(f'<path fill="{color}" fill-opacity=".8" d="{"".join(runs)}"/>')
    elif i == 2:
        svg.append(f'<circle cx="{fit["x"]-245.5}" cy="{fit["y"]-240.5}" r="{fit["r"]}" '
                   f'fill="none" stroke="{color}" stroke-width="1.25"/>')
    else:
        points = " ".join(f"{x0-245.5:.4f},{y0-240.5:.4f}" for x0, y0 in mask["poly"])
        svg.append(f'<polygon points="{points}" stroke="{color}" stroke-width=".85" '
                   f'fill="{color}" fill-opacity=".25"/>')
    svg.append('<circle r="25" fill="none" stroke="#344650" stroke-width=".45" stroke-dasharray="1.3 1.3"/></g>')
    label(x, 306, f"{diameter:.2f} µm", 28, color, 650)
    label(x, 334, metric, 16, "#42596b")
Path(sys.argv[2]).write_bytes(("\n".join(svg + ["</g>", "</svg>", ""])).encode("utf-8"))
