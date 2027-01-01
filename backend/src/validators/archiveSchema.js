import { z } from 'zod';

export const idParamSchema = z.object({
    id: z.uuid(),
});

export const theseIdParamSchema = z.object({
    theseId: z.uuid(),
});

export const cloturerSchema = z
    .object({
        cerist_reference: z.string().trim().max(100).optional().nullable(),
    })
    .strict();

export const ceristSchema = z
    .object({
        cerist_reference: z.string().trim().max(100).optional().nullable(),
    })
    .strict();

export const rechercheSchema = z
    .object({
        q: z.string().trim().max(100).optional(),
        doctorantId: z.uuid().optional(),
        directeurId: z.uuid().optional(),
    })
    .strict();