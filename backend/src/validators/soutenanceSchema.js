import { z } from 'zod';

const date = z.iso.date(); // AAAA-MM-JJ
const horodatage = z.iso.datetime({ offset: true })

export const id = z.guid()
export const idParamSchema = z.object({ id })
export const texte = z.string().trim().min(1)


export const createSoutenanceSchema = z.strictObject({
    these_id: id,
    date_soutenance: date,
    salle_id: id.nullable().optional(),
    heure_debut: z.iso.time().optional(), 
    duree_minutes: z.number().int().min(60).optional(),
    huit_clos: z.boolean().optional(),
    statut: z.enum(['PLANIFIEE', 'CONVOQUEE', 'EN_COURS', 'SOUTENUE', 'ANNULEE']).optional(),
    decision: z.enum(['ADMIS', 'ADMIS_AVEC_CORRECTIONS', 'AJOURNE']).nullable().optional(),
    mention: z.enum(['Très Honorable avec Félicitations', 'Très Honorable', 'Honorable']).nullable().optional(),
    pv_texte: texte.nullable().optional(),
    pv_url: texte.nullable().optional(),
    pv_signe_le: horodatage.nullable().optional(),
    president_signataire_id: id.nullable().optional(),
    statut_corrections: z.enum(['NON_REQUIS', 'EN_ATTENTE', 'DEPOSE', 'VALIDE']).optional(),
    echeance_corrections: date.nullable().optional(),
    corrections_validees_le: horodatage.nullable().optional(),
    corrections_validees_par: id.nullable().optional(),
    ordre_passage: z.number().int().positive().nullable().optional(),
    recommandations: texte.nullable().optional(),
    corrections_description: texte.nullable().optional(),
});

export const updateSoutenanceSchema = createSoutenanceSchema
    .partial()
    .refine((data) => Object.keys(data).length > 0, {
        message: 'Aucun champ à modifier',
    });