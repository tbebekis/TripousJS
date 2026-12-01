var Builder = WebApplication.CreateBuilder(args);
Builder.WebHost.UseStaticWebAssets();
Builder.Services.AddControllersWithViews();

var App = Builder.Build();
App.UseRewriter(new RewriteOptions()
    .AddRewrite("^tripous/(.*)$", "_content/TripousJS/$1", skipRemainingRules: true));
App.UseStaticFiles();
App.MapControllers();

App.Run();
