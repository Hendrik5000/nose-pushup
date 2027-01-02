"""Validate the APK and AAB built from the same native Expo project."""
from pathlib import Path
from zipfile import ZipFile
import json

root = Path(__file__).resolve().parent
build = root / "android/app/build"
config = json.loads((root / "app.json").read_text())["expo"]["android"]
assert config["package"] == "app.lovable.nosypushup"
bundle = (build / "generated/assets/createBundleReleaseJsAndAssets/index.android.bundle").read_bytes()
for suffix, prefix in [("apk", ""), ("bundle", "base/")]:
    ext = "apk" if suffix == "apk" else "aab"
    path = build / f"outputs/{suffix}/release/app-release.{ext}"
    with ZipFile(path) as archive:
        assert archive.read(prefix + "assets/index.android.bundle") == bundle
        libs = [f for f in archive.namelist() if f.endswith(".so")]
        assert {f.split("/")[-2] for f in libs} == {"arm64-v8a"}
        assert any(f.endswith("libexpo-modules-core.so") for f in libs)
        found = set()
        spotlight_copy_found = False
        for file in archive.namelist():
            data = archive.read(file).lower()
            for word in ("neonhain", "city-drive"):
                assert word not in file.lower() and word.encode() not in data and word.encode("utf-16le") not in data, file
            if file.endswith(".dex"):
                found.update(x for x in [b"alolivefog", b"alohealth", b"alotextpicker", b"alolivetimer", b"readextendedtoday", b"getnotificationreadiness", b"opennotificationsettings"] if x in data)
                spotlight_copy_found |= b"copyresult" in data
        assert len(found) == 7, "Native health/fog/text/live timer modules or settings methods missing"
        assert spotlight_copy_found, "Native Spotlight clipboard method missing"
        print(path.name, "verified")
