import {z} from 'zod';
import rateLimit from 'express-rate-limit';
const schema=z.object({name:z.string().trim().min(2).max(100),email:z.string().trim().email().max(180),company:z.string().trim().min(2).max(160),workflow:z.enum(['AI agent','RAG chatbot','Coding assistant','Other AI workflow']),goal:z.string().trim().min(30).max(1800),website:z.string().max(0).optional().default('')});
const throttle=rateLimit({windowMs:15*60*1000,limit:4,standardHeaders:'draft-7',legacyHeaders:false});
export async function mountClientIntake(app,{pool,auth,requireAdmin,allowedOrigin,withErrors}){
 try{await pool.query(`CREATE TABLE IF NOT EXISTS client_evaluation_requests (
  id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL,email TEXT NOT NULL,company TEXT NOT NULL,
  workflow TEXT NOT NULL,goal TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','contacted','scoping','closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
 )`);}catch(e){console.error('Client intake initialization failed:',e instanceof Error?e.message:'unknown');app.use('/api/evaluation-requests',(_req,res)=>res.status(503).json({error:'Evaluation intake is temporarily unavailable.'}));return;}
 app.post('/api/evaluation-requests',throttle,allowedOrigin,withErrors(async(req,res)=>{
  const parsed=schema.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:'Please complete the contact details and describe your workflow (30+ characters).'});
  const v=parsed.data;
  const r=await pool.query('INSERT INTO client_evaluation_requests(name,email,company,workflow,goal) VALUES ($1,$2,$3,$4,$5) RETURNING id',[v.name,v.email,v.company,v.workflow,v.goal]);
  res.status(201).json({ok:true,reference:'GL-'+r.rows[0].id,message:'Your request has been received. GroundLayer will review the scope and contact you.'});
 }));
 app.get('/api/evaluation-requests/admin',auth,requireAdmin,withErrors(async(_req,res)=>{
  const r=await pool.query('SELECT id,name,email,company,workflow,goal,status,created_at FROM client_evaluation_requests ORDER BY created_at DESC LIMIT 200');
  res.set('Cache-Control','no-store');res.json({requests:r.rows});
 }));
 app.patch('/api/evaluation-requests/admin/:id',throttle,allowedOrigin,auth,requireAdmin,withErrors(async(req,res)=>{
  const v=z.object({status:z.enum(['new','contacted','scoping','closed'])}).safeParse(req.body);
  if(!/^\d+$/.test(req.params.id)||!v.success)return res.status(400).json({error:'Invalid request update.'});
  const r=await pool.query('UPDATE client_evaluation_requests SET status=$1,updated_at=NOW() WHERE id=$2 RETURNING id',[v.data.status,req.params.id]);
  if(!r.rowCount)return res.status(404).json({error:'Request not found.'});res.json({ok:true});
 }));
}