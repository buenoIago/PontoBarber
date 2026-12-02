using PontoBarber.Aplicacao.Compartilhado;
using PontoBarber.Aplicacao.Modulos.Disponibilidade;

#pragma warning disable CA1707 // Nomenclatura de testes Metodo_Cenario_Resultado (TDD §7.1)

namespace PontoBarber.Testes.Unidade;

/// <summary>Janela de consulta de disponibilidade: máximo 21 dias no fuso da barbearia.</summary>
[TestClass]
public sealed class CalculoDisponibilidadeTestes
{
    private static readonly DateOnly _hoje = new(2026, 12, 02);

    [TestMethod]
    public void ValidarJanela_DiaAtual_Aceita()
    {
        ConsultarDisponibilidade.ValidarJanela(_hoje, _hoje, null);
    }

    [TestMethod]
    public void ValidarJanela_DiaSeguinte_Aceita()
    {
        ConsultarDisponibilidade.ValidarJanela(_hoje, _hoje.AddDays(1), null);
    }

    [TestMethod]
    public void ValidarJanela_TerceiroDia_Aceita()
    {
        ConsultarDisponibilidade.ValidarJanela(_hoje, _hoje.AddDays(2), null);
    }

    [TestMethod]
    public void ValidarJanela_QuartoDia_Aceita()
    {
        ConsultarDisponibilidade.ValidarJanela(_hoje, _hoje.AddDays(3), null);
    }

    [TestMethod]
    public void ValidarJanela_DataPosteriorDentroDe21Dias_Aceita()
    {
        ConsultarDisponibilidade.ValidarJanela(_hoje, _hoje.AddDays(20), null);
    }

    [TestMethod]
    public void ValidarJanela_LimiteMaximo21Dias_Aceita()
    {
        ConsultarDisponibilidade.ValidarJanela(_hoje, _hoje.AddDays(21), null);
    }

    [TestMethod]
    public void ValidarJanela_AlemDe21Dias_Rejeita()
    {
        var excecao = Assert.ThrowsExactly<ExcecaoValidacaoAplicacao>(
            () => ConsultarDisponibilidade.ValidarJanela(_hoje, _hoje.AddDays(22), null));

        Assert.IsTrue(excecao.Erros.ContainsKey("data"));
    }

    [TestMethod]
    public void ValidarJanela_DataPassada_Rejeita()
    {
        var excecao = Assert.ThrowsExactly<ExcecaoValidacaoAplicacao>(
            () => ConsultarDisponibilidade.ValidarJanela(_hoje, _hoje.AddDays(-1), null));

        Assert.IsTrue(excecao.Erros.ContainsKey("data"));
    }

    [TestMethod]
    public void ValidarJanela_ParametroDiasMaiorQue21_Rejeita()
    {
        var excecao = Assert.ThrowsExactly<ExcecaoValidacaoAplicacao>(
            () => ConsultarDisponibilidade.ValidarJanela(_hoje, _hoje.AddDays(21), 22));

        Assert.IsTrue(excecao.Erros.ContainsKey("dias"));
    }

    [TestMethod]
    public void ValidarJanela_ComDias1_DataDentroDoLimite_Aceita()
    {
        // Compatibilidade: clientes que enviam dias=1 não devem ter datas válidas rejeitadas.
        ConsultarDisponibilidade.ValidarJanela(_hoje, _hoje.AddDays(3), 1);
    }
}

#pragma warning restore CA1707
