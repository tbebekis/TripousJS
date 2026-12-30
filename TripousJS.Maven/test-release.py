"""Offline release fixtures. No GitHub or Central credentials or network access."""

import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

import central

SHA = "a" * 40
TAG = "v1.2.3"
ID = "28570f16-da32-4c14-bd2e-c1acc0782365"


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.job = central.Submission(self.root, "1.2.3", SHA)
        self.event = {"action": "published", "repository": {"full_name": central.REPO},
                      "release": {"tag_name": TAG, "draft": False, "prerelease": False}}
        self.env = {"GITHUB_EVENT_NAME": "release", "GITHUB_REPOSITORY": central.REPO,
                    "RELEASE_TAG": TAG, "COMMIT_SHA": SHA, "GITHUB_SHA": SHA, "GITHUB_REF": "refs/tags/" + TAG,
                    "GITHUB_RUN_ID": "42", "GITHUB_RUN_ATTEMPT": "1", "GITHUB_OUTPUT": str(self.root / "output"),
                    "GITHUB_EVENT_PATH": str(self.root / "event"), "GITHUB_STEP_SUMMARY": str(self.root / "summary"),
                    "CENTRAL_USERNAME": "test", "CENTRAL_PASSWORD": "fixture"}
        self.env_patch = patch.dict(os.environ, self.env, clear=True)
        self.env_patch.start()
        self.addCleanup(self.env_patch.stop)
        self.http = self.mock("request")
        self.mock("time.sleep")
        self.mock("subprocess.run")
        self.command = self.mock("subprocess.check_output")
        self.files = {"io/github/tbebekis/tripous-js/1.2.3/tripous-js-1.2.3" + ext: ext.encode()
                      for ext in (".pom", ".jar", "-sources.jar", "-javadoc.jar")}
        with ZipFile(self.job.bundle, "w") as archive:
            for name, data in self.files.items():
                archive.writestr(name, data)
        self.job.manifest.write_text(json.dumps(self.job.identity()))

    def mock(self, name):
        handle = patch("central." + name)
        self.addCleanup(handle.stop)
        return handle.start()

    def status(self, state):
        return 200, json.dumps({"deploymentState": state, "deploymentId": ID, "deploymentName": self.job.name}).encode()

    def test_release_only(self):
        central.validate_event(self.env, self.event, "1.2.3")
        for key, value in (("GITHUB_EVENT_NAME", "push"), ("GITHUB_EVENT_NAME", "pull_request"),
                           ("GITHUB_EVENT_NAME", "workflow_dispatch"), ("GITHUB_SHA", "b" * 40),
                           ("GITHUB_REF", "refs/heads/" + TAG), ("GITHUB_REPOSITORY", "other/repo"),
                           ("RELEASE_TAG", "v2.0.0")):
            with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                central.validate_event({**self.env, key: value}, self.event, "1.2.3")
        for change in ({"draft": True}, {"prerelease": True}, {"tag_name": "v1.2.4"}):
            event = dict(self.event, release={**self.event["release"], **change})
            with self.assertRaises(ValueError):
                central.validate_event(self.env, event, "1.2.3")
        for version in ("1.2.3-rc", "01.2.3", "1.2.4"):
            with self.assertRaises(ValueError):
                central.validate_event(self.env, self.event, version)

    @patch("central.version", return_value="1.2.3")
    def test_annotated_lightweight_and_moved_tag(self, version):
        Path(self.env["GITHUB_EVENT_PATH"]).write_text(json.dumps(self.event))
        ref = self.env["GITHUB_REF"]
        self.command.side_effect = [SHA, f"{SHA} {ref}", SHA, f"abc {ref}\n{SHA} {ref}^{{}}", SHA, f"abc {ref}"]
        central.guard()
        central.guard()
        with self.assertRaises(ValueError):
            central.guard()

    def test_submit_once_and_validate(self):
        self.http.side_effect = [(404, b"")] * 4 + [(201, ID.encode()), self.status("PENDING"),
                                 self.status("VALIDATING"), self.status("VALIDATED")]
        self.job.submit()
        self.assertEqual(self.job.deployment(), ID)
        self.assertEqual(self.job.validate(), "VALIDATED")
        calls = self.http.call_args_list
        self.assertEqual(len(calls), 8)
        host, method, url, body, headers = calls[4].args
        self.assertEqual((host, method), ("central.sonatype.com", "POST"))
        self.assertTrue(url.startswith("/api/v1/publisher/upload?"))
        self.assertIn("publishingType=USER_MANAGED", url)
        self.assertIn(b'name="bundle"; filename="central-bundle.zip"', body)
        self.assertIn(self.job.bundle.read_bytes(), body)
        self.assertEqual(headers["Authorization"], "Bearer dGVzdDpmaXh0dXJl")
        for call in calls[5:]:
            self.assertEqual(call.args[1:3], ("POST", "/api/v1/publisher/status?id=" + ID))
        with self.assertRaises(ValueError):
            self.job.submit()

    def test_resume_after_poll_failure(self):
        self.http.side_effect = [(404, b"")] * 4 + [(201, ID.encode()), TimeoutError(), self.status("VALIDATED")]
        self.job.submit()
        with self.assertRaises(TimeoutError):
            self.job.validate()
        os.environ["GITHUB_RUN_ATTEMPT"] = "2"
        item = {"expired": False, "workflow_run": {"id": 42, "head_sha": SHA}}
        self.command.return_value = json.dumps({"total_count": 1, "artifacts": [item]})
        self.job.recover()
        self.assertEqual((self.root / "output").read_text(), "mode=resume\n")
        self.assertEqual(self.job.validate(), "VALIDATED")
        self.assertEqual(self.http.call_count, 7)
        self.job.summary("VALIDATED")
        summary = (self.root / "summary").read_text()
        for value in (ID, SHA, "1.2.3", self.job.identity()["sha256"], "VALIDATED"):
            self.assertIn(value, summary)

    def test_missing_or_conflicting_recovery(self):
        item = {"expired": False, "workflow_run": {"id": 42, "head_sha": SHA}}
        self.assertEqual(central.recovery_mode([[], []], 42, 1, SHA), "new")
        for records in ([[], []], [[item], []], [[], [item]], [[item, item], [item]],
                        [[dict(item, expired=True)], [item]]):
            with self.assertRaises(ValueError):
                central.recovery_mode(records, 42, 2, SHA)
        for run, sha in ((41, SHA), (42, "b" * 40)):
            with self.assertRaises(ValueError):
                central.recovery_mode([[item], [item]], run, 2, sha)

    def test_ambiguous_submission(self):
        for result in (TimeoutError(), (201, b"unknown"), (503, b"error"), (401, b"bad token")):
            self.http.side_effect = [(404, b"")] * 4 + [result]
            with self.assertRaises((ValueError, TimeoutError)):
                self.job.submit()
            self.assertFalse(self.job.receipt.exists())

    def test_conflict_and_unknown_status(self):
        for response in ((500, b""), (200, b"different")):
            self.http.return_value = response
            with self.assertRaises(ValueError):
                self.job.submit()
        for state in ("FAILED", "UNKNOWN"):
            self.http.return_value = self.status(state)
            with self.assertRaises(ValueError):
                central.poll(ID, self.job.name)
        self.http.return_value = self.status("VALIDATING")
        with self.assertRaises(TimeoutError):
            central.poll(ID, self.job.name, attempts=2)
        with self.assertRaises(ValueError):
            central.poll(ID, "wrong submission")

    def test_partial_publication(self):
        self.http.side_effect = [(404, b""), (200, b".jar"), (404, b""), (404, b"")]
        with self.assertRaises(ValueError):
            self.job.submit()
        self.assertTrue(all(call.args[1] == "GET" for call in self.http.call_args_list))

    def test_recover_new_submission(self):
        self.command.return_value = json.dumps({"total_count": 0, "artifacts": []})
        self.job.recover()
        self.assertEqual((self.root / "output").read_text(), "mode=new\n")
        urls = [call.args[0][-1] for call in self.command.call_args_list]
        self.assertIn("name=central-v1.2.3-bundle&", urls[0])
        self.assertIn("name=central-v1.2.3-receipt&", urls[1])

    def test_skip_identical_publication(self):
        self.http.side_effect = lambda host, method, path: (200, self.files[path.removeprefix("/maven2/")])
        self.job.submit()
        self.assertEqual(self.job.validate(), "PUBLISHED")
        self.assertTrue(all(call.args[1] == "GET" for call in self.http.call_args_list))

    def test_manifest_and_receipt_integrity(self):
        self.job.receipt.write_text(json.dumps(dict(self.job.identity(), deployment=ID, commit="bad")))
        with self.assertRaises(ValueError):
            self.job.validate()
        self.job.bundle.write_bytes(b"modified")
        with self.assertRaises(ValueError):
            self.job.check()
        self.http.assert_not_called()

    def test_never_reissue_first_release(self):
        self.command.return_value = json.dumps({"total_count": 0, "artifacts": []})
        with self.assertRaises(ValueError):
            central.Submission(self.root, "1.0.0", SHA).submit()
        self.http.assert_not_called()


if __name__ == "__main__":
    unittest.main()
