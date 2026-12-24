import { getAllSalles, getSalleById, createSalle, updateSalle, deleteSalle } from "../services/salleService";


const CHAMPS_AUTORISE = ['numero', 'bloc', 'localisation', 'capacite', 'visioconference', 'equipements', 'est_active'];


function filtrerChamps(body = {}) {
    return Object.fromEntries(
        Object.entries(body).filter(([champ]) => CHAMPS_AUTORISE.includes(champ))
    );
}


const SalleController = {
    getAll: async (req, res) => {
        const { data, error } = await getAllSalles();
        if (error) {
            throw error;
        }

        res.status(200).json(data);
    },

    getById: async (req,res) => {
        const {id} = req.params
        const { data, error } = await getSalleById(id);
        if (error) {
            throw error;
        }
        if (!data) {
            return res.status(404).json({ error: 'Salle introuvable' });
        }

        res.status(200).json(data);
    },

    create: async (req,res) => {
        const salle = filtrerChamps(req.body);

        if (salle.numero === undefined || !salle.bloc || !salle.localisation) {
            return res.status(400).json({ error: 'Les champs numero, bloc et localisation sont obligatoires' });
        }

        const { data, error } = await createSalle(salle);
        if (error){
            throw error;
        } 

        res.status(201).json(data);
    },

    update: async (req,res)=> {
        const changements = filtrerChamps(req.body);

        if (Object.keys(changements).length === 0) {
            return res.status(400).json({ error: 'Aucun champ à modifier' });
        }

        const { data, error } = await updateSalle(req.params.id, changements);
        if (error){
            throw error;
        } 
        if (!data){
            return res.status(404).json({ error: 'Salle introuvable' })
        } 

        res.json(data);
    },

    delete: async (req,res) => {
        const { data, error } = await deleteSalle(req.params.id);

        // 23503 : la salle est encore utilisée par une soutenance (clé étrangère)
        if (error?.code === '23503') {
            return res.status(409).json({ error: 'Salle utilisée par une soutenance' });
        }
        if (error){
            throw error;
        } 
        if (!data) {
            return res.status(404).json({ error: 'Salle introuvable' });
        }

        res.sendStatus(204);
    }
}

export default SalleController



