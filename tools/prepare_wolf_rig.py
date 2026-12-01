"""Fit the original transparent 3x4 cyber-wolf anatomy into its runtime atlas."""

import argparse
from pathlib import Path

from PIL import Image

from prepare_dragon_rig import clean_alpha

PARTS = (
    (0, 0, 330, 414), (328, 45, 748, 394), (743, 35, 1024, 398),
    (0, 414, 350, 780), (370, 399, 620, 780), (735, 398, 1000, 780),
    (0, 778, 335, 1210), (363, 778, 660, 1210), (640, 780, 1024, 1210),
    (0, 1207, 354, 1536), (374, 1206, 630, 1536), (720, 1205, 1024, 1536),
)


def prepare(source, output):
    image = Image.open(source).convert("RGBA")
    if image.size != (1024, 1536):
        raise ValueError("Expected the original 1024x1536 transparent anatomical sheet")
    if image.getchannel("A").getextrema()[0] != 0:
        raise ValueError("The anatomical sheet must have a transparent background")
    atlas = Image.new("RGBA", (1152, 1536))
    for index, box in enumerate(PARTS):
        col, row = index % 3, index // 3
        part = image.crop(box)
        part = clean_alpha(part)
        part.putalpha(part.getchannel("A").point(lambda value: min(255, round(value * 255 / 253))))
        bounds = part.getchannel("A").point(lambda value: 255 if value > 45 else 0).getbbox()
        if not bounds:
            raise ValueError(f"Anatomical cell {index} is empty")
        part = part.crop(bounds)
        part.thumbnail((352, 352), Image.Resampling.LANCZOS)
        atlas.alpha_composite(part, (col * 384 + (384 - part.width) // 2,
                                     row * 384 + (384 - part.height) // 2))
    atlas.save(output, lossless=True, method=6)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--output", type=Path, default=Path("images/cyber-wolf-rig.webp"))
    args = parser.parse_args()
    prepare(args.source, args.output)
