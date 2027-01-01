import { z } from 'zod';

const texte = z.string().trim().min(1)

export const idParamSchema = z.object({
    id: z.uuid(),
})


export const createSalleSchema = z.strictObject({
    numero: z.number().positive(),
    bloc: texte,
    localisation: texte,
    capacite: z.number().int().positive().optional(),
    visioconference: z.boolean().optional(),
    equipements: z.array(texte).optional(),
    est_active: z.boolean().optional(),
})


export const updateSalleSchema = createSalleSchema
    .partial()
    .refine((data) => Object.keys(data).length > 0, {
        message: 'Aucun champ à modifier',
    });