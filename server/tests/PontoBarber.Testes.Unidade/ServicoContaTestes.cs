using Microsoft.VisualStudio.TestTools.UnitTesting;
using PontoBarber.Aplicacao.Auth;
using PontoBarber.Aplicacao.Compartilhado;
using PontoBarber.Aplicacao.Modulos.Auth;
using PontoBarber.Dominio.Modulos.Auth;

#pragma warning disable CA1707 // Nomenclatura de testes Metodo_Cenario_Resultado (TDD §7.1)

namespace PontoBarber.Testes.Unidade;

[TestClass]
public sealed class ServicoContaTestes
{
    [TestMethod]
    public async Task CadastrarClienteAsync_NormalizaEmailETelefone()
    {
        var identidade = new IdentidadeFake();
        var servico = CriarServico(identidade);

        await servico.CadastrarClienteAsync(
            new RegistroClienteRequest(
                " Nome Teste ",
                " Cliente@Exemplo.COM ",
                "(11) 99999-9999"),
            CancellationToken.None);

        Assert.IsNotNull(identidade.Cliente);
        Assert.AreEqual("cliente@exemplo.com", identidade.Cliente.Email);
        Assert.AreEqual("11999999999", identidade.Cliente.Telefone);
        Assert.AreEqual("Nome Teste", identidade.Cliente.NomeCompleto);
    }

    [TestMethod]
    public async Task CadastrarBarbeiroAsync_NormalizaEmailETelefone()
    {
        var identidade = new IdentidadeFake();
        var servico = CriarServico(identidade);

        await servico.CadastrarBarbeiroAsync(
            new RegistroProfissionalRequest(
                "Nome Teste",
                " BARBEIRO@Exemplo.com ",
                "(11) 3333-4444",
                "Senha123",
                "Senha123"),
            CancellationToken.None);

        Assert.IsNotNull(identidade.Barbeiro);
        Assert.AreEqual("barbeiro@exemplo.com", identidade.Barbeiro.Email);
        Assert.AreEqual("1133334444", identidade.Barbeiro.Telefone);
    }

    [TestMethod]
    [DataRow("a@")]
    [DataRow("@exemplo.com")]
    [DataRow("a@@exemplo.com")]
    [DataRow("a@exemplo")]
    public async Task CadastrarClienteAsync_EmailInvalido_Rejeita(string email)
    {
        var servico = CriarServico(new IdentidadeFake());

        var excecao = await Assert.ThrowsExactlyAsync<ExcecaoValidacaoAplicacao>(() =>
            servico.CadastrarClienteAsync(
                new RegistroClienteRequest("Nome Teste", email, "11999999999"),
                CancellationToken.None));

        Assert.IsTrue(excecao.Erros.ContainsKey("email"));
        CollectionAssert.Contains(excecao.Erros["email"], "Informe um e-mail válido.");
    }

    [TestMethod]
    [DataRow("123")]
    [DataRow("119999999")]
    [DataRow("1199999999999")]
    [DataRow("10999999999")]
    public async Task CadastrarClienteAsync_TelefoneInvalido_Rejeita(string telefone)
    {
        var servico = CriarServico(new IdentidadeFake());

        var excecao = await Assert.ThrowsExactlyAsync<ExcecaoValidacaoAplicacao>(() =>
            servico.CadastrarClienteAsync(
                new RegistroClienteRequest("Nome Teste", "cliente@exemplo.com", telefone),
                CancellationToken.None));

        Assert.IsTrue(excecao.Erros.ContainsKey("telefone"));
    }

    [TestMethod]
    [DataRow("11999999999")]
    [DataRow("1133334444")]
    public async Task CadastrarClienteAsync_TelefoneValido_Aceita(string telefone)
    {
        var identidade = new IdentidadeFake();
        var servico = CriarServico(identidade);

        await servico.CadastrarClienteAsync(
            new RegistroClienteRequest("Nome Teste", "cliente@exemplo.com", telefone),
            CancellationToken.None);

        Assert.IsNotNull(identidade.Cliente);
        Assert.AreEqual(telefone, identidade.Cliente.Telefone);
    }

    private static ServicoConta CriarServico(IdentidadeFake identidade) =>
        new(identidade, new CodigoOtpFake(), new EnviadorEmailFake(), new HmacFake());

    private sealed class IdentidadeFake : IIdentidade
    {
        public DadosRegistroCliente? Cliente { get; private set; }
        public DadosRegistro? Barbeiro { get; private set; }

        public Task<string> CriarUsuarioAsync(
            DadosRegistro dados, string tipoUsuario, CancellationToken cancellationToken)
        {
            Barbeiro = dados;
            return Task.FromResult("u1");
        }

        public Task<string> CriarClienteAsync(
            DadosRegistroCliente dados, CancellationToken cancellationToken)
        {
            Cliente = dados;
            return Task.FromResult("u1");
        }

        public Task<ResultadoAutenticacao> AutenticarAsync(
            string email, string senha, CancellationToken cancellationToken) =>
            Task.FromResult(ResultadoAutenticacao.Sucesso);

        public Task AutenticarSemSenhaAsync(string usuarioId, CancellationToken cancellationToken) =>
            Task.CompletedTask;

        public Task<DadosConta?> ObterContaAsync(string usuarioId, CancellationToken cancellationToken) =>
            Task.FromResult<DadosConta?>(null);

        public Task<DadosConta?> ObterContaPorEmailAsync(string email, CancellationToken cancellationToken) =>
            Task.FromResult<DadosConta?>(null);

        public Task EncerrarSessaoAsync(CancellationToken cancellationToken) => Task.CompletedTask;

        public Task<ResultadoAtualizacaoPerfil> AtualizarPerfilAsync(
            string usuarioId,
            string nomeCompleto,
            string email,
            string? telefone,
            CancellationToken cancellationToken) =>
            Task.FromResult(ResultadoAtualizacaoPerfil.Sucesso);

        public Task<ResultadoAlteracaoSenha> AlterarSenhaAsync(
            string usuarioId,
            string senhaAtual,
            string novaSenha,
            CancellationToken cancellationToken) =>
            Task.FromResult(ResultadoAlteracaoSenha.Sucesso);
    }

    private sealed class CodigoOtpFake : ICodigoOtpRepositorio
    {
        public Task<CodigoOtp?> ObterAsync(string email, CancellationToken cancellationToken) =>
            Task.FromResult<CodigoOtp?>(null);

        public Task SalvarAsync(CodigoOtp codigo, CancellationToken cancellationToken) =>
            Task.CompletedTask;

        public Task<bool> RegistrarTentativaInvalidaAsync(
            Guid codigoId, CancellationToken cancellationToken) =>
            Task.FromResult(false);

        public Task<bool> ConsumirAsync(
            Guid codigoId, DateTime agoraUtc, CancellationToken cancellationToken) =>
            Task.FromResult(false);
    }

    private sealed class EnviadorEmailFake : IEnviadorEmail
    {
        public Task EnviarAsync(
            string destinatario, string assunto, string corpo, CancellationToken cancellationToken) =>
            Task.CompletedTask;
    }

    private sealed class HmacFake : IOtpHmacProvider
    {
        public byte[] Chave { get; } = new byte[32];
    }
}
