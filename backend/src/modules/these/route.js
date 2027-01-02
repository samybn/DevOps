import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { requireDirecteurDeLaThese } from '../../middlewares/theseOwnership.js';
import TheseController from './controller.js';

const router = Router()

router.use(requireAuth)


const ROLES_LECTURE = [
    'admin',
    'scolarite',
    'directeur',
    'doctorant',
    'jury',
    'departement',
];

router.get(
    '/acteurs',
    requireRole('admin', 'scolarite', 'directeur'),
    TheseController.getActeurs
)

router.get('/', requireRole(...ROLES_LECTURE), TheseController.getAll)


router.get(
    '/directeur/:directeurId',
    requireRole('admin', 'scolarite', 'directeur', 'departement'),
    TheseController.getByDirecteur
)

router.get(
    '/doctorant/:doctorantId',
    requireRole(...ROLES_LECTURE),
    TheseController.getByDoctorant
)

router.get('/:id', requireRole(...ROLES_LECTURE), TheseController.getById)

router.post(
    '/',
    requireRole('admin', 'scolarite', 'directeur'),
    TheseController.create
)

router.put(
    '/:id',
    requireRole('admin', 'scolarite', 'directeur'),
    requireDirecteurDeLaThese,
    TheseController.update
)

router.delete(
    '/:id',
    requireRole('admin', 'scolarite'),
    TheseController.delete
);

router.get('/salles' , requireRole('admin' , 'scolarite') , TheseController.getThesesByStatut)

export default router