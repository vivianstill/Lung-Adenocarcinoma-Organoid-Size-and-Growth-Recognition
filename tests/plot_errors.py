"""Plot the signed errors in a comparison CSV. Standard library only."""
import csv
import statistics
import sys
from pathlib import Path

methods = [("imagej_um", "ImageJ · Otsu", "#3267a4"),
           ("outer_um", "Weixu · Outer edge", "#007868"),
           ("stardist_um", "Weixu · StarDist", "#a44526")]


def render(rows):
    svg = ['<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="380" viewBox="0 0 1080 380" role="img">',
           '<title>Diameter errors on 10 synthetic circles over seven frames</title>',
           '<rect width="1080" height="380" fill="#f7f9fb" rx="12"/>',
           '<g font-family="Segoe UI, Arial, sans-serif" fill="#132e40">']

    def label(x, y, text, size=15, weight=400, align="start", color="#132e40"):
        svg.append(f'<text x="{x}" y="{y}" text-anchor="{align}" font-size="{size}" '
                   f'font-weight="{weight}" fill="{color}">{text}</text>')

    label(30, 36, "Measured − nominal diameter (µm)", 23, 650)
    label(1050, 35, "Synthetic circles  /  10 objects × 7 frames", 16, 400, "end", "#43566c")
    y = lambda v: 158 - 14.5*v
    for index, (field, name, color) in enumerate(methods):
        left = 62 + 339 * index
        x = lambda v: left + (v - 40) * 3.86
        errors = [(float(r["nominal_um"]), float(r[field])-float(r["nominal_um"])) for r in rows]
        mae = statistics.mean(abs(error) for _, error in errors)
        label(left, 80, name, 19, 650, color=color)
        label(left, 104, f"Mean absolute error   {mae:.3f} µm", 15, color="#43566c")
        for tick in (2, 0, -2, -4, -6, -8, -10):
            c = "#8093a5" if tick == 0 else "#dbe3ea"
            svg.append(f'<path d="M{left},{y(tick)}h309" stroke="{c}"/>')
            if index == 0:
                label(left - 10, y(tick)+5, str(tick), 14, align="end", color="#526679")
        for tick in (40, 60, 80, 100, 120):
            label(x(tick), 326, str(tick), 14, align="middle", color="#526679")
        for nominal, error in errors:
            if not (40 <= nominal <= 120 and -10 <= error <= 2):
                raise ValueError("Extend plotting range for these data")
            svg.append(f'<circle cx="{x(nominal):.3f}" cy="{y(error):.3f}" r="3.6" '
                       f'fill="{color}" fill-opacity="0.7"/>')
    label(540, 360, "Nominal diameter (µm)", 17, 500, "middle")
    return "\n".join(svg + ["</g>", "</svg>", ""])


if __name__ == "__main__":
    with Path(sys.argv[1]).open(encoding="utf-8-sig") as data:
        svg = render(list(csv.DictReader(data)))
    Path(sys.argv[2]).write_bytes(svg.encode("utf-8"))
