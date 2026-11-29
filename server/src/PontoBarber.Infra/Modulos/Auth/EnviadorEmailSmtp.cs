using MimeKit;
using PontoBarber.Aplicacao.Modulos.Auth;

namespace PontoBarber.Infra.Modulos.Auth;

/// <summary>
/// Envio por SMTP com autenticação e TLS/STARTTLS configuráveis.
/// Nenhuma credencial, código OTP ou conteúdo de e-mail é registrado em log.
/// </summary>
public sealed class EnviadorEmailSmtp(
    ConfiguracaoEmailSmtp configuracao,
    ISmtpClientFactory fabricaClientes,
    IOtpInstrumentacao? instrumentacao = null) : IEnviadorEmail
{
    private readonly IOtpInstrumentacao _instrumentacao =
        instrumentacao ?? OtpInstrumentacaoNulo.Instancia;

    public async Task EnviarAsync(
        string destinatario, string assunto, string corpo, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(configuracao.Host))
            throw new InvalidOperationException(
                "Envio de e-mail não configurado (Email__Smtp__Host). Defina o provedor conforme ABT-018.");

        var mensagem = new MimeMessage();
        mensagem.From.Add(MailboxAddress.Parse(configuracao.Remetente));
        mensagem.To.Add(MailboxAddress.Parse(destinatario));
        mensagem.Subject = assunto;
        mensagem.Body = new TextPart("plain") { Text = corpo };

        var etapa = "smtp.conexao.inicio";
        try
        {
            _instrumentacao.Etapa(etapa, "ok");
            await using var cliente = fabricaClientes.Criar();
            await cliente.ConnectAsync(
                configuracao.Host, configuracao.Porta, configuracao.Seguranca, cancellationToken);
            _instrumentacao.Etapa("smtp.conexao.ok", "ok");

            if (configuracao.Autenticar)
            {
                etapa = "smtp.autenticacao";
                await cliente.AuthenticateAsync(
                    configuracao.Usuario, configuracao.Senha, cancellationToken);
                _instrumentacao.Etapa(etapa, "ok");
            }

            etapa = "smtp.envio";
            await cliente.SendAsync(mensagem, cancellationToken);
            _instrumentacao.Etapa(etapa, "ok");

            etapa = "smtp.desconexao";
            await cliente.DisconnectAsync(cancellationToken);
            _instrumentacao.Etapa(etapa, "ok");
        }
        catch (Exception excecao)
        {
            _instrumentacao.Falha(etapa, excecao);
            throw;
        }
    }
}
