import {
    listerAgendaPublic,
    verifierAttestationPublique,
} from './service.js';

export async function getAgendaPublic(req, res, next) {
    try {
        const result = await listerAgendaPublic({ q: req.query?.q });
        return res.status(200).json(result);
    } catch (err) {
        return next(err);
    }
}

export async function verifyAttestation(req, res, next) {
    try {
        const result = await verifierAttestationPublique(req.params.code);
        return res.status(200).json({ attestation: result });
    } catch (err) {
        return next(err);
    }
}
