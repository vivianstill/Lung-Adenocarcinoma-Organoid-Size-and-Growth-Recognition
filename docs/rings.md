# Outer diameter and wall area in near-circular organoids

[Overview](../README.md) · [Measurement definitions](methods.md) · [Paired data](rings.csv) · [Solid-disk controls](validation.md)

These controlled scenes isolate the effect of a bright lumen and uneven illumination. They contain synthetic geometry only. They do not reproduce the full appearance of biological tissue.

## One object, several definitions

For an outer radius `R` and lumen radius `r`, the outside diameter is `2R`. The equivalent diameter based on the wall area alone is `2√(R² − r²)`. At `r/R = 0.55` the wall-only equivalent diameter is about 83.5% of the outer diameter. If wall area is the biological question, retain it and label it as such.

![Four measurements of one synthetic ring](ring.svg)

The example is the largest circle, object 5, in the first frame of the uniform lumen scene. Its outside diameter is 100 µm and its lumen diameter is 55 µm. Calibration is 2 µm/px. Blue regions are reconstructed from the generator and checked against ImageJ areas of 1,348 and 1,941 px². The green circle uses the fitted center and radius. The brown polygon shows the StarDist prediction. Its equivalent diameter uses the 1,447 pixels assigned to that instance.

| Challenge | ImageJ workflow | Outer-edge workflow |
|---|---|---|
| Bright, enclosed lumen | Specify the desired area and check [Include Holes](https://imagej.net/ij/docs/menus/analyze.html) | Search around the estimated outer radius for rising intensity without subtracting the lumen |
| Uneven illumination | Correct the background or choose a local threshold. Choose a rolling-ball radius appropriate for object size | A contrast-adjusted copy assists localization. The fit uses local changes in the input frame. Low contrast or an indistinct wall can defeat it |
| Buds, elongated projections and contact | Trace a manual ROI or check a [watershed](https://imagej.net/ij/docs/menus/process.html) for excess splitting | A circle loses detail. Inspect segmentation or trace manually and specify how to handle protrusions |
| Repeated measurements | Organize with ROI Manager, macros or [TrackMate](https://imagej.net/plugins/trackmate/) | Review seven positions and outlines together. Keep irregular trends unless a specific selection rule is required |

## Test design

1. **Solid** uses dark disks. **Lumen** replaces the central 55% of each radius with background texture. **Gradient** adds a linear illumination change from −55 to +55 grayscale levels across the lumen image and clips to the 8-bit range. The scenes share centers, radii and calibration.
2. Both app methods use the same settings throughout, with 500 µm crops, 2 µm/px and up to ten exports. Check that tracking centers agree between methods and recalculate diameters from radii or assigned pixel counts.
3. The ImageJ 1.54p baseline applies global Otsu to detect dark foreground and Analyze Particles with a minimum area of 100 px² and circularity 0–1. Compare excluding holes, including holes, and [background subtraction](https://imagej.net/ij/developer/api/ij/ij/plugin/filter/BackgroundSubtracter.html) followed by Otsu with holes included. The rolling-ball radius is 80 px with a light background and 3 × 3 presmoothing. Sliding paraboloid and corner correction are off. No watershed is used.
4. Pair each detection to its nearest known center within 6 px. After observing that the centroid of a large background region can land near a true center, we added an evaluation check accepting only diameters from 0.5 to 2 times the nominal value. The check rejects gross mismatches and does not change detection or inference. All app readings fall in this range. Require at most one match per object and frame.
5. All workflows matched 70 observations in the solid and uniform lumen scenes. Under uneven illumination each uncorrected ImageJ workflow returned 50 detections with 28 matches, 22 unmatched detections and 42 missing object–frame pairs. Background correction with holes included recovered 70 matches. Only matched observations enter the error calculation. Missing entries stay empty.

The scenes omit real cellular texture, touching objects, occlusions and halos. The comparison does not benchmark every ImageJ plugin, operator time or performance on LUAD organoids. Each scene follows the same ten disks across seven frames.

## Reproduce the comparison

Prepare Python, Node, Playwright, Edge, JDK 17 and `ij.jar` as in the [solid-disk instructions](validation.md). Run the following from the repository root in PowerShell 7.

```powershell
python build.py
foreach ($scene in @('lumen', 'gradient')) {
    $dir = "test-output/$scene"
    python examples/generate.py --scene $scene --output "$dir/png"
    node tests/smoke.cjs $dir "$dir/png"
    java '-Djava.awt.headless=true' -cp ij.jar tests/ImageJBaseline.java "$dir/png" > "$dir/imagej.csv"
    java '-Djava.awt.headless=true' -cp ij.jar tests/ImageJBaseline.java "$dir/png" --fill-holes > "$dir/filled.csv"
    java '-Djava.awt.headless=true' -cp ij.jar tests/ImageJBaseline.java "$dir/png" --subtract-background > "$dir/corrected.csv"
}
python tests/compare_shapes.py test-output
python tests/plot_ring.py test-output/lumen test-output/ring.svg
```

The output `test-output/rings.csv` lists nominal and measured diameters by scene, frame and object. ImageJ CSVs in each scene folder retain the raw detections, including unmatched background components.
