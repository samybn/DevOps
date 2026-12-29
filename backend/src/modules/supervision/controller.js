import {getClientIp,enregistrerAudit} from '../../services/audit.js';
import {lireSupervision,lancerJob} from './service.js';
import {TABLES} from '../../config/schema.js';
export async function getDashboard(req,res,next){try{return res.json(await lireSupervision());}catch(e){return next(e);}}
export async function runJob(req,res,next){try{const result=await lancerJob(req.params.nom,req.user.id);await enregistrerAudit({userId:req.user.id,action:'EXECUTION_JOB',entite:TABLES.SYSTEM_JOBS_LOG,entiteId:result.id,details:{nom_job:req.params.nom},ipAddress:getClientIp(req)});return res.json({job:result});}catch(e){return next(e);}}
