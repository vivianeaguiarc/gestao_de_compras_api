export interface ErrorDetail {
  field: string;
  message: string;
}

// Erro esperado, com status HTTP e mensagem que podem ser mostrados ao cliente.
export class AppError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    readonly details?: ErrorDetail[],
  ) {
    super(message);
    this.name = 'AppError';
  }
}
