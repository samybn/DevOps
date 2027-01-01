import {
    getAllSoutenances, getSoutenanceById, createSoutenance, updateSoutenance, deleteSoutenance, getSoutenanceByThese
} from "./service.js"
import { validate } from "../../utils/validate.js";
import {idParamSchema , createSoutenanceSchema , updateSoutenanceSchema} from '../../validators/soutenanceSchema.js'



const SoutenanceController = {
    getAll: async (req, res) => {
        const { data, error } = await getAllSoutenances();
        if (error) {
            throw error;
        }

        res.status(200).json(data);
    },

    getById: async (req, res) => {
        const { id } = validate(idParamSchema, req.params)
        const { data, error } = await getSoutenanceById(id);
        if (error) {
            throw error;
        }
        if (!data) {
            return res.status(404).json({ error: 'Soutenance introuvable' });
        }

        res.status(200).json(data);
    },

    create: async (req, res) => {
        const soutenance = validate(createSoutenanceSchema, req.body)

        const { data, error } = await createSoutenance(soutenance);
        if (error) {
            // 23505 = violation de contrainte unique (these_id)
            if (error.code === '23505') {
                return res.status(409).json({ error: 'Une soutenance existe déjà pour cette thèse' });
            }
            // 23503 = violation foreign key
            if (error.code === '23503') {
                return res.status(409).json({ error: 'Référence invalide (thèse, salle ou signataire introuvable)' });
            }
            // 23514 = violation de contrainte CHECK
            if (error.code === '23514') {
                return res.status(400).json({ error: 'Valeur invalide pour un champ (statut, décision, mention, durée...)' });
            }
            throw error;
        }

        res.status(201).json(data);
    },

    update: async (req, res) => {
        const { id } = validate(idParamSchema, req.params)
        const changements = validate(updateSoutenanceSchema, req.body)

        const { data, error } = await updateSoutenance(req.params.id, changements);
        if (error) {
            if (error.code === '23505') {
                return res.status(409).json({ error: 'Une soutenance existe déjà pour cette thèse' });
            }
            if (error.code === '23503') {
                return res.status(409).json({ error: 'Référence invalide (thèse, salle ou signataire introuvable)' });
            }
            if (error.code === '23514') {
                return res.status(400).json({ error: 'Valeur invalide pour un champ (statut, décision, mention, durée...)' });
            }
            throw error;
        }
        if (!data) {
            return res.status(404).json({ error: 'Soutenance introuvable' });
        }

        res.json(data);
    },


    delete: async (req, res) => {
        const { id } = validate(idParamSchema, req.params)
        const { data, error } = await deleteSoutenance(id)

        if (error?.code === '23503') {
            return res.status(409).json({ error: "Soutenance liée à d'autres données" });
        }
        if (error) {
            throw error;
        }
        if (!data) {
            return res.status(404).json({ error: 'Soutenance introuvable' });
        }

        res.sendStatus(204);
    },

    getByThese: async (req, res) => {
        const { these } = validate(idParamSchema, req.query)
        const { data, error } = await getSoutenanceByThese(these);
        if (error) {
            throw error;
        }
        if (!data) {
            return res.status(404).json({ error: 'Soutenance introuvable' });
        }

        res.status(200).json(data);
    },

    
};

export default SoutenanceController