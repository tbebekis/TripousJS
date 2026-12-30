# TripousJS for ASP.NET Core

TripousJS provides editable grids, dialogs, data binding and desktop-style controls for the browser. The package contains the JavaScript bundles, CSS and SVG icons. It runs in ASP.NET Core 10 without a JavaScript build step.

## Use in a Razor view

Enable static assets with `app.MapStaticAssets();` in Program.cs. In a Razor layout with the ASP.NET Core MVC tag helpers enabled, load the styles and scripts in this order.

```cshtml
<link rel="stylesheet" href="~/_content/TripousJS/css/tp-Variables.css" />
<link rel="stylesheet" href="~/_content/TripousJS/css/tp.css" />
<link rel="stylesheet" href="~/_content/TripousJS/css/tp-UI.css" />
<script src="~/_content/TripousJS/js/tp.js"></script>
<script src="~/_content/TripousJS/js/tp-Data.js"></script>
<script src="~/_content/TripousJS/js/tp-UI.js"></script>
<script src="~/_content/TripousJS/js/tp-Grid.js"></script>
<script src="~/_content/TripousJS/js/tp-WebDesk.js"></script>
```

Add this button to a view to check the installation.

```html
<button type="button" id="ShowVersion">Show TripousJS version</button>
<script>
    tp.Ready(function () {
        var Button = new tp.Button("#ShowVersion");
        Button.On(tp.Events.Click, function () {
            tp.InfoBox("TripousJS " + tp.Version);
        });
    });
</script>
```

[Browse the demos](https://tbebekis.github.io/TripousJS/) or visit the [source repository](https://github.com/tbebekis/TripousJS) for data binding and grid examples.
