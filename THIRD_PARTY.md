# Model and third-party notices

The [MIT license](LICENSE) at the project root covers original LUAD Organoid code and documentation. The bundled model and third-party components retain their respective licenses. The offline build includes the model credit and license notices in its help dialog.

## OrganoIDNetData v1.0 · CC BY 4.0

Ajinkya Kulkarni, Nathalia Ferreira, Riccardo Scodellaro and Frauke Alves (2024). [OrganoIDNetData](https://doi.org/10.5281/zenodo.10643410). Zenodo. [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Related article in [Scientific Data](https://doi.org/10.1038/s41597-024-03631-3).

The repository contains the StarDist weights converted from Keras to ONNX, without retraining. The source data concern human and murine pancreatic ductal adenocarcinoma organoids co-cultured with immune cells. The original images and training dataset are not included. The authors have not been asked to endorse LUAD Organoid.

| Asset | SHA-256 |
|---|---|
| `OrganoIDNetData/Source_Codes/StarDist/Pretrained_Model/weights_best.h5` | `8f74fd1e209c5ef35045c409656d882575c659ae4a8bcf9b6631670c3e156e17` |
| [models/organoidnet-pdac.onnx](models/organoidnet-pdac.onnx) | `c8e6e8816c314e7809f822f39a44b2372df82e15848761f3a54ca95a9811baf0` |

The 38 kernel and bias tensors (1,425,185 float32 values) match the upstream weights after the kernel axis change from HWIO to OIHW. This verifies parameter identity. Browser preprocessing, inference and postprocessing require separate evaluation. To repeat the check, extract `weights_best.h5` from the linked archive and run the optional test in a Python environment with `numpy`, `h5py` and `onnx`.

```sh
python tests/verify_weights.py models/organoidnet-pdac.onnx /path/to/weights_best.h5
```

## StarDist · BSD-3-Clause

[StarDist 0.9.2](https://github.com/stardist/stardist/tree/0.9.2), copyright 2018–2025 Uwe Schmidt and Martin Weigert. [License](licenses/stardist-license.txt). The [worker](src/stardist.worker.js) implements 2D sparse prediction conventions in JavaScript, using its own polygon intersection calculation and tracked-point selection. See Schmidt et al., [Cell Detection with Star-convex Polygons](https://doi.org/10.1007/978-3-030-00934-2_30).

## ONNX Runtime Web · MIT

Microsoft Corporation. The following assets match the `dist/` files from [onnxruntime-web 1.17.3](https://www.npmjs.com/package/onnxruntime-web/v/1.17.3). See the [MIT license](licenses/ort-license.txt) and [upstream third-party notices](licenses/ort-thirdpartynotices.txt). These notices cover the wider upstream distribution and may include components outside this WebAssembly build.

| Asset | SHA-256 |
|---|---|
| `vendor/ort.wasm.min.js` | `654435ead2d823e56d5893ec53be49f6ddb7e827096561aae63501071470cf23` |
| `vendor/ort-wasm-simd.wasm` | `6783fcd6647ce1b426a527c31412a9c40894552faa609e9c931b3239a3438071` |

The build checks these hashes before embedding the assets. Playwright, ImageJ and the optional weight verification dependencies are separate developer tools and are not included in the offline application.
