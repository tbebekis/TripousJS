namespace TripousJS.Demo.Controllers;

/// <summary>Serves the TripousJS demo catalog.</summary>
public class HomeController : Controller
{
    // ● public
    /// <summary>Returns the catalog shared with the static site.</summary>
    /// <param name="Environment">The demo application's hosting environment.</param>
    [HttpGet("/")]
    public IActionResult Index([FromServices] IWebHostEnvironment Environment)
    {
        return PhysicalFile(Path.Combine(Environment.WebRootPath, "index.html"), "text/html; charset=utf-8");
    }
}
