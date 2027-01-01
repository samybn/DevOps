import { getClientIp } from '../../../services/audit.js';
import { repondre } from '../../../utils/asyncRoute.js';
import { validate } from '../../../utils/validate.js';
import { idParamSchema } from '../../../validators/soutenanceSchema.js';
import { presenceSchema, decisionSchema } from '../../../validators/deroulementSchema.js';
import * as service from './service.js';

const id = (req) => validate(idParamSchema, req.params).id;
const contexte = (req) => ({ userId: req.user.id, ipAddress: getClientIp(req) });

const DeroulementController = {
    detail: repondre((req) => service.getSeance(id(req))),
    presence: repondre((req) =>
        service.enregistrerPresence(id(req), validate(presenceSchema, req.body).membres)
    ),
    pv: repondre((req) => service.deposerPv(id(req), req.file, contexte(req))),
    decision: repondre((req) =>
        service.enregistrerDecision(id(req), validate(decisionSchema, req.body), contexte(req))
    ),
};

export default DeroulementController;
