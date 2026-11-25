import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import nodemailer from 'nodemailer';
import { z } from 'zod';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const app=express();
app.disable('x-powered-by');
app.use(helmet({contentSecurityPolicy:false}));
app.use(express.json({limit:'16kb'}));
const origin=process.env.PUBLIC_ORIGIN;
const schema=z.object({name:z.string().trim().min(2).max(100),email:z.string().trim().email().max(180),company:z.string().trim().min(2).max(160),service:z.enum(['AI Agent Evaluation','RAG & Chatbot QA','Coding Agent Evaluation','White-label QA','Enterprise Partnership','Other']),message:z.string().trim().min(15).max(3000),website:z.string().max(0).optional().default('')});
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
const root=path.dirname(fileURLToPath(import.meta.url));
const dist=path.join(root,'dist');
if(existsSync(dist)){app.use(express.static(dist,{index:false,maxAge:'1h'}));app.get(/.*/,(req,res)=>req.path.startsWith('/api/')?res.status(404).json({error:'Not found'}):res.sendFile(path.join(dist,'index.html')));}else app.get('/',(_req,res)=>res.status(503).send('Build missing. Run npm run build.'));
app.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('GroundLayer ready'));
