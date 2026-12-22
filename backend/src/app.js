import express from 'express';

export const app = express();

app.use(express.json());

app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
        return res.sendStatus(204);
    }
    next();
});

app.get(['/', '/health'], (req, res) => {
    res.status(200).json({
        status: 'ok',
        service: 'soutenances-backend',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
    });
});


app.use((req, res) => {
    res.status(404).json({ error: 'Not Found' });
});


// err middleware
app.use((err, req, res, next) => {
    console.error('backend Erreur :', err);
    res.status(500).json({ error: 'Internal Server Error' });
});