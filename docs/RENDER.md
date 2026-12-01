# Backend no Render Free

Preparação da API .NET 10 para execução no Render por Docker. **A publicação não
foi realizada.** O frontend será publicado posteriormente na Vercel.

## 1. Build da imagem

Use o Dockerfile somente do backend, sem o build da SPA:

```powershell
docker build -f deploy/docker/api.render.Dockerfile -t pontobarber-api-render .
```

O build é multi-stage, publica apenas `PontoBarber.Api` e suas dependências, usa
imagem final ASP.NET Core 10, executa como usuário `app` e mantém HEALTHCHECK em
`/health/live` na porta efetiva da aplicação (`$PORT` no Render, `8080` localmente).
`.dockerignore` exclui `.env`, segredos, `bin`, `obj`, `node_modules`, `dist` e
artefatos de teste.

## 2. Configuração exata do serviço Render

Crie manualmente um **Web Service** (não Static Site, não Background Worker):

| Campo | Valor |
|---|---|
| Repositório | `https://github.com/buenoIago/PontoBarber.git` |
| Branch | `production` — **ainda não existe localmente nem no remoto**; crie e envie antes de criar o serviço |
| Root Directory | **vazio** (raiz do repositório) |
| Runtime | Docker |
| Dockerfile Path | `deploy/docker/api.render.Dockerfile` |
| Build Context | raiz do repositório (`.`) |
| Plano | Free |
| Porta | `10000` (padrão do Render; defina `ASPNETCORE_URLS=http://+:10000`) |
| Health Check Path | `/health/ready` |

Não existe `render.yaml` no repositório; toda a configuração é feita pela interface.

Situação atual do Git: o repositório está na branch `deploy`, cujo último commit
é `5824869`. **Nenhuma das alterações de preparação para o Render está comitada**
(`git status` mostra arquivos modificados e novos). Consequentemente, nem `deploy`
nem `production` podem ser usados diretamente pelo Render hoje: é necessário
comitar e enviar as alterações para uma branch antes de criar o serviço.

Se o Root Directory for preenchido com `server/`, o caminho do Dockerfile e o
contexto de build ficarão errados. Deixe em branco.

## 3. Variáveis de ambiente

| Variável | Obrigatória? | Valor ou orientação | Finalidade |
|---|---|---|---|
| `ASPNETCORE_ENVIRONMENT` | Sim | `Production` | Aplica comportamento de produção, incluindo validação HTTPS do CORS |
| `ASPNETCORE_URLS` | Sim | `http://+:10000` | Faz a API escutar na porta do Render (substitui o padrão 8080 da imagem) |
| `ConnectionStrings__DefaultConnection` | Sim | Connection string do pooler do Neon, obtida no painel do Neon; nunca registrá-la no repositório | Acesso ao banco |
| `CORS__OrigensPermitidas` | Sim, quando o frontend existir | Origem exata da Vercel, por exemplo `https://<APP>.vercel.app`; sem curingas e com HTTPS em produção | Autoriza o browser do frontend |
| `Cookies__SameSite` | Sim, no cenário Vercel↔Render | `None` | Permite envio cross-site dos cookies; todos já são `Secure` |
| `Hospedagem__ConfiarHeadersProxy` | Sim no Render | `true` | Confia em `X-Forwarded-Proto` para antiforgery e redirecionamento HTTPS |
| `Seguranca__OtpHmacChave` | **Sim em Production** | Base64 de pelo menos 32 bytes, gerado localmente e cadastrado como segredo; a API valida na inicialização | Chave HMAC persistente do OTP |
| `Email__Modo` | Não | `Memoria` somente em Development; em Production é rejeitado | Seleciona o enviador real |
| `Email__Smtp__Host` | Sim em Production | Host SMTP do provedor escolhido (ABT-018) | Envio do código OTP |
| `Email__Smtp__Port` | Sim em Production | Porta do provedor (ex.: 587 para STARTTLS, 465 para SSL implícito) | Conexão SMTP |
| `Email__Smtp__User` | Se o provedor exigir | Usuário SMTP | Autenticação SMTP |
| `Email__Smtp__Password` | Se o provedor exigir | Senha SMTP; cadastrar como segredo | Autenticação SMTP |
| `Email__Smtp__Security` | Sim em Production | `StartTls` ou `SslOnConnect`; `None` apenas para Mailpit local | Criptografia da conexão |
| `Email__From` | Sim em Production | Remetente verificado pelo provedor | Remetente dos e-mails |
| `Jobs__IntervaloMinutos` | Não | Padrão `5` | Intervalo do adaptador provisório de processos periódicos |

Segredos: obtenha `ConnectionStrings__DefaultConnection` no painel do Neon,
gere `Seguranca__OtpHmacChave` localmente e use as credenciais do provedor SMTP.
Cadastre todos como Environment Variables no Render. Nunca cole esses valores em
arquivos versionados, logs, mensagens ou na documentação.

No Render, use `__` (duplo underscore) onde a configuração .NET usa `:` — por
exemplo `Email__Smtp__Host` corresponde a `Email:Smtp:Host`. A API lê exatamente
`Email__Modo`, `Email__Smtp__Host`, `Email__Smtp__Port`, `Email__Smtp__User`,
`Email__Smtp__Password`, `Email__Smtp__Security` e `Email__From`.

### Gerar a chave HMAC localmente

```powershell
$chave = [Convert]::ToBase64String([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
# copie o valor gerado para a variável Seguranca__OtpHmacChave no Render; não o registre aqui
```

No Linux/macOS: `openssl rand -base64 32`.

### Configurar o SMTP

- `Email__Smtp__Security=StartTls` com a porta do provedor para STARTTLS.
- `Email__Smtp__Security=SslOnConnect` para SMTPS implícito (porta 465, por exemplo).
- Se `Email__Smtp__User` ou `Email__Smtp__Password` for informado, **ambos** são
  obrigatórios e `Security` não pode ser `None`.
- Em Production, `Security=None` é rejeitado na inicialização.
- Mailpit local continua com `Email__Smtp__Host=localhost`, porta `1025`,
  `Security=None` e sem credenciais, preservando o desenvolvimento.

### Por que essas variáveis

- **CORS:** sem `CORS__OrigensPermitidas`, nenhuma política é registrada e
  requisições cross-origin falham fechado. A política usa origens explícitas,
  `AllowCredentials`, qualquer header e qualquer método. Na inicialização, a API
  rejeita `*`, URLs relativas, credenciais na URL, caminho/query/fragmento e,
  em produção, origens HTTP. Um erro de configuração é explícito e interrompe
  a aplicação.
- **Cookies:** com frontend em outra origem, `Cookies__SameSite=None` é necessário
  para que os cookies `__Host-pb.auth`, `__Host-pb.csrf` e `__Host-pb.xsrf` sejam
  enviados. Todos continuam `Secure`. O padrão local permanece `Lax`.
- **Headers de proxy:** o Render termina o TLS e encaminha `X-Forwarded-Proto`.
  `Hospedagem__ConfiarHeadersProxy=true` faz a API confiar **somente nesse header**
  (`XForwardedProto`); `X-Forwarded-For` não é utilizado. Sem o flag, o middleware
  antiforgery rejeitaria requisições por considerá-las HTTP.
- **OTP:** em Development, `Seguranca__OtpHmacChave` pode ser omitida:
  `OtpHmacProvider` usa uma chave efêmera de 32 bytes gerada por
  `RandomNumberGenerator` uma vez por processo. Em Production, a variável é
  obrigatória, deve ser Base64 válido e decodificar para pelo menos 32 bytes;
  a aplicação falha na inicialização com mensagem clara, sem exibir o valor.

### Limitação dos proxies do Render

O Render não publica faixas de IP de entrada estáveis para o proxy de web
services no plano gratuito; regras de IP de entrada são recurso de Scale/Enterprise
e filtram clientes, não os proxies internos. Não é possível restringir
`KnownIPNetworks` a uma faixa confiável conhecida. A API confia no
`X-Forwarded-Proto` porque o serviço não é exposto diretamente à internet. Se o
container for exposto por outro caminho, remova `Hospedagem__ConfiarHeadersProxy`
e garanta TLS direto.

## 4. Neon e migrations

A connection string deve usar o endpoint pooler e exigir SSL (detalhes em
`docs/NEON.md`). A API não executa migrations na inicialização. A migration
`20261125151645_InicialPostgreSQL` **já foi aplicada ao Neon**; não reaplique e
não altere o histórico.

A migration `20261130003623_PersistenciaChavesDataProtection` cria apenas a
tabela `public."DataProtectionKeys"` e **ainda precisa ser aplicada manualmente
ao Neon** antes da publicação. Não há mudança em tabelas existentes. Aplicação:

```powershell
$env:ConnectionStrings__DefaultConnection = '<string do pooler do Neon>'
dotnet ef database update 20261130003623_PersistenciaChavesDataProtection `
  --project server/src/PontoBarber.Infra/PontoBarber.Infra.csproj `
  --startup-project server/src/PontoBarber.Api/PontoBarber.Api.csproj
```

### Chaves do Data Protection

As chaves do ASP.NET Core Data Protection são persistidas na tabela
`public."DataProtectionKeys"` via `PersistKeysToDbContext<ContextoPontoBarber>`
com `SetApplicationName("PontoBarber")`. Assim, tokens antiforgery emitidos por
uma instância continuam válidos após reinício ou em outra instância que use o
mesmo banco. Nenhuma variável nova é necessária no Render: a já existente
`ConnectionStrings__DefaultConnection` é reutilizada.

**Proteção em repouso:** nesta etapa não foi configurado `ProtectKeysWithCertificate`.
O XML das chaves fica armazenado sem criptografia adicional pela aplicação; a
proteção depende do controle de acesso e da criptografia em repouso fornecidos
pelo Neon. Portanto, o acesso ao banco deve ser restrito a roles estritamente
necessárias, credenciais devem ser gerenciadas como segredos e dumps/backups
devem ser tratados como material sensível. Se esse risco não for aceitável,
configure um certificado e `ProtectKeysWithCertificate` em etapa posterior.

## 5. Health checks

- `/health/live`: verifica apenas se a aplicação responde (usado pelo HEALTHCHECK
  da imagem).
- `/health/ready`: verifica a persistência (`CanConnectAsync`) e é o Health Check
  Path do Render.
- Ambos retornam somente status HTTP, sem connection strings ou detalhes internos.
- O HEALTHCHECK da imagem usa `${PORT:-8080}` para acompanhar a porta do Render.

## 6. Cenário com domínios próprios (futuro)

Se os domínios `app.pontobarber.com.br` (Vercel) e `api.pontobarber.com.br`
(Render) forem adquiridos e configurados:

- `CORS__OrigensPermitidas=https://app.pontobarber.com.br` — origem única e explícita.
- `Cookies__SameSite=Lax` — os domínios pertencem ao mesmo site
  (`pontobarber.com.br`), portanto não são cookies de terceiros.
- Manter `Secure` nos cookies e `AllowCredentials` no CORS.
- `Hospedagem__ConfiarHeadersProxy=true` continua necessário porque o Render
  ainda termina o TLS.
- O cabeçalho `X-CSRF-TOKEN` continua sendo enviado pelo cliente Angular; os
  cookies `__Host-` permanecem host-only e `Path=/`.

`SameSite=None` autoriza envio cross-site, mas **não** elimina bloqueios de
cookies de terceiros. Nenhum domínio foi adquirido; nada disso está aplicado hoje.
Não é necessário migrar para JWT.

## 7. Limitações conhecidas

- O adaptador de processos periódicos é provisório (ADR-027): roda em processo,
  não sobrevive a reinícios e não coordena múltiplas instâncias. O plano Free
  suspende a instância por inatividade; ao retornar, o timer recomeça sem
  replay em rajada, podendo haver atraso nas janelas.
- Provedor de e-mail de produção permanece pendente (ABT-018): sem
  `Email__Smtp__Host`, o envio do OTP falha com erro explícito. Com o código atual,
  é necessário informar host, porta, remetente e `Security` TLS/STARTTLS;
  credenciais são opcionais e, se usadas, exigem criptografia.
- A branch `production` ainda precisa ser criada e enviada. As alterações atuais
  também precisam ser comitadas antes de qualquer deploy.

## 8. Checklist manual no Render

1. Comitar e enviar as alterações para uma branch acessível ao Render (a branch
   `production` ainda precisa ser criada; `deploy` não contém os commits da
   preparação).
2. New → Web Service → selecionar o repositório e a branch `production`.
3. Root Directory: deixar vazio.
4. Dockerfile Path: `deploy/docker/api.render.Dockerfile`.
5. Build Context: raiz do repositório.
6. Plano Free; porta `10000`.
7. Health Check Path: `/health/ready`.
8. Cadastrar as variáveis da tabela acima como Environment Variables.
9. Cadastrar `ConnectionStrings__DefaultConnection` e `Seguranca__OtpHmacChave`
   como segredos, sem exibi-los.
10. Após o deploy, acessar `https://<SERVICO>.onrender.com/health/ready` e
    confirmar `200`.
11. Configurar a origem Vercel no CORS e validar login/logout no navegador.
