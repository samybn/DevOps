import {
    getAllTheses,
    getTheseById,
    getTheseByDirecteur,
    getTheseByDoctorant,
    createThese,
    updateThese,
    deleteThese,
    getThesesByStatut,
    getActeursPourThese,
} from "./service.js";
import { TABLES } from "../../config/schema.js";
import { enregistrerAudit, getClientIp } from "../../services/audit.js";
import { notifierSansBloquer } from "../../services/notifications.js";

import { validate } from "../../utils/validate.js";
import {
    idParamSchema,
    directeurIdParamSchema,
    doctorantIdParamSchema,
    createTheseSchema,
    updateTheseSchema
} from "../../validators/theseSchema.js";


const TheseController = {
    getAll: async (req, res) => {
        const { data, error } = await getAllTheses()
        if (error) {
            throw error
        }

        res.status(200).json(data)
    },

    getById: async (req, res) => {
        const { id } = validate(idParamSchema, req.params)
        const { data, error } = await getTheseById(id)

        if (error) {
            throw error
        }
        if (!data) {
            return res.status(404).json({ error: 'Thèse introuvable' })
        }

        res.status(200).json(data)
    },

    getByDirecteur: async (req, res) => {
        const { directeurId } = validate(directeurIdParamSchema, req.params)
        const { data, error } = await getTheseByDirecteur(directeurId)

        if (error) {
            throw error
        }

        res.status(200).json(data)
    },

    getByDoctorant: async (req, res) => {
        const { doctorantId } = validate(doctorantIdParamSchema, req.params)
        const { data, error } = await getTheseByDoctorant(doctorantId)

        if (error) {
            throw error
        }

        res.status(200).json(data)
    },

    getActeurs: async (req, res) => {
        const { data, error } = await getActeursPourThese();
        if (error) {
            throw error;
        }
        res.status(200).json(data);
    },

    create: async (req, res) => {
        const saisie = validate(createTheseSchema, req.body);

        // Un directeur ne peut créer une thèse que sous sa propre direction et au statut PROPOSE
        const these =
            req.user?.role === 'directeur'
                ? { ...saisie, directeur_id: req.user.id, statut: 'PROPOSE' }
                : { ...saisie, statut: saisie.statut ?? 'PROPOSE' };

        if (these.co_directeur_id && these.co_directeur_id === these.directeur_id) {
            return res.status(400).json({
                error: 'Le co-directeur doit être différent du directeur principal.',
            });
        }

        const { data, error } = await createThese(these)
        if (error) {
            // 23505 = violation de contrainte unique (numero_dossier)
            if (error.code === '23505') {
                return res.status(409).json({ error: 'Numéro de dossier déjà utilisé' });
            }
            // 23503 = violation foreign key
            if (error.code === '23503') {
                return res.status(409).json({ error: 'Référence invalide (doctorant, directeur ou co-directeur introuvable)' });
            }
            // 23514 = violation de contrainte CHECK
            if (error.code === '23514') {
                return res.status(400).json({ error: 'Valeur invalide pour un champ (statut, régime, année...)' });
            }
            throw error
        }

        await Promise.all([
            notifierSansBloquer([data.doctorant_id], {
                theseId: data.id,
                titre: 'Nouveau dossier de thèse créé',
                message: `Votre dossier de thèse « ${data.titre} » (${data.numero_dossier}) a été créé.`,
                type: 'info',
                lien: '/doctorant/these',
            }),
            notifierSansBloquer([data.directeur_id, data.co_directeur_id], {
                theseId: data.id,
                titre: 'Nouveau dossier de thèse attribué',
                message: `Le dossier « ${data.titre} » (${data.numero_dossier}) est désormais disponible dans votre espace.`,
                type: 'info',
                lien: `/directeur/these/${data.id}`,
            }),
            enregistrerAudit({
                userId: req.user?.id || null,
                action: 'CREATION_THESE',
                entite: TABLES.THESE,
                entiteId: data.id,
                details: {
                    numero_dossier: data.numero_dossier,
                    doctorant_id: data.doctorant_id,
                    directeur_id: data.directeur_id,
                },
                ipAddress: getClientIp(req),
            }),
        ]);

        res.status(201).json(data)
    },

    update: async (req, res) => {
        const { id } = validate(idParamSchema, req.params)
        const changements = validate(updateTheseSchema, req.body)

        const { data, error } = await updateThese(id, changements)
        if (error) {
            if (error.code === '23505') {
                return res.status(409).json({ error: 'Numéro de dossier déjà utilisé' });
            }
            if (error.code === '23503') {
                return res.status(409).json({ error: 'Référence invalide (doctorant, directeur ou co-directeur introuvable)' });
            }
            if (error.code === '23514') {
                return res.status(400).json({ error: 'Valeur invalide pour un champ (statut, régime, année...)' });
            }
            throw error
        }
        if (!data) {
            return res.status(404).json({ error: 'Thèse introuvable' })
        }

        res.json(data)
    },

    delete: async (req, res) => {
        const { id } = validate(idParamSchema, req.params)
        const { data, error } = await deleteThese(id)

        // 23503 = code erreur foreign key
        if (error?.code === '23503') {
            return res.status(409).json({ error: 'Thèse liée à d\'autres données (soutenance, manuscrits, jury...)' });
        }
        if (error) {
            throw error
        }
        if (!data) {
            return res.status(404).json({ error: 'Thèse introuvable' });
        }

        res.sendStatus(204)
    },

    getThesesByStatut: async (req, res) => {
        const {statut} = req.query
        const {data, error} = await getThesesByStatut(statut)

        if (error) {
            throw error
        }
        if (!data) {
            return res.status(404).json({ error: 'Thèse introuvable' })
        }

        res.status(200).json(data)
    }
};

export default TheseController