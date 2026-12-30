"""Synchronize TripousJS runtime and Maven versions without creating a release."""

import argparse
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
VERSION = ROOT / "VERSION"
ASSETS = ROOT / "TripousJS.Assets"
SOURCE = ASSETS / "js-src/tp/00-core.js"
BUNDLE = ASSETS / "wwwroot/js/tp.js"
MAVEN = ROOT / "TripousJS.Maven"
ASSIGNMENT = re.compile(r'^tp\.Version = "([^"\r\n]*)";$', re.MULTILINE)


def validate(value):
    if not re.fullmatch(r"(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}", value):
        raise ValueError(f"Expected MAJOR.MINOR.PATCH without leading zeros, got {value!r}")
    return value


def assignment(path):
    text = path.read_text(encoding="utf-8")
    matches = ASSIGNMENT.findall(text)
    if len(matches) != 1:
        raise ValueError(f"Expected one tp.Version assignment in {path}")
    return text, matches[0]


def maven(command, version):
    subprocess.run([sys.executable, MAVEN / "version.py", command, version],
                   cwd=ROOT, check=True)


def check(tag=None):
    value = VERSION.read_text(encoding="utf-8")
    version = validate(value[:-1] if value.endswith("\n") else value)
    if tag is not None and tag != "v" + version:
        raise ValueError(f"Release tag must be v{version}, got {tag!r}")
    for path in (SOURCE, BUNDLE):
        _, actual = assignment(path)
        if actual != version:
            raise ValueError(f"{path} has tp.Version {actual!r}, expected {version}")
    maven("check", version)
    print(f"TripousJS {version} verified")


def set_version(version):
    validate(version)
    text, _ = assignment(SOURCE)
    original = {path: path.read_bytes() for path in
                (VERSION, SOURCE, BUNDLE, MAVEN / "pom.xml")}
    try:
        SOURCE.write_bytes(ASSIGNMENT.sub(f'tp.Version = "{version}";', text).encode())
        with TemporaryDirectory() as output:
            subprocess.run(["dotnet", "run", "--project", "Tools/TripousWebBundler", "--",
                            "--source", "TripousJS.Assets/js-src", "--output", output,
                            "--extension", "js"], cwd=ROOT, check=True)
            BUNDLE.write_bytes((Path(output) / "tp.js").read_bytes())
        maven("set", version)
        VERSION.write_bytes((version + "\n").encode())
        check()
    except (Exception, KeyboardInterrupt):
        for path, content in original.items():
            if not path.exists() or path.read_bytes() != content:
                path.write_bytes(content)
        raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("check").add_argument("--tag", help="expected release tag, e.g. v1.0.0")
    commands.add_parser("set").add_argument("version")
    args = parser.parse_args()
    if args.command == "check":
        check(args.tag)
    else:
        set_version(args.version)


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        sys.exit(f"Version error: {error}")
