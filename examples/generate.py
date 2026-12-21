"""Create a deterministic seven-frame toy scene. No microscopy data is used."""
import math
import struct
import zlib
from pathlib import Path

WIDTH, HEIGHT = 480, 420
CIRCLES = [(57, 68, 11), (108, 205, 15), (192, 90, 22), (385, 280, 16),
           (245, 240, 25), (340, 104, 12), (173, 310, 17), (85, 335, 20),
           (307, 336, 18), (404, 169, 15)]


def chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))


def frame(d):
    # Shift the entire field between time points. Each radius grows 0.5 px/step.
    data = bytearray()
    for j in range(HEIGHT):
        data.append(0)  # PNG filter type
        y = j + d // 2
        row = [(cx, (r + d / 2)**2 - (y - cy)**2) for cx, cy, r in CIRCLES
               if abs(y - cy) < r + d / 2]
        for i in range(WIDTH):
            x = i - d
            if any((x - cx)**2 < limit for cx, limit in row):
                value = 85 + 20 * math.sin(.5*x + .6*y) + 15 * math.sin(.95*x - .68*y)
            else:
                value = 185 + 4 * math.sin(.12*x + .06*y) + 5 * math.cos(.1*x - .2*y)
            data.append(int(value + .5))
    header = struct.pack(">IIBBBBB", WIDTH, HEIGHT, 8, 0, 0, 0, 0)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header)
            + chunk(b"IDAT", zlib.compress(data, 9)) + chunk(b"IEND", b""))


if __name__ == "__main__":
    for d in range(7):
        Path(__file__).with_name(f"D{d+1}.png").write_bytes(frame(d))
