import { getClientIp } from '../../../services/audit.js';
import { validate } from '../../../utils/validate.js';
import { createHttpError } from '../../../utils/httpError.js';
import {
    idParamSchema,
    cloturerSchema,
    rechercheSchema,
    ceristSchema,
    theseIdParamSchema,
} from '../../../validators/archiveSchema.js';
import {
    getThesesACloturer,
    cloturerThese,
    searchArchives,
    telechargerPack,
    updateCeristReference,
    getArchiveById,
} from './service.js';

const ArchivesController = {

    getThesesACloturer: async (req, res) => {
        const { data, error } = await getThesesACloturer();
        if (error) 
            throw error;

        res.status(200).json(data);
    },


    cloturer: async (req, res) => {
        const { theseId } = validate(theseIdParamSchema, req.params);
        const { cerist_reference } = validate(cloturerSchema, req.body || {});

        const { data, error } = await cloturerThese(theseId, {
            userId: req.user.id,
            ipAddress: getClientIp(req),
            ceristReference: cerist_reference || null,
        });
        if (error) 
            throw error;

        res.status(201).json(data);
    },


    search: async (req, res) => {
        const filtres = validate(rechercheSchema, req.query || {});
        const { data, error } = await searchArchives(filtres);

        if (error) 
            throw error;

        res.status(200).json(data);
    },


    telecharger: async (req, res) => {
        const { id } = validate(idParamSchema, req.params);
        const { data, error } = await telechargerPack(id);

        if (error) 
            throw error;

        res.status(200).json(data);
    },


    updateCerist: async (req, res) => {
        const { id } = validate(idParamSchema, req.params);
        const { cerist_reference } = validate(ceristSchema, req.body || {});

        const { data: existante, error: errGet } = await getArchiveById(id);
        if (errGet) 
            throw errGet;

        if (!existante) 
            throw createHttpError(404, 'Archive introuvable.');

        const { data, error } = await updateCeristReference(id, cerist_reference || null);
        if (error) 
            throw error;
        
        res.status(200).json(data);
    },
};

export default ArchivesController