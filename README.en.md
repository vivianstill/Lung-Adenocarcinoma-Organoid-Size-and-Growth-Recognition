# Weixu · 微序

**Measure near-spherical organoids across seven brightfield images of the same field.** Weixu tracks candidate positions and pairs each 2D diameter with its contour for review. It runs locally in a desktop browser. The interface and exported column headings are in Chinese.

[Download](https://github.com/vivianstill/Weixu/releases/latest) · [中文](README.md) · [Model credits](THIRD_PARTY.md) · [Reproduction instructions](docs/validation.md)

## Why the outer boundary matters

A dark wall around a bright lumen can produce a ring-shaped threshold mask. Its area can decrease as the lumen expands even if the outside diameter stays fixed. Weixu finds local intensity transitions near the expected outer edge and fits a circle directly. This avoids choosing a whole-image threshold or tracing the wall by hand in each frame. Check the fit where halos, touching objects or buds create competing edges. The method assumes a nearly circular projection. A single image cannot establish 3D sphericity.

![A synthetic ring with a nominal outside diameter of 100 micrometres](docs/ring.svg)

For this 100 µm synthetic ring, ImageJ measured 82.86 µm from wall area alone and 99.43 µm with [Include Holes](https://imagej.net/ij/docs/menus/analyze.html). The outer fit returned 99.23 µm and the StarDist mask gave 85.85 µm. Under uneven illumination, global Otsu matched 28 of 70 object-time pairs. Background subtraction plus Include Holes restored all 70 matches. Weixu obtained 70 matches with unchanged settings. [Design and limitations](docs/rings.md) · [Matched measurements](docs/rings.csv)

## Run the example

1. Extract the release ZIP and open `Weixu-3.8.0.html` in Edge or Chrome. All inference runs offline. For a source checkout, run `python build.py` with Python 3.9+ and open the HTML in `dist/`.
2. In the top panel, click **选择七张纯裁图** and select `examples/D1.png` through `D7.png` together. Enter **2 µm/px** for each synthetic frame, keep the 500 µm crop and click **定位并测量七张图**.
3. Inspect the overview and individual outlines. Save the ZIP with **导出入选图与全轨迹 ZIP** before switching methods or closing the page. Repeat with StarDist to compare the same positions.
4. For your own data use seven opaque 8-bit PNGs spanning the same physical field. Verify each frame's calibration and order. Enter optional timestamps in `YYYY-MM-DDTHH:mm:ss` format for time-normalized changes.

![Synthetic seven-frame tracking example](docs/preview.png)

## What does a diameter mean?

| Method | Quantity | Where to look closely |
|---|---|---|
| StarDist | Equivalent-circle diameter from assigned mask pixels, `2s√(N/π)` | The pretrained PDAC model predicts 32 radial distances. Deep concavities, crowding and domain shift can change the mask. |
| Independent outer edge | Diameter of a robust circle fitted to dark-to-light transitions along 128 rays, `2sr` | Best suited to separated, nearly circular objects. Buds, halos, neighboring structures and defocus may displace the fit. |

Here `s` is the calibration in µm/px, `N` is the assigned pixel count and `r` is the radius in pixels. The methods share tracking and calibration. Neither fills missing readings from the other. Keep one definition throughout a series.

The top panel separates localization support (I–III) from contour review (Q1–Q3). It retains readable increases, plateaus and decreases by default. The lower workbench supports additional formats and manual tracing. Its automatic selection requires six successive increases, which introduces selection bias. A stable position can still correspond to part of a cluster. A 2D size change alone does not establish proliferation, viability or volume.

## Comparison

[ImageJ](https://imagej.net/ij/docs/menus/analyze.html) supports flexible ROI tracing and threshold-based particle analysis. [TrackMate](https://imagej.net/plugins/trackmate/) offers configurable detection and linking. [Cellpose](https://cellpose.readthedocs.io/en/latest/outputs.html) produces instance masks using pixel flows. Weixu combines a fixed seven-frame workflow, per-frame calibration, position and contour review, and exportable measurements in one offline file.

![Signed errors on synthetic disks](docs/errors.svg)

On ten high-contrast synthetic disks observed seven times, the mean absolute errors against the nominal continuous diameters were 0.363 µm for ImageJ Otsu, 0.543 µm for the outer fit and 4.552 µm for StarDist. The two intensity ranges are disjoint, favoring thresholding. These observations do not establish performance on biological images. [Paired data](docs/synthetic.csv)

## Credits

The original code is [MIT licensed](LICENSE). The [OrganoIDNetData v1.0](https://doi.org/10.5281/zenodo.10643410) weights by Kulkarni, Ferreira, Scodellaro and Alves were converted from Keras to ONNX without retraining and are distributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Validate the model for your tissue and imaging conditions. See [third-party notices](THIRD_PARTY.md) and the [contribution guide](CONTRIBUTING.md).
