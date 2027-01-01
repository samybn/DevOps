import { Router } from 'express';
import { requireAuth, requireRole } from '../../../middlewares/auth.js';
import { repondre } from '../../../utils/asyncRoute.js';
import { exporterCsv, getStatistiques } from './service.js';

const router = Router();

router.use(requireAuth, requireRole('admin'));

router.get('/', repondre(() => getStatistiques()));

router.get('/export', async (req, res) => {
    const csv = await exporterCsv();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="statistiques_soutenances.csv"');
    res.status(200).send(csv);
});

export default router;
