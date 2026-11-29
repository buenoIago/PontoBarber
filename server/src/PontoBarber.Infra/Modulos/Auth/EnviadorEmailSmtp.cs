using MimeKit;
using PontoBarber.Aplicacao.Modulos.Auth;

namespace PontoBarber.Infra.Modulos.Auth;

/// <summary>
/// Envio por SMTP com autenticação e TLS/STARTTLS configuráveis.
/// Nenhuma credencial, código OTP ou conteúdo de e-mail é registrado em log.
/// </summary>
public sealed class EnviadorEmailSmtp(
    ConfiguracaoEmailSmtp configuracao,
    ISmtpClientFactory fabricaClientes) : IEnviadorEmail
{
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

        await using var cliente = fabricaClientes.Criar();
        await cliente.ConnectAsync(
            configuracao.Host, configuracao.Porta, configuracao.Seguranca, cancellationToken);

        if (configuracao.Autenticar)
            await cliente.AuthenticateAsync(
                configuracao.Usuario, configuracao.Senha, cancellationToken);

        await cliente.SendAsync(mensagem, cancellationToken);
        await cliente.DisconnectAsync(cancellationToken);
    }
}
