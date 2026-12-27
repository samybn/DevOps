import { getAllSalles, getSalleById, createSalle, updateSalle, deleteSalle } from "../services/salleService.js";
import { idParamSchema, createSalleSchema, updateSalleSchema } from '../validators/salleSchema.js';



const SalleController = {


    getAll: async (req, res) => {
        const { data, error } = await getAllSalles()
        if (error) {
            throw error;
        }

        res.status(200).json(data)
    },




    getById: async (req, res) => {
        const { id } = valider(idParamSchema, req.params)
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
        const salle = valider(createSalleSchema, req.body)
        const { data, error } = await createSalle(salle)

        if (error) {
            throw error
        }
        res.status(201).json(data);
    },



    update: async (req, res) => {
        const { id } = valider(idParamSchema, req.params)
        const changements = valider(updateSalleSchema, req.body)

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
        const { id } = valider(idParamSchema, req.params)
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
    }
}

export default SalleController



