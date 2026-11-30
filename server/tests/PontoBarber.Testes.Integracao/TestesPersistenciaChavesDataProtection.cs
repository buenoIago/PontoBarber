using System.Net;
using System.Text;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.VisualStudio.TestTools.UnitTesting;
using PontoBarber.Api.Modulos.Auth;
using PontoBarber.Aplicacao.Compartilhado;
using PontoBarber.Infra.Compartilhado.Orm;

namespace PontoBarber.Testes.Integracao;

/// <summary>
/// Comprova que o anel de chaves do Data Protection é compartilhado pelo banco:
/// um token emitido por uma instância continua válido em outra instância com a
/// mesma connection string e o mesmo ApplicationName.
/// </summary>
[TestClass]
public sealed class TestesPersistenciaChavesDataProtection
{
    private const string _email = "otp-persistencia@exemplo.com";

    private static readonly WebApplicationFactoryClientOptions _opcoesCliente = new()
    {
        BaseAddress = new Uri("https://localhost"),
        AllowAutoRedirect = false,
        HandleCookies = true
    };

    [TestMethod]
    public async Task TokenEmitidoPorUmHost_EhValidoEmOutroHostComMesmoBanco()
    {
        var stringConexao = ConfiguracaoTestesIntegracao.Container.CriarBancoIsolado("ChavesDp");
        CriarSchema(stringConexao);

        using var origem = CriarFabrica(stringConexao);
        var (cookie, token) = await ObterParAsync(origem);

        using var destino = CriarFabrica(stringConexao);
        var resposta = await PostarOtpAsync(destino, cookie, token);

        Assert.AreEqual(HttpStatusCode.Accepted, resposta.StatusCode);
    }

    [TestMethod]
    public async Task TokenEmitidoAntesDaReconstrucaoDoHost_ContinuaValido()
    {
        var stringConexao = ConfiguracaoTestesIntegracao.Container.CriarBancoIsolado("ChavesDp");
        CriarSchema(stringConexao);

        string cookie;
        string token;
        using (var origem = CriarFabrica(stringConexao))
            (cookie, token) = await ObterParAsync(origem);

        using var reconstruido = CriarFabrica(stringConexao);
        var resposta = await PostarOtpAsync(reconstruido, cookie, token);

        Assert.AreEqual(HttpStatusCode.Accepted, resposta.StatusCode);
    }

    [TestMethod]
    public async Task TokenDeOutroBanco_SemChavesCompartilhadas_EhRejeitado()
    {
        var stringConexao = ConfiguracaoTestesIntegracao.Container.CriarBancoIsolado("ChavesDp");
        var outroBanco = ConfiguracaoTestesIntegracao.Container.CriarBancoIsolado("ChavesDp");
        CriarSchema(stringConexao);
        CriarSchema(outroBanco);

        using var origem = CriarFabrica(stringConexao);
        var (cookie, token) = await ObterParAsync(origem);

        using var outro = CriarFabrica(outroBanco);
        var resposta = await PostarOtpAsync(outro, cookie, token);

        Assert.AreEqual(HttpStatusCode.BadRequest, resposta.StatusCode);
    }

    [TestMethod]
    public async Task RespostaQueEmiteCookiesAntiforgery_NaoPermiteCache()
    {
        var stringConexao = ConfiguracaoTestesIntegracao.Container.CriarBancoIsolado("ChavesDp");
        CriarSchema(stringConexao);

        using var fabrica = CriarFabrica(stringConexao);
        using var cliente = fabrica.CreateClient(_opcoesCliente);
        using var requisicao = new HttpRequestMessage(HttpMethod.Get, "/health/live");
        requisicao.Headers.Add("X-Forwarded-Proto", "https");

        using var resposta = await cliente.SendAsync(requisicao);

        Assert.IsTrue(resposta.Headers.CacheControl?.NoStore == true);
        Assert.IsTrue(resposta.Headers.TryGetValues("Set-Cookie", out var cookies));
        Assert.IsTrue(cookies.Any(c => c.StartsWith(ConfiguracaoAuth.CookieCsrf, StringComparison.Ordinal)));
        Assert.IsTrue(cookies.Any(c => c.StartsWith(ConfiguracaoAuth.CookieRequestToken, StringComparison.Ordinal)));
    }

    [TestMethod]
    public async Task TokenInvalido_ContinuaSendoRejeitadoCom400()
    {
        var stringConexao = ConfiguracaoTestesIntegracao.Container.CriarBancoIsolado("ChavesDp");
        CriarSchema(stringConexao);

        using var fabrica = CriarFabrica(stringConexao);
        var (cookie, _) = await ObterParAsync(fabrica);

        var resposta = await PostarOtpAsync(fabrica, cookie, "token-invalido");

        Assert.AreEqual(HttpStatusCode.BadRequest, resposta.StatusCode);
    }

    [TestMethod]
    public async Task FluxoAntiforgery_ComHeadersDeProxySimulados_ContinuaFuncionando()
    {
        var stringConexao = ConfiguracaoTestesIntegracao.Container.CriarBancoIsolado("ChavesDp");
        CriarSchema(stringConexao);

        using var fabrica = CriarFabrica(stringConexao);
        var (cookie, token) = await ObterParAsync(fabrica, incluirHostProxy: true);

        var resposta = await PostarOtpAsync(fabrica, cookie, token, incluirHostProxy: true);

        Assert.AreEqual(HttpStatusCode.Accepted, resposta.StatusCode);
    }

    private static WebApplicationFactory<Program> CriarFabrica(string stringConexao) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            builder.ConfigureAppConfiguration((_, configuracao) =>
                configuracao.AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["Email:Modo"] = "Memoria",
                    ["ConnectionStrings:DefaultConnection"] = stringConexao,
                    ["Hospedagem:ConfiarHeadersProxy"] = "true"
                })));

    private static void CriarSchema(string stringConexao)
    {
        var opcoes = new DbContextOptionsBuilder<ContextoPontoBarber>()
            .UseNpgsql(stringConexao)
            .Options;
        using var contexto = new ContextoPontoBarber(opcoes, new ContextoTenantNulo());
        contexto.Database.EnsureCreated();

        var existe = contexto.Database
            .SqlQueryRaw<int>(
                "SELECT 1 AS \"Valor\" FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'DataProtectionKeys'")
            .Any();
        Assert.IsTrue(existe, "Tabela de chaves não criada pelo EnsureCreated.");
    }

    private static async Task<(string Cookie, string Token)> ObterParAsync(
        WebApplicationFactory<Program> fabrica, bool incluirHostProxy = false)
    {
        using var cliente = fabrica.CreateClient(_opcoesCliente);
        using var requisicao = new HttpRequestMessage(HttpMethod.Get, "/health/live");
        requisicao.Headers.Add("X-Forwarded-Proto", "https");
        if (incluirHostProxy)
            requisicao.Headers.Add("X-Forwarded-Host", "ponto-barber-gamma.vercel.app");

        using var resposta = await cliente.SendAsync(requisicao);
        return ObterPar(resposta);
    }

    private static (string Cookie, string Token) ObterPar(HttpResponseMessage resposta)
    {
        var cookies = resposta.Headers.GetValues("Set-Cookie");
        return (ObterValor(cookies, ConfiguracaoAuth.CookieCsrf),
            ObterValor(cookies, ConfiguracaoAuth.CookieRequestToken));
    }

    private static string ObterValor(IEnumerable<string> cookies, string nome)
    {
        foreach (var linha in cookies)
        {
            if (!linha.StartsWith(nome + "=", StringComparison.Ordinal))
                continue;

            var valor = linha[(linha.IndexOf('=') + 1)..].Split(';')[0];
            return Uri.UnescapeDataString(valor);
        }

        throw new InvalidOperationException($"Cookie '{nome}' não emitido.");
    }

    private static async Task<HttpResponseMessage> PostarOtpAsync(
        WebApplicationFactory<Program> fabrica, string cookie, string token, bool incluirHostProxy = false)
    {
        var cliente = fabrica.CreateClient(_opcoesCliente);
        using var requisicao = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/otp/solicitar")
        {
            Content = new StringContent($$"""{"email":"{{_email}}"}""", Encoding.UTF8, "application/json")
        };
        requisicao.Headers.Add("X-Forwarded-Proto", "https");
        if (incluirHostProxy)
            requisicao.Headers.Add("X-Forwarded-Host", "ponto-barber-gamma.vercel.app");
        requisicao.Headers.Add("Cookie", $"{ConfiguracaoAuth.CookieCsrf}={cookie}");
        requisicao.Headers.Add(ConfiguracaoAuth.HeaderCsrf, token);
        return await cliente.SendAsync(requisicao);
    }

    private sealed class ContextoTenantNulo : IContextoTenant
    {
        public Guid? TenantId => null;
    }
}
