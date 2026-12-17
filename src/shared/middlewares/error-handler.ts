import type { ErrorRequestHandler, RequestHandler } from 'express';

import { AppError } from '../errors/app-error';

// Chamado quando nenhuma rota corresponde à requisição.
export const notFoundHandler: RequestHandler = () => {
  throw new AppError(404, 'NOT_FOUND', 'Rota não encontrada.');
};

// Último middleware: transforma qualquer erro em uma resposta no mesmo formato.
export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  if (error instanceof AppError) {
    res.status(error.statusCode).json({
      error: {
        code: error.code,
        message: error.message,
        details: error.details,
      },
    });
    return;
  }

  // Erros do express.json, como corpo malformado ou grande demais.
  const type = (error as { type?: unknown }).type;

  if (type === 'entity.parse.failed') {
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'O corpo da requisição não é um JSON válido.',
      },
    });
    return;
  }

  if (type === 'entity.too.large') {
    res.status(413).json({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'O corpo da requisição é grande demais.',
      },
    });
    return;
  }

  // Erro inesperado: os detalhes ficam só no log do servidor.
  req.log.error({ err: error }, 'Erro inesperado na requisição.');
  res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Erro interno do servidor.' },
  });
};
