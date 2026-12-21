"""Compare the two annular fixtures with three ImageJ workflows."""
import csv
import math
import statistics
import sys
from pathlib import Path

from check_exports import CIRCLES, SCALE, close, read_weixu, reference


def imagej(path):
    values, rejected = {}, []
    with path.open(encoding="utf-8-sig") as source:
        for row in csv.DictReader(source):
            day, x, y = int(row["day"]), float(row["x"]), float(row["y"])
            d = day - 1
            distance, i = min((math.hypot(x-cx-d-.5, y-cy+d//2-.5), i)
                              for i, (cx, cy, _) in enumerate(CIRCLES))
            diameter = 2 * SCALE * math.sqrt(float(row["area"]) / math.pi)
            close(row["diameter"], diameter)
            key = day, i
            # A background component's centroid can fall near a real object.
            # Reject gross size mismatches rather than reporting that as a diameter.
            if distance >= 6 or not .5 <= diameter / reference(key) <= 2:
                rejected.append(row)
                continue
            assert key not in values
            values[key] = diameter
    return values, rejected


def compare(root):
    with (root / "rings.csv").open("w", encoding="utf-8", newline="") as out:
        writer = csv.writer(out)
        writer.writerow(["scene", "day", "circle", "nominal_um", "outer_um", "stardist_um",
                         "otsu_um", "otsu_including_holes_um", "corrected_including_holes_um"])
        for scene in ("lumen", "gradient"):
            print(scene)
            folder = root / scene
            pos, outer = read_weixu(folder, "outer", folder / "png")
            other, star = read_weixu(folder, "star", folder / "png")
            assert pos == other
            tables = [outer, star]
            for method in ("imagej", "filled", "corrected"):
                values, rejected = imagej(folder / (method + ".csv"))
                assert values.keys() <= outer.keys()
                errors = [abs(v-reference(k)) for k, v in values.items()]
                print(f"{method}: {len(values)} matched, {len(rejected)} unmatched detections,"
                      f" MAE on matches {statistics.mean(errors):.4f} um")
                tables.append(values)
            for key in sorted(outer):
                writer.writerow([scene, key[0], key[1]+1, reference(key),
                                 *(t.get(key, "") for t in tables)])


if __name__ == "__main__":
    if not __debug__:
        sys.exit("Run without optimization to enable assertions")
    compare(Path(sys.argv[1]))
