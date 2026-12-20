using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Localization;
using Microsoft.Extensions.Options;
using Server.Configuration;
using Server.Models;
using Server.Services.Assistant;
using Server.Services.Game;
using Server.Services.Gemini;
using Server.Services.MoveNames;
using Server.Services.Translation;

var builder = WebApplication.CreateBuilder(args);

// Configuration options
builder.Services.Configure<GameOptions>(builder.Configuration.GetSection(GameOptions.SectionName));
builder.Services.Configure<TranslationOptions>(builder.Configuration.GetSection(TranslationOptions.SectionName));
builder.Services.Configure<GeminiOptions>(builder.Configuration.GetSection(GeminiOptions.SectionName));

// Controllers & OpenAPI
builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.Converters.Add(
            new JsonStringEnumConverter(JsonNamingPolicy.CamelCase));
    });
builder.Services.AddOpenApi();

// Core game services
builder.Services.AddSingleton<IGameRulesEngine, GameRulesEngine>();
builder.Services.AddSingleton<IHmacFairnessService, HmacFairnessService>();
builder.Services.AddSingleton<IRoundStore, RoundStore>();
builder.Services.AddScoped<IMoveNameGenerator, BogusMoveNameGenerator>();

// Gemini REST client (shared by Translation & Assistant)
builder.Services.AddHttpClient<IGeminiClient, GeminiClient>((sp, client) =>
{
    var opts = sp.GetRequiredService<IOptions<GeminiOptions>>().Value;
    client.Timeout = TimeSpan.FromSeconds(Math.Clamp(opts.TimeoutSeconds, 5, 120));
});

// Hybrid localization & AI assistant (strictly isolated from IRoundStore and IHmacFairnessService)
builder.Services.AddSingleton<IUiTranslationService, GeminiUiTranslationService>();
builder.Services.AddScoped<IAssistantService, GeminiAssistantService>();

// Per-IP fixed-window rate limiting on AI-backed endpoints
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.OnRejected = async (context, cancellationToken) =>
    {
        context.HttpContext.Response.ContentType = "application/json";
        await context.HttpContext.Response.WriteAsJsonAsync(
            new ApiErrorResponse(ErrorCodes.RateLimited, "Too many requests. Please slow down and try again."),
            cancellationToken);
    };

    options.AddPolicy("assistant", httpContext =>
    {
        string partitionKey = httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        return RateLimitPartition.GetFixedWindowLimiter(
            partitionKey,
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 20,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
                AutoReplenishment = true
            });
    });

    options.AddPolicy("translation", httpContext =>
    {
        string partitionKey = httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        return RateLimitPartition.GetFixedWindowLimiter(
            partitionKey,
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 30,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
                AutoReplenishment = true
            });
    });
});

// Localization: accept any valid BCP 47 Accept-Language tag (fallback to "en")
builder.Services.AddLocalization();
builder.Services.Configure<RequestLocalizationOptions>(options =>
{
    options.DefaultRequestCulture = new RequestCulture("en");
    options.RequestCultureProviders =
    [
        new CustomRequestCultureProvider(context =>
        {
            string? header = context.Request.Headers.AcceptLanguage.FirstOrDefault();
            if (string.IsNullOrWhiteSpace(header))
            {
                return Task.FromResult<ProviderCultureResult?>(new ProviderCultureResult("en"));
            }

            string primaryTag = header.Split(',')[0].Split(';')[0].Trim();
            try
            {
                var culture = CultureInfo.GetCultureInfo(primaryTag);
                if (!string.IsNullOrEmpty(culture.Name))
                {
                    return Task.FromResult<ProviderCultureResult?>(new ProviderCultureResult(culture.Name));
                }
            }
            catch (CultureNotFoundException)
            {
                // Ignore invalid header and fall back to "en"
            }

            return Task.FromResult<ProviderCultureResult?>(new ProviderCultureResult("en"));
        })
    ];
});

// Dev CORS for Vite proxy (fallback if called directly)
builder.Services.AddCors(options =>
{
    options.AddPolicy("DevClient", policy =>
        policy.WithOrigins("http://localhost:5173")
              .AllowAnyHeader()
              .AllowAnyMethod());
});

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.UseCors("DevClient");
}

app.UseRequestLocalization();
app.UseRateLimiter();
app.UseDefaultFiles();
app.UseStaticFiles();

app.MapControllers();

// Ensure unknown /api/* routes return 404 JSON instead of index.html
app.MapFallback("/api/{**slug}", () => Results.NotFound(
    new ApiErrorResponse(ErrorCodes.NotFound, "API endpoint not found.")));

app.MapFallbackToFile("index.html");

app.Run();

public partial class Program;
