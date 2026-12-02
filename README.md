# PontoBarber

Sistema SaaS de gestão para barbearias que conecta proprietários, profissionais e clientes em uma única plataforma. Enquanto a barbearia organiza serviços, profissionais, horários e disponibilidade, o cliente consulta o catálogo, encontra horários livres e realiza seu agendamento.

O projeto resolve a dispersão de informações que normalmente causa conflitos de agenda, perda de histórico e dificuldade para acompanhar atendimentos e pagamentos. As regras de disponibilidade, agendamento e atendimento ficam concentradas no backend, com histórico das movimentações.

Repositório: https://github.com/buenoIago/PontoBarber

## Tecnologias utilizadas

As versões abaixo foram conferidas em `global.json`, `Directory.Packages.props`, `client/package.json`, `client/.nvmrc` e arquivos de configuração.

### Backend

![.NET](https://img.shields.io/badge/.NET_10-512BD4?style=for-the-badge&logo=dotnet&logoColor=white)
![C#](https://img.shields.io/badge/C%23_14-512BD4?style=for-the-badge&logo=csharp&logoColor=white)
![ASP.NET Core](https://img.shields.io/badge/ASP.NET_Core-512BD4?style=for-the-badge&logo=dotnet&logoColor=white)
![EF Core](https://img.shields.io/badge/EF_Core_10-512BD4?style=for-the-badge&logo=dotnet&logoColor=white)
![OpenAPI](https://img.shields.io/badge/OpenAPI-85EA2D?style=for-the-badge&logo=openapiinitiative&logoColor=black)

### Frontend

![Angular](https://img.shields.io/badge/Angular_22-DD0031?style=for-the-badge&logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Signals](https://img.shields.io/badge/Angular_Signals-DD0031?style=for-the-badge&logo=angular&logoColor=white)
![RxJS](https://img.shields.io/badge/RxJS_7.8-B71629?style=for-the-badge)
![Bootstrap](https://img.shields.io/badge/Bootstrap_5-7952B3?style=for-the-badge&logo=bootstrap&logoColor=white)

### Banco de dados

![PostgreSQL](https://img.shields.io/badge/PostgreSQL_16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![Neon](https://img.shields.io/badge/Neon-00E599?style=for-the-badge)

### Testes

![MSTest](https://img.shields.io/badge/MSTest-512BD4?style=for-the-badge&logo=dotnet&logoColor=white)
![Testcontainers](https://img.shields.io/badge/Testcontainers-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest_5-6E9F18?style=for-the-badge&logo=vitest&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-45BA4B?style=for-the-badge&logo=playwright&logoColor=white)
![axe-core](https://img.shields.io/badge/axe--core-333333?style=for-the-badge)

### Infraestrutura e ferramentas

![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)
![Render](https://img.shields.io/badge/Render-46E3B7?style=for-the-badge)
![Vercel](https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)

| Responsabilidade        | Tecnologias confirmadas                                                              |
| ----------------------- | ------------------------------------------------------------------------------------ |
| API e regras de negócio | .NET 10, C# 14, ASP.NET Core, EF Core 10, ASP.NET Core Identity, Serilog, Swagger UI |
| Interface               | Angular 22.3, TypeScript 6, RxJS 7.8, Signals, Bootstrap 5.3, SCSS, Bootstrap Icons  |
| Persistência            | PostgreSQL 16.8 (local) e Neon (produção)                                            |
| Testes                  | MSTest 4.5, Testcontainers.PostgreSql, coverlet, Vitest 5, Playwright 1.65, axe-core |
| Ferramentas             | dotnet-ef 10.0.15, Node.js 22.22.3, npm 10+, Docker, GitHub Actions                  |

## Funcionalidades

### Clientes

- Cadastro e autenticação, com login por senha e código OTP enviado por e-mail.
- Consulta de barbearias.
- Consulta de profissionais e serviços no fluxo de agendamento.
- Visualização dos horários disponíveis.
- Agendamento de horários e resposta a sugestões de novo horário.
- Acompanhamento dos próprios agendamentos.

### Proprietários e profissionais

- Gestão da barbearia, com cadastro e ingresso por convite.
- Gestão de profissionais e vínculos, com papéis de proprietário e profissional.
- Gestão de serviços: catálogo com nome, duração, preço e situação.
- Configuração de horários de funcionamento e de disponibilidade semanal.
- Bloqueios de horários na agenda.
- Gestão da agenda e dos agendamentos.
- Atendimento, não comparecimento, cancelamento e registro de pagamento.
- Gestão de clientes, configurações da conta, dashboard e notificações.

## Arquitetura

O repositório é um monorepo com frontend e backend separados. O backend segue uma divisão em quatro camadas: `Dominio` (entidades e regras), `Aplicacao` (casos de uso, DTOs e portas), `Infra` (EF Core, PostgreSQL, Identity e integrações) e `Api` (controllers, middleware e configuração da aplicação).

```mermaid
flowchart LR
    U[Cliente ou profissional] --> A[Angular 22<br/>SPA]
    A -->|HTTP /api/v1 · cookie + X-CSRF-TOKEN| API[API .NET 10<br/>ASP.NET Core]
    API --> APP[Aplicação<br/>casos de uso]
    APP --> DOM[Domínio<br/>regras de negócio]
    API --> INF[Infraestrutura<br/>EF Core, Identity, SMTP]
    INF --> DB[(PostgreSQL)]
```

- A SPA é servida pelo dev server do Angular em desenvolvimento. Em produção, o build é copiado para o `wwwroot` da API e servido na mesma origem.
- A comunicação usa uma API REST versionada em `/api/v1`. O proxy de desenvolvimento encaminha `/api` para a API.
- A persistência é feita com EF Core e Npgsql. As migrations são versionadas e não são aplicadas automaticamente na inicialização da API.
- O isolamento entre barbearias usa `BarbeariaId`, filtros globais do EF Core e validação de tenant na aplicação.
- A autenticação usa ASP.NET Core Identity com cookie `__Host-pb.auth`, login por senha e OTP por e-mail, antiforgery com `X-CSRF-TOKEN` e políticas de autorização por perfil e vínculo.

Detalhes em [TDD](docs/TDD.md) e visão resumida em [ESTRUTURA](docs/ESTRUTURA.md).

## Estrutura do repositório

```text
PontoBarber/
├── .github/workflows/        # Pipeline de CI
├── .config/                  # Manifesto de ferramentas locais (dotnet-ef)
├── client/                   # SPA Angular 22
│   ├── e2e/                  # Testes Playwright
│   ├── scripts/              # Medição do bundle
│   ├── src/app/              # Funcionalidades e componentes compartilhados
│   └── src/environments/     # Configurações de ambiente
├── deploy/docker/            # Dockerfiles da API e Compose do PostgreSQL
├── docs/                     # PRD, SPEC, TDD e guias operacionais
├── openspec/                 # Especificações executáveis e propostas
└── server/
    ├── PontoBarber.slnx
    ├── src/
    │   ├── PontoBarber.Api/
    │   ├── PontoBarber.Aplicacao/
    │   ├── PontoBarber.Dominio/
    │   └── PontoBarber.Infra/
    └── tests/
        ├── PontoBarber.Testes.Unidade/
        ├── PontoBarber.Testes.Integracao/
        └── PontoBarber.Testes.Arquitetura/
```

## Como executar localmente

Os comandos usam PowerShell e partem da raiz do repositório, salvo indicação contrária. Substitua `<senha_local>` por um valor escolhido por você; não use credenciais de produção.

### Pré-requisitos

| Ferramenta                      | Versão recomendada                          | Onde está fixada                            |
| ------------------------------- | ------------------------------------------- | ------------------------------------------- |
| Git                             | qualquer versão atual                       | —                                           |
| SDK .NET                        | 10.0.103 (`rollForward: latestPatch`)       | `global.json`                               |
| Node.js                         | 22.22.3 (também aceito 24.15.0 ou superior) | `client/.nvmrc`, `client/package.json`      |
| npm                             | 10 ou superior                              | `client/package.json`                       |
| Docker Desktop ou Docker Engine | com engine Linux                            | `deploy/docker/docker-compose.postgres.yml` |
| `dotnet-ef`                     | 10.0.15                                     | `.config/dotnet-tools.json`                 |
| Navegador Chromium (testes E2E) | instalado pelo Playwright                   | `client/playwright.config.ts`               |

### 1. Clonar o repositório

```bash
git clone https://github.com/buenoIago/PontoBarber.git
cd PontoBarber
```

### 2. Configurar o banco de dados

O container do PostgreSQL é definido em `deploy/docker/docker-compose.postgres.yml`. Suba-o a partir da raiz:

```bash
docker compose -f deploy/docker/docker-compose.postgres.yml up -d
```

| Configuração | Valor                                      |
| ------------ | ------------------------------------------ |
| Container    | `PontoBarber-Postgres`                     |
| Imagem       | `postgres:16.8-alpine`                     |
| Porta        | `5432`                                     |
| Banco        | `pontobarber`                              |
| Usuário      | `pontobarber` (senha definida no `.env`)   |
| Persistência | volume nomeado `pontobarber-postgres-data` |

Para verificar:

```bash
docker compose -f deploy/docker/docker-compose.postgres.yml ps
```

### 3. Configurar as variáveis de ambiente

```powershell
Copy-Item .env.example .env
```

Edite o `.env` gerado. O arquivo está ignorado pelo Git; variáveis de ambiente têm precedência sobre ele. Valores definidos no ambiente prevalecem sobre o arquivo.

```text
POSTGRES_PASSWORD=<senha_local>
ConnectionStrings__DefaultConnection=Host=localhost;Port=5432;Database=pontobarber;Username=pontobarber;Password=<senha_local>
```

Configurações adicionais previstas em `.env.example` e na aplicação:

| Variável                          | Finalidade                                                             |
| --------------------------------- | ---------------------------------------------------------------------- |
| `ASPNETCORE_URLS`                 | URL de escuta da API; o modelo usa `http://localhost:5080`             |
| `Jobs__IntervaloMinutos`          | Intervalo do adaptador provisório de processos periódicos              |
| `CORS__OrigensPermitidas`         | Origem autorizada do frontend em produção                              |
| `Cookies__SameSite`               | Política SameSite dos cookies (`Lax` localmente)                       |
| `Hospedagem__ConfiarHeadersProxy` | Confiança em `X-Forwarded-Proto` quando há proxy TLS                   |
| `Seguranca__OtpHmacChave`         | Chave HMAC do OTP; opcional em Development, obrigatória em Production  |
| `Email__*`                        | SMTP usado no envio do OTP; em Development o padrão é `localhost:1025` |
| `PONTOBARBER_TEST_CONNECTION`     | Banco isolado para testes de integração, quando não há Docker          |

O frontend não exige URL de API nem segredos: `client/src/environments/` contém apenas o flag de produção, e o proxy de desenvolvimento cuida do encaminhamento.

### 4. Restaurar e preparar o backend

```bash
dotnet tool restore
dotnet restore server/PontoBarber.slnx
```

A API **não** aplica migrations ao iniciar. A factory de design-time do EF Core lê a connection string da variável de ambiente, portanto defina-a no shell antes do comando:

```powershell
$env:ConnectionStrings__DefaultConnection = "Host=localhost;Port=5432;Database=pontobarber;Username=pontobarber;Password=<senha_local>"

dotnet ef database update `
  --project server/src/PontoBarber.Infra/PontoBarber.Infra.csproj `
  --startup-project server/src/PontoBarber.Api/PontoBarber.Api.csproj
```

Para listar migrations sem abrir conexão:

```powershell
dotnet ef migrations list `
  --project server/src/PontoBarber.Infra/PontoBarber.Infra.csproj `
  --startup-project server/src/PontoBarber.Api/PontoBarber.Api.csproj `
  --no-connect
```

### 5. Executar o backend

A partir da raiz:

```bash
dotnet run --project server/src/PontoBarber.Api/PontoBarber.Api.csproj
```

O perfil padrão `https` expõe `https://localhost:7253` e `http://localhost:5116`. O perfil `http` pode ser usado com `--launch-profile http` e expõe apenas `http://localhost:5116`. As URLs de `.env.example` são uma referência para execução sem perfil; com `dotnet run`, os perfis prevalecem.

Para conferir se a API está funcionando:

```bash
curl http://localhost:5116/health/live
curl http://localhost:5116/health/ready
```

A interface Swagger fica em `https://localhost:7253/swagger/index.html` (ou `http://localhost:5116/swagger/index.html`). Para receber o OTP localmente, inicie um Mailpit com:

```bash
docker run -d --name pb-mailpit -p 1025:1025 -p 8025:8025 axllent/mailpit:latest
```

A caixa de entrada local fica em `http://localhost:8025`.

### 6. Instalar e executar o frontend

Em outro terminal:

```bash
cd client
npm ci
npx ng serve
```

O comando `npm start` é equivalente a `npx ng serve`. A SPA fica em `http://localhost:4200`. O arquivo `client/proxy.conf.json` encaminha `/api` para `https://localhost:7253`, por isso use o perfil `https` da API durante o desenvolvimento. O proxy está configurado com `secure: false`, de modo que não é necessário confiar no certificado HTTPS do .NET para acessar a aplicação pelo navegador; isso pode ser necessário apenas ao abrir o Swagger diretamente.

### 7. Executar os testes

**Backend** — a partir da raiz:

```bash
# Unidade, integração e arquitetura
dotnet test server/PontoBarber.slnx --no-restore

# Somente arquitetura
dotnet test server/PontoBarber.slnx --no-restore --filter "FullyQualifiedName~PontoBarber.Testes.Arquitetura"

# Somente integração
dotnet test server/PontoBarber.slnx --no-restore --filter "FullyQualifiedName~PontoBarber.Testes.Integracao"
```

Os testes de integração usam Testcontainers PostgreSQL e exigem Docker. Sem Docker, defina `PONTOBARBER_TEST_CONNECTION` para um banco de testes isolado; nunca aponte essa variável para o banco de produção.

**Frontend** — a partir de `client/`:

```bash
cd client
npm ci
npm test
npm run test:coverage
npm run format:check
npm run build
npx playwright install chromium
npm run e2e
```

A suíte E2E inicia o dev server do Angular automaticamente na porta `4200`, conforme `client/playwright.config.ts`.

## Hospedagem e publicação

| Serviço        | Responsabilidade                                                                     | Evidência no repositório                                        |
| -------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| Render         | Hospeda a API .NET como Web Service Docker, com health check em `/health/ready`      | `deploy/docker/api.render.Dockerfile`, [RENDER](docs/RENDER.md) |
| Neon           | PostgreSQL gerenciado usado em produção, com endpoint pooler e TLS obrigatório       | [NEON](docs/NEON.md)                                            |
| Vercel         | Configuração de publicação do frontend, com rewrite de `/api/*` para a API no Render | `client/vercel.json`, [RENDER](docs/RENDER.md)                  |
| GitHub Actions | CI com restore, build, formatação, testes e verificação do modelo EF                 | `.github/workflows/ci.yml`                                      |

Em produção, o navegador carrega a SPA e chama a API em `/api/v1`; a API consulta o PostgreSQL do Neon. O repositório permite confirmar as configurações de publicação, mas não o estado atual dos serviços externos. Credenciais e URLs privadas não são documentadas aqui: obtenha a connection string no painel do Neon e cadastre-a como segredo na hospedagem.

## Segurança

- Autenticação por senha e código OTP de uso único, com hash HMAC-SHA256 do código.
- Cookie de sessão `__Host-pb.auth`, `Secure`, `HttpOnly`, com duração por perfil e renovação deslizante.
- Proteção CSRF com cookies `__Host-pb.csrf` e `__Host-pb.xsrf` e header `X-CSRF-TOKEN`.
- Políticas de autorização por perfil e por vínculo com a barbearia.
- Isolamento de dados entre barbearias por `BarbeariaId`, filtros globais do EF Core e resolução de tenant por requisição.
- Validações de entrada no backend, erros padronizados como `ProblemDetails` e redação de dados sensíveis nos logs.

Mais detalhes em [RELATORIO_ENDURECIMENTO](docs/RELATORIO_ENDURECIMENTO.md).

## Documentação complementar

- [PRD](docs/PRD.md) — requisitos de produto.
- [SPEC](docs/SPEC.md) — especificação funcional.
- [TDD](docs/TDD.md) — arquitetura e decisões técnicas.
- [ESTRUTURA](docs/ESTRUTURA.md) — organização do repositório.
- [EXECUCAO-LOCAL](docs/EXECUCAO-LOCAL.md) — registro histórico de execução local e contrato de erros.
- [RENDER](docs/RENDER.md) e [NEON](docs/NEON.md) — hospedagem e banco gerenciado.
- [README do frontend](client/README.md) — notas do workspace Angular.

Parte desses documentos registra estágios anteriores do projeto, como SQL Server e ausência de migrations. Para executar o código atual, priorize este README e os arquivos de configuração versionados.
