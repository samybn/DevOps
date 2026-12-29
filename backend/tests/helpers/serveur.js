import cookieParser from 'cookie-parser';
import express from 'express';
import { createRequireAuth, signSessionToken } from '../../src/middlewares/auth.js';

export const SECRET = 'secret-de-test-suffisamment-long';

/** Application Express de test avec la vraie authentification JWT. */
export function serveurDeTest(prefixe, creerRouteur, supabaseClient) {
    const app = express();
    app.use(cookieParser());
    app.use(express.json());
    app.use(
        prefixe,
        creerRouteur({
            supabaseClient,
            auth: createRequireAuth({ supabaseClient, jwtSecret: SECRET }),
        })
    );
    app.use((err, req, res, next) => {
        res.status(err.statusCode || 500).json({ error: err.message });
    });
    return app;
}

export const jeton = (id, role) =>
    `Bearer ${signSessionToken({ id, role, email: `${id}@univ.dz` }, { secret: SECRET })}`;
