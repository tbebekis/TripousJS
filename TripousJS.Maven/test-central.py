"""Verify the local Central bundle against the build output and an expected GPG key."""

import argparse
import hashlib
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from zipfile import ZipFile

MODULE = Path(__file__).resolve().parent
TARGET = MODULE / "target"
VERSION = (MODULE.parent / "VERSION").read_text().strip()
PREFIX = f"io/github/tbebekis/tripous-js/{VERSION}/"
ALGORITHMS = ("md5", "sha1", "sha256", "sha512")


def verify_signature(signature, payload, fingerprint, env):
    result = subprocess.run(
        ["gpg", "--batch", "--no-auto-key-retrieve", "--status-fd=1", "--verify", signature, "-"],
        input=payload, env=env, stdout=subprocess.PIPE, check=True)
    for line in result.stdout.splitlines():
        if line.startswith(b"[GNUPG:] VALIDSIG "):
            fields = line.split()
            # GPG reports the signing key first and its primary key last.
            if fingerprint.upper().encode() in (fields[2], fields[-1]):
                return
    raise ValueError(f"Unexpected signing key for {signature.name}")


def verify_bundle(path, fingerprint, env):
    files = {f"tripous-js-{VERSION}.pom": TARGET / ".flattened-pom.xml"}
    for suffix in ("", "-sources", "-javadoc"):
        name = f"tripous-js-{VERSION}{suffix}.jar"
        files[name] = TARGET / name

    suffixes = ["", ".asc"] + ["." + algorithm for algorithm in ALGORITHMS]
    expected = {PREFIX + name + suffix for name in files for suffix in suffixes}
    with ZipFile(path) as archive, tempfile.TemporaryDirectory() as folder:
        if sorted(archive.namelist()) != sorted(expected):
            raise ValueError("Unexpected, missing or duplicate files in the Central bundle")
        for name, local in files.items():
            payload = archive.read(PREFIX + name)
            if payload != local.read_bytes():
                raise ValueError(f"Bundle differs from build output for {name}")
            for algorithm in ALGORITHMS:
                checksum = archive.read(PREFIX + name + "." + algorithm).strip()
                if checksum != hashlib.new(algorithm, payload).hexdigest().encode():
                    raise ValueError(f"Invalid {algorithm} checksum for {name}")
            signature = Path(folder) / (name + ".asc")
            signature.write_bytes(archive.read(PREFIX + signature.name))
            verify_signature(signature, payload, fingerprint, env)
    print(f"Verified TripousJS {VERSION} bundle, four signatures and sixteen checksums")


def dry_run(bundle):
    subprocess.run([sys.executable, MODULE.parent / "Tools/version.py", "check"], check=True)
    with tempfile.TemporaryDirectory() as folder:
        root = Path(folder)
        home = root / "keys"
        home.mkdir(mode=0o700)
        settings = root / "settings.xml"
        settings.write_text("<settings/>")
        env = dict(os.environ, GNUPGHOME=str(home))
        try:
            subprocess.run(["gpg", "--batch", "--pinentry-mode", "loopback", "--passphrase", "",
                            "--quick-generate-key", "TripousJS test <test@example.invalid>",
                            "rsa2048", "sign", "1d"], env=env, check=True)
            keys = subprocess.check_output(["gpg", "--batch", "--with-colons", "--list-secret-keys"],
                                           env=env, text=True)
            fingerprint, = [line.split(":")[9] for line in keys.splitlines() if line.startswith("fpr:")]
            subprocess.run(["mvn", "-B", "-ntp", "-s", settings, "-f", MODULE / "pom.xml",
                            "-Prelease,central", f"-Drevision={VERSION}", f"-Dgpg.keyname={fingerprint}",
                            f"-Dmaven.repo.local={root / 'repo'}", "clean", "deploy"], env=env, check=True)
            subprocess.run([sys.executable, MODULE / "test-package.py"], check=True)
            verify_bundle(bundle, fingerprint, env)
        finally:
            subprocess.run(["gpgconf", "--kill", "gpg-agent"], env=env, check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--dry-run", action="store_true", help="build and verify using a disposable test key")
    mode.add_argument("--verify", metavar="FINGERPRINT", help="verify an existing ZIP with the expected key")
    args = parser.parse_args()
    bundle = TARGET / "central-publishing/central-bundle.zip"
    if args.dry_run:
        dry_run(bundle)
    else:
        verify_bundle(bundle, args.verify, os.environ)
