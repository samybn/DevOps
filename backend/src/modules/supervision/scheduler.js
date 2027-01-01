import { JOBS_DISPONIBLES, lancerJob } from './service.js';

/**
 * Planificateur périodique léger (sans dépendance externe) pour les 3 tâches système.
 * Activé uniquement si ENABLE_AUTO_JOBS=true afin de ne pas perturber le dev local ou les tests.
 */
export function startSupervisionScheduler({
    enabled = process.env.ENABLE_AUTO_JOBS === 'true',
    intervalMinutes = Number(process.env.AUTO_JOBS_INTERVAL_MINUTES) || 60,
    runJobFn = lancerJob,
} = {}) {
    if (!enabled) {
        return null;
    }

    const safeMinutes = Math.max(5, Math.min(1440, intervalMinutes));
    const intervalMs = safeMinutes * 60 * 1000;
    let running = false;

    const executeCycle = async () => {
        if (running) return;
        running = true;
        try {
            for (const nom of JOBS_DISPONIBLES) {
                try {
                    await runJobFn(nom, null, undefined, { declencheur: 'auto' });
                } catch (err) {
                    console.warn(`[SCHEDULER] Échec job ${nom} :`, err.message);
                }
            }
        } finally {
            running = false;
        }
    };

    const timer = setInterval(executeCycle, intervalMs);
    if (typeof timer.unref === 'function') {
        timer.unref();
    }

    console.info(
        `[SCHEDULER] Tâches automatiques activées (intervalle : ${safeMinutes} min).`
    );
    return {
        stop: () => clearInterval(timer),
        runNow: executeCycle,
        intervalMinutes: safeMinutes,
    };
}
