using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace PontoBarber.Api.Compartilhado.Http;

/// <summary>
/// CORS para o frontend hospedado em origem distinta. Sem origens configuradas,
/// nenhuma política é registrada e requisições cross-origin falham fechado.
/// </summary>
public static class ConfiguracaoCors
{
    public const string NomePolitica = "PontoBarber";
    public const string ChaveOrigens = "CORS:OrigensPermitidas";

    public static IServiceCollection AdicionarCorsApi(
        this IServiceCollection services,
        IConfiguration configuracao,
        IHostEnvironment ambiente)
    {
        var origens = (configuracao[ChaveOrigens] ?? string.Empty)
            .Split([',', ';'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(origem => ValidarOrigem(origem, ambiente.IsProduction()))
            .Distinct(StringComparer.Ordinal)
            .ToArray();

        if (origens.Length > 0)
        {
            services.AddCors(opcoes =>
                opcoes.AddPolicy(NomePolitica, policy => policy
                    .WithOrigins(origens)
                    .AllowAnyHeader()
                    .AllowAnyMethod()
                    .AllowCredentials()));
        }

        return services;
    }

    private static string ValidarOrigem(string origem, bool exigirHttps)
    {
        if (origem.Contains('*'))
            throw new InvalidOperationException(
                $"CORS: curingas não são permitidos em '{ChaveOrigens}'. Informe origens explícitas.");

        if (!Uri.TryCreate(origem, UriKind.Absolute, out var uri))
            throw new InvalidOperationException(
                $"CORS: origem inválida '{origem}' em '{ChaveOrigens}'. Use uma URL absoluta, por exemplo https://app.exemplo.com.");

        var https = string.Equals(uri.Scheme, Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase);
        var http = string.Equals(uri.Scheme, Uri.UriSchemeHttp, StringComparison.OrdinalIgnoreCase);

        if (!https && !http)
            throw new InvalidOperationException(
                $"CORS: origem inválida '{origem}' em '{ChaveOrigens}'. Use http ou https.");

        if (exigirHttps && !https)
            throw new InvalidOperationException(
                $"CORS: HTTPS é obrigatório em produção ('{ChaveOrigens}'). Origem inválida: '{origem}'.");

        if (!string.IsNullOrEmpty(uri.UserInfo) ||
            !string.IsNullOrEmpty(uri.Query) ||
            !string.IsNullOrEmpty(uri.Fragment) ||
            (!string.IsNullOrEmpty(uri.AbsolutePath) && uri.AbsolutePath != "/"))
            throw new InvalidOperationException(
                $"CORS: origem inválida '{origem}' em '{ChaveOrigens}'. Não informe caminho, query, fragmento ou credenciais.");

        var host = uri.Host;
        if (string.IsNullOrWhiteSpace(host) || host.StartsWith('.') || host.EndsWith('.'))
            throw new InvalidOperationException(
                $"CORS: host inválido na origem '{origem}' de '{ChaveOrigens}'.");

        return uri.GetLeftPart(UriPartial.Authority);
    }
}
