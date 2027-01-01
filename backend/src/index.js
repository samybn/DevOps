
import 'dotenv/config';
import { app } from './app.js';
import { startSupervisionScheduler } from './modules/supervision/scheduler.js';

const PORT = Number(process.env.PORT) || 3000;

app.listen(PORT, '0.0.0.0', () => {
    console.info(`Backend démarré sur http://localhost:${PORT}`);
    startSupervisionScheduler();
});
