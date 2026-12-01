"""Fit the original premium anatomical sheet: python tools/prepare_dragon_rig.py source.png."""
import argparse
import math
from collections import deque
from pathlib import Path

from PIL import Image


PARTS = [
    ((0, 0, 383, 337), (335, 195), (110, 75), (350, 185), (125, 65)),
    ((380, 0, 782, 337), (80, 215), (325, 190), (95, 210), (321, 172)),
    ((768, 0, 1146, 337), (105, 285), (258, 60), (150, 300), (225, 110)),
    ((1146, 0, 1530, 337), (145, 232), (350, 235), (190, 245), (359, 256)),
    ((0, 337, 380, 674), (60, 145), (315, 175), (76, 150), (340, 160)),
    ((380, 337, 806, 674), (337, 300), (298, 90), (350, 300), (310, 90)),
    ((780, 337, 1146, 674), (322, 300), (259, 100), (320, 290), (258, 100)),
    ((1146, 337, 1530, 674), (120, 60), (300, 280), (150, 70), (270, 250)),
    ((0, 674, 383, 1028), (90, 45), (260, 280), (100, 55), (260, 285)),
    ((383, 674, 768, 1028), (85, 70), (265, 220), (90, 95), (270, 260)),
    ((768, 674, 1146, 1028), (65, 60), (235, 285), (80, 85), (260, 285)),
    ((1146, 674, 1530, 1028), (110, 55), (265, 265), (108, 65), (263, 275)),
]


def clean_alpha(image):
    """Remove isolated generation specks without making shaded anatomy translucent."""
    image = image.convert("RGBA")
    width, height = image.size
    alpha = list(image.getchannel("A").getdata())
    visited = bytearray(len(alpha))
    largest = []
    for start, value in enumerate(alpha):
        if value < 20 or visited[start]:
            continue
        queue = deque([start])
        visited[start] = 1
        component = []
        while queue:
            index = queue.popleft()
            component.append(index)
            x, y = index % width, index // width
            for next_index in (
                index-1 if x else -1, index+1 if x+1 < width else -1,
                index-width if y else -1, index+width if y+1 < height else -1
            ):
                if next_index >= 0 and not visited[next_index] and alpha[next_index] >= 20:
                    visited[next_index] = 1
                    queue.append(next_index)
        if len(component) > len(largest):
            largest = component
    if len(largest) < 1000:
        raise ValueError("An anatomical part has no usable connected foreground")
    keep = bytearray(len(alpha))
    for index in largest:
        keep[index] = 1
    mask = Image.new("L", image.size)
    mask.putdata([value if keep[index] else 0 for index, value in enumerate(alpha)])
    image.putalpha(mask)
    return image


def fit(image, start, end, target_start, target_end):
    dx, dy = end[0]-start[0], end[1]-start[1]
    tx, ty = target_end[0]-target_start[0], target_end[1]-target_start[1]
    scale = math.hypot(tx, ty)/math.hypot(dx, dy)
    angle = math.atan2(ty, tx)-math.atan2(dy, dx)
    c, s = math.cos(angle)*scale, math.sin(angle)*scale
    x = target_start[0]-c*start[0]+s*start[1]
    y = target_start[1]-s*start[0]-c*start[1]
    determinant = c*c+s*s
    inverse = (c/determinant, s/determinant, (-c*x-s*y)/determinant,
               -s/determinant, c/determinant, (s*x-c*y)/determinant)
    return image.transform((384, 344), Image.Transform.AFFINE, inverse,
                           resample=Image.Resampling.BICUBIC)


def prepare(source, output):
    image = Image.open(source)
    if image.size != (1530, 1028) or image.mode != "RGBA":
        raise ValueError("Expected the original transparent 1530x1028 premium sheet")
    atlas = Image.new("RGBA", (1536, 1032))
    for index, (box, start, end, target_start, target_end) in enumerate(PARTS):
        part = image.crop(box).resize((384, 344), Image.Resampling.LANCZOS)
        part = fit(clean_alpha(part), start, end, target_start, target_end)
        atlas.paste(part, (index % 4*384, index // 4*344))
    atlas.save(output, lossless=True, method=6)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--output", type=Path, default=Path("images/cosmic-dragon-rig.webp"))
    args = parser.parse_args()
    prepare(args.source, args.output)
