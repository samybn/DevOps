import {
    getAllUsers, getUserById, createUser, updateUser, deleteUser
} from '../services/userService.js'
import hash from '../utils/hash.js'

const CHAMPS_AUTORISE = [
    "email",
    "password_hash"
]

//samy il faut kan dayi g create + update on verifie les champs nni mala ils sont correctes

const UserController = {
    getAll : async (req,res) => {
        const {data ,error} = await getAllUsers()
        if(error) {
            throw error
        }
        if(!data){
            return res.status(404).json({message : "No users found"})
        }

        return res.status(200).json(data)
    },

    getById: async (req, res) => {
        const { id } = req.params;
        const { data, error } = await getUserById(id);
        if (error) {
            throw error;
        }
        if (!data) {
            return res.status(404).json({ error: 'Utilisateur introuvable' });
        }

        res.status(200).json(data);
    },

    create: async (req, res) => {
        const user = req.body

        if (Object.keys(user).length === 0) {
            return res.status(400).json({ error: 'Aucun champ valide fourni' })
        }

        for (const champ of CHAMPS_AUTORISE) {
            if (Object.prototype.hasOwnProperty.call(body, champ)) {
                user[champ] = body[champ]
            }
        }
        if (user.password_hash != null) {
            user.password_hash = hash(user.password_hash)
        }
        
        
        const { data, error } = await createUser(user)

        if (error) {
            if (error.code === '23505') {
                return res.status(409).json({ error: 'Email déjà utilisé' });
            }
            throw error;
        }

        res.status(201).json(data);
    },

    update: async (req, res) => {
        const changements = req.body

        if(!CHAMPS_AUTORISE.includes(Object.keys(changements)[0])){
            return res.status(403).json({ error: 'champs non autorise' });
        }

        if(changements["password_hash"]){
            changements['password_hash'] = hash(changements['password_hash'])
        }
        
        const { data, error } = await updateUser(req.params.id, changements)

        if (error) {
            if (error.code === '23505') {
                return res.status(409).json({ error: 'Email déjà utilisé' });
            }
            throw error;
        }
        if (!data) {
            return res.status(404).json({ error: 'Utilisateur introuvable' });
        }

        res.json(data);
    },

    delete: async (req, res) => {
        const { data, error } = await deleteUser(req.params.id);

        if (error?.code === '23503') {
            return res.status(409).json({
                error: "Utilisateur lié à d'autres données (thèses, soutenances, jury...)"
            });
        }
        if (error) {
            throw error;
        }
        if (!data) {
            return res.status(404).json({ error: 'Utilisateur introuvable' });
        }

        res.sendStatus(204);
    }
}

export default UserController