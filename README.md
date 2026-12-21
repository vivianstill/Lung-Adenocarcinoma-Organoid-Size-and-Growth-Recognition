# Lung Adenocarcinoma Organoid Size and Growth Recognition

**Measure the outer diameter of near-spherical organoids over seven brightfield images of the same field.** LUAD Organoid runs offline in a desktop browser. It keeps each diameter linked to its tracking position, crop and contour, so a reviewer can check what changed between frames.

[Download the offline app and examples](https://github.com/vivianstill/Lung-Adenocarcinoma-Organoid-Size-and-Growth-Recognition/releases/latest) · [Methods](docs/methods.md) · [ImageJ comparison](docs/rings.md) · [Reproduce the tests](docs/validation.md)

## Why measure the outer edge?

In a cystic organoid, a dark wall can surround a bright lumen. If the lumen expands while the outer diameter stays fixed, the dark wall covers fewer pixels. Measuring only those pixels can make an unchanged organoid appear to shrink.

The **outer-edge fit** searches for a dark-to-light transition in 128 directions around the tracked center. It fits a circle to the edge points and reduces the influence of outliers. For a distinct, nearly round object, this gives an outside diameter without choosing a whole-image threshold, filling the lumen or drawing a new diameter line in every frame.

![Four readings on one synthetic annulus with a 100 micrometre outer diameter](docs/ring.svg)

*One synthetic ring, four measurements. The dashed line marks the nominal outer edge. Blue shows the area counted by ImageJ. Green shows the fitted circle and brown the predicted StarDist outline. [Inspect the data and settings](docs/rings.md).*

**Scope.** The intended application is lung adenocarcinoma (LUAD) organoid research. The optional StarDist model was trained on pancreatic ductal adenocarcinoma (PDAC) organoid images. This release has no independent validation on LUAD organoids. A round 2D projection cannot establish 3D shape, and a diameter change alone cannot establish proliferation, volume or viability.

## Try the seven-frame example

1. Download [LUAD-Organoid-3.8.1-offline.zip](https://github.com/vivianstill/Lung-Adenocarcinoma-Organoid-Size-and-Growth-Recognition/releases/download/v3.8.1/LUAD-Organoid-3.8.1-offline.zip). Extract the ZIP and open `LUAD-Organoid-3.8.1.html` in desktop Edge or Chrome. The model and runtime are embedded.
2. In the top panel, click **Select 7 PNGs** and select `examples/D1.png` through `D7.png` together. Check the order. Enter **2 µm/px** in each calibration box and keep the **500 µm** crop. These values apply only to the synthetic example.
3. Choose the outer-edge fit and click **Track and measure**. Expand one track to check the position and outline across all seven frames. Click **Export ZIP** before changing the method or closing the page.
4. Repeat with StarDist. Compare contours at the same position and time point. Keep one measurement definition throughout a series.

For your own images use seven opaque 8-bit PNGs covering the same physical field. Enter the calibrated pixel size for each frame. Optional timestamps such as `2024-01-01T09:30:00` enable 24-hour normalization. The lower workbench supports other formats, including the first page of a TIFF, tiled images and manual contour review.

![Seven-frame result with field positions, fitted circles and a diameter plot](docs/preview.png)

*The example uses synthetic objects. The time axis shows acquisition order at equal spacing. Check elapsed hours in the export before interpreting rates.*

## Choose a measurement

| | Independent outer-edge fit | StarDist segmentation |
|---|---|---|
| Question | What diameter best describes the outer rim? | What is the diameter of a circle with the same area as the assigned mask? |
| Calculation | Robust circle fit using 128 radial edge samples, `D = 2sr` | Network predictions along 32 rays, selection of the instance covering the tracked point, `D = 2s√(N/π)` |
| Suitable starting point | Isolated, near-circular projections with a clear dark-to-light outer boundary | Outlines that depart from a circle but are reasonably star-convex |
| Inspect carefully | Halos, double rims, buds, elongated objects, contact and defocus | Tissue and imaging differences, small targets, overlaps and deep concavities |

Here `s` is the calibration in µm/px, `r` the fitted radius in pixels and `N` the assigned pixel count. Both methods use the same tracking and calibration. They solve for the boundary separately. Failed measurements stay blank. The alternative method can help with review, but agreement is not independent ground truth.

## What the workflow adds

- **Check location and contour separately.** Registration and forward–backward matching locate candidates. Neighborhood support helps flag uncertain matches. A stable location can still correspond to part of a cluster.
- **Keep plateaus and decreases.** The top panel retains readable tracks by default. The lower workbench uses a strict growth filter for automatic figure selection. Using this subset alone would bias a growth analysis.
- **Audit every frame.** Compare `all_tracks.csv` with `selected.csv`, `contours.json`, `parameters.json` and `registration.json`. The ZIP also contains individual crops, scale bars, outline overlays, overview images and SVG curves for selected tracks. The app does not upload images or autosave edits.

## How this differs from common ImageJ workflows

[ImageJ Analyze Particles](https://imagej.net/ij/docs/menus/analyze.html) can give an accurate outer-area measurement when the threshold separates the object and the lumen is included. A broken rim can connect the lumen to the background. Across an unevenly illuminated field, a single threshold can merge a wall with the background or miss the brighter side. ImageJ supports background correction, local thresholding and manual ROIs. LUAD Organoid combines a local edge search with a fixed seven-frame review and export workflow.

[ImageJ Fit Circle](https://imagej.net/ij/docs/guide/146-27.html) makes an equal-area circle for a closed area selection and uses a Pratt fit for point or open-line selections. Feret diameter is a maximum caliper measurement and responds to protrusions. Compare like measurements and define how to handle buds and lumens before reviewing images.

### Paired measurements on synthetic scenes

Each cell reports mean absolute error in µm against the nominal outer diameter and the number of matched object–frame pairs. Each scene contains ten circles observed seven times.

| Workflow | Solid disks | Bright lumen | Bright lumen with uneven illumination |
|---|---:|---:|---:|
| Outer-edge fit | 0.543 · 70/70 | 0.537 · 70/70 | 0.546 · 70/70 |
| StarDist | 4.552 · 70/70 | 7.319 · 70/70 | 8.619 · 70/70 |
| ImageJ global Otsu, holes excluded | 0.363 · 70/70 | 12.523 · 70/70 | 11.313 · 28/70 |
| ImageJ global Otsu, holes included | 0.363 · 70/70 | 0.363 · 70/70 | 0.390 · 28/70 |
| ImageJ background subtraction, Otsu and holes included | 0.363 · 70/70 | 0.363 · 70/70 | 0.363 · 70/70 |

Excluding the lumen changes the quantity being measured. Errors are calculated on matches only, so values based on 28 and 70 matches are not directly comparable. With background correction and holes included, ImageJ recovered all rasterized circles in these scenes. The outer-edge fit used unchanged settings throughout. StarDist underestimated the diameters of these artificial objects. These tests do not establish accuracy, identity tracking performance or time savings on biological images.

[Ring settings and data](docs/rings.md) · [Solid disk results](docs/validation.md) · [Paired ring measurements](docs/rings.csv)

### When another tool may fit better

| Task | Option |
|---|---|
| Trace a reference outline by hand or customize thresholding | [ImageJ](https://imagej.net/ij/docs/menus/analyze.html) |
| Configure detectors, link arbitrary time series or edit trajectories | [Fiji TrackMate](https://imagej.net/plugins/trackmate/) |
| Generate instance masks from pixel flows and foreground scores | [Cellpose](https://cellpose.readthedocs.io/en/latest/outputs.html) |

## Build from source

Run the following command from the repository root with Python 3.9 or later. The build uses the standard library and checks the embedded assets offline.

```sh
python build.py
```

Open `dist/LUAD-Organoid-3.8.1.html`. Source files cover [tracking](src/tracking.js), [seven-frame analysis](src/seven.js), [inference](src/stardist.worker.js), [diameter measurement](src/measurement.js) and the [lower workbench](src/workbench.js).

## Citation, contributions and licensing

Record the release version, repository URL, calibration, measurement definition and selection criteria. When using StarDist, also cite [Kulkarni et al.](https://doi.org/10.1038/s41597-024-03631-3) and [Schmidt et al.](https://doi.org/10.1007/978-3-030-00934-2_30).

[Contributions](CONTRIBUTING.md) are welcome. Original code is available under the [MIT license](LICENSE). The [OrganoIDNetData model](https://doi.org/10.5281/zenodo.10643410) is licensed under CC BY 4.0. See [third-party notices](THIRD_PARTY.md).
