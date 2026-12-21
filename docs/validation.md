# Synthetic disk measurements and offline checks

[Overview](../README.md) · [Paired measurements](synthetic.csv) · [Annular scenes](rings.md)

![Signed measurement errors for synthetic disks](errors.svg)

Each point represents a single object in one frame. The vertical coordinate is measured diameter minus nominal diameter. Negative values indicate an underestimate. Some observations overlap.

| Method | Matched observations | Mean absolute error (µm) | Mean signed error (µm) | Max absolute error (µm) |
|---|---:|---:|---:|---:|
| ImageJ 1.54p with global Otsu and Analyze Particles | 70/70 | 0.363 | −0.197 | 0.823 |
| Independent outer-edge fit | 70/70 | 0.543 | −0.539 | 1.477 |
| StarDist | 70/70 | 4.552 | −4.552 | 9.324 |

The [generator](../examples/generate.py) draws ten textured dark disks on a bright background, at 480 × 420 px and 2 µm/px. In frame `d = 0…6` the field shifts by `(d, −floor(d/2))` pixels and each radius increases by `0.5d` pixels from its initial value. The continuous reference diameter before rasterization is `4(r₀ + 0.5d)` µm. Each detection must match one known center within 6 px, with a unique match per object per frame.

The intensity ranges are disjoint, favoring thresholding. ImageJ recovered each rasterized disk's pixel area. Small differences from the continuous diameter arise from the pixel grid. StarDist underestimated the diameters of these artificial objects. The 70 measurements represent ten repeated objects. This ImageJ comparison uses single-frame detection without a tracking plugin.

## Reproduce the results

From the repository root, use Python 3.9+ for building and checking exports. Node and Playwright are only needed for browser tests. The example PNGs are included. Run `python examples/generate.py` to recreate them.

```sh
python build.py
npm install --no-save --no-package-lock playwright@1.62.1
node tests/smoke.cjs test-output
python tests/check_exports.py test-output
```

The test uses an isolated offline context in an installed copy of Edge. To select a different Chrome or Edge executable, set `LUAD_ORGANOID_BROWSER` to its absolute path. It produces `outer.zip`, `star.zip` and `preview.png`. Each ZIP is approximately 17 MB.

For ImageJ, use JDK 17 and save the [ImageJ 1.54p JAR](https://repo.maven.apache.org/maven2/net/imagej/ij/1.54p/ij-1.54p.jar) as `ij.jar` in the repository root. Its SHA-256 is `2e1a09961dfb41cee66ddc821b2577a41a072566ce45a49bae69267099741e20`. These commands use Bash or PowerShell 7.

```sh
java "-Djava.awt.headless=true" -cp ij.jar tests/ImageJBaseline.java examples > test-output/imagej.csv
python tests/check_exports.py test-output --imagej test-output/imagej.csv
python tests/plot_errors.py test-output/comparison.csv test-output/errors.svg
java "-Djava.awt.headless=true" -cp ij.jar tests/ImageJBaseline.java examples --fill-holes > test-output/filled.csv
python tests/check_exports.py test-output --imagej test-output/filled.csv
java "-Djava.awt.headless=true" -cp ij.jar tests/ImageJBaseline.java examples --subtract-background > test-output/corrected.csv
python tests/check_exports.py test-output --imagej test-output/corrected.csv
```

The [Java baseline](../tests/ImageJBaseline.java) uses per-frame global Otsu with dark foreground, then [Analyze Particles](https://imagej.net/ij/docs/menus/analyze.html) with area ≥100 px² and circularity 0–1. There is no watershed or edge exclusion. Convert area to equivalent-circle diameter. All three ImageJ settings returned the same areas and centers for solid disks. The [annular tests](rings.md) illustrate when the settings matter.

## Scope of testing

The seven-frame panel was tested on Windows with Node 24.24.0, Playwright 1.62.1, Edge 149.0.4022.80 and Chrome 159.0.8154.108.

- Reject a missing frame, duplicate file contents under different names, missing calibration, inconsistent physical dimensions and reversed timestamps. Check sorting with files supplied in reverse order.
- Run both methods offline, capture browser exceptions and monitor network requests. The example produced ten exportable tracks per method. No HTTP, HTTPS or WebSocket requests were observed.
- Verify ZIP CRCs, compare full and selected records, check input hashes and count the image sets and plots. Recalculate every exported diameter from radius or pixel count. Check adjacent changes, relative values and 24-hour normalization. D4 to D5 spans 48 hours while all other adjacent observations span 24 hours.

These checks cover numerical and software behavior on synthetic fixtures. Full regression coverage for every TIFF, stitched field, presentation, manual edit and lower-workbench export combination remains incomplete. The [model parameter check](../THIRD_PARTY.md) is separate from accuracy validation.
