using MailKit.Security;
using MimeKit;

namespace PontoBarber.Infra.Modulos.Auth;

/// <summary>Abstração do cliente SMTP para permitir testes sem rede.</summary>
public interface ISmtpClient : IAsyncDisposable
{
    Task ConnectAsync(string host, int porta, SecureSocketOptions seguranca, CancellationToken cancellationToken);
    Task AuthenticateAsync(string usuario, string senha, CancellationToken cancellationToken);
    Task SendAsync(MimeMessage mensagem, CancellationToken cancellationToken);
    Task DisconnectAsync(CancellationToken cancellationToken);
}

/// <summary>Cria um cliente por envio, evitando compartilhar conexão entre requisições.</summary>
public interface ISmtpClientFactory
{
    ISmtpClient Criar();
}
