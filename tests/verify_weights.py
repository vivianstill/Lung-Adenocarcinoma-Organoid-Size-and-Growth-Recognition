"""Compare a LUAD Organoid ONNX file or standalone HTML with the upstream Keras weights.

Install numpy, h5py and onnx. Download OrganoIDNetData v1.0 from
https://doi.org/10.5281/zenodo.10643410 and extract
OrganoIDNetData/Source_Codes/StarDist/Pretrained_Model/weights_best.h5.

Usage: python verify_weights.py path/to/model.onnx path/to/weights_best.h5

This checks parameter provenance. It does not test numerical output equivalence,
segmentation accuracy, object identity across frames or biological growth.
"""

import argparse
import base64
from hashlib import sha256
from pathlib import Path
import re

import h5py
import numpy as np
import onnx
from onnx import numpy_helper

KERAS_SHA = "8f74fd1e209c5ef35045c409656d882575c659ae4a8bcf9b6631670c3e156e17"
ONNX_SHA = "c8e6e8816c314e7809f822f39a44b2372df82e15848761f3a54ca95a9811baf0"


def verify(model_path, weights_path):
    raw = model_path.read_bytes()
    if model_path.suffix.lower() in {".html", ".htm"}:
        m = re.search(rb'<script id="network"[^>]*>(.*?)</script>', raw, re.S)
        if not m:
            raise ValueError("Embedded network missing")
        raw = base64.b64decode(b"".join(m[1].split()), validate=True)
    if sha256(raw).hexdigest() != ONNX_SHA:
        raise ValueError("Wrong ONNX file")
    if sha256(weights_path.read_bytes()).hexdigest() != KERAS_SHA:
        raise ValueError("Wrong Keras weights file")

    model = onnx.load_model_from_string(raw)
    onnx.checker.check_model(model)
    tensors = {t.name: t for t in model.graph.initializer}
    checked = {}

    def compare(name, item):
        if not isinstance(item, h5py.Dataset):
            return
        values = item[...]
        layer = name.split("/")[0]
        if name.endswith("/kernel:0"):
            values = values.transpose(3, 2, 0, 1)  # HWIO to OIHW
            key = layer + "_W"
        elif name.endswith("/bias:0"):
            key = layer + "_b"
        else:
            raise ValueError(f"Unexpected Keras tensor {name}")
        deployed = numpy_helper.to_array(tensors.pop(key))
        if (deployed.shape != values.shape or deployed.dtype != values.dtype
                or values.dtype != np.float32 or deployed.tobytes() != values.tobytes()):
            raise ValueError(f"Mismatch in {key}")
        checked[key] = values.size

    with h5py.File(weights_path, "r") as source:
        source.visititems(compare)
    if set(tensors) != {"up_sampling2d_scales", "up_sampling2d_1_scales",
                        "up_sampling2d_2_scales"}:
        raise ValueError("Unexpected non-parameter tensors")
    if len(checked) != 38 or sum(checked.values()) != 1_425_185:
        raise ValueError("Parameter count mismatch")
    print("Matched all 38 kernel and bias tensors (1,425,185 float32 values).")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path)
    parser.add_argument("weights", type=Path)
    args = parser.parse_args()
    verify(args.model, args.weights)
