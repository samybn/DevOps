import { repondre } from '../../../utils/asyncRoute.js';
import { validate } from '../../../utils/validate.js';
import { idParamSchema } from '../../../validators/soutenanceSchema.js';
import {
    planifierSchema,
    modifierPlanificationSchema,
    verifierCreneauSchema,
} from '../../../validators/planificationSchema.js';
import * as service from './service.js';

const id = (req) => validate(idParamSchema, req.params).id;

const PlanificationController = {
    lister: repondre(() => service.listerSeances()),
    thesesAPlanifier: repondre(() => service.getThesesAPlanifier()),
    verifier: repondre((req) => {
        const { soutenance_id, ...seance } = validate(verifierCreneauSchema, req.body);
        return service.verifierCreneau(seance, soutenance_id ?? null);
    }),
    planifier: repondre((req) => service.planifier(validate(planifierSchema, req.body)), 201),
    modifier: repondre((req) =>
        service.modifier(id(req), validate(modifierPlanificationSchema, req.body))
    ),
    annuler: repondre((req) => service.annuler(id(req))),
    convoquer: repondre((req) => service.convoquer(id(req))),
};

export default PlanificationController;
