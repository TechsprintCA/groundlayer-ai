import crypto from 'node:crypto';
import {z} from 'zod';
import rateLimit from 'express-rate-limit';

const limiter=rateLimit({windowMs:15*60*1000,limit:50,standardHeaders:'draft-7',legacyHeaders:false});
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
const idParam=z.string().regex(/^[1-9][0-9]*$/);
const taskInput=z.object({
 project_id:z.coerce.number().int().positive(),title:z.string().trim().min(4).max(160),
 instructions:z.string().trim().min(20).max(3000),acceptance:z.string().trim().min(20).max(2000),
 due_at:z.string().datetime({offset:true}).nullable().default(null)
});
const submission=z.object({answer:z.string().trim().min(60).max(12000)});
const review=z.object({decision:z.enum(['approved','revision_requested']),feedback:z.string().trim().min(15).max(2000)});
const clientEmail=z.string().trim().email().max(180);

export async function mountTaskManager(app,{pool,auth,requireAdmin,allowedOrigin,withErrors}){
 try{
  await pool.query(`CREATE TABLE IF NOT EXISTS gl_project_tasks (
   id BIGSERIAL PRIMARY KEY,project_id BIGINT NOT NULL REFERENCES evaluation_projects(id) ON DELETE CASCADE,
   title TEXT NOT NULL,instructions TEXT NOT NULL,acceptance TEXT NOT NULL,due_at TIMESTAMPTZ,
   assignee_id BIGINT REFERENCES talent_users(id) ON DELETE SET NULL,
   state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','assigned','submitted','revision_requested','approved')),
   answer TEXT NOT NULL DEFAULT '',feedback TEXT NOT NULL DEFAULT '',
   submitted_at TIMESTAMPTZ,approved_at TIMESTAMPTZ,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
   updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS gl_client_access (
   token_hash TEXT PRIMARY KEY,project_id BIGINT NOT NULL REFERENCES evaluation_projects(id) ON DELETE CASCADE,
   email TEXT NOT NULL,expires_at TIMESTAMPTZ NOT NULL,revoked_at TIMESTAMPTZ,
   created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
 }catch(err){
  console.error('Task manager initialization failed:',err instanceof Error?err.message:'unknown');
  app.use('/api/tasks',(_req,res)=>res.status(503).json({error:'Task management is temporarily unavailable.'}));
  app.use('/api/client-view',(_req,res)=>res.status(503).json({error:'Client project view is temporarily unavailable.'}));
  return;
 }
 const admin='/api/tasks/admin',expert='/api/tasks/expert';
 app.get(admin+'/experts',auth,requireAdmin,withErrors(async(_req,res)=>{
  const result=await pool.query(`SELECT u.id,u.name,u.specialty FROM talent_users u
  JOIN talent_applications a ON a.user_id=u.id WHERE a.status='approved' AND u.verified_at IS NOT NULL
  ORDER BY u.name LIMIT 100`);
  res.set('Cache-Control','no-store');res.json({experts:result.rows});
 }));
 app.get(admin+'/projects',auth,requireAdmin,withErrors(async(_req,res)=>{
  const result=await pool.query(`SELECT p.id,p.name,p.workflow,p.request_id,
   COUNT(t.id)::int AS task_count,
   COUNT(t.id) FILTER(WHERE t.state='approved')::int AS completed,
   COUNT(t.id) FILTER(WHERE t.state='submitted')::int AS awaiting_review
   FROM evaluation_projects p LEFT JOIN gl_project_tasks t ON t.project_id=p.id
   GROUP BY p.id ORDER BY p.created_at DESC LIMIT 100`);
  res.set('Cache-Control','no-store');res.json({projects:result.rows});
 }));
 app.get(admin+'/projects/:id',auth,requireAdmin,withErrors(async(req,res)=>{
  if(!idParam.safeParse(req.params.id).success)return res.status(400).json({error:'Invalid project ID.'});
  const [p,t]=await Promise.all([
   pool.query('SELECT id,name,workflow,objective,request_id FROM evaluation_projects WHERE id=$1',[req.params.id]),
   pool.query(`SELECT t.id,t.title,t.instructions,t.acceptance,t.due_at,t.assignee_id,t.state,
   t.answer,t.feedback,t.submitted_at,t.approved_at,t.created_at,u.name AS assignee_name
   FROM gl_project_tasks t LEFT JOIN talent_users u ON u.id=t.assignee_id
   WHERE t.project_id=$1 ORDER BY t.created_at DESC LIMIT 200`,[req.params.id])
  ]);
  if(!p.rowCount)return res.status(404).json({error:'Project not found.'});
  res.set('Cache-Control','no-store');res.json({project:p.rows[0],tasks:t.rows});
 }));
 app.post(admin+'/tasks',limiter,allowedOrigin,auth,requireAdmin,withErrors(async(req,res)=>{
  const v=taskInput.safeParse(req.body);if(!v.success)return res.status(400).json({error:'Title, detailed instructions and acceptance criteria are required.'});
  const x=v.data;
  const result=await pool.query(`INSERT INTO gl_project_tasks(project_id,title,instructions,acceptance,due_at)
   SELECT id,$2,$3,$4,$5 FROM evaluation_projects WHERE id=$1 RETURNING id`,[x.project_id,x.title,x.instructions,x.acceptance,x.due_at]);
  if(!result.rowCount)return res.status(404).json({error:'Evaluation project not found.'});
  res.status(201).json({ok:true,id:result.rows[0].id});
 }));
 app.post(admin+'/tasks/:id/assign',limiter,allowedOrigin,auth,requireAdmin,withErrors(async(req,res)=>{
  if(!idParam.safeParse(req.params.id).success)return res.status(400).json({error:'Invalid task.'});
  const v=z.object({expert_id:z.coerce.number().int().positive()}).safeParse(req.body);
  if(!v.success)return res.status(400).json({error:'Choose a qualified expert.'});
  const result=await pool.query(`UPDATE gl_project_tasks t SET assignee_id=$1,state='assigned',
   answer='',feedback='',submitted_at=NULL,approved_at=NULL,updated_at=NOW()
   WHERE t.id=$2 AND t.state='draft' AND EXISTS(
    SELECT 1 FROM talent_users u JOIN talent_applications a ON a.user_id=u.id
    WHERE u.id=$1 AND u.verified_at IS NOT NULL AND a.status='approved'
   ) RETURNING t.id`,[v.data.expert_id,req.params.id]);
  if(!result.rowCount)return res.status(409).json({error:'Task must be a draft and expert must be verified and approved.'});
  res.json({ok:true});
 }));
 app.post(admin+'/tasks/:id/review',limiter,allowedOrigin,auth,requireAdmin,withErrors(async(req,res)=>{
  if(!idParam.safeParse(req.params.id).success)return res.status(400).json({error:'Invalid task.'});
  const v=review.safeParse(req.body);if(!v.success)return res.status(400).json({error:'Choose approve or revision and enter 15+ characters of review feedback.'});
  const x=v.data;
  const result=await pool.query(`UPDATE gl_project_tasks SET state=$1,feedback=$2,
   approved_at=CASE WHEN $1='approved' THEN NOW() ELSE NULL END,updated_at=NOW()
   WHERE id=$3 AND state='submitted' RETURNING id`,[x.decision,x.feedback,req.params.id]);
  if(!result.rowCount)return res.status(409).json({error:'Only submitted tasks can be reviewed.'});
  res.json({ok:true});
 }));
 app.get(expert,auth,withErrors(async(req,res)=>{
  const result=await pool.query(`SELECT t.id,t.project_id,p.name AS project_name,t.title,t.instructions,t.acceptance,t.due_at,
   t.state,t.answer,t.feedback,t.submitted_at,t.approved_at
   FROM gl_project_tasks t JOIN evaluation_projects p ON p.id=t.project_id
   WHERE t.assignee_id=$1 AND t.state<>'draft' ORDER BY t.created_at DESC LIMIT 100`,[req.talent.id]);
  res.set('Cache-Control','no-store');res.json({tasks:result.rows});
 }));
 app.post(expert+'/:id/submit',limiter,allowedOrigin,auth,withErrors(async(req,res)=>{
  if(!idParam.safeParse(req.params.id).success)return res.status(400).json({error:'Invalid task.'});
  const v=submission.safeParse(req.body);if(!v.success)return res.status(400).json({error:'Please provide 60+ characters of work evidence and findings.'});
  const result=await pool.query(`UPDATE gl_project_tasks SET state='submitted',answer=$1,submitted_at=NOW(),updated_at=NOW()
   WHERE id=$2 AND assignee_id=$3 AND state IN ('assigned','revision_requested')
   AND EXISTS(SELECT 1 FROM talent_applications a WHERE a.user_id=$3 AND a.status='approved') RETURNING id`,
   [v.data.answer,req.params.id,req.talent.id]);
  if(!result.rowCount)return res.status(409).json({error:'Task is not assigned to your approved account, or is not open for submission.'});
  res.json({ok:true});
 }));
 // A client receives a temporary, revocable read-only link issued by an administrator.
 // This endpoint never exposes expert drafts, answers pending review, reviewer feedback or identities.
 app.post(admin+'/projects/:id/client-link',limiter,allowedOrigin,auth,requireAdmin,withErrors(async(req,res)=>{
  if(!idParam.safeParse(req.params.id).success)return res.status(400).json({error:'Invalid project.'});
  const v=z.object({email:clientEmail}).safeParse(req.body);
  if(!v.success)return res.status(400).json({error:'Enter an authorized client email.'});
  const project=await pool.query('SELECT id FROM evaluation_projects WHERE id=$1',[req.params.id]);
  if(!project.rowCount)return res.status(404).json({error:'Project not found.'});
  const raw=crypto.randomBytes(32).toString('hex');const expiry=new Date(Date.now()+7*86400000);
  await pool.query('UPDATE gl_client_access SET revoked_at=NOW() WHERE project_id=$1 AND revoked_at IS NULL',[req.params.id]);
  await pool.query('INSERT INTO gl_client_access(token_hash,project_id,email,expires_at) VALUES ($1,$2,$3,$4)',[hash(raw),req.params.id,v.data.email.toLowerCase(),expiry]);
  // Link is shown once. Admin sends it using their existing trusted email workflow.
  res.json({ok:true,url:(process.env.PUBLIC_ORIGIN||'https://cristmascription.com')+'/client/project?token='+raw,expires_at:expiry.toISOString()});
 }));
 app.post('/api/client-view/project',limiter,allowedOrigin,withErrors(async(req,res)=>{
  const v=z.object({token:z.string().regex(/^[a-f0-9]{64}$/)}).safeParse(req.body);
  if(!v.success)return res.status(400).json({error:'Invalid access link.'});
  const lookup=await pool.query(`SELECT p.id,p.name,p.workflow,p.objective
   FROM gl_client_access l JOIN evaluation_projects p ON p.id=l.project_id
   WHERE l.token_hash=$1 AND l.expires_at>NOW() AND l.revoked_at IS NULL`,[hash(v.data.token)]);
  if(!lookup.rowCount)return res.status(403).json({error:'Link expired or revoked. Ask GroundLayer for a new link.'});
  const proj=lookup.rows[0];
  const result=await pool.query(`SELECT title,state,approved_at FROM gl_project_tasks
   WHERE project_id=$1 AND state<>'draft' ORDER BY id`,[proj.id]);
  const list=result.rows,approved=list.filter(x=>x.state==='approved').length;
  res.set('Cache-Control','no-store');res.json({project:proj,summary:{total:list.length,approved,pending_review:list.filter(x=>x.state==='submitted').length},
   tasks:list.map(t=>({title:t.title,state:t.state==='approved'?'completed':'in_progress',approved_at:t.approved_at}))});
 }));
}