#!/usr/bin/env python3
"""Build independent Spine 4.2 JSON/atlas bundles from keyed Alisa renders."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import shutil

from PIL import Image, ImageChops, ImageEnhance, ImageFilter


PROFILES = [
    ("alisa.greedy-bank", "greedy-bank", "贪婪储蓄罐"),
    ("alisa.toxic-spindle", "toxic-spindle", "纺毒灵枢"),
    ("alisa.molting-box", "molting-box", "蛇蜕魔盒"),
    ("alisa.ticket-machine", "ticket-machine", "自动售票机"),
    ("alisa.marionette-dancer", "marionette-dancer", "提线舞女"),
    ("alisa.iron-maiden", "iron-maiden", "毒牙铁处女"),
    ("alisa.dollhouse", "dollhouse", "微缩娃娃屋"),
    ("alisa.marionette-twins", "marionette-twins", "提线双子"),
    ("alisa.jack-box", "jack-box", "惊吓小丑盒"),
    ("alisa.blind-snake-guard", "blind-snake-guard", "盲眼蛇卫"),
    ("alisa.ouroboros", "ouroboros", "禁忌拼图：缝合巨怪“衔尾”"),
    ("alisa.string-puppet", "string-puppet", "提线假人"),
]

PARTS = ["aura", "rear", "body", "left", "right", "detail"]


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-dir", type=Path, required=True)
    parser.add_argument("--project-root", type=Path, default=Path.cwd())
    return parser.parse_args()


def contain_subject(source: Image.Image) -> Image.Image:
    source = source.convert("RGBA")
    bbox = source.getchannel("A").getbbox()
    if not bbox:
        raise ValueError("render contains no visible subject")
    cropped = source.crop(bbox)
    scale = min(430 / cropped.width, 430 / cropped.height)
    size = (max(1, round(cropped.width * scale)), max(1, round(cropped.height * scale)))
    cropped = cropped.resize(size, Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    canvas.alpha_composite(cropped, ((512 - size[0]) // 2, (512 - size[1]) // 2))
    return canvas


def masked(image: Image.Image, mask: Image.Image) -> Image.Image:
    result = image.copy()
    result.putalpha(ImageChops.multiply(image.getchannel("A"), mask))
    return result


def split_layers(image: Image.Image) -> dict[str, Image.Image]:
    alpha = image.getchannel("A")
    bbox = alpha.getbbox()
    if not bbox:
        raise ValueError("normalized render contains no visible subject")
    left, top, right, bottom = bbox
    width, height = right - left, bottom - top
    center = (left + right) / 2

    aura_alpha = alpha.filter(ImageFilter.GaussianBlur(16))
    aura_alpha = ImageChops.subtract(aura_alpha, alpha.filter(ImageFilter.GaussianBlur(3)))
    aura_alpha = ImageEnhance.Contrast(aura_alpha).enhance(1.8)
    aura = Image.new("RGBA", image.size, (70, 218, 142, 0))
    aura.putalpha(aura_alpha.point(lambda value: min(120, value)))

    detail_mask = Image.new("L", image.size, 0)
    left_mask = Image.new("L", image.size, 0)
    right_mask = Image.new("L", image.size, 0)
    detail_pixels = detail_mask.load()
    left_pixels = left_mask.load()
    right_pixels = right_mask.load()
    detail_limit = top + height * 0.28
    side_start = top + height * 0.20
    for y in range(top, bottom):
        for x in range(left, right):
            if y <= detail_limit:
                detail_pixels[x, y] = 255
            elif y >= side_start and x < center - width * 0.12:
                left_pixels[x, y] = 255
            elif y >= side_start and x > center + width * 0.12:
                right_pixels[x, y] = 255

    allocated = ImageChops.lighter(detail_mask, ImageChops.lighter(left_mask, right_mask))
    body_mask = ImageChops.invert(allocated)
    rear = image.copy()
    rear.putalpha(alpha.point(lambda value: round(value * 0.18)))
    rear = ImageChops.offset(rear, 0, 7)
    return {
        "aura": aura,
        "rear": rear,
        "body": masked(image, body_mask),
        "left": masked(image, left_mask),
        "right": masked(image, right_mask),
        "detail": masked(image, detail_mask),
    }


def atlas_text() -> str:
    lines = ["texture.png", "size:1536,1024", "filter:Linear,Linear", "pma:false"]
    for index, name in enumerate(PARTS):
        x = (index % 3) * 512
        y = (index // 3) * 512
        lines.extend([name, f"bounds:{x},{y},512,512", "offsets:0,0,512,512"])
    return "\n".join(lines) + "\n"


def build_profile(root: Path, source_dir: Path, profile_id: str, source_id: str, name: str) -> None:
    source_path = source_dir / f"{source_id}.png"
    if not source_path.is_file():
        raise FileNotFoundError(source_path)
    normalized = contain_subject(Image.open(source_path))
    layers = split_layers(normalized)

    project_dir = root / "spine-projects" / profile_id
    project_images = project_dir / "images"
    asset_dir = root / "assets" / "spine" / profile_id
    project_images.mkdir(parents=True, exist_ok=True)
    asset_dir.mkdir(parents=True, exist_ok=True)

    normalized.save(project_dir / "card-reference.png")
    normalized.save(project_dir / "assembly-reference.png")
    texture = Image.new("RGBA", (1536, 1024), (0, 0, 0, 0))
    manifest_parts = []
    for index, part_name in enumerate(PARTS):
        layer = layers[part_name]
        layer.save(project_images / f"{part_name}.png")
        texture.alpha_composite(layer, ((index % 3) * 512, (index // 3) * 512))
        manifest_parts.append({"name": part_name, "file": f"{part_name}.png", "width": 512, "height": 512})
    (project_images / "parts.json").write_text(json.dumps({
        "source": source_path.as_posix(), "sheetSize": [512, 512], "layout": [3, 2], "parts": manifest_parts
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    skeleton = json.loads((root / "spine-projects" / "sina.swan-messenger" / "source-skeleton.json").read_text(encoding="utf-8"))
    skeleton["skeleton"]["spine"] = "4.2.43"
    skeleton["skeleton"]["images"] = "./images/"
    skeleton["skeleton"]["name"] = name
    skeleton_json = json.dumps(skeleton, ensure_ascii=False, separators=(",", ":")) + "\n"
    (project_dir / "source-skeleton.json").write_text(skeleton_json, encoding="utf-8")
    (asset_dir / "skeleton.json").write_text(skeleton_json, encoding="utf-8")
    (asset_dir / "skeleton.atlas").write_text(atlas_text(), encoding="utf-8")
    texture.save(asset_dir / "texture.png", optimize=True)
    normalized.convert("RGB").save(asset_dir / "preview.webp", "WEBP", quality=88, method=6)


def main() -> int:
    args = parse_args()
    root = args.project_root.resolve()
    for profile_id, source_id, name in PROFILES:
        build_profile(root, args.source_dir.resolve(), profile_id, source_id, name)
        print(f"{profile_id}: Spine asset bundle built")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
