import { getClientIp } from '../../services/audit.js';
import { listerMesTheses, obtenirManuscrit, deposerRapport, obtenirSeance } from './service.js';
export async function getMesTheses(req,res,next){try{return res.json({commissions:await listerMesTheses(req.user.id)});}catch(e){return next(e);}}
export async function getManuscrit(req,res,next){try{return res.json(await obtenirManuscrit(req.user.id,req.params.id));}catch(e){return next(e);}}
export async function postRapport(req,res,next){try{const avis=req.query.avis || req.headers['x-rapport-avis'];const appreciation=req.query.appreciation || req.headers['x-rapport-appreciation'];const result=await deposerRapport({userId:req.user.id,juryMemberId:req.params.id,avis,appreciation,pdfBuffer:req.body?.length?req.body:null,pdfName:req.query.filename || decodeURIComponent(req.headers['x-filename'] || 'rapport.pdf'),ipAddress:getClientIp(req)});return res.status(200).json({rapport:result});}catch(e){return next(e);}}
export async function getSeance(req,res,next){try{return res.json({seance:await obtenirSeance(req.user.id,req.params.id)});}catch(e){return next(e);}}
