using Microsoft.Extensions.Logging;
using PontoBarber.Aplicacao.Modulos.Auth;

namespace PontoBarber.Infra.Modulos.Auth;

/// <summary>
/// Instrumentação do fluxo de OTP. Escreve somente nomes de etapas; a exceção
/// original é preservada e passa pela política de redação do pipeline de logs.
/// </summary>
public sealed partial class OtpInstrumentacao(ILogger<OtpInstrumentacao> logger) : IOtpInstrumentacao
{
    [LoggerMessage(Level = LogLevel.Information, Message = "OTP etapa {Etapa}: {Resultado}")]
    private static partial void LogEtapa(ILogger logger, string etapa, string resultado);

    [LoggerMessage(Level = LogLevel.Error, Message = "OTP falhou na etapa {Etapa}")]
    private static partial void LogFalha(ILogger logger, Exception excecao, string etapa);

    public void Etapa(string etapa, string resultado) => LogEtapa(logger, etapa, resultado);

    public void Falha(string etapa, Exception excecao) => LogFalha(logger, excecao, etapa);
}
