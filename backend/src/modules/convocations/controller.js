import {getClientIp} from '../../services/audit.js';
import {listerConvocations,listerSoutenancesSansConvocation,genererConvocations,envoyerConvocation,envoyerToutesConvocations,telechargerConvocation} from './service.js';
export async function getToGenerate(req,res,next){try{return res.json({soutenances:await listerSoutenancesSansConvocation()});}catch(e){return next(e);}}
export async function getAll(req,res,next){try{return res.json({groupes:await listerConvocations()});}catch(e){return next(e);}}
export async function generate(req,res,next){try{return res.status(201).json(await genererConvocations(req.params.soutenanceId,req.user.id,getClientIp(req)));}catch(e){return next(e);}}
export async function sendOne(req,res,next){try{return res.json({convocation:await envoyerConvocation(req.params.id,req.user.id,getClientIp(req))});}catch(e){return next(e);}}
export async function sendBatch(req,res,next){try{return res.json(await envoyerToutesConvocations(req.params.soutenanceId,req.user.id,getClientIp(req)));}catch(e){return next(e);}}
export async function download(req,res,next){try{return res.json(await telechargerConvocation(req.params.id));}catch(e){return next(e);}}
