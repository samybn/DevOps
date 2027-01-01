import { z } from 'zod';

const id = z.guid();

const champs = {
    date_soutenance: z.iso.date(), // AAAA-MM-JJ
    heure_debut: z.iso.time(), // HH:MM
    salle_id: id,
    duree_minutes: z.number().int().min(60).max(480),
    huit_clos: z.boolean(),
};


export const planifierSchema = z.strictObject({
    these_id: id,
    ...champs,
    duree_minutes: champs.duree_minutes.default(180),
    huit_clos: champs.huit_clos.default(false),
});

export const modifierPlanificationSchema = z
    .strictObject(champs)
    .partial()
    .refine((d) => Object.keys(d).length > 0, { message: 'Aucun champ à modifier' });

export const verifierCreneauSchema = z.strictObject({
    these_id: id,
    date_soutenance: champs.date_soutenance,
    heure_debut: champs.heure_debut,
    salle_id: id,
    duree_minutes: champs.duree_minutes.default(180),
    soutenance_id: id.optional(),
});
