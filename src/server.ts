import { app } from './app';
import { parseEnv } from './shared/env';

const env = parseEnv(process.env);

app.listen(env.PORT, (error) => {
  if (error) {
    throw error;
  }

  console.log(`API disponível em http://localhost:${env.PORT}`);
});
