using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using PontoBarber.Api.Modulos.Auth;
using PontoBarber.Aplicacao.Auth;
using PontoBarber.Aplicacao.Compartilhado;
using PontoBarber.Infra.Compartilhado.Orm;
using PontoBarber.Infra.Identity;

namespace PontoBarber.Testes.Integracao;

/// <summary>
/// Tasks 3.2 e 3.3: cadastro distinto e login compartilhado com bloqueio.
/// Os cenários que persistem dados usam SQL Server via Testcontainers.
/// </summary>
[TestClass]
public sealed class TestesConta
{
    private static readonly JsonSerializerOptions _json = new(JsonSerializerDefaults.Web);

    private static readonly WebApplicationFactoryClientOptions _opcoesCliente = new()
    {
        BaseAddress = new Uri("https://localhost"),
        AllowAutoRedirect = false,
        HandleCookies = true
    };

    [TestMethod]
    public async Task CadastroProfissional_ComConfirmacaoDivergente_Retorna400ComErroPorCampo()
    {
        using var fabrica = CriarFabricaComBanco();
        using var cliente = fabrica.CreateClient(_opcoesCliente);

        var resposta = await PostAsync(cliente, "/api/v1/auth/cadastro/profissional", new
        {
            nomeCompleto = "Profissional Teste",
            email = "profissional-divergente@exemplo.com",
            telefone = "11999999999",
            senha = "Senha123",
            confirmarSenha = "Senha456"
        });

        Assert.AreEqual(HttpStatusCode.BadRequest, resposta.StatusCode);
        var corpo = await LerCorpoAsync(resposta);
        Assert.AreEqual(CodigosErro.ValidacaoFalhou, corpo.GetProperty("code").GetString());
        Assert.IsTrue(corpo.GetProperty("errors").TryGetProperty("confirmarSenha", out _));
    }

    [TestMethod]
    public async Task ServicoConta_DefineTipoNoServidorENaoConfianteNoRequest()
    {
        var identidade = new IdentidadeMemoria();
        var servico = new ServicoConta(
            identidade, new CodigoOtpFake(), new EnviadorEmailFake(), new HmacProviderFake());
        var cliente = new RegistroClienteRequest("Nome", "cliente@exemplo.com", "11999999999");
        var profissional = new RegistroProfissionalRequest(
            "Nome", "barbeiro@exemplo.com", "11999999999", "Senha123", "Senha123");

        await servico.CadastrarClienteAsync(cliente, CancellationToken.None);
        await servico.CadastrarBarbeiroAsync(profissional, CancellationToken.None);

        CollectionAssert.AreEqual(
            new[] { ServicoConta.TipoCliente, ServicoConta.TipoBarbeiro },
            identidade.Tipos);

        Assert.AreEqual(
            ResultadoAutenticacao.CredenciaisInvalidas,
            await servico.AutenticarAsync(new LoginRequest("ninguem@exemplo.com", "Senha123"), CancellationToken.None));
    }

    [TestMethod]
    public async Task CadastroCliente_ComCamposVazios_Retorna400()
    {
        using var fabrica = CriarFabricaComBanco();
        using var cliente = fabrica.CreateClient(_opcoesCliente);

        var resposta = await PostAsync(cliente, "/api/v1/auth/cadastro/cliente", new
        {
            nomeCompleto = "",
            email = "",
            telefone = ""
        });

        Assert.AreEqual(HttpStatusCode.BadRequest, resposta.StatusCode);
        var corpo = await LerCorpoAsync(resposta);
        Assert.IsTrue(corpo.GetProperty("errors").TryGetProperty("email", out _));
    }

    [TestMethod]
    public async Task CadastroCliente_Valido_CriaUsuarioDoTipoCliente()
    {
        using var fabrica = CriarFabricaComBanco();
        using var cliente = fabrica.CreateClient(_opcoesCliente);
        var email = "cliente-" + Guid.NewGuid().ToString("N")[..8] + "@exemplo.com";

        var resposta = await PostAsync(cliente, "/api/v1/auth/cadastro/cliente", RegistroCliente(email));

        Assert.AreEqual(HttpStatusCode.Created, resposta.StatusCode);
        var usuario = await ObterUsuarioAsync(fabrica, email);
        Assert.AreEqual(ServicoConta.TipoCliente, usuario.UserType);
    }

    [TestMethod]
    public async Task CadastroBarbeiro_Valido_CriaUsuarioDoTipoProfissional()
    {
        using var fabrica = CriarFabricaComBanco();
        using var cliente = fabrica.CreateClient(_opcoesCliente);
        var email = "barbeiro-" + Guid.NewGuid().ToString("N")[..8] + "@exemplo.com";

        var resposta = await PostAsync(cliente, "/api/v1/auth/cadastro/profissional", RegistroProfissional(email));

        Assert.AreEqual(HttpStatusCode.Created, resposta.StatusCode);
        var usuario = await ObterUsuarioAsync(fabrica, email);
        Assert.AreEqual(ServicoConta.TipoBarbeiro, usuario.UserType);
    }

    [TestMethod]
    public async Task CadastroCliente_ComEmailDuplicado_Retorna409ENaoCriaSegundoUsuario()
    {
        using var fabrica = CriarFabricaComBanco();
        using var cliente = fabrica.CreateClient(_opcoesCliente);
        var email = "duplicado-" + Guid.NewGuid().ToString("N")[..8] + "@exemplo.com";

        var primeiro = await PostAsync(cliente, "/api/v1/auth/cadastro/cliente", RegistroCliente(email));
        var segundo = await PostAsync(cliente, "/api/v1/auth/cadastro/cliente", RegistroCliente(email));

        Assert.AreEqual(HttpStatusCode.Created, primeiro.StatusCode);
        Assert.AreEqual(HttpStatusCode.Conflict, segundo.StatusCode);
        var corpo = await LerCorpoAsync(segundo);
        Assert.AreEqual(CodigosErro.IdentidadeEmailDuplicado, corpo.GetProperty("code").GetString());
    }

    [TestMethod]
    public async Task CadastroCliente_ComEmailDuplicadoEmOutraCaixa_Retorna409()
    {
        using var fabrica = CriarFabricaComBanco();
        using var cliente = fabrica.CreateClient(_opcoesCliente);
        var email = "caixa-" + Guid.NewGuid().ToString("N")[..8] + "@exemplo.com";

        var primeiro = await PostAsync(cliente, "/api/v1/auth/cadastro/cliente", RegistroCliente(email.ToUpperInvariant()));
        var segundo = await PostAsync(cliente, "/api/v1/auth/cadastro/cliente", RegistroCliente(email));

        Assert.AreEqual(HttpStatusCode.Created, primeiro.StatusCode);
        Assert.AreEqual(HttpStatusCode.Conflict, segundo.StatusCode);
        var corpo = await LerCorpoAsync(segundo);
        Assert.AreEqual(CodigosErro.IdentidadeEmailDuplicado, corpo.GetProperty("code").GetString());
        Assert.AreEqual(1, await ContarUsuariosPorEmailAsync(fabrica, email));
    }

    [TestMethod]
    public async Task CadastroCliente_ComTelefoneDuplicadoFormatadoDiferente_Retorna409()
    {
        using var fabrica = CriarFabricaComBanco();
        using var cliente = fabrica.CreateClient(_opcoesCliente);
        var sufixo = Guid.NewGuid().ToString("N")[..8];

        var primeiro = await PostAsync(
            cliente, "/api/v1/auth/cadastro/cliente", RegistroCliente($"um-{sufixo}@exemplo.com", "11999999999"));
        var segundo = await PostAsync(
            cliente, "/api/v1/auth/cadastro/cliente", RegistroCliente($"dois-{sufixo}@exemplo.com", "(11) 99999-9999"));

        Assert.AreEqual(HttpStatusCode.Created, primeiro.StatusCode);
        Assert.AreEqual(HttpStatusCode.Conflict, segundo.StatusCode);
        var corpo = await LerCorpoAsync(segundo);
        Assert.AreEqual(CodigosErro.IdentidadeTelefoneDuplicado, corpo.GetProperty("code").GetString());
        Assert.AreEqual(1, await ContarUsuariosPorTelefoneAsync(fabrica, "11999999999"));
    }

    [TestMethod]
    public async Task CadastroCliente_ConcorrenteComTelefoneDuplicado_PersisteApenasUm()
    {
        using var fabrica = CriarFabricaComBanco();
        using var clienteA = fabrica.CreateClient(_opcoesCliente);
        using var clienteB = fabrica.CreateClient(_opcoesCliente);
        var sufixo = Guid.NewGuid().ToString("N")[..8];

        var respostas = await Task.WhenAll(
            PostAsync(clienteA, "/api/v1/auth/cadastro/cliente", RegistroCliente($"a-{sufixo}@exemplo.com", "11977778888")),
            PostAsync(clienteB, "/api/v1/auth/cadastro/cliente", RegistroCliente($"b-{sufixo}@exemplo.com", "(11) 97777-8888")));

        Assert.AreEqual(1, respostas.Count(resposta => resposta.StatusCode == HttpStatusCode.Created));
        Assert.AreEqual(1, respostas.Count(resposta => resposta.StatusCode == HttpStatusCode.Conflict));
        Assert.AreEqual(1, await ContarUsuariosPorTelefoneAsync(fabrica, "11977778888"));
    }

    [TestMethod]
    public async Task CadastroCliente_TelefonesValidosDe10E11Digitos_NormalizaParaDigitos()
    {
        using var fabrica = CriarFabricaComBanco();
        using var cliente = fabrica.CreateClient(_opcoesCliente);
        var sufixo = Guid.NewGuid().ToString("N")[..8];
        var emailFixo = $"fixo-{sufixo}@exemplo.com";
        var emailCelular = $"celular-{sufixo}@exemplo.com";

        var fixo = await PostAsync(
            cliente, "/api/v1/auth/cadastro/cliente", RegistroCliente(emailFixo, "(11) 3333-4444"));
        var celular = await PostAsync(
            cliente, "/api/v1/auth/cadastro/cliente", RegistroCliente(emailCelular, "(11) 99999-9999"));

        Assert.AreEqual(HttpStatusCode.Created, fixo.StatusCode);
        Assert.AreEqual(HttpStatusCode.Created, celular.StatusCode);
        Assert.AreEqual("1133334444", (await ObterUsuarioAsync(fabrica, emailFixo)).PhoneNumber);
        Assert.AreEqual("11999999999", (await ObterUsuarioAsync(fabrica, emailCelular)).PhoneNumber);
    }

    [TestMethod]
    [DataRow("119999999")]
    [DataRow("1199999999999")]
    [DataRow("10999999999")]
    public async Task CadastroCliente_TelefoneInvalido_Retorna400(string telefone)
    {
        using var fabrica = CriarFabricaComBanco();
        using var cliente = fabrica.CreateClient(_opcoesCliente);
        var email = $"tel-{Guid.NewGuid():N}@exemplo.com";

        var resposta = await PostAsync(
            cliente, "/api/v1/auth/cadastro/cliente", RegistroCliente(email, telefone));

        Assert.AreEqual(HttpStatusCode.BadRequest, resposta.StatusCode);
        var corpo = await LerCorpoAsync(resposta);
        Assert.IsTrue(corpo.GetProperty("errors").TryGetProperty("telefone", out _));
    }

    [TestMethod]
    [DataRow("a@")]
    [DataRow("@exemplo.com")]
    [DataRow("a@@exemplo.com")]
    [DataRow("a@exemplo")]
    public async Task CadastroCliente_EmailInvalido_Retorna400(string email)
    {
        using var fabrica = CriarFabricaComBanco();
        using var cliente = fabrica.CreateClient(_opcoesCliente);

        var resposta = await PostAsync(
            cliente, "/api/v1/auth/cadastro/cliente", RegistroCliente(email));

        Assert.AreEqual(HttpStatusCode.BadRequest, resposta.StatusCode);
        var corpo = await LerCorpoAsync(resposta);
        Assert.IsTrue(corpo.GetProperty("errors").TryGetProperty("email", out _));
    }

    [TestMethod]
    public async Task Login_ComCredenciaisInvalidas_Retorna401Generico()
    {
        using var fabrica = CriarFabricaComBanco();
        using var cliente = fabrica.CreateClient(_opcoesCliente);

        var resposta = await PostAsync(cliente, "/api/v1/auth/login", new
        {
            email = "inexistente@exemplo.com",
            senha = "Senha123"
        });

        Assert.AreEqual(HttpStatusCode.Unauthorized, resposta.StatusCode);
        var corpo = await LerCorpoAsync(resposta);
        Assert.AreEqual(CodigosErro.AutenticacaoCredenciaisInvalidas, corpo.GetProperty("code").GetString());
        Assert.AreEqual("E-mail ou senha incorretos.", corpo.GetProperty("detail").GetString());
    }

    [TestMethod]
    public async Task Login_ComCincoFalhas_Retorna423EContaFicaBloqueada()
    {
        using var fabrica = CriarFabricaComBanco();
        using var cliente = fabrica.CreateClient(_opcoesCliente);
        var email = "bloqueio-" + Guid.NewGuid().ToString("N")[..8] + "@exemplo.com";

        Assert.AreEqual(
            HttpStatusCode.Created,
            (await PostAsync(cliente, "/api/v1/auth/cadastro/profissional", RegistroProfissional(email))).StatusCode);

        for (var tentativa = 1; tentativa <= 5; tentativa++)
        {
            var resposta = await PostAsync(cliente, "/api/v1/auth/login", new { email, senha = "SenhaErrada1" });
            var esperado = tentativa == 5 ? HttpStatusCode.Locked : HttpStatusCode.Unauthorized;
            Assert.AreEqual(esperado, resposta.StatusCode, $"tentativa {tentativa}");
        }

        var corpo = await LerCorpoAsync(
            await PostAsync(cliente, "/api/v1/auth/login", new { email, senha = "Senha123" }));
        Assert.AreEqual(CodigosErro.AutenticacaoBloqueada, corpo.GetProperty("code").GetString());
    }

    [TestMethod]
    public async Task LoginCliente_ComSenha_Retorna401MesmoComContaAntiga()
    {
        using var fabrica = CriarFabricaComBanco();
        using var cliente = fabrica.CreateClient(_opcoesCliente);
        var email = "cliente-senha-" + Guid.NewGuid().ToString("N")[..8] + "@exemplo.com";

        // Conta antiga: criada com senha, como no contrato anterior.
        using (var escopo = fabrica.Services.CreateScope())
        {
            var usuarios = escopo.ServiceProvider.GetRequiredService<UserManager<Usuario>>();
            var antiga = new Usuario
            {
                UserName = email,
                Email = email,
                FullName = "Cliente Antigo",
                PhoneNumber = "11999999999",
                UserType = ServicoConta.TipoCliente
            };
            Assert.IsTrue((await usuarios.CreateAsync(antiga, "Senha123")).Succeeded);
        }

        var hashAntes = (await ObterUsuarioAsync(fabrica, email)).PasswordHash;

        Assert.AreEqual(HttpStatusCode.Unauthorized, (await PostAsync(
            cliente, "/api/v1/auth/login", new { email, senha = "Senha123" })).StatusCode);

        // A conta antiga continua utilizável por OTP, sem recadastro nem alteração do hash.
        await AuthTestHelper.LoginClienteAsync(cliente, email);
        Assert.AreEqual(HttpStatusCode.OK, (await cliente.GetAsync("/api/v1/auth/me")).StatusCode);
        Assert.AreEqual(hashAntes, (await ObterUsuarioAsync(fabrica, email)).PasswordHash);
    }

    [TestMethod]
    public async Task Me_ProfissionalProprietario_RetornaVinculoAtivoSemConvite()
    {
        using var fabrica = CriarFabricaComBanco();
        using var cliente = fabrica.CreateClient(_opcoesCliente);
        await RegistrarProfissionalAsync(cliente);
        var (barbeariaId, _) = await CriarBarbeariaAsync(cliente);

        var resposta = await cliente.GetAsync("/api/v1/auth/me");
        Assert.AreEqual(HttpStatusCode.OK, resposta.StatusCode);
        var vinculos = (await LerCorpoAsync(resposta)).GetProperty("vinculos").EnumerateArray().ToList();

        Assert.AreEqual(1, vinculos.Count);
        Assert.AreEqual(barbeariaId, Guid.Parse(vinculos[0].GetProperty("barbeariaId").GetString()!));
        Assert.IsFalse(string.IsNullOrWhiteSpace(vinculos[0].GetProperty("profissionalId").GetString()));
        Assert.AreEqual("Proprietario", vinculos[0].GetProperty("cargo").GetString());
        Assert.AreEqual("Ativo", vinculos[0].GetProperty("situacao").GetString());
        Assert.IsFalse(vinculos[0].TryGetProperty("codigoConvite", out _));
    }

    [TestMethod]
    public async Task Me_ProfissionalBarbeiro_RetornaVinculoEExcluiInativo()
    {
        using var fabrica = CriarFabricaComBanco();
        using var dono = fabrica.CreateClient(_opcoesCliente);
        await RegistrarProfissionalAsync(dono);
        var (barbeariaId, codigoConvite) = await CriarBarbeariaAsync(dono);

        using var barbeiro = fabrica.CreateClient(_opcoesCliente);
        await RegistrarProfissionalAsync(barbeiro);
        Assert.AreEqual(HttpStatusCode.OK, (await PostAsync(barbeiro, "/api/v1/barbearias/entrar",
            new { codigoConvite })).StatusCode);

        var me = await LerCorpoAsync(await barbeiro.GetAsync("/api/v1/auth/me"));
        var vinculos = me.GetProperty("vinculos").EnumerateArray().ToList();
        Assert.AreEqual(1, vinculos.Count);
        Assert.AreEqual(barbeariaId, Guid.Parse(vinculos[0].GetProperty("barbeariaId").GetString()!));
        Assert.AreEqual("Barbeiro", vinculos[0].GetProperty("cargo").GetString());

        var profissionalId = vinculos[0].GetProperty("profissionalId").GetString()!;
        Assert.AreEqual(HttpStatusCode.OK, (await EnviarAsync(dono, HttpMethod.Patch,
            $"/api/v1/barbearias/{barbeariaId}/profissionais/{profissionalId}/status",
            new { ativo = false })).StatusCode);

        var aposInativar = await LerCorpoAsync(await barbeiro.GetAsync("/api/v1/auth/me"));
        Assert.AreEqual(0, aposInativar.GetProperty("vinculos").GetArrayLength());
    }

    [TestMethod]
    public async Task Me_Cliente_RetornaVinculosVazios()
    {
        using var fabrica = CriarFabricaComBanco();
        using var cliente = fabrica.CreateClient(_opcoesCliente);
        await AuthTestHelper.RegistrarEEntrarClienteAsync(cliente);

        var me = await LerCorpoAsync(await cliente.GetAsync("/api/v1/auth/me"));
        Assert.AreEqual("Customer", me.GetProperty("tipo").GetString());
        Assert.AreEqual(0, me.GetProperty("vinculos").GetArrayLength());
    }

    [TestMethod]
    public async Task Me_NaoRetornaVinculosDeOutroUsuario()
    {
        using var fabrica = CriarFabricaComBanco();
        using var dono = fabrica.CreateClient(_opcoesCliente);
        await RegistrarProfissionalAsync(dono);
        var (barbeariaId, _) = await CriarBarbeariaAsync(dono);

        using var outro = fabrica.CreateClient(_opcoesCliente);
        await RegistrarProfissionalAsync(outro);

        var me = await LerCorpoAsync(await outro.GetAsync("/api/v1/auth/me"));
        var vinculos = me.GetProperty("vinculos").EnumerateArray().ToList();
        Assert.IsFalse(vinculos.Any(vinculo =>
            Guid.Parse(vinculo.GetProperty("barbeariaId").GetString()!) == barbeariaId));
    }

    private static async Task RegistrarProfissionalAsync(HttpClient cliente)
    {
        var email = $"prof-{Guid.NewGuid():N}@exemplo.com";
        const string senha = "Senha123";
        Assert.AreEqual(HttpStatusCode.Created, (await PostAsync(cliente,
            "/api/v1/auth/cadastro/profissional", new
            {
                nomeCompleto = "Profissional Teste",
                email,
                telefone = AuthTestHelper.NovoTelefone(),
                senha,
                confirmarSenha = senha
            })).StatusCode);
        Assert.AreEqual(HttpStatusCode.NoContent, (await PostAsync(cliente,
            "/api/v1/auth/login", new { email, senha })).StatusCode);
    }

    private static async Task<(Guid Id, string CodigoConvite)> CriarBarbeariaAsync(HttpClient cliente)
    {
        var resposta = await PostAsync(cliente, "/api/v1/barbearias", new
        {
            nome = "Barbearia Teste",
            telefoneComercial = "(11) 99999-9999",
            emailComercial = "contato@barbearia.com",
            cidade = "São Paulo",
            endereco = "Rua Central, 100",
            instagram = (string?)null,
            fusoHorarioId = "America/Sao_Paulo"
        });
        Assert.AreEqual(HttpStatusCode.Created, resposta.StatusCode);
        var corpo = await LerCorpoAsync(resposta);
        return (Guid.Parse(corpo.GetProperty("id").GetString()!),
            corpo.GetProperty("codigoConvite").GetString()!);
    }

    private sealed class CodigoOtpFake : PontoBarber.Dominio.Modulos.Auth.ICodigoOtpRepositorio
    {
        public Task<PontoBarber.Dominio.Modulos.Auth.CodigoOtp?> ObterAsync(string email, CancellationToken ct) =>
            Task.FromResult<PontoBarber.Dominio.Modulos.Auth.CodigoOtp?>(null);
        public Task SalvarAsync(PontoBarber.Dominio.Modulos.Auth.CodigoOtp codigo, CancellationToken ct) =>
            Task.CompletedTask;
        public Task<bool> RegistrarTentativaInvalidaAsync(Guid codigoId, CancellationToken ct) =>
            Task.FromResult(false);
        public Task<bool> ConsumirAsync(Guid codigoId, DateTime agoraUtc, CancellationToken ct) =>
            Task.FromResult(false);
    }

    private sealed class EnviadorEmailFake : PontoBarber.Aplicacao.Modulos.Auth.IEnviadorEmail
    {
        public Task EnviarAsync(string destinatario, string assunto, string corpo, CancellationToken ct) =>
            Task.CompletedTask;
    }

    private sealed class HmacProviderFake : PontoBarber.Aplicacao.Modulos.Auth.IOtpHmacProvider
    {
        public byte[] Chave { get; } = new byte[32];
    }

    private sealed class IdentidadeMemoria : IIdentidade
    {
        public List<string> Tipos { get; } = [];

        public Task<string> CriarUsuarioAsync(
            DadosRegistro dados,
            string tipoUsuario,
            CancellationToken cancellationToken)
        {
            Tipos.Add(tipoUsuario);
            return Task.FromResult(Guid.NewGuid().ToString());
        }

        public Task<ResultadoAutenticacao> AutenticarAsync(
            string email,
            string senha,
            CancellationToken cancellationToken) =>
            Task.FromResult(ResultadoAutenticacao.CredenciaisInvalidas);

        public Task<DadosConta?> ObterContaAsync(string usuarioId, CancellationToken cancellationToken) =>
            Task.FromResult<DadosConta?>(null);

        public Task EncerrarSessaoAsync(CancellationToken cancellationToken) => Task.CompletedTask;

        public Task<ResultadoAtualizacaoPerfil> AtualizarPerfilAsync(
            string usuarioId, string nomeCompleto, string email, string? telefone,
            CancellationToken cancellationToken) =>
            Task.FromResult(ResultadoAtualizacaoPerfil.Sucesso);
        public Task<string> CriarClienteAsync(DadosRegistroCliente dados, CancellationToken ct)
        {
            Tipos.Add(ServicoConta.TipoCliente);
            return Task.FromResult(Guid.NewGuid().ToString());
        }

        public Task AutenticarSemSenhaAsync(string usuarioId, CancellationToken ct) =>
            Task.CompletedTask;

        public Task<DadosConta?> ObterContaPorEmailAsync(string email, CancellationToken ct) =>
            Task.FromResult<DadosConta?>(null);

        public Task<ResultadoAlteracaoSenha> AlterarSenhaAsync(
            string usuarioId,
            string senhaAtual,
            string novaSenha,
            CancellationToken cancellationToken) =>
            Task.FromResult(ResultadoAlteracaoSenha.Sucesso);
    }

    private static object RegistroCliente(string email, string? telefone = null) => new
    {
        nomeCompleto = "Nome Teste",
        email,
        telefone = telefone ?? AuthTestHelper.NovoTelefone()
    };

    private static object RegistroProfissional(string email, string? telefone = null) => new
    {
        nomeCompleto = "Nome Teste",
        email,
        telefone = telefone ?? AuthTestHelper.NovoTelefone(),
        senha = "Senha123",
        confirmarSenha = "Senha123"
    };

    private static WebApplicationFactory<Program> CriarFabricaComBanco()
    {
        // Banco exclusivo deste teste: evita colisões entre classes e impede
        // que o schema da aplicação seja criado no banco master do container.
        var database = $"PontoBarberConta_{Guid.NewGuid():N}";
        var conexao = ConfiguracaoTestesIntegracao.Container.ObterStringConexao(database);

        var fabrica = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            builder.ConfigureAppConfiguration((_, configuracao) =>
                configuracao.AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["Email:Modo"] = "Memoria",
                    ["ConnectionStrings:DefaultConnection"] = conexao
                })));

        using var escopo = fabrica.Services.CreateScope();
        var contexto = escopo.ServiceProvider.GetRequiredService<ContextoPontoBarber>();
        contexto.Database.EnsureCreated();

        return fabrica;
    }

    private static Task<HttpResponseMessage> PostAsync(HttpClient cliente, string rota, object corpo) =>
        EnviarAsync(cliente, HttpMethod.Post, rota, corpo);

    private static async Task<HttpResponseMessage> EnviarAsync(
        HttpClient cliente, HttpMethod metodo, string rota, object corpo)
    {
        var respostaGet = await cliente.GetAsync("/health/live");
        var token = ObterTokenAntiforgery(respostaGet);

        using var requisicao = new HttpRequestMessage(metodo, rota)
        {
            Content = new StringContent(JsonSerializer.Serialize(corpo, _json), Encoding.UTF8, "application/json")
        };
        requisicao.Headers.Add("X-CSRF-TOKEN", token);

        return await cliente.SendAsync(requisicao);
    }

    private static string ObterTokenAntiforgery(HttpResponseMessage resposta)
    {
        foreach (var cookie in resposta.Headers.GetValues("Set-Cookie"))
        {
            if (!cookie.Contains(ConfiguracaoAuth.CookieRequestToken, StringComparison.Ordinal))
                continue;

            var trecho = cookie.Split(';')[0];
            return Uri.UnescapeDataString(trecho[(trecho.IndexOf('=') + 1)..]);
        }

        throw new InvalidOperationException("Cookie de request token antiforgery não emitido.");
    }

    private static async Task<JsonElement> LerCorpoAsync(HttpResponseMessage resposta)
    {
        using var documento = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
        return documento.RootElement.Clone();
    }

    private static async Task<Usuario> ObterUsuarioAsync(WebApplicationFactory<Program> fabrica, string email)
    {
        using var escopo = fabrica.Services.CreateScope();
        var usuarios = escopo.ServiceProvider.GetRequiredService<Microsoft.AspNetCore.Identity.UserManager<Usuario>>();
        return await usuarios.FindByEmailAsync(email)
            ?? throw new InvalidOperationException($"Usuário {email} não encontrado.");
    }

    private static async Task<int> ContarUsuariosPorEmailAsync(
        WebApplicationFactory<Program> fabrica, string email)
    {
        using var escopo = fabrica.Services.CreateScope();
        var contexto = escopo.ServiceProvider.GetRequiredService<ContextoPontoBarber>();
        // O Identity persiste o e-mail normalizado em maiúsculas; normaliza o
        // parâmetro fora da consulta para manter a expressão traduzível pelo EF.
        var normalizado = email.Trim().ToUpperInvariant();
        return await contexto.Users.CountAsync(usuario => usuario.NormalizedEmail == normalizado);
    }

    private static async Task<int> ContarUsuariosPorTelefoneAsync(
        WebApplicationFactory<Program> fabrica, string telefone)
    {
        using var escopo = fabrica.Services.CreateScope();
        var contexto = escopo.ServiceProvider.GetRequiredService<ContextoPontoBarber>();
        return await contexto.Users.CountAsync(usuario => usuario.PhoneNumber == telefone);
    }
}
