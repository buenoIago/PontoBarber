using MailKit.Security;
using Microsoft.Extensions.Configuration;

namespace PontoBarber.Infra.Modulos.Auth;

/// <summary>
/// Configuração SMTP lida exclusivamente das variáveis de ambiente.
/// Nenhum valor sensível é registrado em log.
/// </summary>
public sealed class ConfiguracaoEmailSmtp
{
    public const string RemetentePadraoLocal = "nao-responder@pontobarber.local";

    public string Host { get; init; } = string.Empty;
    public int Porta { get; init; } = 1025;
    public string Usuario { get; init; } = string.Empty;
    public string Senha { get; init; } = string.Empty;
    public string Remetente { get; init; } = RemetentePadraoLocal;
    public SecureSocketOptions Seguranca { get; init; } = SecureSocketOptions.None;

    public bool Autenticar =>
        !string.IsNullOrWhiteSpace(Usuario) || !string.IsNullOrWhiteSpace(Senha);

    public static ConfiguracaoEmailSmtp Ler(IConfiguration configuracao)
    {
        var segurancaTexto = configuracao["Email:Smtp:Security"];
        var seguranca = string.IsNullOrWhiteSpace(segurancaTexto)
            ? SecureSocketOptions.None
            : segurancaTexto.Trim().ToLowerInvariant() switch
            {
                "none" => SecureSocketOptions.None,
                "starttls" => SecureSocketOptions.StartTls,
                "sslonconnect" or "ssl" or "implicit" => SecureSocketOptions.SslOnConnect,
                _ => throw new InvalidOperationException(
                    "Email__Smtp__Security inválido. Use None, StartTls ou SslOnConnect."),
            };

        return new ConfiguracaoEmailSmtp
        {
            Host = configuracao["Email:Smtp:Host"] ?? string.Empty,
            Porta = int.TryParse(configuracao["Email:Smtp:Port"], out var porta) ? porta : 1025,
            Usuario = configuracao["Email:Smtp:User"] ?? string.Empty,
            Senha = configuracao["Email:Smtp:Password"] ?? string.Empty,
            Remetente = configuracao["Email:From"] ?? RemetentePadraoLocal,
            Seguranca = seguranca,
        };
    }
}
