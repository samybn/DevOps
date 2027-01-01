import {
    getAllSoutenances, getSoutenanceById, createSoutenance, updateSoutenance, deleteSoutenance
} from "../services/soutenanceService.js"


const CHAMPS_AUTORISE = [
    'these_id',
    'salle_id',
    'date_soutenance',
    'heure_debut',
    'duree_minutes',
    'huit_clos',
    'statut',
    'decision',
    'mention',
    'pv_texte',
    'pv_url',
    'pv_signe_le',
    'president_signataire_id',
    'statut_corrections',
    'echeance_corrections',
    'corrections_validees_le',
    'corrections_validees_par',
    'ordre_passage',
    'recommandations',
    'corrections_description'
];

const obligatoires = ['these_id', 'date_soutenance'];



function filtrerChamps(body = {}) {
    return Object.fromEntries(
        Object.entries(body).filter(([champ]) => CHAMPS_AUTORISE.includes(champ))
    );
}


const SoutenanceController = {
    getAll: async (req, res) => {
        const { data, error } = await getAllSoutenances();
        if (error) {
            throw error;
        }

        res.status(200).json(data);
    },

    getById: async (req, res) => {
        const { id } = req.params;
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
        const soutenance = filtrerChamps(req.body);

        const manquants = obligatoires.filter(
            (champ) => soutenance[champ] === undefined || soutenance[champ] === null || soutenance[champ] === ''
        );
        if (manquants.length > 0) {
            return res.status(400).json({
                error: `Les champs suivants sont obligatoires : ${manquants.join(', ')}`
            });
        }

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
        const changements = filtrerChamps(req.body);

        if (Object.keys(changements).length === 0) {
            return res.status(400).json({ error: 'Aucun champ à modifier' });
        }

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
        const { data, error } = await deleteSoutenance(req.params.id);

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
    }
};

export default SoutenanceController