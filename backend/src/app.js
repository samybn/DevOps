import dotenv from 'dotenv';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser'

dotenv.config({
    path: new URL('../../.env', import.meta.url),
});

export const app = express();

app.disable('x-powered-by');

app.use(helmet());
app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));

app.get(['/', '/health'], (req, res) => {
    return res.status(200).json({
        status: 'ok',
        service: 'soutenances-backend',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
    });
});


app.use((req, res) => {
    return res.status(404).json({
        error: 'Route introuvable.',
    });
});

app.use((err, req, res, next) => {
    console.error('Erreur backend :', err.message);

    const statusCode = Number.isInteger(err.statusCode)
        ? err.statusCode
        : 500;

    return res.status(statusCode).json({
        error: statusCode < 500
            ? err.message
            : 'Une erreur interne est survenue.',
    });
});
