from pathlib import Path
from PIL import Image, ImageOps

IMAGE_DIR = Path("farooj-alshifa/images")
MAX_EDGE = 1900
QUALITY = 86

# Convert every supplied source image (including the earlier logo / restaurant
# assets) to an optimized WebP while preserving its original aspect ratio.
for source in sorted(IMAGE_DIR.iterdir()):
    if source.suffix.lower() not in {".png", ".jpg", ".jpeg"}:
        continue
    with Image.open(source) as opened:
        image = ImageOps.exif_transpose(opened)
        if image.mode not in ("RGB", "RGBA"):
            image = image.convert("RGBA" if "A" in image.getbands() else "RGB")
        image.thumbnail((MAX_EDGE, MAX_EDGE), Image.Resampling.LANCZOS)
        destination = source.with_suffix(".webp")
        image.save(destination, "WEBP", quality=QUALITY, method=6)
        print(f"{source.name} -> {destination.name}: {image.width}x{image.height}")
