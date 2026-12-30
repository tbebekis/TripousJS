# TripousJS

[Browse the TripousJS demos](https://tbebekis.github.io/TripousJS/) · [Download the browser ZIP](https://github.com/tbebekis/TripousJS/releases/latest) · [Maven Central](https://central.sonatype.com/artifact/io.github.tbebekis/tripous-js/1.0.0)

[Tripous.Seven](https://github.com/tbebekis/Tripous.Seven) is a sibling C# framework that uses TripousJS.

TripousJS is a standalone JavaScript and CSS library that brings classic desktop-style controls and data binding to the browser. It gives you a shared model for building data-entry forms, editable grids, and dialogs with plain HTML and JavaScript. The library uses the global `tp` namespace.

## Data binding

`tp.DataTable` stores data in memory. A `tp.DataColumn` defines a field and its type, and a `tp.DataRow` holds the values for one record. `tp.DataSource` connects the table to bound controls and notifies them when data changes or the current row moves. This lets several controls work with the same records and current row.

### Link a detail table

Set the child column explicitly, even when it is named `Id`. A table's `DetailField` starts empty. The default `KeyField` and `MasterField` remain `Id`. TripousJS supports a single column per side of a relation.

```js
Lines.DetailField = "OrderId";
var DetailSource = new tp.DataSource(Lines);
DetailSource.DetailKeyField = Lines.DetailField;
DetailSource.MasterSource = OrdersSource;
```

Set the fields before assigning `MasterSource`. The data source rejects missing or unknown columns before attaching to a master. A schema without a detail field clears any previous mapping.

### Bind a customer table to a grid

Load the TripousJS scripts and styles shown in the [standalone browser example](Tools/browser-package/index.html). Add a host element, then run the JavaScript after the DOM is ready.

```html
<div id="CustomerGrid" style="height: 280px"></div>
```

```js
tp.Ready(function () {
    var Customers = new tp.DataTable("Customers");
    Customers.AddColumn({ Name: "Code", Title: "Code", DataType: tp.DataType.String });
    Customers.AddColumn({ Name: "Name", Title: "Customer", DataType: tp.DataType.String });
    Customers.AddRow(["C-001", "Acme Ltd"]);
    Customers.AddRow(["C-002", "Northwind Traders"]);
    Customers.AcceptChanges();

    var Grid = new tp.Grid({ ElementOrSelector: "#CustomerGrid", AutoGenerateColumns: true });
    Grid.DataSource = Customers;
});
```

The grid builds its columns from the table and displays both customer records. To try it locally, extract the browser ZIP and open its `index.html`. The same page includes a button that opens a TripousJS dialog.

`tp.Grid` builds on that model with editable cells, lookup columns, filtering, grouping, and summaries. A lookup column can display a department name while the record stores the department ID. The grid below groups employees by department and region and shows subtotals and grand totals. [Try the grid demo](https://tbebekis.github.io/TripousJS/demos/tp-grid-groups-summaries.html).

![TripousJS grid with nested department and region groups, salary subtotals, and head counts](tp.Grid.png)

## Seven item packets

`tp.DataModule.toDataJSON()` sends the entire Seven item tree, including empty details. It omits the list and stock tables. Each table includes `Columns` with just the names in the order used by `Data` in both `Rows` and `Deleted`. For example, `[{"Name":"Id"},{"Name":"CustomerId"}]` describes a row with `Data: ["A1","C1"]`.

Use this packet directly for commits and draft calculations. The server validates the names and order against its own schema. Update cached copies of `tp-Data.js` before enabling strict commit validation. The legacy `DataSet` format is unchanged.

## Versioned deletion in Seven

Deploy both `tp-Data.js` and `tp-WebDesk.js` and refresh cached scripts before enabling required versions on the server. Older clients omit the version and the server will reject their requests when the policy is enabled.

WebDesk reads the selected row's ID and the field named by `RowVersionFieldName` before opening the confirmation dialog. It sends a present version as `ExpectedRowVersion` to `DataModule.Delete`. If `RequireRowVersionOnDelete` is true, the list query must return that field. The column may be hidden. The server enforces the registered module policy independently.

When calling `tp.DataModule.Delete(Id, ExpectedRowVersion)` directly, pass the version the user saw. Omit the second argument only when deletion without a version is allowed. A stale version requires a refresh and a new user decision.

## Controls

`tp.Object` provides the event model used by components and data objects. `tp.Component` builds on it and gives a component a DOM element. You can wrap existing HTML or create the element in JavaScript, and configure it with a `CreateParams` object or a `data-setup` attribute. `tp.Control` extends `tp.Component` with common control behavior, including the hooks used by data-bound controls such as the grid.

The library includes text and number editors, combo boxes, lists, trees, menus, toolbars, and layouts. The form below uses `tp.CtrlRow` to align labels with inputs, a list, an image, and a memo. [Try the control row demo](https://tbebekis.github.io/TripousJS/demos/tp-ui-ctrl-row.html).

![TripousJS control rows aligning labels with a text box, country picker, city list, image, memo, and checkbox](tp.ControlRow.png)

`tp.Window` provides the window behavior behind `tp.MessageDialog`. The library also offers helpers such as `tp.YesNoBoxAsync()` so a click handler can await the user's answer. [Try the notification dialogs demo](https://tbebekis.github.io/TripousJS/demos/tp-ui-notification-dialogs.html).

![TripousJS question dialog with Yes and No buttons](tp.MessageDialog.png)

## Repository structure

- `TripousJS.Assets` is a Razor Class Library with package ID `TripousJS`. Its `wwwroot` contains the shared CSS, images, and generated JavaScript bundles. ASP.NET Core serves them under `/_content/TripousJS/`.
- [TripousJS.Maven](TripousJS.Maven/ReadMe.md) packages the runtime bundles, CSS and icons as a resource JAR for Java web applications.
- `TripousJS.Demo` is an ASP.NET Core MVC application that references the library and hosts the catalog of 107 interactive HTML demos. The same catalog and pages are used for GitHub Pages.
- `TripousJS.Tests` contains JavaScript unit tests.
- `Tools/TripousWebBundler` appears under `Tools` in the solution and builds the five JavaScript bundles from the source fragments in `TripousJS.Assets/js-src/`.

## Run the JavaScript unit tests

With the .NET 10 SDK and Node.js 24 installed, run the following command from the repository root.

```sh
dotnet test TripousJS.Tests/TripousJS.Tests.csproj
```

The test project regenerates the runtime bundles and runs the `*.test.cjs` files with Node's built-in test runner.

## Run the demos

Open `TripousJS.slnx` in Rider and run the `TripousJS.Demo` launch profile with the .NET 10 SDK. From the repository root, the equivalent command is:

```sh
dotnet run --project TripousJS.Demo
```

Open `http://localhost:5090/` and choose **Static demos** for the shared HTML catalog or **Web demos** for examples that call an ASP.NET Core endpoint.

## Use the assets from Maven Central

Add [TripousJS 1.0.0](https://central.sonatype.com/artifact/io.github.tbebekis/tripous-js/1.0.0) to the `<dependencies>` section of your application's `pom.xml`. Maven downloads the JAR directly. You do not need a local checkout, .NET or Node.js.

```xml
<dependency>
    <groupId>io.github.tbebekis</groupId>
    <artifactId>tripous-js</artifactId>
    <version>1.0.0</version>
</dependency>
```

With its default static resource configuration, Spring Boot MVC serves the files under `_content/TripousJS/` relative to the application root. For example, an application mounted at `/minicrm/` serves the core script at `/minicrm/_content/TripousJS/js/tp.js`. See the [Spring Boot MVC example](TripousJS.Maven/ReadMe.md#use-in-spring-boot-mvc) for the stylesheet and script order.

## Use the assets from ASP.NET Core

Use the [TripousJS NuGet package guide](TripousJS.Assets/nuget.md) for a Razor example. To try the package locally, run these commands from the repository root with the .NET 10 SDK and Python 3. Replace the project path with your application's project file.

```bash
dotnet pack TripousJS.Assets -c Release
python3 Tools/check-nuget.py
dotnet add /path/to/MyApp.csproj package TripousJS --version "$(cat VERSION)" --source "$PWD/TripousJS.Assets/bin/Release"
```

For development against a local checkout, use a project reference to `TripousJS.Assets/TripousJS.Assets.csproj` instead of the package. Enable static assets with `app.MapStaticAssets();` and load the styles and scripts in this order in Razor layouts:

```cshtml
<link rel="stylesheet" href="~/_content/TripousJS/css/tp-Variables.css" asp-append-version="true" />
<link rel="stylesheet" href="~/_content/TripousJS/css/tp.css" asp-append-version="true" />
<link rel="stylesheet" href="~/_content/TripousJS/css/tp-UI.css" asp-append-version="true" />
<script src="~/_content/TripousJS/js/tp.js" asp-append-version="true"></script>
<script src="~/_content/TripousJS/js/tp-Data.js" asp-append-version="true"></script>
<script src="~/_content/TripousJS/js/tp-UI.js" asp-append-version="true"></script>
<script src="~/_content/TripousJS/js/tp-Grid.js" asp-append-version="true"></script>
<script src="~/_content/TripousJS/js/tp-WebDesk.js" asp-append-version="true"></script>
```

The demo's `tripous/` URLs are rewritten to `_content/TripousJS/` at runtime so the HTML and relative URLs also work in the static build.

## Publish the demos

Build the MVC deployment with:

```sh
dotnet publish TripousJS.Demo -c Release
```

Generate the static site with:

```sh
dotnet msbuild TripousJS.Demo/TripousJS.Demo.csproj -target:BuildPages
```

The output is `TripousJS.Demo/obj/pages/`. To preview the GitHub Pages URL structure locally, serve that output directory as `/TripousJS/`.

For `tbebekis/TripousJS`, select **GitHub Actions** as the source in **Settings → Pages**. The workflow builds and deploys the static output on pushes to `main` and on manual runs. The intended URL is [tbebekis.github.io/TripousJS](https://tbebekis.github.io/TripousJS/).

## Work on the JavaScript runtime

Edit JavaScript only in `TripousJS.Assets/js-src/`. Each subfolder produces one bundle in numeric fragment order followed by file name. A fresh checkout includes `tp.js`, `tp-Data.js`, `tp-UI.js`, `tp-Grid.js`, and `tp-WebDesk.js` under `TripousJS.Assets/wwwroot/js/`. Consumers such as Maven can package these files directly without .NET or Node.js.

After changing a fragment, regenerate the bundles from the repository root with the .NET 10 SDK.

```bash
dotnet build TripousJS.Assets
```

Commit the changed bundles together with their source fragments. Both the library build and `BuildPages` run TripousWebBundler. GitHub Actions regenerates the bundles in a separate directory on every push and pull request. It checks the five filenames and compares the files byte for byte. Keep LF line endings on all platforms.

## TripousJS version

[VERSION](VERSION) contains the release version in MAJOR.MINOR.PATCH form. Use Python 3 to check it against the JavaScript source, the generated runtime and the Maven development version. The check reads files only. Pass a tag to check a proposed release too.

```bash
python3 Tools/version.py check
python3 Tools/version.py check --tag v1.0.0
```

To change the version, run one command with Python 3 and the .NET 10 SDK. For example, to prepare version 1.0.1, run the following command and commit the resulting changes together.

```bash
python3 Tools/version.py set 1.0.1
```

This updates VERSION, `tp.Version` in the source and regenerated `tp.js`, and the default Maven revision. It does not create a tag or publish packages. Local Maven installs add `-SNAPSHOT`. For a local release build use `mvn -f TripousJS.Maven/pom.xml -Drevision="$(cat VERSION)" clean package`. See the [Maven guide](TripousJS.Maven/ReadMe.md) for standalone installation.

## Browser ZIP

When a GitHub Release is published from a version tag such as `v1.0.0`, GitHub Actions builds and attaches `TripousJS-1.0.0.zip` to that release. Ordinary pushes continue to update the demo site through its own workflow. [GitHub Releases](https://github.com/tbebekis/TripousJS/releases)

Built-in icons use the CSS classes `tp-icon tp-icon-search` (for example) and SVGs under `images/icons/`. Applications using their own `IcoClasses` must load the corresponding stylesheet themselves. Give icon-only buttons a text label or tooltip.

Set `data-theme` on `body` to `Dark`, `Slate`, `Forest` or `Coffee` to use dark-background icons. `Default` follows the system. `Light` or no attribute uses the original icons. Run `python3 Tools/dark-icons.py` after editing the original SVGs and commit both palettes. WebDesk hosts should serve matching `/images/toolbar/name.png` and `/images/toolbar/dark/name.png` images, including under an application path. Other image URLs remain unchanged.

Extract the ZIP and open `index.html` for a working grid and dialog example. To use the library in your own site, copy the `tripous/` folder to your static files and use the example's `<link>` and `<script>` tags. Keep the folder structure so the CSS can find its images.

The ZIP build checks versions before regenerating the bundles. Build locally with Python 3, the .NET 10 SDK, Bash and `zip`. Omit the tag to use VERSION directly. An explicit tag must match VERSION exactly, including the `v` prefix.

```sh
bash Tools/browser-package/build.sh
```

The archive is written to `TripousJS.Assets/obj/browser-package/`.

## Planned package manager distribution

Distribution through npm is planned.
