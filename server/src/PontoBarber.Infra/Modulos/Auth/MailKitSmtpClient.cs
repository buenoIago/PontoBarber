using MailKit;
using MailKit.Net.Smtp;
using MailKit.Security;
using MimeKit;

namespace PontoBarber.Infra.Modulos.Auth;

public sealed class MailKitSmtpClient : ISmtpClient
{
    private readonly SmtpClient _cliente = new();

    public Task ConnectAsync(string host, int porta, SecureSocketOptions seguranca, CancellationToken cancellationToken) =>
        _cliente.ConnectAsync(host, porta, seguranca, cancellationToken);

    public Task AuthenticateAsync(string usuario, string senha, CancellationToken cancellationToken) =>
        _cliente.AuthenticateAsync(usuario, senha, cancellationToken);

    public Task SendAsync(MimeMessage mensagem, CancellationToken cancellationToken) =>
        _cliente.SendAsync(new SendRequest(mensagem), cancellationToken);

    public Task DisconnectAsync(CancellationToken cancellationToken) =>
        _cliente.DisconnectAsync(true, cancellationToken);

    public ValueTask DisposeAsync()
    {
        _cliente.Dispose();
        return ValueTask.CompletedTask;
    }
}

public sealed class MailKitSmtpClientFactory : ISmtpClientFactory
{
    public ISmtpClient Criar() => new MailKitSmtpClient();
}
