"""Assemble the offline HTML with Python 3.9+ and no network access."""
import base64
import hashlib
import html
from pathlib import Path

ROOT = Path(__file__).resolve().parent
TARGET = ROOT / "dist/LUAD-Organoid-3.8.1.html"
SCRIPTS = ("io", "tracking", "inference", "measurement", "workbench", "seven")
ASSETS = {
    "models/organoidnet-pdac.onnx": "c8e6e8816c314e7809f822f39a44b2372df82e15848761f3a54ca95a9811baf0",
    "vendor/ort-wasm-simd.wasm": "6783fcd6647ce1b426a527c31412a9c40894552faa609e9c931b3239a3438071",
    "vendor/ort.wasm.min.js": "654435ead2d823e56d5893ec53be49f6ddb7e827096561aae63501071470cf23",
}


def checked(name):
    data = (ROOT / name).read_bytes()
    if hashlib.sha256(data).hexdigest() != ASSETS[name]:
        raise ValueError(f"Asset checksum mismatch: {name}")
    return data


def text(name):
    return (ROOT / name).read_text(encoding="utf-8-sig")


def build():
    # Keep these in one classic script. File-scope bindings are shared by the UI.
    scripts = "\n".join(f"// src/{name}.js\n" + text(f"src/{name}.js") for name in SCRIPTS)
    runtime = checked("vendor/ort.wasm.min.js").decode("utf-8")
    worker = runtime + "\n" + text("src/stardist.worker.js")
    notices = ["LICENSE", "licenses/stardist-license.txt", "licenses/ort-license.txt",
               "licenses/ort-thirdpartynotices.txt"]
    legal = "\n\n".join(name + "\n" + text(name) for name in notices)
    slots = {
        "CSS": text("src/styles.css"),
        "MAIN": scripts,
        "WORKER": worker,
        "LICENSES": html.escape(legal, quote=False),
        "ONNX": base64.b64encode(checked("models/organoidnet-pdac.onnx")).decode("ascii"),
        "WASM": base64.b64encode(checked("vendor/ort-wasm-simd.wasm")).decode("ascii"),
    }
    page = text("src/index.template.html")
    for slot, content in slots.items():
        marker = f"@@{slot}@@"
        if page.count(marker) != 1:
            raise ValueError(f"Expected one {marker} in the template")
        if slot in ("MAIN", "WORKER") and "</script" in content.lower():
            raise ValueError(f"Unexpected closing script tag in {slot}")
        page = page.replace(marker, content)
    data = page.encode("utf-8")
    TARGET.parent.mkdir(exist_ok=True)
    TARGET.write_bytes(data)
    print(hashlib.sha256(data).hexdigest(), TARGET.name)


if __name__ == "__main__":
    build()
