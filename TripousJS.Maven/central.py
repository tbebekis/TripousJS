"""Release checks, immutable submission records and manual Central validation."""

import argparse
import base64
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import tempfile
import time
from urllib.parse import urlencode
from zipfile import ZipFile

MODULE = Path(__file__).resolve().parent
ROOT = MODULE.parent
REPO = "tbebekis/TripousJS"
SIGNER = "ED66D5643E8F6EA3C6DBA3D795D2FFD9A18809F4"
ARTIFACT = "tripous-js"
GROUP = "io.github.tbebekis"
UUID = re.compile(r"[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def validate_event(env, event, version):
    release = event.get("release", {})
    tag = env["RELEASE_TAG"]
    sha = env["COMMIT_SHA"]
    require(env["GITHUB_REPOSITORY"] == REPO and event["repository"]["full_name"] == REPO,
            "Unexpected repository")
    require(env["GITHUB_EVENT_NAME"] == "release" and event["action"] == "published"
            and release.get("draft") is False and release.get("prerelease") is False,
            "Only published stable releases are eligible")
    require(re.fullmatch(r"(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}", version)
            and tag == "v" + version == release["tag_name"] and env["GITHUB_REF"] == "refs/tags/" + tag,
            "Release tag, ref and VERSION must match")
    require(re.fullmatch("[0-9a-f]{40}", sha) and sha == env["GITHUB_SHA"], "Unexpected event SHA")


def guard():
    env = os.environ
    validate_event(env, json.loads(Path(env["GITHUB_EVENT_PATH"]).read_text()), version())
    require(version() != "1.0.0", "Version 1.0.0 was released manually. Never resubmit it.")
    ref = env["GITHUB_REF"]
    sha = env["COMMIT_SHA"]
    head = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
    lines = subprocess.check_output(["git", "ls-remote", "--exit-code", f"https://github.com/{REPO}.git",
                                     ref, ref + "^{}"], text=True).splitlines()
    refs = {name: commit for commit, name in (line.split() for line in lines)}
    require(ref in refs and refs.get(ref + "^{}", refs[ref]) == head == sha, "Release tag or checkout moved")
    subprocess.run([sys.executable, ROOT / "Tools/version.py", "check", "--tag", env["RELEASE_TAG"]], check=True)


def version():
    return (ROOT / "VERSION").read_text().strip()


def build(path, fingerprint, private_key, passphrase):
    require(private_key and passphrase, "Missing signing credentials")
    with tempfile.TemporaryDirectory() as folder:
        home = Path(folder)
        env = dict(os.environ, GNUPGHOME=folder)
        settings = home / "settings.xml"
        settings.write_text("<settings/>")
        try:
            subprocess.run(["gpg", "--batch", "--quiet", "--import"], env=env, input=private_key, check=True)
            keys = subprocess.check_output(["gpg", "--batch", "--with-colons", "--list-secret-keys"],
                                           env=env, text=True)
            require([line.split(":")[9] for line in keys.splitlines() if line.startswith("fpr:")] == [fingerprint],
                    "Unexpected CI signing key")
            subprocess.run(["mvn", "-B", "-ntp", "-s", settings, "-f", MODULE / "pom.xml",
                            "-Prelease,central", "-Drevision=" + version(), "-Dgpg.keyname=" + fingerprint,
                            "-Dmaven.repo.local=" + str(home / "repo"), "clean", "deploy"],
                           env=dict(env, MAVEN_GPG_PASSPHRASE=passphrase), check=True)
            subprocess.run([sys.executable, MODULE / "test-package.py"], env=env, check=True)
            subprocess.run([sys.executable, MODULE / "test-central.py", "--verify", fingerprint], env=env, check=True)
            path.write_bytes((MODULE / "target/central-publishing/central-bundle.zip").read_bytes())
        finally:
            subprocess.run(["gpgconf", "--kill", "gpg-agent"], env=env, check=True)


def request(host, method, path, body=None, headers=None):
    # Never follow redirects with credentials or retry a submission.
    connection = http.client.HTTPSConnection(host, timeout=60)
    try:
        connection.request(method, path, body, headers or {})
        response = connection.getresponse()
        return response.status, response.read()
    finally:
        connection.close()


def published(bundle, release):
    prefix = f"{GROUP.replace('.', '/')}/{ARTIFACT}/{release}/{ARTIFACT}-{release}"
    found = []
    with ZipFile(bundle) as archive:
        for suffix in (".pom", ".jar", "-sources.jar", "-javadoc.jar"):
            name = prefix + suffix
            code, content = request("repo.maven.apache.org", "GET", "/maven2/" + name)
            require(code == 404 or (code == 200 and content == archive.read(name)),
                    "Cannot confirm identical publication for " + name)
            found.append(code == 200)
    require(all(found) or not any(found), "Partial publication. Review Central before continuing.")
    return all(found)


def portal(endpoint, query, body=b"", content_type="application/octet-stream"):
    username, password = os.environ["CENTRAL_USERNAME"], os.environ["CENTRAL_PASSWORD"]
    require(username and password, "Missing Portal token")
    auth = base64.b64encode(f"{username}:{password}".encode()).decode()
    require(endpoint in ("status", "upload"), "Unsupported Portal operation")
    code, content = request("central.sonatype.com", "POST", "/api/v1/publisher/" + endpoint + "?" + urlencode(query),
                            body, {"Authorization": "Bearer " + auth, "Content-Type": content_type})
    require(code == (201 if endpoint == "upload" else 200), f"Portal {endpoint} returned HTTP {code}. Review deployment.")
    return content


def upload(data, name):
    boundary = secrets.token_hex(24)
    header = (f'--{boundary}\r\nContent-Disposition: form-data; name="bundle"; filename="central-bundle.zip"\r\n'
              'Content-Type: application/octet-stream\r\n\r\n')
    body = header.encode() + data + f"\r\n--{boundary}--\r\n".encode()
    result = portal("upload", {"name": name, "publishingType": "USER_MANAGED"}, body,
                    "multipart/form-data; boundary=" + boundary).decode().strip()
    require(UUID.fullmatch(result), "Uncertain submission. Inspect the Portal before any further action.")
    return result


def poll(deployment, name, attempts=40):
    for attempt in range(attempts):
        if attempt:
            time.sleep(15)
        result = json.loads(portal("status", {"id": deployment}))
        require(result["deploymentId"] == deployment and result["deploymentName"] == name, "Deployment mismatch")
        state = result["deploymentState"]
        if state in ("VALIDATED", "PUBLISHED"):
            return state
        require(state in ("PENDING", "VALIDATING", "PUBLISHING"),
                "Validation failed or unknown status. Inspect the Portal.")
        print(state, flush=True)
    raise TimeoutError("Validation timeout. Re-run the failed job to resume this deployment.")


def recovery_mode(records, run_id, attempt, sha):
    if not any(records):
        require(attempt == 1, "Missing recovery data on retry. Inspect the original run and Portal.")
        return "new"
    for items in records:
        require(len(items) == 1, "Incomplete or ambiguous submission. Review the Portal, do not resubmit.")
        item = items[0]
        require(not item["expired"] and item["workflow_run"]["id"] == run_id
                and item["workflow_run"]["head_sha"] == sha, "Expired or conflicting release history")
    return "resume"


class Submission:
    def __init__(self, folder, release, sha):
        self.folder = folder
        self.release = release
        self.sha = sha
        self.bundle = folder / "central-bundle.zip"
        self.manifest = folder / "bundle.json"
        self.receipt = folder / "receipt.json"
        self.name = f"{GROUP}:{ARTIFACT}:{release} {sha}"

    def identity(self):
        return {"version": self.release, "commit": self.sha,
                "sha256": hashlib.sha256(self.bundle.read_bytes()).hexdigest()}

    def check(self):
        identity = self.identity()
        require(json.loads(self.manifest.read_text()) == identity, "Bundle digest, version or SHA mismatch")
        return identity

    def recover(self):
        names = [f"central-v{self.release}-{kind}" for kind in ("bundle", "receipt")]
        records = []
        for name in names:
            url = f"repos/{REPO}/actions/artifacts?name={name}&per_page=2"
            result = json.loads(subprocess.check_output(["gh", "api", url]))
            require(result["total_count"] == len(result["artifacts"]), "Multiple prior submissions")
            records.append(result["artifacts"])
        run_id = int(os.environ["GITHUB_RUN_ID"])
        mode = recovery_mode(records, run_id, int(os.environ["GITHUB_RUN_ATTEMPT"]), self.sha)
        if mode == "resume":
            for name in names:
                subprocess.run(["gh", "run", "download", str(run_id), "--repo", REPO,
                                "--name", name, "--dir", self.folder], check=True)
            self.deployment()
        with open(os.environ["GITHUB_OUTPUT"], "a") as out:
            print("mode=" + mode, file=out)

    def prepare(self):
        build(self.bundle, SIGNER, os.environ.pop("GPG_PRIVATE_KEY").encode(), os.environ.pop("GPG_PASSPHRASE"))
        self.manifest.write_text(json.dumps(self.identity()))

    def submit(self):
        require(self.release != "1.0.0", "Cannot submit the first release again")
        identity = self.check()
        require(not self.receipt.exists(), "A receipt already exists")
        if published(self.bundle, self.release):
            deployment = "existing"
        else:
            deployment = upload(self.bundle.read_bytes(), self.name)
        with self.receipt.open("x") as stream:
            json.dump(dict(identity, deployment=deployment), stream)
        print("Central deployment", deployment, flush=True)

    def deployment(self):
        identity = self.check()
        receipt = json.loads(self.receipt.read_text())
        deployment = receipt.pop("deployment")
        require(receipt == identity and (deployment == "existing" or UUID.fullmatch(deployment)),
                "Invalid deployment receipt")
        return deployment

    def validate(self):
        deployment = self.deployment()
        state = "PUBLISHED" if deployment == "existing" else poll(deployment, self.name)
        if state == "PUBLISHED":
            require(published(self.bundle, self.release), "Publication not yet visible. Check again later.")
        return state

    def summary(self, state):
        digest = self.identity()["sha256"] if self.bundle.exists() else "unavailable"
        deployment = self.deployment() if self.receipt.exists() else "unknown"
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as stream:
            print(f"### Maven Central {self.release} — {state}\n\n"
                  f"- Commit `{self.sha}`\n- Bundle SHA-256 `{digest}`\n- Deployment `{deployment}`", file=stream)
            if state == "VALIDATED":
                print("\nAwaiting manual publication in the Central Portal.", file=stream)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["guard", "recover", "prepare", "submit", "validate"])
    command = parser.parse_args().command
    if command == "guard":
        guard()
        return
    folder = Path(os.environ["RUNNER_TEMP"]) / "maven-submission"
    folder.mkdir(exist_ok=True)
    job = Submission(folder, version(), os.environ["COMMIT_SHA"])
    if command == "validate":
        state = "Review required"
        try:
            state = job.validate()
        finally:
            job.summary(state)
    elif command == "submit":
        try:
            job.submit()
        except Exception:
            job.summary("Submission uncertain. Inspect the Portal before retrying")
            raise
    elif command == "prepare":
        job.prepare()
    else:
        job.recover()


if __name__ == "__main__":
    main()
