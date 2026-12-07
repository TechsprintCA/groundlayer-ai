import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import nodemailer from 'nodemailer';
import { z } from 'zod';
import {mountTalentRoutes} from './server/talent.mjs';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const app=express();
app.disable('x-powered-by');
// Hostinger terminates HTTPS at one reverse-proxy hop; trust only the nearest hop.
app.set('trust proxy', 1);
app.use(helmet({contentSecurityPolicy:false}));
// Protect short-lived bearer links used by the read-only client progress page.
app.use((req,res,next)=>{if(req.path==='/client/project'){res.set('Referrer-Policy','no-referrer');res.set('Cache-Control','private, no-store');res.set('X-Robots-Tag','noindex, nofollow');}next()});
app.use((req,res,next)=>express.json({limit:req.path.startsWith('/api/talent/qualification/files/')?'4mb':'16kb'})(req,res,next));
const origin=process.env.PUBLIC_ORIGIN;
const schema=z.object({name:z.string().trim().min(2).max(100),email:z.string().trim().email().max(180),company:z.string().trim().min(2).max(160),service:z.enum(['AI Agent Evaluation','RAG & Chatbot QA','Coding Agent Evaluation','AI Benchmarking','Continuous AI QA','White-label QA','Enterprise Partnership','Other']),message:z.string().trim().min(15).max(3000),website:z.string().max(0).optional().default('')});
app.get('/api/health',(_req,res)=>res.json({status:'ok'}));
app.post('/api/contact',rateLimit({windowMs:15*60*1000,limit:5,standardHeaders:'draft-7',legacyHeaders:false}),async(req,res)=>{
 if(origin&&req.get('origin')&&req.get('origin')!==origin)return res.status(403).json({error:'Origin not allowed.'});
 const parsed=schema.safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'Please check the form fields and try again.'});
 const {name,email,company,service,message}=parsed.data;
 const {SMTP_HOST,SMTP_USER,SMTP_PASS,CONTACT_TO,CONTACT_FROM}=process.env;
 if(!SMTP_HOST||!SMTP_USER||!SMTP_PASS||!CONTACT_TO||!CONTACT_FROM){console.error('SMTP not configured');return res.status(503).json({error:'The inquiry form is not available yet. Please contact us directly.'});}
 try{const mailer=nodemailer.createTransport({host:SMTP_HOST,port:Number(process.env.SMTP_PORT||587),secure:process.env.SMTP_SECURE==='true',auth:{user:SMTP_USER,pass:SMTP_PASS}});await mailer.sendMail({from:CONTACT_FROM,to:CONTACT_TO,replyTo:email,subject:'GroundLayer inquiry: '+service,text:'Name: '+name+'\nEmail: '+email+'\nCompany: '+company+'\nService: '+service+'\n\n'+message});res.json({ok:true});}
 catch(err){console.error('Mail delivery failure:',err instanceof Error?err.message:'unknown');res.status(502).json({error:'We could not send your inquiry. Please try again later.'});}
});
const expertSchema=z.object({
 name:z.string().trim().min(2).max(100),
 email:z.string().trim().email().max(180),
 country:z.string().trim().min(2).max(80),
 specialty:z.enum(['AI coding evaluation','LLM & agent evaluation','Mathematics & STEM','RAG & content quality','Other specialized evaluation']),
 experience:z.string().trim().min(30).max(2000),
 portfolio:z.union([z.literal(''),z.string().trim().url().max(300)]).optional().default(''),
 consent:z.literal(true),
 website:z.string().max(0).optional().default('')
});
app.post('/api/experts/apply',rateLimit({windowMs:15*60*1000,limit:3,standardHeaders:'draft-7',legacyHeaders:false}),async(req,res)=>{
 if(origin&&req.get('origin')&&req.get('origin')!==origin)return res.status(403).json({error:'Origin not allowed.'});
 const parsed=expertSchema.safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'Please review your application fields and consent.'});
 const {SMTP_HOST,SMTP_USER,SMTP_PASS,CONTACT_TO,CONTACT_FROM}=process.env;
 if(!SMTP_HOST||!SMTP_USER||!SMTP_PASS||!CONTACT_TO||!CONTACT_FROM)return res.status(503).json({error:'Applications are temporarily unavailable. Please try again later.'});
 const {name,email,country,specialty,experience,portfolio}=parsed.data;
 try{
 const mailer=nodemailer.createTransport({host:SMTP_HOST,port:Number(process.env.SMTP_PORT||587),secure:process.env.SMTP_SECURE==='true',auth:{user:SMTP_USER,pass:SMTP_PASS}});
 await mailer.sendMail({from:CONTACT_FROM,to:CONTACT_TO,replyTo:email,subject:'GroundLayer talent network: '+specialty,text:['Name: '+name,'Email: '+email,'Country: '+country,'Specialty: '+specialty,'Portfolio: '+(portfolio||'Not provided'),'Consent: Agreed to be contacted','',experience].join('\n')});
 return res.status(200).json({ok:true});
 }catch(err){console.error('Expert application mail failed:',err instanceof Error?err.message:'unknown');return res.status(502).json({error:'Application could not be delivered. Please try again later.'});}
});
await mountTalentRoutes(app);
const root=path.dirname(fileURLToPath(import.meta.url));
const dist=path.join(root,'dist');
if(existsSync(dist)){app.use(express.static(dist,{index:false,maxAge:'1h'}));app.get(/.*/,(req,res)=>req.path.startsWith('/api/')?res.status(404).json({error:'Not found'}):res.sendFile(path.join(dist,'index.html')));}else app.get('/',(_req,res)=>res.status(503).send('Build missing. Run npm run build.'));
app.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('GroundLayer ready'));
