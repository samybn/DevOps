import { getClientIp } from '../../services/audit.js';
import { createHttpError } from '../../utils/httpError.js';
import {
    deposerDoctorantManuscrit,
    getConvocationDownloadUrl,
    getDoctorantAttestation,
    getDoctorantAttestationPdf,
    getDoctorantDashboard,
    getDoctorantDecision,
    getDoctorantJury,
    getDoctorantThese,
    getManuscritDownloadUrl,
    getPvDownloadUrl,
    listDoctorantManuscrits,
} from './service.js';

export async function dashboard(req, res, next) {
    try {
        const data = await getDoctorantDashboard(req.user);
        return res.status(200).json(data);
    } catch (err) {
        return next(err);
    }
}

export async function these(req, res, next) {
    try {
        const data = await getDoctorantThese(req.user.id);
        return res.status(200).json(data);
    } catch (err) {
        return next(err);
    }
}

export async function listManuscrits(req, res, next) {
    try {
        const data = await listDoctorantManuscrits(req.user.id);
        return res.status(200).json(data);
    } catch (err) {
        return next(err);
    }
}

export async function uploadManuscrit(req, res, next) {
    try {
        if (!req.file) {
            throw createHttpError(400, 'Veuillez joindre un fichier PDF.');
        }

        const result = await deposerDoctorantManuscrit({
            user: req.user,
            fileBuffer: req.file.buffer,
            mimeType: req.file.mimetype,
            originalName: req.file.originalname,
            embargo: req.body?.embargo || 'aucun',
            ipAddress: getClientIp(req),
        });

        return res.status(201).json(result);
    } catch (err) {
        return next(err);
    }
}

export async function downloadManuscrit(req, res, next) {
    try {
        const data = await getManuscritDownloadUrl(req.user.id, req.params.id);
        return res.status(200).json(data);
    } catch (err) {
        return next(err);
    }
}

export async function jury(req, res, next) {
    try {
        const data = await getDoctorantJury(req.user.id);
        return res.status(200).json(data);
    } catch (err) {
        return next(err);
    }
}

export async function downloadConvocation(req, res, next) {
    try {
        const data = await getConvocationDownloadUrl(req.user.id);
        return res.status(200).json(data);
    } catch (err) {
        return next(err);
    }
}

export async function decision(req, res, next) {
    try {
        const data = await getDoctorantDecision(req.user.id);
        return res.status(200).json(data);
    } catch (err) {
        return next(err);
    }
}

export async function downloadPv(req, res, next) {
    try {
        const data = await getPvDownloadUrl(req.user.id);
        return res.status(200).json(data);
    } catch (err) {
        return next(err);
    }
}

export async function attestation(req, res, next) {
    try {
        const data = await getDoctorantAttestation(req.user);
        return res.status(200).json(data);
    } catch (err) {
        return next(err);
    }
}

export async function downloadAttestationPdf(req, res, next) {
    try {
        const { buffer, filename } = await getDoctorantAttestationPdf(req.user);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
            'Content-Disposition',
            `attachment; filename="${filename.replace(/[^a-zA-Z0-9._-]/g, '_')}"`
        );
        return res.status(200).send(buffer);
    } catch (err) {
        return next(err);
    }
}
