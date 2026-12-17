import corsMiddleware from 'cors';

import { env } from '../config';

// Libera o navegador a chamar a API, com o cookie de sessão, somente a partir
// das origens de CORS_ORIGINS.
export const cors = corsMiddleware({
  origin: env.CORS_ORIGINS,
  credentials: true,
});
