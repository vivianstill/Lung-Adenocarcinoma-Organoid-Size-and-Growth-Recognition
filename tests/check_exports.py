"""Check smoke-test exports and optionally compare a headless ImageJ baseline."""
import argparse
import csv
import hashlib
import io
import json
import math
import statistics
import sys
import zipfile
from pathlib import Path

EXAMPLES = Path(__file__).resolve().parents[1] / "examples"
sys.path.insert(0, str(EXAMPLES))
from generate import CIRCLES  # noqa: E402

SCALE = 2.0


def close(x, y):
    assert math.isclose(float(x), y, abs_tol=1e-7, rel_tol=1e-8), (x, y)


def match(day, x, y):
    d = day - 1
    assert 0 <= d <= 6
    # Coordinates are measured from the upper-left pixel's outside corner.
    distances = [math.hypot(float(x) - (cx + d + .5), float(y) - (cy - d // 2 + .5))
                 for cx, cy, _ in CIRCLES]
    assert min(distances) < 6, distances
    return day, distances.index(min(distances))


def reference(key):
    day, i = key
    return 2 * SCALE * (CIRCLES[i][2] + .5 * (day - 1))


def report(method, measurements):
    assert len(measurements) == len(CIRCLES) * 7
    errors = [v - reference(k) for k, v in measurements.items()]
    print(f"{method:10s} n={len(errors)}, MAE={statistics.mean(map(abs, errors)):.4f} um,"
          f" mean signed error={statistics.mean(errors):.4f} um,"
          f" max absolute error={max(map(abs, errors)):.4f} um")


def read_luad(folder, method, images=EXAMPLES):
    with zipfile.ZipFile(folder / (method + ".zip")) as z:
        assert z.testzip() is None
        def table(name):
            data = z.read(name).decode("utf-8-sig")
            return list(csv.DictReader(io.StringIO(data)))

        params = json.loads(z.read("parameters.json"))
        rows = table("all_tracks.csv")
        selected = table("selected.csv")
        contours = json.loads(z.read("contours.json"))
        assert params["method"] == method and params["display"] == "complete"
        assert params["located"] == params["exported"] == len(CIRCLES)
        assert len(rows) == 7 * params["tracks"]
        assert [r for r in rows if r["image_exported"] == "Yes"] == selected
        assert len(selected) == 7 * params["exported"]
        assert all(not r["diameter_um"] for r in rows if r["position_grade"] == "III")
        for kind in ["crops", "outlines", "scale_bars", "field_previews"]:
            assert sum(f"/{kind}/" in name for name in z.namelist()) == len(selected)
        assert sum(name.endswith(".svg") for name in z.namelist()) == params["exported"]

    geometry = {(q["track"], q["day"]): q["measurement"] for q in contours}
    by_object, positions, tracks = {}, {}, {}
    for row in selected:
        track, day = row["track_id"], int(row["day"][1:])
        key = match(day, row["center_x_px"], row["center_y_px"])
        assert key not in by_object
        assert tracks.setdefault(track, key[1]) == key[1]
        assert row["contour_grade"] in ("Q1", "Q2") and row["position_grade"] in ("I", "II")
        assert row["input_sha256"] == hashlib.sha256((images / f"D{day}.png").read_bytes()).hexdigest()
        close(row["calibration_um_per_px"], SCALE)
        m = geometry[track, day]
        radius = m["circle"]["r"] if method == "outer" else math.sqrt(m["pixels"] / math.pi)
        diameter = 2 * SCALE * radius
        close(row["diameter_um"], diameter)
        positions[key] = (row["center_x_px"], row["center_y_px"])
        by_object[key] = diameter
    for row in selected:
        i = tracks[row["track_id"]]
        day = int(row["day"][1:])
        diameter = by_object[day, i]
        pct = 100 * diameter / by_object[1, i]
        close(row["relative_to_D1_pct"], pct)
        close(row["net_change_pct"], pct - 100)
        if day == 1:
            assert not any(row[k] for k in ("interval_h", "change_pct", "change_per_24h_pct"))
            continue
        hours = 48 if day == 5 else 24
        previous = by_object[day - 1, i]
        close(row["interval_h"], hours)
        close(row["change_um"], diameter - previous)
        close(row["change_pct"], 100 * (diameter / previous - 1))
        close(row["change_per_24h_pct"], 100 * ((diameter / previous)**(24 / hours) - 1))
    report(method, by_object)
    return positions, by_object


def read_imagej(path):
    values = {}
    with path.open(encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            key = match(int(r["day"]), r["x"], r["y"])
            assert key not in values
            values[key] = 2 * SCALE * math.sqrt(float(r["area"]) / math.pi)
            close(r["diameter"], values[key])
    report("ImageJ", values)
    return values


if __name__ == "__main__":
    if not __debug__:
        sys.exit("Run without Python optimization so that assertions are enabled")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--imagej", type=Path)
    args = parser.parse_args()
    a, outer = read_luad(args.folder, "outer")
    b, star = read_luad(args.folder, "star")
    assert a == b, "The same input must have the same tracking centres"
    if args.imagej:
        ij = read_imagej(args.imagej)
        assert outer.keys() == star.keys() == ij.keys()
        with (args.folder / "comparison.csv").open("w", encoding="utf-8", newline="") as f:
            writer = csv.writer(f)
            writer.writerow(["day", "circle", "nominal_um", "outer_um", "stardist_um", "imagej_um"])
            for key in sorted(outer):
                writer.writerow([key[0], key[1]+1, reference(key), outer[key], star[key], ij[key]])
    print("All export checks passed for the synthetic fixture.")
