#!/usr/bin/env python3
"""由 app/icon.svg 的圖形產生 Windows 的 icon.ico（同一組形狀與顏色）。

需要 Pillow：pip install Pillow
用法：python windows/make-icon.py
"""
from pathlib import Path

from PIL import Image, ImageDraw

SIZE = 1024
img = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
d.rounded_rectangle([100, 100, 924, 924], radius=186, fill="#341019")
d.polygon([(310, 292), (780, 292), (748, 416), (278, 416)], fill="#e6f03c")
d.polygon([(267, 450), (589, 450), (557, 574), (235, 574)], fill="#6ce5df")
d.polygon([(224, 608), (412, 608), (380, 732), (192, 732)], fill="#ff9d4d")

out = Path(__file__).parent / "assets" / "icon.ico"
out.parent.mkdir(parents=True, exist_ok=True)
img.save(out, sizes=[(s, s) for s in (16, 20, 24, 32, 40, 48, 64, 128, 256)])
print(out)
