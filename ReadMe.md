# TripousJS

[Browse the TripousJS demos](https://tbebekis.github.io/TripousJS/)

TripousJS is the standalone JavaScript and CSS library for Tripous web applications. It brings the browser runtime from Tripous.Avalon into its own repository so the controls and helpers can be maintained and shared across applications. The runtime uses the global `tp` namespace and includes data tables and data sources, a data grid, dialogs, menus, toolbars, and WebDesk components.

`MiniCrm.WebApp` and `MiniCrm.WebRemApp` are planned consumers. During local development, both will reference the same assets project.

## Repository structure

- `TripousJS.Assets` is a Razor Class Library with package ID `TripousJS`. Its `wwwroot` contains the shared CSS, fonts, images, and generated JavaScript bundles. ASP.NET Core serves them under `/_content/TripousJS/`.
- `TripousJS.Demo` is an ASP.NET Core MVC application that references the library and hosts the catalog of 107 interactive HTML demos. The same catalog and pages are used for GitHub Pages.
- `Tools/TripousWebBundler` appears under `Tools` in the solution and builds the five JavaScript bundles from the source fragments in `TripousJS.Assets/js-src/`.

## Run the demos

Open `TripousJS.slnx` in Rider and run the `TripousJS.Demo` launch profile with the .NET 10 SDK. From the repository root, the equivalent command is:

```sh
dotnet run --project TripousJS.Demo
```

Open `http://localhost:5090/` for the demo catalog. The MVC controller serves the shared HTML catalog and the static file middleware serves its 107 demo pages.

## Use the assets from ASP.NET Core

Add a project reference to `TripousJS.Assets/TripousJS.Assets.csproj` and enable static file serving. Use this order in Razor layouts, including the control scripts your application needs:

```cshtml
<link rel="stylesheet" href="~/_content/TripousJS/css/tp-Variables.css" asp-append-version="true" />
<link rel="stylesheet" href="~/_content/TripousJS/css/tp.css" asp-append-version="true" />
<link rel="stylesheet" href="~/_content/TripousJS/css/font-awesome.css" asp-append-version="true" />
<link rel="stylesheet" href="~/_content/TripousJS/css/glyphicons.css" asp-append-version="true" />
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

## Asset provenance

The initial runtime came from Avalon revision `63e1257`, under `SampleApps/TinyERP/tERPWeb/wwwroot/tp/`. The Avalon MSBuild target generated the JavaScript from `wwwroot/js-src` and synchronized the runtime into `WebDemos/tripous/`. The files in the four runtime directories matched the synchronized copies when imported. The catalog and its helper files came from `WebDemos/`.

## Work on the JavaScript runtime

Edit the source fragments in `TripousJS.Assets/js-src/`. Each subfolder produces one bundle under `TripousJS.Assets/wwwroot/js/`, in numeric fragment order followed by file name. The library build and `BuildPages` both invoke the bundler. A fresh checkout regenerates `tp.js`, `tp-Data.js`, `tp-UI.js`, `tp-Grid.js`, and `tp-WebDesk.js`.

## Planned distribution

The plan is to ship the same runtime assets and version through NuGet for ASP.NET Core, npm for JavaScript, and a JAR published to a Maven repository for Java. The demo pages live in this repository and are built for GitHub Pages.
