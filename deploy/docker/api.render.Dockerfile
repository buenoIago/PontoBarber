# Backend .NET 10 para Render Free (sem build da SPA, publicada posteriormente na Vercel).
FROM mcr.microsoft.com/dotnet/sdk:10.0.103 AS build

WORKDIR /src

# global.json e props centrais fixam SDK, TFM, analisadores e versões de pacotes.
COPY global.json Directory.Build.props Directory.Packages.props ./

COPY server/src/PontoBarber.Api/PontoBarber.Api.csproj server/src/PontoBarber.Api/
COPY server/src/PontoBarber.Aplicacao/PontoBarber.Aplicacao.csproj server/src/PontoBarber.Aplicacao/
COPY server/src/PontoBarber.Dominio/PontoBarber.Dominio.csproj server/src/PontoBarber.Dominio/
COPY server/src/PontoBarber.Infra/PontoBarber.Infra.csproj server/src/PontoBarber.Infra/

RUN dotnet restore server/src/PontoBarber.Api/PontoBarber.Api.csproj

COPY server/src/ server/src/

RUN dotnet publish server/src/PontoBarber.Api/PontoBarber.Api.csproj \
    --configuration Release \
    --no-restore \
    --output /app/publish

FROM mcr.microsoft.com/dotnet/aspnet:10.0.3 AS final

WORKDIR /app

# curl é usado pelo HEALTHCHECK; o cache do apt é removido na mesma camada.
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/*

COPY --from=build --chown=app:app /app/publish ./

# A plataforma pode sobrescrever com ASPNETCORE_URLS=http://+:10000.
ENV ASPNETCORE_HTTP_PORTS=8080

EXPOSE 8080

USER app

# Render define PORT=10000 e ASPNETCORE_URLS=http://+:10000; localmente usa 8080.
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
    CMD curl --fail --silent --show-error --max-time 3 "http://127.0.0.1:${PORT:-8080}/health/live" > /dev/null || exit 1

ENTRYPOINT ["dotnet", "PontoBarber.Api.dll"]
