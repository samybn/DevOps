import 'dotenv/config';
import { app } from './app.js';

const PORT = process.env.PORT;

app.listen(PORT, () => {
  console.info(`backend Serveur démarré sur http://localhost:${PORT}`);
});