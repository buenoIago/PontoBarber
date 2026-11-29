# PostgreSQL no Neon (plano gratuito)

Este documento descreve apenas a preparação da connection string. Nenhuma credencial real deve ser gravada no repositório.

## 1. Dados do provedor

- Projeto e organização já criados no Neon.
- Banco padrão: `neondb`.
- Região: AWS South America (São Paulo).
- Connection pooling: ativado no Neon.

Obtenha no painel do Neon a **connection string do endpoint pooler** (host terminado em `-pooler`). Use sempre esse endpoint para a aplicação; o endpoint direto reserva conexões e pode esgotar o limite do plano gratuito.

## 2. Variável de ambiente

A API lê `ConnectionStrings__DefaultConnection` na configuração padrão do ASP.NET Core. O `Program.cs` carrega o `.env` da raiz **somente quando essa variável não está definida**; em produção, defina a variável no ambiente da hospedagem.

Formato (valores fictícios):

```text
Host=<EP-POOLER>.sa-east-1.aws.neon.tech;Port=5432;Database=neondb;Username=<USUARIO_NEON>;Password=<SENHA_NEON>;sslmode=require
```

- `sslmode=require` é obrigatório: o Neon aceita apenas conexões TLS.
- Não use `sslmode=disable` nem `TrustServerCertificate=true` com o Neon.
- Não desative o pooling do Npgsql na aplicação; o pooler do Neon e o pool do cliente podem coexistir.
- O registro do `DbContext` **não** usa `EnableRetryOnFailure`: a aplicação possui transações explícitas (`BeginTransaction`) em OTP, agendamentos e pagamentos, e a estratégia de retry do EF Core é incompatível com transações iniciadas pelo usuário. A factory de design-time mantém retry apenas para ferramentas, que não executam essas transações. Se retry for introduzido no runtime, envolva cada transação em `ExecutionStrategy.Execute`.

Exemplo em PowerShell (substitua os marcadores localmente, sem versionar):

```powershell
$env:ConnectionStrings__DefaultConnection = "Host=<EP-POOLER>.sa-east-1.aws.neon.tech;Port=5432;Database=neondb;Username=<USUARIO_NEON>;Password=<SENHA_NEON>;sslmode=require"
```

## 3. Ambiente local

O Docker local permanece inalterado (`deploy/docker/docker-compose.postgres.yml`). Para continuar usando o PostgreSQL local, mantenha `ConnectionStrings__DefaultConnection` apontando para `localhost:5432` ou deixe que o `Program.cs` a monte a partir de `POSTGRES_USER` / `POSTGRES_PASSWORD` do `.env`.

A variável de ambiente sempre prevalece sobre o `.env`.

## 4. Migrations

A migration `InicialPostgreSQL` cria o schema do zero; não é necessário criar uma nova migration para o Neon. Ela **já foi aplicada ao banco `neondb`** e está registrada em `__EFMigrationsHistory`. A API não executa migrations na inicialização; não reaplique a migration nem altere o histórico.

Se for necessário conferir o estado sem tocar em dados:

```powershell
dotnet ef migrations has-pending-model-changes --project server/src/PontoBarber.Infra/PontoBarber.Infra.csproj --startup-project server/src/PontoBarber.Api/PontoBarber.Api.csproj
dotnet ef migrations list --project server/src/PontoBarber.Infra/PontoBarber.Infra.csproj --startup-project server/src/PontoBarber.Api/PontoBarber.Api.csproj --no-connect
```

## 5. Testes

Os testes de integração usam Testcontainers PostgreSQL ou `PONTOBARBER_TEST_CONNECTION`. **Nunca** aponte `PONTOBARBER_TEST_CONNECTION` para o banco do Neon; ele é somente para um banco isolado de testes.
