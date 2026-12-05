import {z} from 'zod';
import rateLimit from 'express-rate-limit';
const limit=rateLimit({windowMs:15*60*1000,limit:80,standardHeaders:'draft-7',legacyHeaders:false});
const projectInput=z.object({request_id:z.union([z.number().int().positive(),z.null()]),name:z.string().trim().min(3).max(140),workflow:z.string().trim().min(3).max(100),objective:z.string().trim().min(15).max(1500)});
const caseInput=z.object({title:z.string().trim().min(3).max(160),category:z.enum(['Groundedness','Tool use','Coding correctness','Safety','Other']),expected:z.string().trim().min(15).max(3000),observed:z.string().trim().min(15).max(3000),status:z.enum(['needs_review','pass','fail']),severity:z.enum(['low','medium','high','critical']),review_note:z.string().trim().max(2000)});
export async function mountEvaluationConsole(app,{pool,auth,requireAdmin,allowedOrigin,withErrors}){
 try{
 await pool.query(`CREATE TABLE IF NOT EXISTS evaluation_projects (
 id BIGSERIAL PRIMARY KEY,
 request_id BIGINT REFERENCES client_evaluation_requests(id) ON DELETE SET NULL,
 name TEXT NOT NULL,workflow TEXT NOT NULL,objective TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
 )`);
 await pool.query(`CREATE TABLE IF NOT EXISTS evaluation_cases (
 id BIGSERIAL PRIMARY KEY, project_id BIGINT NOT NULL REFERENCES evaluation_projects(id) ON DELETE CASCADE,
 title TEXT NOT NULL,category TEXT NOT NULL,expected TEXT NOT NULL,observed TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'needs_review' CHECK(status IN ('needs_review','pass','fail')),
 severity TEXT NOT NULL CHECK(severity IN ('low','medium','high','critical')),
 review_note TEXT NOT NULL DEFAULT '', reviewed_by BIGINT REFERENCES talent_users(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
 )`);
 }catch(e){console.error('Evaluation workspace database initialization failed:',e instanceof Error?e.message:'unknown');app.use('/api/evaluations',(_req,res)=>res.status(503).json({error:'Evaluation workspace temporarily unavailable.'}));return;}
 const base='/api/evaluations/admin';
 app.get(base+'/projects',auth,requireAdmin,withErrors(async(_req,res)=>{
 const [projects,requests]=await Promise.all([
  pool.query(`SELECT p.id,p.request_id,p.name,p.workflow,p.objective,p.created_at,
   COUNT(c.id)::int AS total,COUNT(*) FILTER(WHERE c.status='pass')::int AS passed,
   COUNT(*) FILTER(WHERE c.status='fail')::int AS failed,
   COUNT(*) FILTER(WHERE c.status='needs_review')::int AS needs_review
   FROM evaluation_projects p LEFT JOIN evaluation_cases c ON c.project_id=p.id
   GROUP BY p.id ORDER BY p.created_at DESC LIMIT 100`),
  pool.query('SELECT id,company,workflow FROM client_evaluation_requests ORDER BY created_at DESC LIMIT 100')
 ]);
 res.set('Cache-Control','no-store');res.json({projects:projects.rows,requests:requests.rows});
 }));
 app.post(base+'/projects',limit,allowedOrigin,auth,requireAdmin,withErrors(async(req,res)=>{
 const v=projectInput.safeParse(req.body);if(!v.success)return res.status(400).json({error:'Check project name, workflow and objective.'});
 const x=v.data;
 const r=await pool.query('INSERT INTO evaluation_projects(request_id,name,workflow,objective) VALUES ($1,$2,$3,$4) RETURNING id',[x.request_id,x.name,x.workflow,x.objective]);
 res.status(201).json({ok:true,id:r.rows[0].id});
 }));
 app.get(base+'/projects/:id',auth,requireAdmin,withErrors(async(req,res)=>{
 if(!/^\d+$/.test(req.params.id))return res.status(400).json({error:'Invalid project.'});
 const [p,c]=await Promise.all([pool.query('SELECT * FROM evaluation_projects WHERE id=$1',[req.params.id]),pool.query('SELECT id,title,category,expected,observed,status,severity,review_note,created_at FROM evaluation_cases WHERE project_id=$1 ORDER BY id',[req.params.id])]);
 if(!p.rowCount)return res.status(404).json({error:'Project not found.'});res.set('Cache-Control','no-store');res.json({project:p.rows[0],cases:c.rows});
 }));
 app.post(base+'/projects/:id/cases',limit,allowedOrigin,auth,requireAdmin,withErrors(async(req,res)=>{
 if(!/^\d+$/.test(req.params.id))return res.status(400).json({error:'Invalid project.'});
 const v=caseInput.safeParse(req.body);if(!v.success)return res.status(400).json({error:'Complete the case details (expected and observed behavior require 15+ characters).'});
 const x=v.data;
 if(x.status!=='needs_review'&&x.review_note.length<10)return res.status(400).json({error:'Document review evidence when scoring a case.'});
 const r=await pool.query(`INSERT INTO evaluation_cases(project_id,title,category,expected,observed,status,severity,review_note,reviewed_by)
  SELECT id,$2,$3,$4,$5,$6,$7,$8,$9 FROM evaluation_projects WHERE id=$1 RETURNING id`,[req.params.id,x.title,x.category,x.expected,x.observed,x.status,x.severity,x.review_note,x.status==='needs_review'?null:req.talent.id]);
 if(!r.rowCount)return res.status(404).json({error:'Project not found.'});res.status(201).json({ok:true,id:r.rows[0].id});
 }));
 app.patch(base+'/cases/:id',limit,allowedOrigin,auth,requireAdmin,withErrors(async(req,res)=>{
 if(!/^\d+$/.test(req.params.id))return res.status(400).json({error:'Invalid case.'});
 const v=caseInput.safeParse(req.body);if(!v.success)return res.status(400).json({error:'Invalid case details.'});
 const x=v.data;if(x.status!=='needs_review'&&x.review_note.length<10)return res.status(400).json({error:'Document review evidence when scoring a case.'});
 const r=await pool.query(`UPDATE evaluation_cases SET title=$1,category=$2,expected=$3,observed=$4,status=$5,severity=$6,review_note=$7,reviewed_by=$8,updated_at=NOW() WHERE id=$9 RETURNING id`,[x.title,x.category,x.expected,x.observed,x.status,x.severity,x.review_note,x.status==='needs_review'?null:req.talent.id,req.params.id]);
 if(!r.rowCount)return res.status(404).json({error:'Case not found.'});res.json({ok:true});
 }));
}