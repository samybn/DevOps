// backend/src/modules/scolarite/planification/controller.js
import { validate } from '../../../utils/validate.js';
import { createHttpError } from '../../../utils/httpError.js';
import {
    idParamSchema,
    createSoutenanceSchema as createPlanificationSchema,
    updateSoutenanceSchema as updatePlanificationSchema,
} from '../../../validators/soutenanceSchema.js';
import { getSoutenanceById } from '../../../services/soutenanceService.js';
import {
    getThesesAPlanifier,
    conflitSalle,
    conflitsJury,
    createPlanification,
    updatePlanification,
    annulerPlanification,
    convoquerPlanification,
} from './service.js';


const PlanificationController = {

    getThesesAPlanifier: async (req, res) => {
        const { data, error } = await getThesesAPlanifier();
        if (error) 
            throw error;
        res.status(200).json(data);
    },


    create: async (req, res) => {
        const soutenance = validate(createPlanificationSchema, req.body);

        const { data: sallePrise, error: errSalle } = await conflitSalle(soutenance);
        if (errSalle) 
            throw errSalle;

        if (sallePrise === true) {
            throw createHttpError(409, 'Conflit de salle détecté sur ce créneau.');
        }


        const { data: nomsConflit, error: errJury } = await conflitsJury(soutenance);
        if (errJury) 
            throw errJury;

        if (nomsConflit?.length) {
            throw createHttpError(
                409,
                `Conflit d'emploi du temps du jury : ${nomsConflit.join(', ')}.`
            );
        }

        const { data: existante, error: errEx } = await getSoutenanceByThese(soutenance.these_id)

        if (errEx) 
            throw errEx;

        if (existante && existante.statut !== 'ANNULEE') {
            throw createHttpError(
                409,
                'Une soutenance active existe déjà pour cette thèse.'
            );
        }

        const ancienneId = existante?.statut === 'ANNULEE' ? existante.id : null;

        const { data, error } = await createPlanification(soutenance, ancienneId);
        if (error) 
            throw error;

        res.status(201).json(data);
    },


    update: async (req, res) => {
        const { id } = validate(idParamSchema, req.params);
        const changements = validate(updatePlanificationSchema, req.body)

        const { data: actuelle, error: errGet } = await getSoutenanceById(id)
        if (errGet) 
            throw errGet;

        if (!actuelle) 
            throw createHttpError(404, 'Soutenance introuvable.');

        const fusion = { ...actuelle, ...changements };

        const { data: sallePrise, error: errSalle } = await conflitSalle(fusion, id)
        if (errSalle) 
            throw errSalle;

        if (sallePrise === true) {
            throw createHttpError(409, 'Conflit de salle détecté sur ce créneau.');
        }

        const { data: nomsConflit, error: errJury } = await conflitsJury(fusion, id);
        if (errJury) 
            throw errJury;

        if (nomsConflit?.length) {
            throw createHttpError(
                409,
                `Conflit d'emploi du temps du jury : ${nomsConflit.join(', ')}.`
            );
        }

        const { data, error } = await updatePlanification(id, changements);
        if (error) 
            throw error;

        if (!data) 
            throw createHttpError(404, 'Soutenance introuvable.');

        res.status(200).json(data)
    },


    annuler: async (req, res) => {
        const { id } = validate(idParamSchema, req.params);

        const { data, error } = await annulerPlanification(id);
        if (error) 
            throw error;

        if (!data) 
            throw createHttpError(404, 'Soutenance introuvable.');

        res.status(200).json(data);
    },


    convoquer: async (req, res) => {
        const { id } = validate(idParamSchema, req.params);

        const { data, error } = await convoquerPlanification(id);
        if (error) 
            throw error;

        if (!data) 
            throw createHttpError(404, 'Soutenance introuvable.');

        res.status(200).json(data)
    },
};

export default PlanificationController