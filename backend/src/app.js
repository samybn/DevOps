import dotenv from 'dotenv';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import authRoutes from './modules/auth/routes.js';
import publicRoutes from './modules/public/routes.js';
import doctorantRoutes from './modules/doctorant/routes.js';
import notificationsRoutes from './modules/notifications/routes.js';
import profilRoutes from './modules/profil/routes.js';
import adminUtilisateursRoutes from './modules/admin/utilisateurs/routes.js';
import reglesJuryRoutes from './modules/admin/regles-jury/routes.js';
import directionRoutes from './modules/direction/routes.js';
import departementRoutes from './modules/departement/routes.js';
import juryRoutes from './modules/jury/routes.js';
import convocationsRoutes from './modules/convocations/routes.js';
import supervisionRoutes from './modules/supervision/routes.js';
import DecisionRouter from './modules/scolarite/decision/route.js'
import TheseRouter from './modules/these/route.js'
import PlanificationRouter from './modules/scolarite/planification/route.js'
import ArchiveRouter from './modules/scolarite/archive/route.js'
import SalleRouter from './modules/salle/route.js'
import StatistiquesRouter from './modules/admin/statistiques/route.js'
import ScolariteDashboardRouter from './modules/scolarite/dashboard/route.js'
import DeroulementRouter from './modules/scolarite/deroulement/route.js'

dotenv.config({
    path: new URL('../../.env', import.meta.url),
});

export const app = express();

app.disable('x-powered-by');
const trustProxyHops = Number.parseInt(process.env.TRUST_PROXY ?? '1', 10);
app.set('trust proxy', Number.isInteger(trustProxyHops) && trustProxyHops >= 0 ? trustProxyHops : 1);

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

// Routes API métier
app.use('/api/public', publicRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/doctorant', doctorantRoutes);
app.use('/api/direction', directionRoutes);
app.use('/api/departement', departementRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/profil', profilRoutes);
app.use('/api/admin/utilisateurs', adminUtilisateursRoutes);
app.use('/api/admin/regles-jury', reglesJuryRoutes);
app.use('/api/admin/statistiques', StatistiquesRouter)
app.use('/api/jury', juryRoutes);
app.use('/api/theses' , TheseRouter)
app.use('/api/salles' , SalleRouter)
app.use('/api/scolarite/convocations', convocationsRoutes);
app.use('/api/admin/supervision', supervisionRoutes);
app.use('/api/scolarite/tableau-de-bord', ScolariteDashboardRouter)
app.use('/api/scolarite/deroulement', DeroulementRouter)
app.use('/api/scolarite/decisions' , DecisionRouter)
app.use('/api/scolarite/planification' , PlanificationRouter)
app.use('/api/scolarite/archives', ArchiveRouter)


app.use((req, res) => {
    return res.status(404).json({
        error: 'Route introuvable.',
    });
});

app.use((err, req, res, next) => {
    const statusCode = Number.isInteger(err.statusCode)
        ? err.statusCode
        : 500;

    if (statusCode >= 500) {
        console.error('Erreur backend :', err.message);
    }

    return res.status(statusCode).json({
        error: statusCode < 500
            ? err.message
            : 'Une erreur interne est survenue.',
    });
});
