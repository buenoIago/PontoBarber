using MailKit.Security;
using Microsoft.Extensions.Configuration;

namespace PontoBarber.Infra.Modulos.Auth;

/// <summary>
/// Validação fail-fast das configurações sensíveis exigidas em produção.
/// As mensagens nunca incluem valores de segredos.
/// </summary>
public static class ValidacaoConfiguracaoProducao
{
    public const string ChaveOtp = "Seguranca:OtpHmacChave";
    public const int TamanhoMinimoChaveOtp = 32;

    public static void Validar(IConfiguration configuracao, bool producao)
    {
        ValidarChaveOtp(configuracao, producao);
        ValidarEmail(configuracao, producao);
    }

    private static void ValidarChaveOtp(IConfiguration configuracao, bool producao)
    {
        if (!producao)
            return;

        var valor = configuracao[ChaveOtp];
        if (string.IsNullOrWhiteSpace(valor))
            throw new InvalidOperationException(
                $"{ChaveOtp.Replace(":", "__")} é obrigatório em Production.");

        byte[] bytes;
        try
        {
            bytes = Convert.FromBase64String(valor);
        }
        catch (FormatException)
        {
            throw new InvalidOperationException($"{ChaveOtp.Replace(":", "__")} deve ser Base64 válido.");
        }

        if (bytes.Length < TamanhoMinimoChaveOtp)
            throw new InvalidOperationException(
                $"{ChaveOtp.Replace(":", "__")} deve conter pelo menos {TamanhoMinimoChaveOtp} bytes após decodificação.");
    }

    private static void ValidarEmail(IConfiguration configuracao, bool producao)
    {
        var modoMemoria = string.Equals(
            configuracao["Email:Modo"], "Memoria", StringComparison.OrdinalIgnoreCase);

        if (modoMemoria)
        {
            if (producao)
                throw new InvalidOperationException("Email__Modo=Memoria não é permitido em Production.");
            return;
        }

        var opcoes = ConfiguracaoEmailSmtp.Ler(configuracao);

        if (string.IsNullOrWhiteSpace(opcoes.Host))
            throw new InvalidOperationException("Email__Smtp__Host é obrigatório para envio SMTP.");

        var portaTexto = configuracao["Email:Smtp:Port"];
        if (producao && string.IsNullOrWhiteSpace(portaTexto))
            throw new InvalidOperationException(
                "Email__Smtp__Port é obrigatório em Production.");

        if (!string.IsNullOrWhiteSpace(portaTexto) &&
            !int.TryParse(portaTexto, out _))
            throw new InvalidOperationException(
                "Email__Smtp__Port deve ser um número inteiro entre 1 e 65535.");

        if (opcoes.Porta is < 1 or > 65535)
            throw new InvalidOperationException("Email__Smtp__Port deve estar entre 1 e 65535.");

        if (string.IsNullOrWhiteSpace(opcoes.Remetente))
            throw new InvalidOperationException("Email__From é obrigatório para envio SMTP.");

        if (producao && string.Equals(opcoes.Remetente, ConfiguracaoEmailSmtp.RemetentePadraoLocal, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Email__From deve ser configurado em Production.");

        if (opcoes.Autenticar &&
            (string.IsNullOrWhiteSpace(opcoes.Usuario) || string.IsNullOrWhiteSpace(opcoes.Senha)))
            throw new InvalidOperationException(
                "Email__Smtp__User e Email__Smtp__Password devem ser informados juntos.");

        if (opcoes.Autenticar && opcoes.Seguranca == SecureSocketOptions.None)
            throw new InvalidOperationException(
                "Credenciais SMTP exigem Email__Smtp__Security=StartTls ou SslOnConnect.");

        if (producao && opcoes.Seguranca == SecureSocketOptions.None)
            throw new InvalidOperationException(
                "Email__Smtp__Security não pode ser None em Production.");
    }
}
