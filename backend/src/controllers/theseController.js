import {
    getAllTheses,
    getTheseById,
    getTheseByDirecteur,
    getTheseByDoctorant,
    createThese,
    updateThese,
    deleteThese
} from "../services/theseService.js";


const CHAMPS_AUTORISE = [
    'numero_dossier',
    'titre',
    'resume',
    'specialite',
    'option_recherche',
    'regime',
    'annee_inscription',
    'date_premiere_inscription',
    'laboratoire',
    'doctorant_id',
    'directeur_id',
    'co_directeur_id',
    'statut',
    'article_qualite_valide',
    'article_reference',
    'communications_validees',
    'credits_ects',
    'avis_directeur',
    'avis_directeur_date',
    'avis_directeur_motif'
];

const obligatoires = [
    'numero_dossier',
    'titre',
    'option_recherche',
    'date_premiere_inscription',
    'laboratoire',
    'doctorant_id',
    'directeur_id'
];


function filtrerChamps(body = {}) {
    return Object.fromEntries(
        Object.entries(body).filter(([champ]) => CHAMPS_AUTORISE.includes(champ))
    );
}


const TheseController = {
    getAll: async (req, res) => {
        const { data, error } = await getAllTheses();
        if (error) {
            throw error;
        }

        res.status(200).json(data);
    },

    getById: async (req, res) => {
        const { id } = req.params;
        const { data, error } = await getTheseById(id);
        if (error) {
            throw error;
        }
        if (!data) {
            return res.status(404).json({ error: 'Thèse introuvable' });
        }

        res.status(200).json(data);
    },

    getByDirecteur: async (req, res) => {
        const { directeurId } = req.params;
        const { data, error } = await getTheseByDirecteur(directeurId);
        if (error) {
            throw error;
        }

        res.status(200).json(data);
    },

    getByDoctorant: async (req, res) => {
        const { doctorantId } = req.params;
        const { data, error } = await getTheseByDoctorant(doctorantId);
        if (error) {
            throw error;
        }

        res.status(200).json(data);
    },

    create: async (req, res) => {
        const these = filtrerChamps(req.body);

        
        const manquants = obligatoires.filter((champ) => these[champ] === undefined || these[champ] === null || these[champ] === '')

        if (manquants.length > 0) {
            return res.status(400).json({
                error: `Les champs suivants sont obligatoires : ${manquants.join(', ')}`
            });
        }

        const { data, error } = await createThese(these);
        if (error) {
            // 23505 = violation de contrainte unique (numero_dossier)
            if (error.code === '23505') {
                return res.status(409).json({ error: 'Numéro de dossier déjà utilisé' });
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

        const { data, error } = await updateThese(req.params.id, changements);
        if (error) {
            if (error.code === '23505') {
                return res.status(409).json({ error: 'Numéro de dossier déjà utilisé' });
            }
            throw error;
        }
        if (!data) {
            return res.status(404).json({ error: 'Thèse introuvable' });
        }

        res.json(data);
    },

    delete: async (req, res) => {
        const { data, error } = await deleteThese(req.params.id);

        // 23503 = code erreur foreign key
        if (error?.code === '23503') {
            return res.status(409).json({ error: 'Thèse liée à d\'autres données (soutenance, manuscrits, jury...)' });
        }
        if (error) {
            throw error;
        }
        if (!data) {
            return res.status(404).json({ error: 'Thèse introuvable' });
        }

        res.sendStatus(204);
    }
};

export default TheseController