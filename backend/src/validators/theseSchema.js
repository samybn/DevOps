import { z } from 'zod';

const date = z.iso.date(); // AAAA-MM-JJ
const horodatage = z.iso.datetime({ offset: true });

export const id = z.guid();
export const idParamSchema = z.object({ id });
export const directeurIdParamSchema = z.object({ directeurId: id });
export const doctorantIdParamSchema = z.object({ doctorantId: id });

export const texte = z.string().trim().min(1);


const statutEnum = z.enum([
    'PROPOSE',
    'VALIDE',
    'CONVOQUE',
    'SOUTENU',
    'CLOS',
    'REJETE',
]);

const avisDirecteurEnum = z.enum([
    'FAVORABLE',
    'DEFAVORABLE',
    'RESERVES',
]);

const regimeEnum = z.enum([
    'Doctorat LMD',
    'Doctorat en Sciences',
]);


export const createTheseSchema = z.strictObject({
    numero_dossier: texte,
    titre: texte,
    option_recherche: texte,
    date_premiere_inscription: date,
    laboratoire: texte,
    doctorant_id: id,
    directeur_id: id,
    specialite: texte.optional(),   
    regime: regimeEnum.optional(),  
    annee_inscription: z.number().int().min(1).max(6).optional(), 
    statut: statutEnum.optional(), 
    article_qualite_valide: z.boolean().optional(),
    communications_validees: z.boolean().optional(), 
    credits_ects: z.number().int().min(0).max(180).optional(),
    resume: texte.nullable().optional(),
    co_directeur_id: id.nullable().optional(),
    article_reference: texte.nullable().optional(),
    avis_directeur: avisDirecteurEnum.nullable().optional(),
    avis_directeur_date: horodatage.nullable().optional(),
    avis_directeur_motif: texte.nullable().optional(),
});


export const updateTheseSchema = createTheseSchema
    .partial()
    .refine((data) => Object.keys(data).length > 0, {
        message: 'Aucun champ à modifier',
    });