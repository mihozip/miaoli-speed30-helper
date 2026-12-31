"""建立可直接解壓載入的苗栗版安裝包。"""
from pathlib import Path
import json
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
VERSION = json.loads((ROOT / "speed30-helper/manifest.json").read_text(encoding="utf-8"))["version"]
OUTPUT = ROOT / f"speed30-helper-miaoli-v{VERSION}.zip"
INCLUDE = [
    "LICENSE", "README.md", "INSTALL.md", "USER-GUIDE.md", "SECURITY.md", "PRIVACY.md",
    "THIRD-PARTY-NOTICES.md", "CHANGELOG.md", "docs/TEST-REPORT.md",
    "docs/PENDING-VERIFICATION.md",
]
files = sorted((ROOT / "speed30-helper").rglob("*"))
files = [path for path in files if path.is_file()]
files += [ROOT / name for name in INCLUDE]
with ZipFile(OUTPUT, "w", ZIP_DEFLATED) as archive:
    for path in files:
        archive.write(path, path.relative_to(ROOT).as_posix())
print(f"{OUTPUT.name}: {len(files)} files, {OUTPUT.stat().st_size} bytes")
