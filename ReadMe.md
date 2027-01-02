# TripousJS

[NuGet · TripousJS 1.0.0](https://www.nuget.org/packages/TripousJS/1.0.0) · [Maven Central · tripous-js 1.0.0](https://central.sonatype.com/artifact/io.github.tbebekis/tripous-js/1.0.0) · [Try the demos](https://tbebekis.github.io/TripousJS/) · [First project](#your-first-tripousjs-project)

TripousJS is a JavaScript and CSS library for building data-entry forms, editable grids and dialogs. Bind a grid and a text box to the same data source. Select a row and the text box shows that customer's name. Edit the name and the grid updates immediately.

Start with a single HTML file. You can serve it from C#, Java, PHP, Go or any other backend that serves static files. All the data binding in the first example runs in the browser.

## Choose how to get TripousJS

| Project | Getting started |
| --- | --- |
| ASP.NET Core 10 | Run `dotnet add package TripousJS --version 1.0.0` in your project directory. [Use the package in Razor](#use-the-assets-from-aspnet-core). |
| Java with Spring Boot MVC | Add `io.github.tbebekis:tripous-js:1.0.0` to your [Maven dependencies](#use-the-assets-from-maven-central). |
| Plain HTML or any web server | [Download the repository ZIP](https://github.com/tbebekis/TripousJS/archive/refs/heads/main.zip) and follow the example below. The JavaScript bundles are ready to use. |

[Tripous.Seven](https://github.com/tbebekis/Tripous.Seven) is the C# framework that uses TripousJS in its web applications. [Tripous.Seven.Java](https://github.com/tbebekis/Tripous.Seven.Java) is its Java counterpart. TripousJS works independently of both frameworks.

## Your first TripousJS project

### Set up the files

1. Create a folder called `playground` and an empty `index.html` inside it.
2. Extract the repository ZIP. Copy the `wwwroot` folder from `TripousJS.Assets` into `playground` and rename the copy to `tripous`.
3. Check that `index.html` and `tripous` are side by side. Keep the subfolders together so the stylesheets can find their icons.

```text
playground/
├── index.html
└── tripous/
    ├── css/
    ├── images/
    └── js/
```

If you already have a [browser release ZIP](https://github.com/tbebekis/TripousJS/releases/latest), copy its `tripous` folder directly. Its bundled `index.html` is a separate grid and dialog example.

### Bind a grid and a text box

Copy this entire page into `index.html` and open it in a browser. It works offline. The three stylesheets load first. The scripts then define the global `tp` namespace, the data model, the controls and the grid, in that order. Add `tp-WebDesk.js` after `tp-Grid.js` if you later use WebDesk.

```html
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>My first TripousJS grid</title>
    <link rel="stylesheet" href="tripous/css/tp-Variables.css">
    <link rel="stylesheet" href="tripous/css/tp.css">
    <link rel="stylesheet" href="tripous/css/tp-UI.css">
    <script src="tripous/js/tp.js"></script>
    <script src="tripous/js/tp-Data.js"></script>
    <script src="tripous/js/tp-UI.js"></script>
    <script src="tripous/js/tp-Grid.js"></script>
</head>
<body>
    <main style="max-width: 640px; margin: 2rem auto; padding: 1rem">
        <h1>Customers</h1>
        <div id="Customers" style="height: 220px"></div>
        <p>
            <label for="CustomerName">Selected customer</label>
            <input id="CustomerName" type="text">
        </p>
    </main>
    <script>
        tp.Ready(function () {
            const Table = new tp.DataTable("Customers");
            Table.AddColumn({ Name: "Code", DataType: tp.DataType.String });
            Table.AddColumn({ Name: "Name", DataType: tp.DataType.String });
            Table.FromObjectList([
                { Code: "C-001", Name: "Acme Ltd" },
                { Code: "C-002", Name: "Northwind Traders" }
            ]);
            Table.AcceptChanges();

            const Source = new tp.DataSource(Table);
            const Grid = new tp.Grid({
                ElementOrSelector: "#Customers",
                AutoGenerateColumns: true
            });
            Grid.DataSource = Source;

            const Editor = new tp.TextBox({
                ElementOrSelector: "#CustomerName",
                DataField: "Name"
            });
            Editor.DataSource = Source;
        });
    </script>
</body>
</html>
```

### Try it

1. Click `C-002` in the grid. The **Selected customer** field changes from **Acme Ltd** to **Northwind Traders**.
2. Type **Northwind Books** in the field. Watch the name change in the second row as you type.
3. Click `C-001`, then `C-002` again. The edited name stays with the second customer. Reload the page to restore the original data.

## Data binding

The important part is that **both controls share one `tp.DataSource` instance**.

```js
Grid.DataSource = Source;
Editor.DataSource = Source;
```

- `tp.DataTable` stores the records in memory. Each `tp.DataColumn` describes a field and its type. Each `tp.DataRow` holds one customer's values. `AcceptChanges()` marks the initial rows as unchanged.
- `tp.DataSource` tracks the current row. When you select a different row in the grid, the source tells the editor to display that row.
- `DataField: "Name"` tells the editor which column to read and write. The grid sees the edit through the same source. You do not need a selection handler or code to copy text between controls.

Try adding a second input with its own `tp.TextBox`. Set its `DataField` to `"Code"` and assign it the same `Source`. Now both inputs follow the grid selection.

### Load your own data

Serve the page over HTTP and have your backend return a JSON array with the same field names. For example, a request to `api/customers` relative to the page could return this array.

```json
[
    { "Code": "C-003", "Name": "Harbor Books" },
    { "Code": "C-004", "Name": "Garden Supplies" }
]
```

Change the opening line of the callback to `tp.Ready(async function () {` and replace only the `Table.FromObjectList([...]);` call with the following code. Keep `Table.AcceptChanges()` and the binding code after it.

```js
const Response = await fetch("api/customers");
if (!Response.ok) {
    throw new Error("Could not load customers (HTTP " + Response.status + ")");
}
Table.FromObjectList(await Response.json());
```

The example reads data once. Edits stay in the browser until your application sends them to a save endpoint. `AcceptChanges()` does not write to a database.

Explore [loading object lists](https://tbebekis.github.io/TripousJS/demos/tp-data-table-from-object-list.html) and [configuring grid columns](https://tbebekis.github.io/TripousJS/demos/tp-grid-create-params.html) in the live demos.

### Link a detail table

Suppose `OrdersSource` is the data source for an orders grid and `Lines` is a table of order lines. Each line stores its parent order's `Id` in `OrderId`. Bind a second grid, `LinesGrid`, to `DetailSource` to show the lines for the selected order.

Set the child column explicitly, even when it is named `Id`. A table's `DetailField` starts empty. The default `KeyField` and `MasterField` remain `Id`. TripousJS supports a single column per side of a relation.

```js
Lines.DetailField = "OrderId";
const DetailSource = new tp.DataSource(Lines);
DetailSource.DetailKeyField = Lines.DetailField;
DetailSource.MasterSource = OrdersSource;
LinesGrid.DataSource = DetailSource;
```

Set the fields before assigning `MasterSource`. The data source rejects missing or unknown columns before attaching to a master. A schema without a detail field clears any previous mapping.

## Editable grids

`tp.Grid` supports editable cells, lookup columns, filtering, grouping, and summaries. A lookup column can display a department name while the record stores the department ID. The grid below groups employees by department and region and shows subtotals and grand totals. [Try the grid demo](https://tbebekis.github.io/TripousJS/demos/tp-grid-groups-summaries.html).

![TripousJS grid with nested department and region groups, salary subtotals, and head counts](tp.Grid.png)

## Controls

`tp.Object` provides the event model used by components and data objects. `tp.Component` builds on it and gives a component a DOM element. You can wrap existing HTML or create the element in JavaScript, and configure it with a `CreateParams` object or a `data-setup` attribute. `tp.Control` extends `tp.Component` with common control behavior, including the hooks used by data-bound controls such as the grid.

The library includes text and number editors, combo boxes, lists, trees, menus, toolbars, and layouts. The form below uses `tp.CtrlRow` to align labels with inputs, a list, an image, and a memo. [Try the control row demo](https://tbebekis.github.io/TripousJS/demos/tp-ui-ctrl-row.html).

![TripousJS control rows aligning labels with a text box, country picker, city list, image, memo, and checkbox](tp.ControlRow.png)

`tp.Window` provides the window behavior behind `tp.MessageDialog`. The library also offers helpers such as `tp.YesNoBoxAsync()` so a click handler can await the user's answer. [Try the notification dialogs demo](https://tbebekis.github.io/TripousJS/demos/tp-ui-notification-dialogs.html).

![TripousJS question dialog with Yes and No buttons](tp.MessageDialog.png)

## Use the assets from ASP.NET Core

Install [TripousJS from NuGet](https://www.nuget.org/packages/TripousJS/1.0.0) in your ASP.NET Core 10 application.

```sh
dotnet add package TripousJS --version 1.0.0
```

Enable static assets with `app.MapStaticAssets();` in Program.cs. To use the first project in a Razor view, put its grid, input and inline script in the view. Move the following tags into the layout's `<head>` with the MVC tag helpers enabled. The package supplies the files under `~/_content/TripousJS/`, so you can skip the manual file copy.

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

See the [NuGet package guide](TripousJS.Assets/nuget.md) for a version dialog example.

## Use the assets from Maven Central

Add [TripousJS 1.0.0](https://central.sonatype.com/artifact/io.github.tbebekis/tripous-js/1.0.0) to the `<dependencies>` section of your application's `pom.xml`. Maven downloads the JAR directly. You do not need a local checkout, .NET or Node.js.

```xml
<dependency>
    <groupId>io.github.tbebekis</groupId>
    <artifactId>tripous-js</artifactId>
    <version>1.0.0</version>
</dependency>
```

For the first project, serve `index.html` at the application root and replace `tripous/` in every stylesheet and script URL with `_content/TripousJS/`.

With its default static resource configuration, Spring Boot MVC serves the files under `_content/TripousJS/` relative to the application root. For example, an application mounted at `/minicrm/` serves the core script at `/minicrm/_content/TripousJS/js/tp.js`. See the [Spring Boot MVC example](TripousJS.Maven/ReadMe.md#use-in-spring-boot-mvc) for the stylesheet and script order.

## Tripous.Seven item packets

`tp.DataModule.toDataJSON()` sends the entire Tripous.Seven item tree, including empty details. It omits the list and stock tables. Each table includes `Columns` with just the names in the order used by `Data` in both `Rows` and `Deleted`. For example, `[{"Name":"Id"},{"Name":"CustomerId"}]` describes a row with `Data: ["A1","C1"]`.

Use this packet directly for commits and draft calculations. The server validates the names and order against its own schema. Update cached copies of `tp-Data.js` before enabling strict commit validation. The legacy `DataSet` format is unchanged.

## Locator parameters in detail grids

A locator normally reads its inputs from the edited row. Set `SourceScope` to `Master` on an input to read it from the immediate parent. For example, MiniErp searches for invoices from a payment settlement line using two fields on the payment header.

```json
[
    { "Name": "PartnerId", "DataType": "String", "SourceField": "PersonId", "SourceScope": "Master" },
    { "Name": "CurrencyId", "DataType": "String", "SourceField": "CurrencyId", "SourceScope": "Master" }
]
```

The editor matches the detail key to the parent key, including temporary keys on new records. Only the two values travel in `Locator.Execute` as `Parameters`. The editor checks the row, parent and inputs again before accepting a reply or a selection from the open list. Update `tp-Data.js` and `tp-UI.js` together.

## Versioned deletion in Tripous.Seven

Deploy both `tp-Data.js` and `tp-WebDesk.js` and refresh cached scripts before enabling required versions on the server. Older clients omit the version and the server will reject their requests when the policy is enabled.

WebDesk reads the selected row's ID and the field named by `RowVersionFieldName` before opening the confirmation dialog. It sends a present version as `ExpectedRowVersion` to `DataModule.Delete`. If `RequireRowVersionOnDelete` is true, the list query must return that field. The column may be hidden. The server enforces the registered module policy independently.

When calling `tp.DataModule.Delete(Id, ExpectedRowVersion)` directly, pass the version the user saw. Omit the second argument only when deletion without a version is allowed. A stale version requires a refresh and a new user decision.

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

The demo's `tripous/` URLs are rewritten to `_content/TripousJS/` at runtime so the HTML and relative URLs also work in the static build.

## Test a local NuGet build

To try the package locally, run these commands from the repository root with the .NET 10 SDK and Python 3. Replace the project path with your application's project file.

```bash
dotnet pack TripousJS.Assets -c Release
python3 Tools/check-nuget.py
dotnet add /path/to/MyApp.csproj package TripousJS --version "$(cat VERSION)" --source "$PWD/TripousJS.Assets/bin/Release"
```

For development against a local checkout, you can reference `TripousJS.Assets/TripousJS.Assets.csproj` directly instead of installing the package.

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

## Publishing a release

Publish a stable [GitHub Release](https://github.com/tbebekis/TripousJS/releases) with a tag matching VERSION exactly (`vMAJOR.MINOR.PATCH`). The workflow checks the tag against the release commit and runs the bundle, JavaScript, NuGet and Maven checks. Version 1.0.0 was published manually and cannot be submitted again.

After the checks pass, three jobs run independently.

- GitHub attaches the browser ZIP to the release.
- Download the TripousJS-NuGet artifact from the Actions run, extract it and upload the verified `.nupkg` manually to NuGet.
- Approve the `maven-central` environment in GitHub to sign and submit the Maven bundle for validation. After `VALIDATED`, review the deployment in the Central Portal and click **Publish**.

Retry only failed jobs in the same run. If Maven cannot confirm a previous submission, check the deployment ID and status in the Portal before proceeding.

## Browser ZIP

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
