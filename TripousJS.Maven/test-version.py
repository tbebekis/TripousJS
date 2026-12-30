"""Exercise the Maven version command in a disposable module directory."""

from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

MODULE = Path(__file__).resolve().parent


class VersionTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.module = self.root / "TripousJS.Maven"
        self.module.mkdir()
        shutil.copyfile(MODULE / "version.py", self.module / "version.py")
        self.pom = self.module / "pom.xml"
        self.original = b"""<project xmlns="http://maven.apache.org/POM/4.0.0">
    <version>${revision}</version>
    <properties>
        <revision>1.0.0-SNAPSHOT</revision>
    </properties>
    <!-- Preserve unrelated text such as 1.0.0-SNAPSHOT. -->
</project>
""".replace(b"\n", b"\r\n")
        self.pom.write_bytes(self.original)

    def invoke(self, action, version, success):
        before = self.pom.stat().st_mtime_ns, self.pom.read_bytes()
        result = subprocess.run([sys.executable, "TripousJS.Maven/version.py", action, version],
                                cwd=self.root, capture_output=True, text=True)
        self.assertEqual(result.returncode == 0, success, result.stderr)
        if action == "check" or not success:
            self.assertEqual(before, (self.pom.stat().st_mtime_ns, self.pom.read_bytes()))

    def test_round_trip(self):
        self.invoke("check", "1.0.0", True)
        self.invoke("check", "12.0.34", False)
        self.invoke("set", "12.0.34", True)
        self.assertEqual(self.pom.read_bytes(), self.original.replace(b"1.0.0", b"12.0.34", 1))
        self.invoke("check", "12.0.34", True)
        self.invoke("set", "1.0.0", True)
        self.assertEqual(self.pom.read_bytes(), self.original)

    def test_invalid_versions(self):
        for version in ("", "1.0", "1.2.3.4", "v1.0.0", "1.0.0-SNAPSHOT", "01.2.3", "1.02.3",
                        "1.2.03", "1.2.3\n", "1.2.3+build", "1.0.0-rc.1"):
            with self.subTest(version=version):
                self.invoke("set", version, False)

    def test_invalid_pom(self):
        revision = b"<revision>1.0.0-SNAPSHOT</revision>"
        for content in (self.original.replace(revision, b""), self.original.replace(revision, revision * 2),
                        self.original.replace(b"${revision}", b"1.0.0"), b"<project>"):
            with self.subTest(content=content):
                self.pom.write_bytes(content)
                self.invoke("check", "1.0.0", False)
                self.invoke("set", "1.2.3", False)


if __name__ == "__main__":
    unittest.main()
