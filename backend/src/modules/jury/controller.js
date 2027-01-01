import { getClientIp } from '../../services/audit.js';
import {
    listerMesTheses,
    obtenirManuscrit,
    deposerRapport,
    obtenirSeance,
} from './service.js';

function safeDecodeHeader(value, fallback = 'rapport.pdf') {
    if (!value) return fallback;
    try {
        return decodeURIComponent(String(value));
    } catch {
        return fallback;
    }
}

export async function getMesTheses(req, res, next) {
    try {
        return res.json({ commissions: await listerMesTheses(req.user.id) });
    } catch (e) {
        return next(e);
    }
}

export async function getManuscrit(req, res, next) {
    try {
        return res.json(await obtenirManuscrit(req.user.id, req.params.id));
    } catch (e) {
        return next(e);
    }
}

export async function postRapport(req, res, next) {
    try {
        const isMultipart = Boolean(req.is('multipart/form-data'));
        const isRawPdf = Boolean(req.is('application/pdf'));
        const bodyObj = !isRawPdf && req.body && typeof req.body === 'object' ? req.body : {};

        const avis = bodyObj.avis ?? req.query.avis ?? req.headers['x-rapport-avis'];
        const appreciation =
            bodyObj.appreciation ??
            req.query.appreciation ??
            req.headers['x-rapport-appreciation'];

        let pdfBuffer = null;
        let pdfMimeType = 'application/pdf';
        let pdfName = 'rapport.pdf';

        if (isMultipart && req.file) {
            pdfBuffer = req.file.buffer?.length ? req.file.buffer : null;
            pdfMimeType = req.file.mimetype || 'application/pdf';
            pdfName = req.file.originalname || 'rapport.pdf';
        } else if (isRawPdf && Buffer.isBuffer(req.body) && req.body.length > 0) {
            pdfBuffer = req.body;
            pdfMimeType = 'application/pdf';
            pdfName =
                req.query.filename || safeDecodeHeader(req.headers['x-filename'], 'rapport.pdf');
        }

        const result = await deposerRapport({
            userId: req.user.id,
            juryMemberId: req.params.id,
            avis,
            appreciation,
            pdfBuffer,
            pdfMimeType,
            pdfName,
            ipAddress: getClientIp(req),
        });
        return res.status(200).json({ rapport: result });
    } catch (e) {
        return next(e);
    }
}

export async function getSeance(req, res, next) {
    try {
        return res.json({ seance: await obtenirSeance(req.user.id, req.params.id) });
    } catch (e) {
        return next(e);
    }
}
