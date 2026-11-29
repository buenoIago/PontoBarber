using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using PontoBarber.Api.Compartilhado.Health;
using PontoBarber.Api.Compartilhado.Http;
using PontoBarber.Api.Compartilhado.Logging;
using PontoBarber.Api.Compartilhado.Swagger;
using PontoBarber.Api.Compartilhado.Tenant;
using PontoBarber.Api.Modulos.Auth;
using PontoBarber.Aplicacao.Auth;
using PontoBarber.Aplicacao.Compartilhado;
using PontoBarber.Aplicacao.Modulos.Agendamentos;
using PontoBarber.Aplicacao.Modulos.Barbearia;
using PontoBarber.Aplicacao.Modulos.Clientes;
using PontoBarber.Aplicacao.Modulos.Dashboard;
using PontoBarber.Aplicacao.Modulos.Disponibilidade;
using PontoBarber.Aplicacao.Modulos.Jobs;
using PontoBarber.Aplicacao.Modulos.Jobs.Processos;
using PontoBarber.Aplicacao.Modulos.Notificacoes;
using PontoBarber.Aplicacao.Modulos.Profissionais;
using PontoBarber.Aplicacao.Modulos.Servicos;
using PontoBarber.Infra;
using PontoBarber.Infra.Modulos.Auth;
using PontoBarber.Infra.Modulos.Jobs;
using Serilog;
using Serilog.Events;

// Carrega a configuração local do .env antes de montar o IConfiguration.
// Valores já definidos no ambiente prevalecem e nada é registrado em log.
if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")))
{
    var raiz = new DirectoryInfo(AppContext.BaseDirectory);
    while (raiz is not null && !File.Exists(Path.Combine(raiz.FullName, ".env")))
        raiz = raiz.Parent;

    if (raiz is not null)
    {
        var valores = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var linha in File.ReadAllLines(Path.Combine(raiz.FullName, ".env")))
        {
            var texto = linha.Trim();
            if (texto.Length == 0 || texto.StartsWith('#'))
                continue;
            var separador = texto.IndexOf('=');
            if (separador <= 0)
                continue;
            valores[texto[..separador].Trim()] = texto[(separador + 1)..].Trim().Trim('"');
        }

        string? stringConexao = null;
        if (valores.TryGetValue("ConnectionStrings__DefaultConnection", out var definida) &&
            !string.IsNullOrWhiteSpace(definida))
            stringConexao = definida;
        else if (valores.TryGetValue("POSTGRES_USER", out var usuario) &&
                 valores.TryGetValue("POSTGRES_PASSWORD", out var senha))
            stringConexao = $"Host=localhost;Port=5432;Database=pontobarber;Username={usuario};Password={senha}";

        if (!string.IsNullOrWhiteSpace(stringConexao))
            Environment.SetEnvironmentVariable("ConnectionStrings__DefaultConnection", stringConexao);
    }
}

var builder = WebApplication.CreateBuilder(args);

// Render termina o TLS e repassa o protocolo original em headers; o padrão local
// permanece sem confiar nesses headers.
var confiarHeadersProxy = builder.Configuration.GetValue("Hospedagem:ConfiarHeadersProxy", false);

if (confiarHeadersProxy)
{
    builder.Services.Configure<ForwardedHeadersOptions>(opcoes =>
    {
        // Render termina o TLS e envia X-Forwarded-Proto. Não precisamos do IP do
        // cliente (X-Forwarded-For), que poderia ser falsificado se a API fosse
        // exposta diretamente.
        opcoes.ForwardedHeaders = ForwardedHeaders.XForwardedProto;
        opcoes.KnownIPNetworks.Clear();
        opcoes.KnownProxies.Clear();
    });
}

builder.Services.AddControllers();
builder.Services.AdicionarCorsApi(builder.Configuration, builder.Environment);
builder.Services.AddOpenApi(opcoes =>
    opcoes.AddDocumentTransformer<OrdenarDocumentoSwaggerTransformer>());
builder.Services.AddHttpContextAccessor();
// AddIdentity (via AddInfrastructureServices) registra a autenticação e o cookie.
builder.Services.AdicionarAuthApi(builder.Configuration);
builder.Services.AddScoped<IContextoTenant, ContextoTenantHttp>();
builder.Services.AddScoped<IResolutorVinculoTenant, ResolutorVinculoTenantEmOrm>();
builder.Services.AddScoped<ServicoConta>();
builder.Services.AddScoped<ServicoBarbearia>();
builder.Services.AddScoped<ServicoProfissional>();
builder.Services.AddScoped<ServicoCatalogoModelo>();
builder.Services.AddScoped<GestaoServicos>();
builder.Services.AddScoped<GestaoHorariosFuncionamento>();
builder.Services.AddScoped<GestaoDisponibilidadeSemanal>();
builder.Services.AddScoped<GestaoBloqueios>();
builder.Services.AddScoped<ConsultarDisponibilidade>();
builder.Services.AddScoped<ServicoAgendamentos>();
builder.Services.AddScoped<ValidadorHorarioAgendamento>();
builder.Services.AddScoped<ServicoCicloVidaAgendamentos>();
builder.Services.AddScoped<ServicoAtendimentos>();
builder.Services.AddScoped<ServicoClientes>();
builder.Services.AddScoped<ServicoDashboard>();
builder.Services.AddScoped<ServicoNotificacoes>();
builder.Services.AddScoped<ServicoExecucaoJobs>();
builder.Services.AddScoped<ExpirarSugestoesProcesso>();
builder.Services.AddScoped<FecharVencidosProcesso>();
builder.Services.AddScoped<ExpurgarIdempotenciaProcesso>();
builder.Services.AddScoped<ReconciliarNotificacoesProcesso>();
builder.Services.AddScoped<RegistroProcessosPeriodicos>();
// Adaptador provisório (ADR-027 pendente): não é um scheduler definitivo.
builder.Services.AddHostedService<DisparadorProvisorioJobs>();

var loggerConsole = new LoggerConfiguration()
    .WriteTo.Sink(new SinkConsoleSeguro())
    .CreateLogger();

builder.Host.UseSerilog((contexto, servicos, configuracao) =>
{
    configuracao
        .MinimumLevel.Information()
        .MinimumLevel.Override("Microsoft.AspNetCore", LogEventLevel.Warning)
        .ReadFrom.Configuration(contexto.Configuration)
        .Enrich.FromLogContext()
        .Enrich.WithProperty("Aplicacao", "PontoBarber")
        .Enrich.WithProperty("Ambiente", contexto.HostingEnvironment.EnvironmentName)
        .Enrich.WithProperty("Versao", typeof(Program).Assembly.GetName().Version?.ToString() ?? "1.0.0")
        .Enrich.With(new CorrelacaoLogEnricher(servicos.GetRequiredService<IHttpContextAccessor>()))
        .Destructure.With<PoliticaRedacaoSensiveis>()
        .WriteTo.Sink(new RedacaoLogEventSink(loggerConsole));
});

builder.Services.AddInfrastructureServices(builder.Configuration);

builder.Services.AddHealthChecks()
    .AddCheck("vivacidade", () => HealthCheckResult.Healthy(), tags: ["live"])
    .AddCheck<PersistenciaHealthCheck>("persistencia", tags: ["ready"]);

var app = builder.Build();

// Validação antes de app.Run(): a aplicação já está construída com a
// configuração efetiva (inclusive a aplicada por WebApplicationFactory).
ValidacaoConfiguracaoProducao.Validar(app.Configuration, app.Environment.IsProduction());

string? arquivoIndex = null;

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();

    // ADR-007: UI interativa sobre o documento nativo, sem gerar um segundo OpenAPI.
    app.UseSwaggerUI(opcoes =>
    {
        opcoes.RoutePrefix = "swagger";
        opcoes.SwaggerEndpoint("/openapi/v1.json", "PontoBarber API v1");
        // Replica o comportamento do HttpClient do Angular: o cookie legível
        // __Host-pb.xsrf é devolvido no header em métodos que alteram estado.
        opcoes.UseRequestInterceptor($$"""
            (request) => {
                request.credentials = 'include';
                const metodo = String(request.method || 'GET').toUpperCase();
                if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(metodo)) {
                    const headers = request.headers || (request.headers = {});
                    const nomeHeader = '{{ConfiguracaoAuth.HeaderCsrf}}';
                    const jaTemToken = typeof headers.get === 'function'
                        ? !!headers.get(nomeHeader)
                        : Object.keys(headers).some(
                            (chave) => chave.toLowerCase() === nomeHeader.toLowerCase());
                    if (!jaTemToken) {
                        const nomeCookie = '{{ConfiguracaoAuth.CookieRequestToken}}=';
                        const cookie = document.cookie
                            .split(';')
                            .map((parte) => parte.trim())
                            .find((parte) => parte.startsWith(nomeCookie));
                        if (cookie) {
                            const token = decodeURIComponent(cookie.substring(nomeCookie.length));
                            if (typeof headers.set === 'function') headers.set(nomeHeader, token);
                            else headers[nomeHeader] = token;
                        }
                    }
                }
                return request;
            }
            """);
    });

    // Em Development a raiz é apenas a API; a SPA é servida pelo dev server do Angular.
    app.MapGet("/", () => Results.Json(new
    {
        aplicacao = "PontoBarber API",
        ambiente = "Development"
    })).WithTags("API");
}
else
{
    // ADR-033: assets da SPA no mesmo host e porta da API, sem CORS e sem Nginx.
    var webRoot = new[] { app.Environment.WebRootPath, Path.Combine(AppContext.BaseDirectory, "wwwroot") }
        .FirstOrDefault(caminho => !string.IsNullOrEmpty(caminho) && File.Exists(Path.Combine(caminho, "index.html")))
        ?? Path.Combine(AppContext.BaseDirectory, "wwwroot");
    arquivoIndex = Path.Combine(webRoot, "index.html");

    if (Directory.Exists(webRoot))
    {
        app.UseStaticFiles(new StaticFileOptions
        {
            FileProvider = new PhysicalFileProvider(webRoot),
        });
    }
}

if (confiarHeadersProxy)
    app.UseForwardedHeaders();

app.UseHttpsRedirection();
app.UseSerilogRequestLogging();
app.UseMiddleware<ProblemDetailsMiddleware>();
app.UseCors(ConfiguracaoCors.NomePolitica);
app.UseMiddleware<AntiforgeryMiddleware>();
app.UseRouting();
app.UseAuthentication();
app.UseMiddleware<TenantResolutionMiddleware>();
app.UseAuthorization();

app.MapHealthChecks("/health/live", new HealthCheckOptions
{
    Predicate = check => check.Tags.Contains("live")
});

app.MapHealthChecks("/health/ready", new HealthCheckOptions
{
    Predicate = check => check.Tags.Contains("ready")
});

app.MapControllers();

// Somente rotas da SPA recebem index.html; rotas de API, health, OpenAPI e Swagger não são capturadas.
app.MapFallback(async contexto =>
{
    var caminho = contexto.Request.Path;
    var rotaReservada =
        caminho.StartsWithSegments("/api") ||
        caminho.StartsWithSegments("/health") ||
        caminho.StartsWithSegments("/openapi") ||
        caminho.StartsWithSegments("/swagger");

    if (rotaReservada || arquivoIndex is null || !File.Exists(arquivoIndex))
    {
        contexto.Response.StatusCode = StatusCodes.Status404NotFound;
        return;
    }

    contexto.Response.ContentType = "text/html; charset=utf-8";
    await contexto.Response.SendFileAsync(arquivoIndex);
});

try
{
    app.Run();
}
finally
{
    loggerConsole.Dispose();
}

public partial class Program;
