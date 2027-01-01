import { z } from 'zod';

const texte = z.string().trim().min(1).max(10000);

export const presenceSchema = z.strictObject({
    membres: z
        .array(
            z.strictObject({
                id: z.guid(),
                presence: z.enum(['NON_DEFINI', 'PRESENT', 'VISIOCONFERENCE', 'ABSENT']),
            })
        )
        .min(1),
});

export const decisionSchema = z
    .strictObject({
        decision: z.enum(['ADMIS', 'ADMIS_AVEC_CORRECTIONS', 'AJOURNE']),
        mention: z
            .enum(['Très Honorable avec Félicitations', 'Très Honorable', 'Honorable'])
            .nullish(),
        pv_texte: texte.nullish(),
        recommandations: texte.nullish(),
        corrections_description: texte.nullish(),
    })
    .superRefine((d, ctx) => {
        const exiger = (champ, message) => {
            if (!d[champ]) ctx.addIssue({ code: 'custom', path: [champ], message });
        };
        if (d.decision !== 'AJOURNE') exiger('mention', 'La mention est obligatoire.');
        if (d.decision === 'ADMIS_AVEC_CORRECTIONS') {
            exiger('corrections_description', 'Décrivez les corrections demandées.');
        }
    });
