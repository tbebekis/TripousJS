# TripousJS for Maven

This project packages the browser files from [TripousJS.Assets/wwwroot](../TripousJS.Assets/wwwroot/) as a resource JAR. The JAR has no Java classes or runtime dependencies. A checkout of the TripousJS repository already contains the generated JavaScript bundles. Packaging requires Maven and a JDK. It works without .NET or Node.js.

## Install locally

Run this from the TripousJS repository root. The build was tested with JDK 25 and Maven 3.9.16.

```bash
mvn -f TripousJS.Maven/pom.xml clean install
```

This installs the development snapshot in your local Maven repository. Add the dependency to your web application.

```xml
<dependency>
    <groupId>io.github.tbebekis</groupId>
    <artifactId>tripous-js</artifactId>
    <version>1.0.0-SNAPSHOT</version>
</dependency>
```

Each developer or build agent needs the local installation until a release is available from a shared repository. After changing assets, repeat the clean install, rebuild the consuming application and restart it. For changes to JavaScript, edit the [source fragments](../TripousJS.Assets/js-src/) and [regenerate the bundles](../ReadMe.md#work-on-the-javascript-runtime) first.

## Versioning

The project uses Maven's `${revision}` property. Development builds use the release number with a `-SNAPSHOT` suffix. Maven writes a flattened POM with the resolved version into the JAR and the local repository. A normal Maven build needs no Python.

The shared version tool uses the repository's `VERSION` file and calls `TripousJS.Maven/version.py` with a plain `MAJOR.MINOR.PATCH` number. In checkouts with the shared tool, run `python3 Tools/version.py check` to verify consistency. To change the version across the repository, use the shared command, for example `python3 Tools/version.py set 1.0.1`. Its Maven helper updates only the development revision.

To test a release build locally with the shared tool, run

```bash
python3 Tools/version.py check && mvn -f TripousJS.Maven/pom.xml -Drevision="$(cat VERSION)" clean package
```

The override applies to this Maven invocation only. It leaves the source POM and JavaScript bundles unchanged.

To check the Maven revision independently against an example version and run the helper tests, use

```bash
python3 TripousJS.Maven/version.py check 1.0.0
python3 TripousJS.Maven/test-version.py
```

## Prepare a local release

From the repository root, verify the shared version and build the three JARs in `TripousJS.Maven/target/`. The profile uses Maven and a JDK. The verification scripts use Python 3.

```bash
python3 Tools/version.py check &&
mvn -f TripousJS.Maven/pom.xml -Prelease -Drevision="$(cat VERSION)" clean package &&
python3 TripousJS.Maven/test-package.py
```

The main JAR contains the browser runtime. The `sources` JAR keeps the original JavaScript files under `TripousJS.Assets/js-src/`. Extract the `javadoc` JAR and open `index.html` for the dependency declaration and a complete dialog example. Each JAR includes the MIT license and a resolved POM.

The `release` profile attaches the two additional JARs. The version still comes from `-Drevision`. This command builds and tests the files locally without signing or uploading them.

## Continuous integration

The [Maven workflow](../.github/workflows/maven-ci.yml) runs on Ubuntu for pushes and pull requests. Other workflows can call it with `workflow_call` without inputs or secrets. It checks out the event commit with read-only repository access and uses Temurin 25.

The job checks the shared version and Maven helper, validates version tags starting with `v`, and compares the installed snapshot JAR and POM with the build output. The Central dry run below also runs the release package tests. The job uses a disposable key and leaves the signed test bundle on the temporary runner. It requires no publishing credentials.

## Test the signed Central bundle locally

Run the following command from the repository root with Python 3, Maven, a JDK and GnuPG (`gpg` and `gpgconf`) on the path.

```bash
python3 TripousJS.Maven/test-central.py --dry-run
```

The test checks the shared version and creates a temporary GnuPG home, a disposable signing key, empty Maven settings and a fresh local Maven repository. Maven downloads its plugins and dependencies on each run. Keep Maven online because offline mode skips the bundling goal even when the build reports success.

The test runs `clean deploy` with both `release` and `central` active. The Central plugin has `skipUpload` enabled. It writes `TripousJS.Maven/target/central-publishing/central-bundle.zip` locally. The test compares the POM and three JARs with the build output and verifies each detached signature and its signer. It also checks MD5, SHA-1, SHA-256 and SHA-512 for each artifact.

The test removes its temporary key and repository on exit. The ZIP remains in `target` until the next clean build. Never publish a test bundle. Local verification does not perform Central Portal validation.

To verify an existing bundle against the current build, run `python3 TripousJS.Maven/test-central.py --verify FINGERPRINT` with the full signing or primary key fingerprint and the corresponding public key in the active GnuPG home.

## Maven Central release workflow

[Stage TripousJS for manual publication](../.github/workflows/maven-central.yml) is a reusable workflow with no independent trigger. The shared release workflow must call it after the common checks and Maven CI pass. Pass the event's `release_tag` and full `commit_sha` as strings. Give the calling job `contents: read` for checkout and `actions: read` for recovery. Do not inherit secrets.

The workflow checks the published release, repository, stable tag, event SHA, checked-out commit and shared version before requesting approval for the `maven-central` environment. It checks the tag again after approval. The manually published 1.0.0 is excluded. Maven attempts for the same tag run serially.

1. Approve only the intended release commit in GitHub. The signing step imports the dedicated CI key from `GPG_PRIVATE_KEY` into a temporary GnuPG home, checks the pinned fingerprint in `central.py` and signs with `GPG_PASSPHRASE`. Rotate the pinned fingerprint with the CI key.
2. Maven builds locally with upload disabled. The workflow verifies the package and signatures and saves the signed ZIP and its SHA-256 manifest as a GitHub Actions artifact before contacting Central.
3. The submission checks the POM and three JARs against Maven Central. An identical publication is skipped. Partial or conflicting results stop the job. For a new release, the workflow uses `CENTRAL_USERNAME` and `CENTRAL_PASSWORD` to submit the ZIP in `USER_MANAGED` mode and saves the returned deployment ID in a second artifact before polling.
4. At `VALIDATED`, review the deployment ID, version, commit and digest in the job summary. The final **Publish** action belongs to the maintainer in the [Central Portal](https://central.sonatype.com/).

### Recover a failed validation check

Use **Re-run failed jobs** on the original release run while its artifacts are retained. The workflow checks both `central-vX.Y.Z-bundle` and `central-vX.Y.Z-receipt` against the run, commit, version and digest. With a matching receipt it resumes the status check without signing or uploading again.

If the receipt is missing, an upload may have succeeded. Check the original logs and Portal before taking further action. A retry without both records, an expired artifact, another run's records or a conflict requires manual review. Preserve both artifacts outside Actions before retention expires if longer recovery is needed. A summary alone cannot restore the bundle.

Run `python3 -B TripousJS.Maven/test-release.py` for offline event, retry and simulated Portal tests. The Central dry run above includes these tests and exercises noninteractive signing with a passphrase-protected disposable key.

## Use in Spring Boot MVC

Spring Boot MVC serves the files under `META-INF/resources/_content/TripousJS/` with its standard static resource configuration. The following paths are relative to the application root. They work in an index page served at either `/` or `/minicrm/`. For nested pages, use your template engine's context-relative URL helper.

```html
<link rel="stylesheet" href="_content/TripousJS/css/tp-Variables.css">
<link rel="stylesheet" href="_content/TripousJS/css/tp.css">
<link rel="stylesheet" href="_content/TripousJS/css/tp-UI.css">
<script src="_content/TripousJS/js/tp.js"></script>
<script src="_content/TripousJS/js/tp-Data.js"></script>
<script src="_content/TripousJS/js/tp-UI.js"></script>
<script src="_content/TripousJS/js/tp-Grid.js"></script>
<script src="_content/TripousJS/js/tp-WebDesk.js"></script>
```

To try the [grid and dialog example](../Tools/browser-package/index.html), copy it to a test application's `src/main/resources/static/index.html` and replace the `tripous/` prefix in its stylesheet and script URLs with `_content/TripousJS/`. Start the application, open its root page and check for the two customer rows. Click **About this example** to open the information dialog.

The CSS resolves the light and dark SVG icons relative to its own location. Set `data-theme` on the page body to `Light`, `Dark`, `Slate`, `Forest`, `Coffee` or `Default`. The Default setting follows the system color preference. WebDesk toolbar PNGs under `/images/toolbar/` belong to the host application.

## Check the package

```bash
jar tf TripousJS.Maven/target/tripous-js-1.0.0-SNAPSHOT.jar
```

The runtime contains five JavaScript bundles, three stylesheets and two sets of 18 SVG icons under `images/icons/` and `images/icons/dark/`. The [MIT license](../LICENSE) is in `META-INF/LICENSE`. Demo images, source fragments and fonts are excluded.
