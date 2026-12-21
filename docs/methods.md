# From a tracked position to an organoid diameter

[Project overview](../README.md) · [Validation](validation.md) · [ImageJ comparison](rings.md)

The seven frames D1–D7 are ordered observations. The interval between images can vary. This guide describes the [seven-frame panel](../src/seven.js) unless stated otherwise.

## 1. Locate and review the same target

Calibrate every frame in micrometres per pixel. Physical width, height and aspect ratio must agree within 0.1%. Check landmarks to confirm the field. The panel accepts opaque 8-bit grayscale or RGB PNGs without animation, transparent padding or EXIF chunks. The limits are 20 megapixels per frame, 10,000 pixels per side and 70 megapixels in total. File hashes detect byte-identical duplicates.

The [tracker](../src/tracking.js) works on copies at common sampling. A first pass uses the original contrast. A second uses a local contrast image with slow background variation removed. Candidate tracks are checked for central texture, regional consistency and forward–backward agreement across six adjacent pairs. Focus for the second pass is assessed on the original contrast data. Overlapping tracks are reconciled within a field.

| Position grade | Evidence | What to check |
|---|---|---|
| I | Seven positions pass the checks and at least four of six pairs also have neighborhood support | Confirm that the outline belongs to one whole organoid |
| II | Seven positions pass, with less neighborhood support | Check for neighboring objects, drift and regions with similar texture |
| III | Insufficient evidence, missing positions or a duplicate track | Inspect the audit table. No diameter is assigned |

A location can remain stable on the edge of a cluster. Position grades do not establish identity. Compare the original images across all seven frames. Check separately for duplicate organoids across fields.

Both measurement branches start from a tracked position and estimated radius `r₀`. They operate on unmarked input pixels. The analysis window is `max(ceil(1000/s), ceil(3.6r₀+8))` pixels across, limited by the shorter side and 6,000 pixels. The exported crop is separate. Its size can affect clipping checks and selection.

## 2. Measure an area-equivalent diameter with StarDist

See [inference and postprocessing](../src/stardist.worker.js), [worker management](../src/inference.js) and [model provenance](../THIRD_PARTY.md).

1. Convert the analysis window to grayscale and normalize by its maximum intensity. For `s ≤ 0.6`, `0.6 < s ≤ 1.3` and `s > 1.3` µm/px, the seven-frame panel uses 0.25×, 0.5× and 1× inference respectively. Large windows use a center region with context. Downsampling can obscure small objects.
2. A U-Net-based StarDist model predicts an object score and 32 radial distances on a grid with stride 2. The score threshold is `0.6355569184777367`. Non-maximum suppression uses a threshold of `0.3` on intersection area divided by the smaller polygon area. This is distinct from intersection over union.
3. Assign pixels on the original sampling grid. Higher-scoring instances take precedence in overlaps. The outline must cover the tracked point. The software rejects ambiguous overlap at that point, masks below 100 pixels and large discrepancies in position or estimated extent.
4. Calculate `D = 2s√(N/π)` from `measurement.pixels`. When pixels are assigned to a neighbor, the export includes `maskRLE.included` and `maskRLE.excluded`. Each run is a row, starting column and length in zero-based pixel coordinates. Computing the area of the displayed polygon alone can miss the overlap correction.

The [OrganoIDNetData](https://doi.org/10.5281/zenodo.10643410) weights were pretrained on PDAC organoids. The conversion to ONNX involved no retraining. Validate the model on independent, representative LUAD images before relying on measurements. Deep concavities, occlusions, tissue origin and acquisition settings can all affect segmentation. Window selection and polygon processing may differ from the upstream Python implementation.

## 3. Measure a fitted outer diameter

The [independent outer-edge method](../src/measurement.js) uses no neural network. Each frame gets a fresh fit. Neither previous diameters nor their direction of change enter the fit.

1. Smooth the grayscale window with a Gaussian filter, σ = 1.3 px.
2. Sample 128 evenly spaced rays. Along each ray search from `0.75r₀` up to, but excluding, `1.28r₀` in 0.25 px steps. Select the largest intensity rise `I(ρ + 1.25) − I(ρ − 1.25)`. A dark wall facing brighter medium fits this assumption.
3. Estimate the circle center and radius together. The residual is the distance to the center minus the fitted radius. A soft-L1 loss with a scale of 2 px limits the influence of outlying directions.
4. Require at least 95% sampling coverage, contrast of at least 2 grayscale levels and fit support of at least 50%. Reject center shifts greater than `0.5r₀`, radii outside `[0.70r₀, 1.32r₀]` and circles that contact the analysis boundary. Fit support describes agreement with sampled edges. It cannot estimate measurement accuracy.
5. Calculate `D = 2sr` using `measurement.circle.r` in pixels. A separate 192-ray reference rim in the lower workbench is for visual review only.

Check double rims, out-of-focus boundaries, touching objects and buds. A robust circle can still follow the wrong rim when several directions contain competing gradients. Agree in advance whether protrusions belong to the measured outline. Use segmentation or manual tracing when a circle poorly represents the object. Manual outlines produce an area-equivalent diameter.

## 4. Review quality and interpret changes

| Contour grade | Interpretation |
|---|---|
| Q1 | Seven readings with no software warning |
| Q2 | Seven readings with a shape, initial screening or other warning |
| Q3 | Low sharpness, a missing reading, a double rim requiring review or a clipped crop. For review only |

The default panel ranks Q1 and Q2 tracks by sharpness. **All located tracks** also shows Q3 at positions I or II. Q3 does not produce individual image sets or curves. The strictly increasing filter requires all six changes to be positive using unrounded readings. Preserve the complete audit table and avoid drawing group-level conclusions from a selected gallery.

| Output | Formula |
|---|---|
| Relative to D1 (%) | `100 × Dᵢ / D₁` |
| Net change from D1 (%) | `100 × (Dᵢ / D₁ − 1)` |
| Change since the previous frame (%) | `100 × (Dᵢ / Dᵢ₋₁ − 1)` |
| Equivalent 24-hour change (%) | `100 × [(Dᵢ / Dᵢ₋₁)^(24/Δh) − 1]` |

The last expression assumes a constant proportional rate within an interval. A diameter increase from 100 to 121 µm over 48 hours corresponds to a 21% interval change or 10% per 24 hours. Missing readings and unavailable time intervals stay blank. Check timestamps and define biological replicates before group comparisons.

## 5. Evaluate a local dataset

Define the boundary policy for lumens, bright rims, budding and contact. Separate tuning and evaluation by sample or field. Include images spanning the relevant magnifications, focus conditions, densities and morphologies. Compare against independent manual annotations using matched calibration and measurement definitions. Report missing readings and identity switches alongside contour agreement and diameter errors. Evaluating only the easiest complete tracks can conceal failure modes.
