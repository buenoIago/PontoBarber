namespace PontoBarber.Aplicacao.Modulos.Auth;

/// <summary>
/// Registra apenas etapas e resultados do fluxo de OTP. Nenhum dado pessoal,
/// código, salt, HMAC ou credencial faz parte desta abstração.
/// </summary>
public interface IOtpInstrumentacao
{
    void Etapa(string etapa, string resultado);

    void Falha(string etapa, Exception excecao);
}

/// <summary>Implementação neutra usada quando não há instrumentação configurada.</summary>
public sealed class OtpInstrumentacaoNulo : IOtpInstrumentacao
{
    public static readonly OtpInstrumentacaoNulo Instancia = new();

    private OtpInstrumentacaoNulo()
    {
    }

    public void Etapa(string etapa, string resultado)
    {
    }

    public void Falha(string etapa, Exception excecao)
    {
    }
}
