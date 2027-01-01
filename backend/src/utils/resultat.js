import { createHttpError } from './httpError.js';


export function deballer({ data, error }) {
    if (!error) 
        return data;

    if (error.code === '22P02') 
        throw createHttpError(400, 'Identifiant invalide.');
    
    if (/conflit/i.test(error.message || '')) {
        throw createHttpError(409, 'Conflit de salle détecté sur ce créneau.');
    }
    throw error;
}
