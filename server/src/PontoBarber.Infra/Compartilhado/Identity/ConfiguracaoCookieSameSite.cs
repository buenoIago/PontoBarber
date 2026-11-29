using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;

namespace PontoBarber.Infra.Compartilhado.Identity;

/// <summary>
/// Política de SameSite dos cookies da API. O padrão local permanece Lax;
/// ambientes com frontend em origem distinta devem definir None explicitamente.
/// </summary>
public static class ConfiguracaoCookieSameSite
{
    public const string Chave = "Cookies:SameSite";

    public static SameSiteMode Obter(IConfiguration? configuracao)
    {
        var valor = configuracao?[Chave];
        return Enum.TryParse<SameSiteMode>(valor, ignoreCase: true, out var modo)
            ? modo
            : SameSiteMode.Lax;
    }
}
