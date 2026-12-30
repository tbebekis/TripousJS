"""Verify the output of a clean release profile build using only Python's standard library."""

from pathlib import Path
import re
import unittest
import xml.etree.ElementTree as ET
from zipfile import ZipFile

MODULE = Path(__file__).resolve().parent
ROOT = MODULE.parent
TARGET = MODULE / "target"
VERSION = (ROOT / "VERSION").read_text().strip()
PREFIX = "META-INF/resources/_content/TripousJS/"
METADATA = "META-INF/maven/io.github.tbebekis/tripous-js/"


class ReleaseTest(unittest.TestCase):
    def archive(self, suffix=""):
        jar = ZipFile(TARGET / f"tripous-js-{VERSION}{suffix}.jar")
        self.addCleanup(jar.close)
        return jar

    def check_payload(self, jar, expected):
        entries = [name for name in jar.namelist() if not name.endswith("/")]
        self.assertCountEqual(entries, [*expected, "META-INF/MANIFEST.MF",
                                        METADATA + "pom.xml", METADATA + "pom.properties"])
        for name, path in expected.items():
            self.assertEqual(jar.read(name), path.read_bytes(), name)

    def test_metadata(self):
        pom = (TARGET / ".flattened-pom.xml").read_bytes()
        project = ET.fromstring(pom)
        self.assertEqual(project.findtext("{*}version"), VERSION)
        self.assertNotIn(b"${", pom)
        for field in ("name", "description", "url", "licenses/license/name", "licenses/license/url",
                      "developers/developer/name", "developers/developer/url",
                      "scm/connection", "scm/developerConnection", "scm/url"):
            self.assertTrue(project.findtext("{*}" + field.replace("/", "/{*}")), field)
        for suffix in ("", "-sources", "-javadoc"):
            jar = self.archive(suffix)
            self.assertEqual(jar.read(METADATA + "pom.xml"), pom)
            self.assertIn("version=" + VERSION, jar.read(METADATA + "pom.properties").decode().splitlines())

    def test_sources(self):
        source = ROOT / "TripousJS.Assets/js-src"
        expected = {p.relative_to(ROOT).as_posix(): p for p in source.rglob("*.js")}
        self.assertTrue(expected)
        expected["LICENSE"] = ROOT / "LICENSE"
        self.check_payload(self.archive("-sources"), expected)

    def test_runtime(self):
        root = ROOT / "TripousJS.Assets/wwwroot"
        expected = {PREFIX + p.relative_to(root).as_posix(): p
                    for pattern in ("js/*.js", "css/*.css", "images/icons/**/*.svg") for p in root.glob(pattern)}
        expected["META-INF/LICENSE"] = ROOT / "LICENSE"
        self.check_payload(self.archive(), expected)

    def test_guide(self):
        jar = self.archive("-javadoc")
        self.check_payload(jar, {"index.html": TARGET / "guide/index.html", "LICENSE": ROOT / "LICENSE"})
        guide = jar.read("index.html").decode()
        self.assertEqual(guide.replace("\r\n", "\n"), (MODULE / "docs/index.html").read_text().replace("@project.version@", VERSION))
        self.assertIn(f"&lt;version&gt;{VERSION}&lt;/version&gt;", guide)
        runtime = self.archive()
        paths = re.findall(r'(?:src|href)="(_content/[^"]+)"', guide)
        self.assertTrue(paths)
        for path in paths:
            self.assertIn("META-INF/resources/" + path, runtime.namelist())


if __name__ == "__main__":
    unittest.main()
