"""Verify the locally packed Razor Class Library against the shared runtime."""

from pathlib import Path
import xml.etree.ElementTree as ET
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "TripousJS.Assets"
WEB = ASSETS / "wwwroot"
VERSION = (ROOT / "VERSION").read_text(encoding="utf-8").strip()
PACKAGE = ASSETS / "bin" / "Release" / f"TripousJS.{VERSION}.nupkg"


def verify():
    expected = {}
    for pattern in ("js/*.js", "css/*.css", "images/icons/**/*.svg"):
        for path in WEB.glob(pattern):
            expected["staticwebassets/" + path.relative_to(WEB).as_posix()] = path

    with ZipFile(PACKAGE) as package:
        metadata = ET.fromstring(package.read("TripousJS.nuspec")).find("{*}metadata")
        for field, value in (("id", "TripousJS"), ("version", VERSION), ("license", "MIT"),
                             ("readme", "README.md"), ("icon", "Tripous.jpg")):
            if metadata.findtext("{*}" + field) != value:
                raise ValueError(f"Unexpected NuGet {field}, expected {value}")
        if metadata.find(".//{*}dependency") is not None:
            raise ValueError("Unexpected NuGet dependency")

        actual = {name for name in package.namelist() if name.startswith("staticwebassets/")}
        if actual != set(expected):
            raise ValueError(f"Unexpected or missing assets: {sorted(actual ^ set(expected))}")
        files = {"README.md": ASSETS / "nuget.md", "LICENSE": ROOT / "LICENSE",
                 "Tripous.jpg": ASSETS / "Tripous.jpg"}
        for name, path in {**files, **expected}.items():
            if package.read(name) != path.read_bytes():
                raise ValueError(f"Package content differs from {path}")
        print(f"Verified {PACKAGE.name} with {len(actual)} runtime assets")


if __name__ == "__main__":
    verify()
