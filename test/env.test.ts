import { parseEnv } from '../src/shared/env';

const DATABASE_URL = 'postgresql://localhost:5432/teste';

describe('parseEnv', () => {
  it('converte a porta informada para número', () => {
    expect(parseEnv({ PORT: '4000', DATABASE_URL })).toEqual({
      PORT: 4000,
      DATABASE_URL,
      NODE_ENV: 'development',
      CORS_ORIGINS: [],
      LOG_LEVEL: 'info',
    });
  });

  it('usa a porta 3000 quando PORT não é informada', () => {
    expect(parseEnv({ DATABASE_URL }).PORT).toBe(3000);
  });

  it.each(['abc', '', '0', '65536', '3000.5'])(
    'recusa a porta inválida "%s"',
    (port) => {
      expect(() => parseEnv({ PORT: port, DATABASE_URL })).toThrow(
        'PORT: deve ser um número inteiro entre 1 e 65535',
      );
    },
  );

  it.each([undefined, '', 'localhost:5432', 'mysql://localhost:3306/teste'])(
    'recusa a DATABASE_URL inválida "%s"',
    (url) => {
      expect(() => parseEnv({ DATABASE_URL: url })).toThrow(
        'DATABASE_URL: deve ser um endereço iniciado por postgresql://',
      );
    },
  );

  it('separa as origens do CORS_ORIGINS', () => {
    expect(
      parseEnv({
        DATABASE_URL,
        CORS_ORIGINS: 'http://localhost:3001, https://app.example.com',
      }).CORS_ORIGINS,
    ).toEqual(['http://localhost:3001', 'https://app.example.com']);
  });

  it.each(['localhost:3001', 'http://localhost:3001/', 'ftp://example.com'])(
    'recusa a origem inválida "%s"',
    (origin) => {
      expect(() => parseEnv({ DATABASE_URL, CORS_ORIGINS: origin })).toThrow(
        'CORS_ORIGINS',
      );
    },
  );

  it('aceita um LOG_LEVEL válido', () => {
    expect(parseEnv({ DATABASE_URL, LOG_LEVEL: 'debug' }).LOG_LEVEL).toBe(
      'debug',
    );
  });

  it('recusa um LOG_LEVEL inválido', () => {
    expect(() => parseEnv({ DATABASE_URL, LOG_LEVEL: 'verbose' })).toThrow(
      'LOG_LEVEL: deve ser um destes valores',
    );
  });

  it('não expõe os valores recebidos na mensagem de erro', () => {
    expect(() =>
      parseEnv({ PORT: 'valor-secreto', DATABASE_URL: 'outro-segredo' }),
    ).toThrow(
      new Error(
        [
          'Variáveis de ambiente inválidas:',
          '- PORT: deve ser um número inteiro entre 1 e 65535',
          '- DATABASE_URL: deve ser um endereço iniciado por postgresql://',
        ].join('\n'),
      ),
    );
  });
});
