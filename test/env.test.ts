import { parseEnv } from '../src/shared/env';

describe('parseEnv', () => {
  it('converte a porta informada para número', () => {
    expect(parseEnv({ PORT: '4000' })).toEqual({ PORT: 4000 });
  });

  it('usa a porta 3000 quando PORT não é informada', () => {
    expect(parseEnv({})).toEqual({ PORT: 3000 });
  });

  it.each(['abc', '', '0', '65536', '3000.5'])(
    'recusa a porta inválida "%s"',
    (port) => {
      expect(() => parseEnv({ PORT: port })).toThrow(
        'PORT: deve ser um número inteiro entre 1 e 65535',
      );
    },
  );

  it('não expõe o valor recebido na mensagem de erro', () => {
    expect(() => parseEnv({ PORT: 'valor-secreto' })).toThrow(
      new Error(
        'Variáveis de ambiente inválidas:\n- PORT: deve ser um número inteiro entre 1 e 65535',
      ),
    );
  });
});
