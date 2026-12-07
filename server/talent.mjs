import crypto from 'node:crypto';
import {promisify} from 'node:util';
import pg from 'pg';
import nodemailer from 'nodemailer';
import rateLimit from 'express-rate-limit';
import {z} from 'zod';
import {mountQualificationRoutes} from './qualification.mjs';
import {mountClientIntake} from './client-intake.mjs';
import {mountEvaluationConsole} from './evaluations.mjs';
import {mountTaskManager} from './tasks.mjs';
const scrypt=promisify(crypto.scrypt);
const sha=t=>crypto.createHash('sha256').update(t).digest('hex');
const token=()=>crypto.randomBytes(32).toString('hex');
const norm=s=>s.trim().toLowerCase();
const specs=['AI coding evaluation','LLM & agent evaluation','Mathematics & STEM','RAG & content quality','Other specialized evaluation'];
const statusValues=['pending','under_review','approved','declined'];
const profileSchema=z.object({name:z.string().trim().min(2).max(100),country:z.string().trim().min(2).max(80),specialty:z.enum(specs),experience:z.string().trim().min(30).max(2000),portfolio:z.union([z.literal(''),z.string().trim().url().max(300)]).default('')});
const registration=z.object({name:z.string().trim().min(2).max(100),email:z.string().trim().email().max(180),password:z.string().min(12).max(128),consent:z.literal(true),website:z.string().max(0).optional().default('')});
const limiter=(limit)=>rateLimit({windowMs:15*60*1000,limit,standardHeaders:'draft-7',legacyHeaders:false});
const hashPassword=async(password)=>{const salt=crypto.randomBytes(16).toString('hex');const hash=await scrypt(password,salt,64);return salt+':'+hash.toString('hex')};
const checkPassword=async(password,stored)=>{const [salt,hex]=stored.split(':');if(!salt||!hex||hex.length!==128)return false;const test=await scrypt(password,salt,64);return crypto.timingSafeEqual(test,Buffer.from(hex,'hex'));};
const cookieName='gl_session';
const cookie=(res,value,maxAge=7*86400000)=>res.cookie(cookieName,value,{httpOnly:true,sameSite:'lax',secure:(process.env.PUBLIC_ORIGIN||'').startsWith('https://'),maxAge,path:'/'});
const clearCookie=res=>res.clearCookie(cookieName,{httpOnly:true,sameSite:'lax',secure:(process.env.PUBLIC_ORIGIN||'').startsWith('https://'),path:'/'});
const emailReady=()=>['SMTP_HOST','SMTP_USER','SMTP_PASS','CONTACT_FROM'].every(k=>Boolean(process.env[k]));
async function sendEmail(to,subject,text){
 if(!emailReady())throw new Error('Email configuration incomplete');
 const transport=nodemailer.createTransport({host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT||587),secure:process.env.SMTP_SECURE==='true',auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS}});
 await transport.sendMail({from:process.env.CONTACT_FROM,to,subject,text});
}
const extractCookie=req=>(req.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1)||'';
export async function mountTalentRoutes(app){
 const databaseUrl=process.env.DATABASE_URL;
 if(!databaseUrl){
  app.use('/api/talent',(_req,res)=>res.status(503).json({error:'Applicant accounts are not configured yet.'}));
  console.warn('Talent portal disabled: DATABASE_URL is not set');
  return;
 }
 // The Supabase session pooler uses a CA which may not be in Node's default trust store.
 // Hostinger can supply the PEM certificate base64-encoded without storing secrets in Git.
 let databaseConfig;
 try{
  const uri=new URL(databaseUrl);
  // node-postgres URI SSL parameters override the explicit ssl config, including its CA.
  for(const key of ['sslmode','sslrootcert','sslcert','sslkey'])uri.searchParams.delete(key);
  const certBase64=process.env.DATABASE_CA_CERT_BASE64?.trim();
  const ca=certBase64?Buffer.from(certBase64,'base64').toString('utf8'):undefined;
  if(certBase64&&!ca?.includes('-----BEGIN CERTIFICATE-----'))throw new Error('DATABASE_CA_CERT_BASE64 must contain a base64-encoded PEM CA certificate');
  databaseConfig={connectionString:uri.toString(),max:5,ssl:process.env.DATABASE_SSL==='true'?{rejectUnauthorized:true,...(ca?{ca}:{})}:undefined,connectionTimeoutMillis:5000};
 }catch(err){
  console.error('Talent portal database configuration invalid:',err instanceof Error?err.message:'unknown');
  app.use('/api/talent',(_req,res)=>res.status(503).json({error:'Applicant accounts are temporarily unavailable.'}));
  return;
 }
 const pool=new pg.Pool(databaseConfig);
 try{
  await pool.query(`CREATE TABLE IF NOT EXISTS talent_users (
   id BIGSERIAL PRIMARY KEY, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
   name TEXT NOT NULL, country TEXT NOT NULL, specialty TEXT NOT NULL, experience TEXT NOT NULL,
   portfolio TEXT NOT NULL DEFAULT '', verified_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS talent_applications (
   user_id BIGINT PRIMARY KEY REFERENCES talent_users(id) ON DELETE CASCADE,
   status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','under_review','approved','declined')),
   reviewer_notes TEXT NOT NULL DEFAULT '', reviewed_at TIMESTAMPTZ, reviewed_by BIGINT REFERENCES talent_users(id),
   submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS talent_tokens (
   token_hash TEXT PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES talent_users(id) ON DELETE CASCADE,
   purpose TEXT NOT NULL CHECK (purpose IN ('verify','reset')), expires_at TIMESTAMPTZ NOT NULL
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS talent_sessions (
   token_hash TEXT PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES talent_users(id) ON DELETE CASCADE,
   expires_at TIMESTAMPTZ NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
 }catch(err){console.error('Talent portal database initialization failed:',err instanceof Error?err.message:'unknown');await pool.end();app.use('/api/talent',(_req,res)=>res.status(503).json({error:'Applicant accounts are temporarily unavailable.'}));return;}
 const adminEmail=norm(process.env.ADMIN_EMAIL||'');
 const auth=async(req,res,next)=>{
  const raw=extractCookie(req);
  if(!/^[0-9a-f]{64}$/.test(raw))return res.status(401).json({error:'Sign in required.'});
  try{const {rows}=await pool.query(`SELECT u.id,u.email,u.name,u.country,u.specialty,u.experience,u.portfolio,a.status FROM talent_sessions s JOIN talent_users u ON u.id=s.user_id JOIN talent_applications a ON a.user_id=u.id WHERE s.token_hash=$1 AND s.expires_at>NOW() AND u.verified_at IS NOT NULL`,[sha(raw)]);
   if(!rows.length)return res.status(401).json({error:'Session expired. Sign in again.'});
   req.talent={...rows[0],role:adminEmail&&rows[0].email===adminEmail?'admin':'applicant'};next();
  }catch(err){next(err);}
 };
 const requireAdmin=(req,res,next)=>req.talent?.role==='admin'?next():res.status(403).json({error:'Admin permissions required.'});
 const allowedOrigin=(req,res,next)=>{
  const received=req.get('origin');const expected=process.env.PUBLIC_ORIGIN;
  if(!received||!expected||received!==expected)return res.status(403).json({error:'Request origin not allowed.'});
  next();
 };
 const respond=(res,err)=>res.status(500).json({error:'Unexpected server error. Please try later.'});
 const withErrors=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
 app.post('/api/talent/register',limiter(4),allowedOrigin,withErrors(async(req,res)=>{
  if(!emailReady())return res.status(503).json({error:'Email verification is not configured yet.'});
  const data=registration.safeParse(req.body);if(!data.success)return res.status(400).json({error:'Check your details, password (12+ characters), and consent.'});
  const v=data.data;const email=norm(v.email);const existing=await pool.query('SELECT id FROM talent_users WHERE email=$1',[email]);
  if(existing.rowCount)return res.status(409).json({error:'An account already exists for this email. Sign in or reset your password.'});
  const passwordHash=await hashPassword(v.password);const code=token();
  const client=await pool.connect();
  try{
   await client.query('BEGIN');
   const created=await client.query(`INSERT INTO talent_users(email,password_hash,name,country,specialty,experience,portfolio) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,[email,passwordHash,v.name,'','Other specialized evaluation','','']);
   await client.query('INSERT INTO talent_applications(user_id) VALUES ($1)',[created.rows[0].id]);
   await client.query("INSERT INTO talent_tokens(token_hash,user_id,purpose,expires_at) VALUES ($1,$2,'verify',NOW()+INTERVAL '24 hours')",[sha(code),created.rows[0].id]);
   await sendEmail(email,'Verify your GroundLayer expert account','Verify your email using this link (expires in 24 hours):\n'+process.env.PUBLIC_ORIGIN+'/account/verify?token='+code+'\n\nIf you did not apply, ignore this message.');
   await client.query('COMMIT');return res.status(201).json({ok:true,message:'Check your email to verify your account before signing in.'});
  }catch(err){await client.query('ROLLBACK');if(err?.code==='23505')return res.status(409).json({error:'An account already exists for this email.'});throw err;}finally{client.release();}
 }));
 app.post('/api/talent/verify',limiter(12),allowedOrigin,withErrors(async(req,res)=>{
  const parsed=z.object({token:z.string().regex(/^[0-9a-f]{64}$/)}).safeParse(req.body);if(!parsed.success)return res.status(400).json({error:'Invalid verification link.'});
  const client=await pool.connect();
  try{await client.query('BEGIN');const found=await client.query("DELETE FROM talent_tokens WHERE token_hash=$1 AND purpose='verify' AND expires_at>NOW() RETURNING user_id",[sha(parsed.data.token)]);
   if(!found.rowCount){await client.query('ROLLBACK');return res.status(400).json({error:'Verification link expired or already used.'});}
   await client.query('UPDATE talent_users SET verified_at=NOW() WHERE id=$1',[found.rows[0].user_id]);
   await client.query('COMMIT');return res.json({ok:true});
  }catch(err){await client.query('ROLLBACK');throw err;}finally{client.release();}
 }));
 app.post('/api/talent/login',limiter(7),allowedOrigin,withErrors(async(req,res)=>{
  const v=z.object({email:z.string().email(),password:z.string().min(1)}).safeParse(req.body);if(!v.success)return res.status(400).json({error:'Enter a valid email and password.'});
  const {rows}=await pool.query('SELECT id,password_hash,verified_at FROM talent_users WHERE email=$1',[norm(v.data.email)]);
  if(!rows.length||!(await checkPassword(v.data.password,rows[0].password_hash)))return res.status(401).json({error:'Invalid credentials.'});
  if(!rows[0].verified_at)return res.status(403).json({error:'Verify your email before signing in.'});
  const t=token();await pool.query("INSERT INTO talent_sessions(token_hash,user_id,expires_at) VALUES ($1,$2,NOW()+INTERVAL '7 days')",[sha(t),rows[0].id]);cookie(res,t);return res.json({ok:true});
 }));
 app.post('/api/talent/logout',allowedOrigin,withErrors(async(req,res)=>{
  const raw=extractCookie(req);if(raw)await pool.query('DELETE FROM talent_sessions WHERE token_hash=$1',[sha(raw)]);clearCookie(res);res.json({ok:true});
 }));
 app.get('/api/talent/me',auth,(req,res)=>res.json({user:req.talent}));
 app.patch('/api/talent/me',limiter(15),allowedOrigin,auth,withErrors(async(req,res)=>{
  const parsed=profileSchema.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:'Please correct your profile fields.'});
  const v=parsed.data;
  if(v.specialty!==req.talent.specialty){
   const attempt=await pool.query('SELECT status FROM talent_assessments WHERE user_id=$1',[req.talent.id]);
   if(attempt.rowCount)return res.status(409).json({error:'Your specialization is locked after assessment submission. Contact GroundLayer for a new assessment.'});
  }
  await pool.query('UPDATE talent_users SET name=$1,country=$2,specialty=$3,experience=$4,portfolio=$5,updated_at=NOW() WHERE id=$6',[v.name,v.country,v.specialty,v.experience,v.portfolio,req.talent.id]);res.json({ok:true});
 }));
 app.post('/api/talent/reset-request',limiter(3),allowedOrigin,withErrors(async(req,res)=>{
  const parsed=z.object({email:z.string().email()}).safeParse(req.body);if(!parsed.success)return res.status(400).json({error:'Enter a valid email.'});
  const email=norm(parsed.data.email);const result={ok:true,message:'If the account exists, a reset link has been sent.'};
  const found=await pool.query('SELECT id FROM talent_users WHERE email=$1',[email]);
  if(!found.rowCount||!emailReady())return res.json(result);
  const code=token();await pool.query("DELETE FROM talent_tokens WHERE user_id=$1 AND purpose='reset'",[found.rows[0].id]);
  await pool.query("INSERT INTO talent_tokens(token_hash,user_id,purpose,expires_at) VALUES ($1,$2,'reset',NOW()+INTERVAL '30 minutes')",[sha(code),found.rows[0].id]);
  await sendEmail(email,'Reset your GroundLayer password','Reset your password using this link (expires in 30 minutes):\n'+process.env.PUBLIC_ORIGIN+'/account/reset?token='+code);res.json(result);
 }));
 app.post('/api/talent/reset',limiter(5),allowedOrigin,withErrors(async(req,res)=>{
  const parsed=z.object({token:z.string().regex(/^[0-9a-f]{64}$/),password:z.string().min(12).max(128)}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:'Invalid reset link or password shorter than 12 characters.'});
  const hash=await hashPassword(parsed.data.password);const client=await pool.connect();
  try{await client.query('BEGIN');const found=await client.query("DELETE FROM talent_tokens WHERE token_hash=$1 AND purpose='reset' AND expires_at>NOW() RETURNING user_id",[sha(parsed.data.token)]);
   if(!found.rowCount){await client.query('ROLLBACK');return res.status(400).json({error:'Reset link expired or already used.'});}
   await client.query('UPDATE talent_users SET password_hash=$1 WHERE id=$2',[hash,found.rows[0].user_id]);
   await client.query('DELETE FROM talent_sessions WHERE user_id=$1',[found.rows[0].user_id]);
   await client.query('COMMIT');res.json({ok:true});
  }catch(err){await client.query('ROLLBACK');throw err;}finally{client.release();}
 }));
 app.get('/api/talent/admin/applications',auth,requireAdmin,withErrors(async(req,res)=>{
  const {rows}=await pool.query(`SELECT u.id,u.name,u.email,u.country,u.specialty,u.experience,u.portfolio,u.created_at,a.status,a.reviewer_notes,a.reviewed_at FROM talent_users u JOIN talent_applications a ON a.user_id=u.id ORDER BY u.created_at DESC LIMIT 200`);res.json({applications:rows});
 }));
 app.patch('/api/talent/admin/applications/:id',limiter(40),allowedOrigin,auth,requireAdmin,withErrors(async(req,res)=>{
  const parsed=z.object({status:z.enum(statusValues),reviewer_notes:z.string().max(2000)}).safeParse(req.body);
  if(!parsed.success||!/^[0-9]+$/.test(req.params.id))return res.status(400).json({error:'Invalid review update.'});
  const r=await pool.query(`UPDATE talent_applications SET status=$1,reviewer_notes=$2,reviewed_at=NOW(),reviewed_by=$3
   WHERE user_id=$4 AND ($1::text <> 'approved' OR (
     EXISTS (SELECT 1 FROM talent_assessments t WHERE t.user_id=talent_applications.user_id AND t.status='passed')
     AND EXISTS (SELECT 1 FROM talent_private_files f WHERE f.user_id=talent_applications.user_id AND f.kind='resume')
   )) RETURNING user_id`,[parsed.data.status,parsed.data.reviewer_notes,req.talent.id,req.params.id]);
  if(!r.rowCount)return res.status(409).json({error:'Approval requires a passed assessment and uploaded resume.'});res.json({ok:true});
 }));
 await mountQualificationRoutes(app,{pool,auth,requireAdmin,allowedOrigin,limiter,withErrors});
 await mountClientIntake(app,{pool,auth,requireAdmin,allowedOrigin,withErrors});
 await mountEvaluationConsole(app,{pool,auth,requireAdmin,allowedOrigin,withErrors});
 await mountTaskManager(app,{pool,auth,requireAdmin,allowedOrigin,withErrors});
 app.use((err,req,res,next)=>{if(req.path.startsWith('/api/talent')){console.error('Talent request error:',err instanceof Error?err.message:'unknown');return respond(res,err)}next(err)});
}
