namespace PontoBarber.Aplicacao.Modulos.Barbearia.DTOs;

/// <summary>
/// Dados iniciais da barbearia. O proprietário vem da sessão autenticada,
/// nunca do corpo da requisição (ADR-029).
/// </summary>
public sealed record CriarBarbeariaRequest(
    string? Nome,
    string? TelefoneComercial,
    string? EmailComercial,
    string? Cidade,
    string? Endereco,
    string? Instagram,
    string? FusoHorarioId);

/// <summary>
/// Edição permitida: somente os dados cadastrais. Fuso horário, código de
/// convite, proprietário e identificadores não são editáveis (Task 4.2).
/// </summary>
public sealed record AtualizarBarbeariaRequest(
    string? Nome,
    string? TelefoneComercial,
    string? EmailComercial,
    string? Cidade,
    string? Endereco,
    string? Instagram);

/// <summary>
/// Dados públicos mínimos para o cliente escolher uma barbearia. Não expõe
/// código de convite, proprietário nem dados de gestão (ADR-019).
/// </summary>
public sealed record BarbeariaDisponivelResponse(
    Guid Id,
    string Nome,
    string Cidade,
    string Endereco,
    string TelefoneComercial);

public sealed record BarbeariaResponse(
    Guid Id,
    string Nome,
    string TelefoneComercial,
    string EmailComercial,
    string Cidade,
    string Endereco,
    string? Instagram,
    string? CodigoConvite,
    string FusoHorarioId);
