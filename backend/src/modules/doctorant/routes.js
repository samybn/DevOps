import { Router } from 'express';
import multer from 'multer';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { createHttpError } from '../../utils/httpError.js';
import { MAX_PDF_SIZE_BYTES } from '../../utils/pdf.js';
import {
    attestation,
    dashboard,
    decision,
    downloadAttestationPdf,
    downloadConvocation,
    downloadManuscrit,
    downloadPv,
    jury,
    listManuscrits,
    these,
    uploadManuscrit,
} from './controller.js';

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: MAX_PDF_SIZE_BYTES,
        files: 1,
    },
});

function handlePdfUpload(req, res, next) {
    upload.single('file')(req, res, (err) => {
        if (!err) return next();
        if (err instanceof multer.MulterError) {
            if (err.code === 'LIMIT_FILE_SIZE') {
                return next(
                    createHttpError(
                        413,
                        'Le fichier PDF dépasse la taille maximale autorisée (50 Mo).'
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

const router = Router();

router.use(requireAuth, requireRole('doctorant'));

router.get('/dashboard', dashboard);
router.get('/these', these);
router.get('/manuscrits', listManuscrits);
router.post('/manuscrits', handlePdfUpload, uploadManuscrit);
router.get('/manuscrits/:id/download', downloadManuscrit);
router.get('/jury', jury);
router.get('/convocation/download', downloadConvocation);
router.get('/decision', decision);
router.get('/decision/pv/download', downloadPv);
router.get('/attestation', attestation);
router.get('/attestation/pdf', downloadAttestationPdf);

export default router;
