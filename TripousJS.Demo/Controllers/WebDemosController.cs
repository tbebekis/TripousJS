namespace TripousJS.Demo.Controllers;

/// <summary>Hosts demos that use an ASP.NET Core endpoint.</summary>
[Route("web-demos")]
public class WebDemosController : Controller
{
    // ● private
    static readonly string[] fWords =
    [
        "html5", "javascript", "typescript", "script", "scriptable",
        "html", "css rules", "responsive", "restful"
    ];
    static readonly DemoCustomer[] fCustomers =
    [
        new(1, "Acme Ltd", "Greece"), new(2, "Northwind Traders", "Sweden"),
        new(3, "Aegean Supplies", "Greece"), new(4, "Alpine Works", "Austria"),
        new(5, "Baltic Tools", "Estonia"), new(6, "Cedar Office", "France"),
        new(7, "Delta Electric", "Greece"), new(8, "Harbor Goods", "Portugal"),
        new(9, "Linden Studio", "Germany"), new(10, "Meridian Parts", "Italy"),
        new(11, "Oak Workshop", "Ireland"), new(12, "Summit Systems", "Spain")
    ];
    static readonly (int CustomerId, string Number, string Product, int Quantity)[] fOrders =
    [
        (1, "ORD-101", "Desk chair", 4), (1, "ORD-102", "Monitor arm", 2),
        (2, "ORD-103", "Cable tray", 8), (2, "ORD-104", "Standing desk", 3),
        (3, "ORD-105", "Desk lamp", 6), (4, "ORD-106", "Desk chair", 2)
    ];
    static readonly DemoProduct[] fProducts =
    [
        new(1, "Desk chair", "Furniture", 129.50m, "Adjustable back.", true),
        new(2, "Monitor arm", "Accessories", 79.00m, "Dual mount.", true),
        new(3, "Cable tray", "Accessories", 24.00m, "", false)
    ];

    /// <summary>Returns the Pascal-case response expected by the TripousJS Ajax helpers.</summary>
    /// <param name="Packet">The demo response data.</param>
    IActionResult DemoPacket(object Packet)
    {
        return Json(new { IsSuccess = true, ErrorText = "", Packet }, new JsonSerializerOptions());
    }

    // ● public
    /// <summary>Displays the web demo catalog.</summary>
    [HttpGet("")]
    public IActionResult Index()
    {
        return View();
    }
    /// <summary>Displays the introduction inside the web demo catalog.</summary>
    [HttpGet("intro")]
    public IActionResult Intro()
    {
        return View();
    }
    /// <summary>Shows the C# source of the web demo endpoints.</summary>
    [HttpGet("source")]
    public IActionResult SourceCode()
    {
        var Source = typeof(WebDemosController).Assembly.GetManifestResourceStream("WebDemosController.cs");
        if (Source == null)
        {
            return NotFound();
        }

        return File(Source, "text/plain; charset=utf-8");
    }
    /// <summary>Displays the server-backed autocomplete demo.</summary>
    [HttpGet("autocomplete")]
    public IActionResult Autocomplete()
    {
        return View();
    }
    /// <summary>Returns the sample words that match the autocomplete search.</summary>
    /// <param name="Text">The text to search for.</param>
    /// <param name="UseStartsWith">Whether to match from the beginning of each word.</param>
    [HttpPost("autocomplete/search")]
    public IActionResult SearchAutocomplete([FromForm] string Text, [FromForm] bool UseStartsWith)
    {
        Text ??= string.Empty;
        var Packet = fWords
            .Where(Word => UseStartsWith
                ? Word.StartsWith(Text, StringComparison.OrdinalIgnoreCase)
                : Word.Contains(Text, StringComparison.OrdinalIgnoreCase))
            .Select((Word, Index) => new { Id = Index + 1, Name = Word })
            .ToArray();

        return DemoPacket(Packet);
    }
    /// <summary>Displays the grid that loads one page of customer records at a time.</summary>
    [HttpGet("customer-grid")]
    public IActionResult CustomerGrid()
    {
        return View();
    }
    /// <summary>Displays the timed grid for large server responses.</summary>
    [HttpGet("large-grid")]
    public IActionResult LargeGrid()
    {
        return View();
    }
    /// <summary>Returns a generated set of inventory rows for the timed grid.</summary>
    /// <param name="Count">The requested number of rows.</param>
    [HttpGet("large-grid/rows")]
    public IActionResult LargeGridRows(int Count = 5000)
    {
        if (Count != 5000 && Count != 10000)
        {
            return BadRequest();
        }

        var Rows = Enumerable.Range(1, Count).Select(Id => new
        {
            Id,
            Product = $"Product {Id:D5}",
            Sku = $"SKU-{Id:D6}",
            Category = Id % 2 == 0 ? "Office supplies" : "Furniture",
            Supplier = $"Supplier {(Id - 1) % 24 + 1:D2}",
            Warehouse = $"Warehouse {(Id - 1) % 8 + 1}",
            Bin = $"B-{(Id - 1) % 120 + 1:D3}",
            Quantity = Id % 250,
            Reserved = Id % 20,
            ReorderPoint = 10 + Id % 40,
            UnitPrice = 10m + Id % 500 * 1.25m,
            Active = Id % 10 != 0
        });

        return DemoPacket(Rows);
    }
    /// <summary>Returns a page of customers filtered by name or country.</summary>
    /// <param name="Text">The optional name or country filter.</param>
    /// <param name="Page">The one-based page number.</param>
    [HttpGet("customers")]
    public IActionResult Customers(string Text, int Page = 1)
    {
        const int PageSize = 5;
        Text = Text?.Trim() ?? string.Empty;
        var Matches = fCustomers.Where(Customer =>
            Customer.Name.Contains(Text, StringComparison.OrdinalIgnoreCase) ||
            Customer.Country.Contains(Text, StringComparison.OrdinalIgnoreCase)).ToArray();
        int PageCount = Math.Max(1, (Matches.Length + PageSize - 1) / PageSize);
        Page = Math.Clamp(Page, 1, PageCount);
        var Rows = Matches.Skip((Page - 1) * PageSize).Take(PageSize);

        return DemoPacket(new { Rows, Page, PageCount, TotalCount = Matches.Length });
    }
    /// <summary>Displays the customer and order grids.</summary>
    [HttpGet("customer-orders")]
    public IActionResult CustomerOrders()
    {
        return View(fCustomers);
    }
    /// <summary>Returns the sample orders for the selected customer.</summary>
    /// <param name="CustomerId">The selected customer ID.</param>
    [HttpGet("orders")]
    public IActionResult Orders(int CustomerId)
    {
        var Rows = fOrders.Where(Order => Order.CustomerId == CustomerId)
            .Select(Order => new { Order.Number, Order.Product, Order.Quantity });
        return DemoPacket(Rows);
    }
    /// <summary>Displays the CtrlRow product editor.</summary>
    [HttpGet("product-editor")]
    public IActionResult ProductEditor()
    {
        return View();
    }
    /// <summary>Displays a grid whose rows can be edited in a dialog.</summary>
    [HttpGet("product-grid")]
    public IActionResult ProductGrid()
    {
        return View();
    }
    /// <summary>Returns the sample products.</summary>
    [HttpGet("products")]
    public IActionResult Products()
    {
        return DemoPacket(fProducts);
    }
    /// <summary>Validates an edited product and returns the accepted values.</summary>
    /// <param name="Product">The submitted product values.</param>
    [HttpPost("products/save")]
    public IActionResult SaveProduct([FromBody] DemoProduct Product)
    {
        if (!ModelState.IsValid || Product == null || !fProducts.Any(Item => Item.Id == Product.Id))
        {
            return BadRequest();
        }

        string Name = Product.Name?.Trim() ?? "";
        var Errors = new
        {
            Name = Name.Length == 0 ? "Name is required." : "",
            Price = Product.Price <= 0 ? "Price must be greater than zero." : ""
        };
        bool IsValid = Errors.Name.Length == 0 && Errors.Price.Length == 0;
        return DemoPacket(new { IsValid, Errors, Product = Product with { Name = Name } });
    }
    /// <summary>Displays the country and city lookup demo.</summary>
    [HttpGet("country-city")]
    public IActionResult CountryCity()
    {
        return View();
    }
    /// <summary>Returns sample cities for the selected country.</summary>
    /// <param name="Country">The selected two-letter country code.</param>
    [HttpGet("cities")]
    public IActionResult Cities(string Country)
    {
        string[] Items = Country switch
        {
            "GR" => ["Athens", "Thessaloniki", "Patras"],
            "IT" => ["Rome", "Milan", "Florence"],
            "PT" => ["Lisbon", "Porto", "Coimbra"],
            _ => []
        };
        return DemoPacket(Items);
    }
}

/// <summary>Represents a customer in the in-memory web demos.</summary>
/// <param name="Id">The customer ID.</param>
/// <param name="Name">The customer name.</param>
/// <param name="Country">The customer's country.</param>
public record DemoCustomer(int Id, string Name, string Country);

/// <summary>Represents a product in the in-memory web demos.</summary>
/// <param name="Id">The product ID.</param>
/// <param name="Name">The product name.</param>
/// <param name="Category">The product category.</param>
/// <param name="Price">The price per unit.</param>
/// <param name="Notes">The product notes.</param>
/// <param name="Active">Whether the product is active.</param>
public record DemoProduct(int Id, string Name, string Category, decimal Price, string Notes, bool Active);
