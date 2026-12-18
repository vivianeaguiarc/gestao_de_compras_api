import { isValidCnpj, normalizeCnpj } from '../src/supermarkets/cnpj';

describe('normalizeCnpj', () => {
  it.each([
    ['11.222.333/0001-81', '11222333000181'],
    [' 11222333000181 ', '11222333000181'],
    ['12.abc.345/01de-35', '12ABC34501DE35'],
  ])('%j vira %s', (input, expected) => {
    expect(normalizeCnpj(input)).toBe(expected);
  });
});

describe('isValidCnpj', () => {
  it.each([
    ['numérico', '11222333000181'],
    // Exemplo da documentação da Receita Federal.
    ['alfanumérico', '12ABC34501DE35'],
  ])('aceita o CNPJ %s', (_type, cnpj) => {
    expect(isValidCnpj(cnpj)).toBe(true);
  });

  it.each([
    ['primeiro dígito verificador errado', '11222333000191'],
    ['segundo dígito verificador errado', '11222333000182'],
    ['números trocados de lugar', '11222330300181'],
    ['letra trocada no alfanumérico', '12ABD34501DE35'],
    ['letra no dígito verificador', '12ABC34501DE3A'],
    ['tamanho menor', '1122233300018'],
    ['tamanho maior', '112223330001811'],
    ['só zeros', '00000000000000'],
    ['vazio', ''],
  ])('recusa: %s', (_reason, cnpj) => {
    expect(isValidCnpj(cnpj)).toBe(false);
  });
});
