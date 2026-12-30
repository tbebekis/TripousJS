"""Check or update the Maven development revision for a plain TripousJS version."""

import argparse
from pathlib import Path
import re
import sys
import xml.etree.ElementTree as ET

POM = Path(__file__).resolve().with_name("pom.xml")
NS = {"m": "http://maven.apache.org/POM/4.0.0"}


def synchronize(command, version):
    if not re.fullmatch(r"(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}", version):
        raise ValueError(f"Expected MAJOR.MINOR.PATCH without leading zeros, got {version!r}")

    data = POM.read_bytes()
    project = ET.fromstring(data)
    if project.findtext("m:version", namespaces=NS) != "${revision}":
        raise ValueError("Expected project version ${revision} in pom.xml")
    revisions = project.findall("m:properties/m:revision", NS)
    if len(revisions) != 1 or len(project.findall(".//m:revision", NS)) != 1:
        raise ValueError("Expected exactly one project revision in pom.xml")

    # Preserve the original XML formatting, comments and line endings.
    matches = list(re.finditer(rb"<revision>([^<]*)</revision>", data))
    actual = revisions[0].text or ""
    if len(matches) != 1 or matches[0].group(1) != actual.encode():
        raise ValueError("Expected one plain <revision> value in pom.xml")

    expected = version + "-SNAPSHOT"
    if actual == expected:
        return
    if command == "check":
        raise ValueError(f"Found Maven revision {actual!r}, expected {expected}")
    start, end = matches[0].span(1)
    POM.write_bytes(data[:start] + expected.encode() + data[end:])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("check", "set"))
    parser.add_argument("version", help="plain release version, e.g. 1.0.0")
    args = parser.parse_args()
    try:
        synchronize(args.command, args.version)
    except (OSError, ValueError, ET.ParseError) as error:
        sys.exit(f"Maven version error: {error}")
