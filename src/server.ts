import { app } from './app';

const PORT = 3000;

app.listen(PORT, (error) => {
  if (error) {
    throw error;
  }

  console.log(`API disponível em http://localhost:${PORT}`);
});
