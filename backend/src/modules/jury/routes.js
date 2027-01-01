import { Router } from 'express';
import express from 'express';
import multer from 'multer';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { createHttpError } from '../../utils/httpError.js';
import { MAX_RAPPORT_PDF_SIZE_BYTES } from './service.js';
import { getMesTheses, getManuscrit, postRapport, getSeance } from './controller.js';

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: MAX_RAPPORT_PDF_SIZE_BYTES,
        files: 1,
    },
});

const rawPdfParser = express.raw({
    type: 'application/pdf',
    limit: MAX_RAPPORT_PDF_SIZE_BYTES,
});

function handleRapportUpload(req, res, next) {
    if (req.is('multipart/form-data')) {
        return upload.single('file')(req, res, (err) => {
            if (!err) return next();
            if (err instanceof multer.MulterError) {
                if (err.code === 'LIMIT_FILE_SIZE') {
                    return next(
                        createHttpError(
                            413,
                            'Le rapport PDF dépasse la taille maximale autorisée (15 Mo).'
                        )
                    );
                }
                return next(
                    createHttpError(400, `Erreur d'envoi du fichier : ${err.message}`)
                );
            }
            return next(err);
        });
    }

    if (req.is('application/pdf')) {
        return rawPdfParser(req, res, (err) => {
            if (!err) return next();
            if (err.type === 'entity.too.large' || err.status === 413) {
                return next(
                    createHttpError(
                        413,
                        'Le rapport PDF dépasse la taille maximale autorisée (15 Mo).'
                    )
                );
            }
            return next(err);
        });
    }

    return next();
}

const router = Router();
router.use(requireAuth, requireRole('jury'));
router.get('/', getMesTheses);
router.get('/:id/manuscrit', getManuscrit);
router.post('/:id/rapport', handleRapportUpload, postRapport);
router.get('/:id/seance', getSeance);

export default router;
