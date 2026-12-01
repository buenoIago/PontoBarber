/** Validação e normalização compartilhadas pelos fluxos de identidade. */

const _emailMaximo = 256;
const _telefoneDigitos = [10, 11] as const;

export function normalizarEmail(valor: string): string {
  return valor.trim().toLocaleLowerCase('pt-BR');
}

export function emailValido(valor: string): boolean {
  const email = valor.trim();
  return (
    email.length > 0 && email.length <= _emailMaximo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );
}

export function apenasDigitos(valor: string): string {
  return valor.replace(/\D/g, '');
}

export function normalizarTelefone(valor: string): string {
  return apenasDigitos(valor);
}

export function telefoneValido(valor: string): boolean {
  const digitos = normalizarTelefone(valor);
  if (!_telefoneDigitos.some((quantidade) => digitos.length === quantidade)) return false;

  const ddd = Number(digitos.slice(0, 2));
  return ddd >= 11 && ddd <= 99;
}

/** Máscara brasileira: limita a 11 dígitos e formata DDD + 8/9 dígitos. */
export function formatarTelefone(valor: string): string {
  const digitos = apenasDigitos(valor).slice(0, 11);
  if (digitos.length === 0) return '';
  if (digitos.length <= 2) return `(${digitos}`;
  if (digitos.length <= 6) return `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`;
  if (digitos.length <= 10)
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
  return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
}
