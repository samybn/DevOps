import { Router } from 'express';
import multer from 'multer';
import { requireAuth, requireRole } from '../../../middlewares/auth.js';
import { createHttpError } from '../../../utils/httpError.js';
import DeroulementController from './controller.js';

const MAX_PV = 15 * 1024 * 1024; // 15 Mo

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_PV, files: 1 },
});

function recevoirPv(req, res, next) {
    upload.single('file')(req, res, (err) => {
        if (!err) return next();
        const tropGros = err.code === 'LIMIT_FILE_SIZE';
        return next(
            createHttpError(
                tropGros ? 413 : 400,
                tropGros ? 'Le PV dépasse 15 Mo.' : "Erreur d'envoi du fichier."
            )
        );
    });
}

const router = Router();

router.use(requireAuth, requireRole('scolarite', 'admin'));

router.get('/:id', DeroulementController.detail);
router.put('/:id/presence', DeroulementController.presence);
router.post('/:id/pv', recevoirPv, DeroulementController.pv);
router.post('/:id/decision', DeroulementController.decision);

export default router;
