"""建立 Chrome Web Store / Microsoft Edge Add-ons 專用上架封裝包（manifest.json 位於 ZIP 根目錄）。"""
from pathlib import Path
import json
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
EXT_DIR = ROOT / "speed30-helper"
MANIFEST = json.loads((EXT_DIR / "manifest.json").read_text(encoding="utf-8"))
VERSION = MANIFEST["version"]
OUT_DIR = ROOT / "store-assets"
OUT_DIR.mkdir(parents=True, exist_ok=True)
OUTPUT = OUT_DIR / f"speed30-helper-miaoli-v{VERSION}-store.zip"

files = sorted(p for p in EXT_DIR.rglob("*") if p.is_file())
with ZipFile(OUTPUT, "w", ZIP_DEFLATED) as archive:
    for path in files:
        rel = path.relative_to(EXT_DIR).as_posix()
        archive.write(path, rel)

with ZipFile(OUTPUT, "r") as check:
    names = check.namelist()
    assert "manifest.json" in names, "商店 ZIP 根目錄缺少 manifest.json"

print(f"{OUTPUT.relative_to(ROOT).as_posix()}: {len(files)} files, {OUTPUT.stat().st_size} bytes (manifest.json at root)")
