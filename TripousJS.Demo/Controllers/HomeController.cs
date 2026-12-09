namespace TripousJS.Demo.Controllers;

/// <summary>Serves the entry page for the TripousJS demos.</summary>
public class HomeController : Controller
{
    // ● public
    /// <summary>Displays the links to the static and web demos.</summary>
    [HttpGet("/")]
    public IActionResult Index()
    {
        return View();
    }
}
