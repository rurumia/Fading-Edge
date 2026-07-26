from pathlib import Path
from PIL import Image


SOURCE = Path("images/battle_map_items.png")
OUTPUT = Path("images/battle_map_items_atlas.png")
CELL_SIZE = 384
PADDING = 16
SOURCE_ROWS = ((0, 400), (400, 800), (800, 1254))
SOURCE_COLUMNS = (
    (0, 320, 610, 900, 1254),
    (0, 320, 630, 900, 1254),
    (0, 330, 660, 990, 1254),
)


def content_box(image: Image.Image, region: tuple[int, int, int, int]) -> tuple[int, int, int, int]:
    crop = image.crop(region)
    alpha = crop.getchannel("A").point(lambda value: 255 if value > 3 else 0)
    bounds = alpha.getbbox()
    if bounds is None:
        raise RuntimeError(f"No visible pixels in source region {region}")
    return (
        region[0] + bounds[0],
        region[1] + bounds[1],
        region[0] + bounds[2],
        region[1] + bounds[3],
    )


def main() -> None:
    source = Image.open(SOURCE).convert("RGBA")
    atlas = Image.new("RGBA", (CELL_SIZE * 4, CELL_SIZE * 4), (0, 0, 0, 0))
    frames = []

    for frame in range(10):
        source_row, column = divmod(frame, 4)
        top, bottom = SOURCE_ROWS[source_row]
        column_edges = SOURCE_COLUMNS[source_row]
        region = (column_edges[column], top, column_edges[column + 1], bottom)
        bounds = content_box(source, region)
        item = source.crop(bounds)
        max_size = CELL_SIZE - PADDING * 2
        scale = min(max_size / item.width, max_size / item.height)
        size = (max(1, round(item.width * scale)), max(1, round(item.height * scale)))
        item = item.resize(size, Image.Resampling.LANCZOS)
        destination = (
            column * CELL_SIZE + (CELL_SIZE - item.width) // 2,
            source_row * CELL_SIZE + (CELL_SIZE - item.height) // 2,
        )
        atlas.alpha_composite(item, destination)
        frames.append((frame, bounds, destination, size))

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    atlas.save(OUTPUT, optimize=True)
    print(f"Wrote {OUTPUT} ({atlas.width}x{atlas.height})")
    for frame, bounds, destination, size in frames:
        print(f"frame {frame}: source={bounds} destination={destination} size={size}")


if __name__ == "__main__":
    main()
