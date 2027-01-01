import { 
    getAllSalles, 
    getSalleById, 
    createSalle, 
    updateSalle, 
    deleteSalle, 
    getSallesActives 
} from "./service.js";

import { idParamSchema, createSalleSchema, updateSalleSchema } from '../../validators/salleSchema.js';
import { validate } from "../../utils/validate.js";



const SalleController = {

    getAll: async (req, res) => {
        const { data, error } = await getAllSalles()
        if (error) {
            throw error;
        }

        res.status(200).json(data)
    },


    getById: async (req, res) => {
        const { id } = validate(idParamSchema, req.params)
        const { data, error } = await getSalleById(id)

        if (error) {
            throw error
        }
        if (!data) {
            return res.status(404).json({message : "Salle not found"})
        }

        res.json(data)
    },



    create: async (req, res) => {
        const salle = validate(createSalleSchema, req.body)
        const { data, error } = await createSalle(salle)

        if (error) {
            throw error
        }
        res.status(201).json(data);
    },


    update: async (req, res) => {
        const { id } = validate(idParamSchema, req.params)
        const changements = validate(updateSalleSchema, req.body)

        const { data, error } = await updateSalle(id, changements)

        if (error){
            throw error
        }
        if (!data) {
            return res.status(404).json({ message: "Salle not found" })
        }
   
        res.json(data);
    },


    delete: async (req, res) => {
        const { id } = validate(idParamSchema, req.params)
        const { data, error } = await deleteSalle(id)

        // 23503 code erreur foreign key
        if (error?.code === '23503') {
            return res.status(409).json({ error: 'Salle utilisée par une soutenance' })
        }
        if (error){
            throw error
        } 
        if (!data) {
            return res.status(404).json({ message: "Salle not found" })
        }
        
        res.sendStatus(204);
    },

    getSallesActives: async (req, res) => {
        const {data, error} = await getSallesActives()

        if(error){
            throw error
        }
        if(!data){
            return res.status(404).json({ message: "Pas de salles actives" })
        }
        return res.status(200).json(data)
    }
}

export default SalleController



