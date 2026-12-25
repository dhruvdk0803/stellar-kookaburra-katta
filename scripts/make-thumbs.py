"""Small WebP copies of the shop's own product photos, for cards and lists.

Run from the project folder after adding files under public/images:
    python scripts/make-thumbs.py
Only new or changed photos are processed. Needs Pillow (pip install pillow).
The site falls back to the original photo when a small copy is missing.
"""
import os
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image

ROOT = Path("public/images")
OUT = ROOT / "thumbs"
FOLDERS = ["products", "apollo", "ebco", "jivanjor", "categories"]
SIZE = 520


def make(path: Path) -> int:
    target = OUT / path.relative_to(ROOT).with_suffix(".webp")
    if target.exists() and target.stat().st_mtime >= path.stat().st_mtime:
        return 0
    target.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(path) as image:
        has_alpha = image.mode in ("RGBA", "LA", "P")
        image = image.convert("RGBA" if has_alpha else "RGB")
        image.thumbnail((SIZE, SIZE), Image.LANCZOS)
        image.save(target, "WEBP", quality=76, method=4)
    return 1


if __name__ == "__main__":
    photos = [p for folder in FOLDERS for p in (ROOT / folder).rglob("*") if p.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}]
    clashes = len(photos) - len({p.with_suffix("") for p in photos})
    # Leave a couple of cores free so the computer stays usable.
    with ProcessPoolExecutor(max(1, min(4, (os.cpu_count() or 2) - 1))) as pool:
        made = sum(pool.map(make, photos, chunksize=8))
    size = sum(p.stat().st_size for p in OUT.rglob("*.webp")) / 1048576
    print(f"{made} made, {len(photos)} photos, {size:.1f} MB of small copies, {clashes} name clashes")
