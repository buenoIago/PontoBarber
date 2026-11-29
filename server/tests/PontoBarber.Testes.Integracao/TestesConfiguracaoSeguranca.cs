using MailKit.Security;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using MimeKit;
using PontoBarber.Aplicacao.Modulos.Auth;
using PontoBarber.Infra.Modulos.Auth;

namespace PontoBarber.Testes.Integracao;

/// <summary>
/// Testes de configuração de SMTP e chave HMAC. Nenhum destes testes abre
/// conexão de rede nem acessa banco externo.
/// </summary>
[TestClass]
public sealed class TestesConfiguracaoSeguranca
{
    private const string _chaveValidaTeste = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";
    private const string _senhaTeste = "senha-ficticia-de-teste";

    [TestMethod]
    public async Task Smtp_ComAutenticacaoEStartTls_DeveConectarAutenticarEEnviar()
    {
        var configuracao = Configuracao(
            ("Email:Smtp:Host", "smtp.teste.invalid"),
            ("Email:Smtp:Port", "587"),
            ("Email:Smtp:User", "usuario-teste"),
            ("Email:Smtp:Password", _senhaTeste),
            ("Email:Smtp:Security", "StartTls"),
            ("Email:From", "remetente@teste.invalid"));

        var fabrica = new FabricaSmtpFalsa();
        var enviador = new EnviadorEmailSmtp(ConfiguracaoEmailSmtp.Ler(configuracao), fabrica);

        await enviador.EnviarAsync("destino@teste.invalid", "Assunto", "Corpo", CancellationToken.None);

        var cliente = fabrica.Ultimo;
        Assert.AreEqual("smtp.teste.invalid", cliente.Host);
        Assert.AreEqual(587, cliente.Porta);
        Assert.AreEqual(SecureSocketOptions.StartTls, cliente.Seguranca);
        Assert.IsTrue(cliente.Autenticou);
        Assert.AreEqual("usuario-teste", cliente.Usuario);
        Assert.AreEqual(_senhaTeste, cliente.Senha);
        Assert.IsTrue(cliente.Enviou);
        Assert.IsTrue(cliente.Desconectou);
    }

    [TestMethod]
    public async Task Smtp_ComSslImplicito_DeveUsarSslOnConnectSemAutenticar()
    {
        var configuracao = Configuracao(
            ("Email:Smtp:Host", "smtp.teste.invalid"),
            ("Email:Smtp:Port", "465"),
            ("Email:Smtp:Security", "SslOnConnect"),
            ("Email:From", "remetente@teste.invalid"));

        var fabrica = new FabricaSmtpFalsa();
        var enviador = new EnviadorEmailSmtp(ConfiguracaoEmailSmtp.Ler(configuracao), fabrica);

        await enviador.EnviarAsync("destino@teste.invalid", "Assunto", "Corpo", CancellationToken.None);

        Assert.AreEqual(SecureSocketOptions.SslOnConnect, fabrica.Ultimo.Seguranca);
        Assert.IsFalse(fabrica.Ultimo.Autenticou);
        Assert.IsTrue(fabrica.Ultimo.Enviou);
    }

    [TestMethod]
    public void Producao_CredenciaisSemCriptografia_DeveFalharSemExporSenha()
    {
        var configuracao = Configuracao(
            ("Seguranca:OtpHmacChave", _chaveValidaTeste),
            ("Email:Smtp:Host", "smtp.teste.invalid"),
            ("Email:Smtp:Port", "465"),
            ("Email:Smtp:User", "usuario-teste"),
            ("Email:Smtp:Password", _senhaTeste),
            ("Email:Smtp:Security", "None"),
            ("Email:From", "remetente@teste.invalid"));

        var excecao = Assert.ThrowsExactly<InvalidOperationException>(
            () => ValidacaoConfiguracaoProducao.Validar(configuracao, producao: true));

        StringAssert.Contains(excecao.Message, "Credenciais SMTP");
        Assert.IsFalse(excecao.Message.Contains(_senhaTeste, StringComparison.Ordinal));
    }

    [TestMethod]
    public void Producao_SemHostSmtp_DeveFalharNaInicializacao()
    {
        var configuracao = Configuracao(
            ("Seguranca:OtpHmacChave", _chaveValidaTeste),
            ("Email:Smtp:Security", "StartTls"),
            ("Email:From", "remetente@teste.invalid"));

        var excecao = Assert.ThrowsExactly<InvalidOperationException>(
            () => ValidacaoConfiguracaoProducao.Validar(configuracao, producao: true));

        StringAssert.Contains(excecao.Message, "Email__Smtp__Host");
    }

    [TestMethod]
    public void Producao_SemChaveOtp_DeveFalharSemExporValor()
    {
        var configuracao = Configuracao(
            ("Email:Smtp:Host", "smtp.teste.invalid"),
            ("Email:Smtp:Port", "587"),
            ("Email:Smtp:Security", "StartTls"),
            ("Email:From", "remetente@teste.invalid"));

        var excecao = Assert.ThrowsExactly<InvalidOperationException>(
            () => ValidacaoConfiguracaoProducao.Validar(configuracao, producao: true));

        StringAssert.Contains(excecao.Message, "Seguranca__OtpHmacChave");
    }

    [TestMethod]
    [DataRow("valor-que-nao-e-base64")]
    [DataRow("AAAAAAAAAAAAAAAAAAAAAA==")]
    public void Producao_ChaveOtpInvalida_DeveFalhar(string valorInvalido)
    {
        var configuracao = Configuracao(
            ("Seguranca:OtpHmacChave", valorInvalido),
            ("Email:Smtp:Host", "smtp.teste.invalid"),
            ("Email:Smtp:Port", "587"),
            ("Email:Smtp:Security", "StartTls"),
            ("Email:From", "remetente@teste.invalid"));

        var excecao = Assert.ThrowsExactly<InvalidOperationException>(
            () => ValidacaoConfiguracaoProducao.Validar(configuracao, producao: true));

        Assert.IsFalse(excecao.Message.Contains(valorInvalido, StringComparison.Ordinal));
    }

    [TestMethod]
    public void Producao_ChaveOtpValidaENetworkSegura_NaoLanca()
    {
        var configuracao = Configuracao(
            ("Seguranca:OtpHmacChave", _chaveValidaTeste),
            ("Email:Smtp:Host", "smtp.teste.invalid"),
            ("Email:Smtp:Port", "587"),
            ("Email:Smtp:Security", "StartTls"),
            ("Email:From", "remetente@teste.invalid"));

        ValidacaoConfiguracaoProducao.Validar(configuracao, producao: true);
    }

    [TestMethod]
    public void Development_SemChaveOtp_DeveUsarChaveEfemerraDe32Bytes()
    {
        var configuracao = Configuracao();
        var provider = new OtpHmacProvider(configuracao);

        Assert.AreEqual(32, provider.Chave.Length);
    }

    [TestMethod]
    public void Development_SmtpLocalSemCredenciais_NaoExigeCriptografia()
    {
        var configuracao = Configuracao(
            ("Email:Smtp:Host", "localhost"),
            ("Email:Smtp:Port", "1025"),
            ("Email:Smtp:Security", "None"),
            ("Email:From", "nao-responder@pontobarber.local"));

        ValidacaoConfiguracaoProducao.Validar(configuracao, producao: false);
    }

    [TestMethod]
    public void Producao_SemPortaSmtp_DeveFalharComMensagemClara()
    {
        var configuracao = Configuracao(
            ("Seguranca:OtpHmacChave", _chaveValidaTeste),
            ("Email:Smtp:Host", "smtp.teste.invalid"),
            ("Email:Smtp:Security", "StartTls"),
            ("Email:From", "remetente@teste.invalid"));

        var excecao = Assert.ThrowsExactly<InvalidOperationException>(
            () => ValidacaoConfiguracaoProducao.Validar(configuracao, producao: true));

        StringAssert.Contains(excecao.Message, "Email__Smtp__Port");
    }

    [TestMethod]
    [DataRow("587")]
    [DataRow("465")]
    [DataRow("2525")]
    public void Producao_PortaValida_NaoLanca(string porta)
    {
        var configuracao = Configuracao(
            ("Seguranca:OtpHmacChave", _chaveValidaTeste),
            ("Email:Smtp:Host", "smtp.teste.invalid"),
            ("Email:Smtp:Port", porta),
            ("Email:Smtp:Security", "StartTls"),
            ("Email:From", "remetente@teste.invalid"));

        ValidacaoConfiguracaoProducao.Validar(configuracao, producao: true);
    }

    [TestMethod]
    [DataRow("0")]
    [DataRow("65536")]
    [DataRow("nao-e-numero")]
    public void Producao_PortaInvalida_DeveFalhar(string porta)
    {
        var configuracao = Configuracao(
            ("Seguranca:OtpHmacChave", _chaveValidaTeste),
            ("Email:Smtp:Host", "smtp.teste.invalid"),
            ("Email:Smtp:Port", porta),
            ("Email:Smtp:Security", "StartTls"),
            ("Email:From", "remetente@teste.invalid"));

        var excecao = Assert.ThrowsExactly<InvalidOperationException>(
            () => ValidacaoConfiguracaoProducao.Validar(configuracao, producao: true));

        StringAssert.Contains(excecao.Message, "Email__Smtp__Port");
    }

    [TestMethod]
    public void Development_SemPorta_UsaPadraoMailpit()
    {
        var configuracao = Configuracao(
            ("Email:Smtp:Host", "localhost"),
            ("Email:Smtp:Security", "None"),
            ("Email:From", "nao-responder@pontobarber.local"));

        ValidacaoConfiguracaoProducao.Validar(configuracao, producao: false);

        Assert.AreEqual(1025, ConfiguracaoEmailSmtp.Ler(configuracao).Porta);
    }

    [TestMethod]
    [DataRow("1025")]
    [DataRow("587")]
    public void Development_PortaValida_NaoLanca(string porta)
    {
        var configuracao = Configuracao(
            ("Email:Smtp:Host", "localhost"),
            ("Email:Smtp:Port", porta),
            ("Email:Smtp:Security", "None"),
            ("Email:From", "nao-responder@pontobarber.local"));

        ValidacaoConfiguracaoProducao.Validar(configuracao, producao: false);
    }

    [TestMethod]
    [DataRow("0")]
    [DataRow("70000")]
    [DataRow("abc")]
    public void Development_PortaInvalida_DeveFalhar(string porta)
    {
        var configuracao = Configuracao(
            ("Email:Smtp:Host", "localhost"),
            ("Email:Smtp:Port", porta),
            ("Email:Smtp:Security", "None"),
            ("Email:From", "nao-responder@pontobarber.local"));

        var excecao = Assert.ThrowsExactly<InvalidOperationException>(
            () => ValidacaoConfiguracaoProducao.Validar(configuracao, producao: false));

        StringAssert.Contains(excecao.Message, "Email__Smtp__Port");
    }

    [TestMethod]
    public async Task Instrumentacao_Smtp_RegistraEtapasSemExporDadosSensiveis()
    {
        var configuracao = Configuracao(
            ("Email:Smtp:Host", "smtp.teste.invalid"),
            ("Email:Smtp:Port", "2525"),
            ("Email:Smtp:User", "usuario-ficticio"),
            ("Email:Smtp:Password", _senhaTeste),
            ("Email:Smtp:Security", "StartTls"),
            ("Email:From", "remetente@teste.invalid"));

        var fabrica = new FabricaSmtpFalsa();
        var instrumentacao = new InstrumentacaoFalsa();
        var enviador = new EnviadorEmailSmtp(
            ConfiguracaoEmailSmtp.Ler(configuracao), fabrica, instrumentacao);

        await enviador.EnviarAsync(
            "destino@teste.invalid", "Assunto", "corpo-ficticio", CancellationToken.None);

        CollectionAssert.Contains(instrumentacao.Etapas, "smtp.conexao.inicio:ok");
        CollectionAssert.Contains(instrumentacao.Etapas, "smtp.autenticacao:ok");
        CollectionAssert.Contains(instrumentacao.Etapas, "smtp.envio:ok");
        CollectionAssert.Contains(instrumentacao.Etapas, "smtp.desconexao:ok");
        Assert.IsFalse(instrumentacao.Etapas.Any(etapa =>
            etapa.Contains(_senhaTeste, StringComparison.Ordinal) ||
            etapa.Contains("destino@teste.invalid", StringComparison.Ordinal) ||
            etapa.Contains("corpo-ficticio", StringComparison.Ordinal)));
    }

    [TestMethod]
    public async Task Instrumentacao_Smtp_Falha_RegistraEtapaEExcecaoOriginal()
    {
        var configuracao = Configuracao(
            ("Email:Smtp:Host", "smtp.teste.invalid"),
            ("Email:Smtp:Port", "2525"),
            ("Email:Smtp:Security", "StartTls"),
            ("Email:From", "remetente@teste.invalid"));

        var falha = new InvalidOperationException("falha-ficticia");
        var fabrica = new FabricaSmtpFalsa { Falha = falha };
        var instrumentacao = new InstrumentacaoFalsa();
        var enviador = new EnviadorEmailSmtp(
            ConfiguracaoEmailSmtp.Ler(configuracao), fabrica, instrumentacao);

        await Assert.ThrowsExactlyAsync<InvalidOperationException>(() =>
            enviador.EnviarAsync("destino@teste.invalid", "Assunto", "corpo", CancellationToken.None));

        Assert.AreEqual(1, instrumentacao.Falhas.Count);
        Assert.AreEqual("smtp.conexao.inicio", instrumentacao.Falhas[0].Etapa);
        Assert.AreSame(falha, instrumentacao.Falhas[0].Excecao);
    }

    [TestMethod]
    public void OtpInstrumentacao_MensagemDeLog_NaoContemExcecaoOuSegredo()
    {
        var logger = new LoggerFalso();
        var instrumentacao = new OtpInstrumentacao(logger);

        instrumentacao.Falha("smtp.envio", new InvalidOperationException(_senhaTeste));

        Assert.AreEqual(1, logger.Mensagens.Count);
        StringAssert.Contains(logger.Mensagens[0], "smtp.envio");
        Assert.IsFalse(logger.Mensagens[0].Contains(_senhaTeste, StringComparison.Ordinal));
    }

    private static IConfiguration Configuracao(params (string Chave, string Valor)[] pares) =>
        new ConfigurationBuilder()
            .AddInMemoryCollection(pares.Select(par =>
                new KeyValuePair<string, string?>(par.Chave, par.Valor)))
            .Build();

    private sealed class InstrumentacaoFalsa : IOtpInstrumentacao
    {
        public List<string> Etapas { get; } = [];

        public List<(string Etapa, Exception Excecao)> Falhas { get; } = [];

        public void Etapa(string etapa, string resultado) => Etapas.Add($"{etapa}:{resultado}");

        public void Falha(string etapa, Exception excecao) => Falhas.Add((etapa, excecao));
    }

    private sealed class LoggerFalso : ILogger<OtpInstrumentacao>
    {
        public List<string> Mensagens { get; } = [];

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel,
            EventId eventId,
            TState state,
            Exception? exception,
            Func<TState, Exception?, string> formatter) =>
            Mensagens.Add(formatter(state, exception));
    }

    private sealed class FabricaSmtpFalsa : ISmtpClientFactory
    {
        public Exception? Falha { get; set; }

        public ClienteSmtpFalsa Ultimo { get; private set; } = new();

        public ISmtpClient Criar()
        {
            Ultimo = new ClienteSmtpFalsa { Falha = Falha };
            return Ultimo;
        }
    }

    private sealed class ClienteSmtpFalsa : ISmtpClient
    {
        public Exception? Falha { get; set; }

        public string Host { get; private set; } = string.Empty;
        public int Porta { get; private set; }
        public SecureSocketOptions Seguranca { get; private set; }
        public string Usuario { get; private set; } = string.Empty;
        public string Senha { get; private set; } = string.Empty;
        public bool Autenticou { get; private set; }
        public bool Enviou { get; private set; }
        public bool Desconectou { get; private set; }

        public Task ConnectAsync(string host, int porta, SecureSocketOptions seguranca, CancellationToken cancellationToken)
        {
            if (Falha is not null)
                throw Falha;

            Host = host;
            Porta = porta;
            Seguranca = seguranca;
            return Task.CompletedTask;
        }

        public Task AuthenticateAsync(string usuario, string senha, CancellationToken cancellationToken)
        {
            Autenticou = true;
            Usuario = usuario;
            Senha = senha;
            return Task.CompletedTask;
        }

        public Task SendAsync(MimeMessage mensagem, CancellationToken cancellationToken)
        {
            Enviou = true;
            return Task.CompletedTask;
        }

        public Task DisconnectAsync(CancellationToken cancellationToken)
        {
            Desconectou = true;
            return Task.CompletedTask;
        }

        public ValueTask DisposeAsync() => ValueTask.CompletedTask;
    }
}
