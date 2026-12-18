// CNPJ: 12 posições, com letras ou números (o formato alfanumérico vale desde
// julho de 2026), e 2 dígitos verificadores, sempre numéricos.
const CNPJ_PATTERN = /^[0-9A-Z]{12}[0-9]{2}$/;

// Guardamos sem pontuação e em maiúsculas, para que o mesmo CNPJ digitado de
// formas diferentes seja reconhecido como igual.
export function normalizeCnpj(value: string): string {
  return value.replace(/[\s./-]/g, '').toUpperCase();
}

// Módulo 11, com pesos de 2 a 9 da direita para a esquerda. O valor de cada
// caractere é o código ASCII menos 48: '0' vale 0 e 'A' vale 17.
function checkDigit(characters: string): number {
  const sum = [...characters]
    .reverse()
    .reduce(
      (total, character, index) =>
        total + (character.charCodeAt(0) - 48) * ((index % 8) + 2),
      0,
    );
  const remainder = sum % 11;

  return remainder < 2 ? 0 : 11 - remainder;
}

// Recebe o CNPJ já normalizado. Confere só o formato e os dígitos: não
// garante que a empresa exista.
export function isValidCnpj(cnpj: string): boolean {
  // Só zeros passa na conta, mas não é um CNPJ real.
  if (!CNPJ_PATTERN.test(cnpj) || /^0+$/.test(cnpj)) {
    return false;
  }

  const base = cnpj.slice(0, 12);
  const first = checkDigit(base);
  const second = checkDigit(`${base}${first}`);

  return cnpj.endsWith(`${first}${second}`);
}
