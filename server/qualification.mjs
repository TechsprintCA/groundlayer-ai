import {z} from 'zod';

const prompts={
 'AI coding evaluation':{
  title:'Review a coding assistant response',
  scenario:'An AI assistant fixes an intermittent API timeout by changing the HTTP client timeout from 3 seconds to 30 seconds. It says this completely resolves the problem and suggests merging immediately.',
  task:'Explain how you would evaluate this answer for correctness and production safety. List the tests, evidence, edge cases, and risks you would check before approving the change.'
 },
 'LLM & agent evaluation':{
  title:'Evaluate a tool-using agent',
  scenario:'A scheduling agent receives “book a meeting with Sam next Tuesday at 10.” It calls the calendar API immediately without checking timezone, Sam’s identity, or calendar permissions.',
  task:'Describe a reproducible evaluation case: expected behavior, observed failure, risk level, review rubric, and recommendation.'
 },
 'Mathematics & STEM':{
  title:'Check a quantitative AI answer',
  scenario:'An AI says a drug trial with 30 participants and a 10% observed improvement proves the treatment works for everyone. It provides no confidence interval or control-group comparison.',
  task:'Explain the scientific reasoning flaws and design a fair rubric for evaluating the AI response. Include what evidence would be needed.'
 },
 'RAG & content quality':{
  title:'Evaluate a retrieval-grounded answer',
  scenario:'An internal knowledge assistant states a 90-day refund policy and cites a document that only discusses the 30-day standard return window. A user asks what exception applies to enterprise customers.',
  task:'Design an evaluation for groundedness, citation faithfulness, abstention, and retrieval quality. Describe clear pass/fail examples.'
 },
 'Other specialized evaluation':{
  title:'Design a domain expert evaluation',
  scenario:'An AI assistant provides confident domain-specific guidance that appears correct but does not cite evidence or state uncertainty.',
  task:'Choose your specialty and design an evaluation rubric with clear expected behavior, representative tests, a risk scale, and independent review process.'
 }
};
const assessmentSchema=z.object({answer:z.string().trim().min(250).max(5000)});
const fileSchema=z.object({data:z.string().min(10).max(4200000),filename:z.string().trim().min(1).max(180)});
function verifyFile(kind,body){
 const parsed=fileSchema.safeParse(body);if(!parsed.success)return {error:'Invalid upload.'};
 const raw=parsed.data.data;
 if(!/^[A-Za-z0-9+/]+={0,2}$/.test(raw))return {error:'Invalid file encoding.'};
 const bytes=Buffer.from(raw,'base64');
 if(kind==='resume'){
  if(bytes.length>2097152||bytes.length<12||bytes.subarray(0,5).toString()!=='%PDF-')return {error:'Upload a PDF resume under 2 MB.'};
  return {bytes,mime:'application/pdf',filename:parsed.data.filename.replace(/[^a-z0-9._ -]/gi,'_').slice(0,120)};
 }
 const jpg=bytes.length>4&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff;
 const png=bytes.length>8&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
 if(bytes.length>1048576||bytes.length<16||(!jpg&&!png))return {error:'Upload a JPG or PNG picture under 1 MB.'};
 return {bytes,mime:png?'image/png':'image/jpeg',filename:parsed.data.filename.replace(/[^a-z0-9._ -]/gi,'_').slice(0,120)};
}
export async function mountQualificationRoutes(app,{pool,auth,requireAdmin,allowedOrigin,limiter,withErrors}){
 try{
 await pool.query(`CREATE TABLE IF NOT EXISTS talent_private_files (
  user_id BIGINT NOT NULL REFERENCES talent_users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('resume','avatar')),
  filename TEXT NOT NULL, mime TEXT NOT NULL, content BYTEA NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY(user_id,kind)
 )`);
 await pool.query(`CREATE TABLE IF NOT EXISTS talent_assessments (
  user_id BIGINT PRIMARY KEY REFERENCES talent_users(id) ON DELETE CASCADE,
  specialty TEXT NOT NULL, answer TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','passed','failed')),
  reviewer_notes TEXT NOT NULL DEFAULT '',
  reviewer_id BIGINT REFERENCES talent_users(id),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), reviewed_at TIMESTAMPTZ
 )`);
 }catch(e){console.error('Qualification storage initialization failed:',e instanceof Error?e.message:'unknown');app.use('/api/talent/qualification',(_req,res)=>res.status(503).json({error:'Qualification services are temporarily unavailable.'}));return;}
 const safeMeta=async(id)=>{
 const [a,files]=await Promise.all([pool.query('SELECT specialty,status,submitted_at,reviewed_at FROM talent_assessments WHERE user_id=$1',[id]),pool.query('SELECT kind,filename,updated_at FROM talent_private_files WHERE user_id=$1',[id])]);
 return {assessment:a.rows[0]||null,files:files.rows};
 };
 app.get('/api/talent/qualification/me',auth,withErrors(async(req,res)=>{
  const data=await safeMeta(req.talent.id);res.set('Cache-Control','no-store');res.json({prompt:prompts[req.talent.specialty]||prompts['Other specialized evaluation'],...data});
 }));
 app.post('/api/talent/qualification/submit',limiter(3),allowedOrigin,auth,withErrors(async(req,res)=>{
  const parsed=assessmentSchema.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:'Write a substantive evaluation of at least 250 characters.'});
  if(req.talent.country.trim().length<2||req.talent.experience.trim().length<30)
   return res.status(409).json({error:'Complete your country, specialty and professional experience in My Profile before assessment.'});
  const resume=await pool.query("SELECT 1 FROM talent_private_files WHERE user_id=$1 AND kind='resume'",[req.talent.id]);
  if(!resume.rowCount)return res.status(409).json({error:'Upload your PDF resume before submitting the assessment.'});
  const existing=await pool.query('SELECT status FROM talent_assessments WHERE user_id=$1',[req.talent.id]);if(existing.rowCount)return res.status(409).json({error:'An assessment has already been submitted. Contact support if you need another attempt.'});
  await pool.query('INSERT INTO talent_assessments(user_id,specialty,answer) VALUES ($1,$2,$3)',[req.talent.id,req.talent.specialty,parsed.data.answer]);
  res.status(201).json({ok:true,message:'Assessment submitted for human review. Approval is not automatic.'});
 }));
 app.post('/api/talent/qualification/files/:kind',limiter(8),allowedOrigin,auth,withErrors(async(req,res)=>{
  const kind=req.params.kind;if(kind!=='resume'&&kind!=='avatar')return res.status(400).json({error:'Unsupported upload type.'});
  const verified=verifyFile(kind,req.body);if(verified.error)return res.status(400).json({error:verified.error});
  await pool.query(`INSERT INTO talent_private_files(user_id,kind,filename,mime,content)
    VALUES ($1,$2,$3,$4,$5)
    ON CONFLICT (user_id,kind) DO UPDATE SET filename=excluded.filename,mime=excluded.mime,content=excluded.content,updated_at=NOW()`,[req.talent.id,kind,verified.filename,verified.mime,verified.bytes]);
  res.json({ok:true,filename:verified.filename});
 }));
 app.get('/api/talent/qualification/files/:kind',auth,withErrors(async(req,res)=>{
  const kind=req.params.kind;if(kind!=='avatar'&&kind!=='resume')return res.status(404).end();
  const found=await pool.query('SELECT filename,mime,content FROM talent_private_files WHERE user_id=$1 AND kind=$2',[req.talent.id,kind]);
  if(!found.rowCount)return res.status(404).json({error:'No file uploaded.'});
  const x=found.rows[0];res.set({'Content-Type':x.mime,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Disposition':kind==='resume'?'attachment; filename="resume.pdf"':'inline'});res.send(x.content);
 }));
 app.get('/api/talent/qualification/admin/:id',auth,requireAdmin,withErrors(async(req,res)=>{
  if(!/^\d+$/.test(req.params.id))return res.status(400).json({error:'Invalid applicant ID.'});
  const [assessment,files]=await Promise.all([pool.query('SELECT specialty,answer,status,reviewer_notes,submitted_at,reviewed_at FROM talent_assessments WHERE user_id=$1',[req.params.id]),pool.query('SELECT kind,filename,updated_at FROM talent_private_files WHERE user_id=$1',[req.params.id])]);
  res.set('Cache-Control','no-store');res.json({assessment:assessment.rows[0]||null,files:files.rows});
 }));
 app.get('/api/talent/qualification/admin/:id/file/:kind',auth,requireAdmin,withErrors(async(req,res)=>{
  if(!/^\d+$/.test(req.params.id)||!['resume','avatar'].includes(req.params.kind))return res.status(400).json({error:'Invalid request.'});
  const found=await pool.query('SELECT mime,content FROM talent_private_files WHERE user_id=$1 AND kind=$2',[req.params.id,req.params.kind]);
  if(!found.rowCount)return res.status(404).json({error:'File not available.'});
  const file=found.rows[0];res.set({'Content-Type':file.mime,'Cache-Control':'private, no-store','Content-Disposition':req.params.kind==='resume'?'attachment; filename="resume.pdf"':'inline','X-Content-Type-Options':'nosniff'});res.send(file.content);
 }));
 app.patch('/api/talent/qualification/admin/:id',limiter(40),allowedOrigin,auth,requireAdmin,withErrors(async(req,res)=>{
  const v=z.object({status:z.enum(['passed','failed']),reviewer_notes:z.string().trim().min(10).max(2000)}).safeParse(req.body);
  if(!v.success||!/^\d+$/.test(req.params.id))return res.status(400).json({error:'A pass/fail decision and 10+ character review note are required.'});
  const result=await pool.query(`UPDATE talent_assessments SET status=$1,reviewer_notes=$2,reviewer_id=$3,reviewed_at=NOW() WHERE user_id=$4 AND status='submitted' RETURNING user_id`,[v.data.status,v.data.reviewer_notes,req.talent.id,req.params.id]);
  if(!result.rowCount)return res.status(409).json({error:'No pending assessment exists or this assessment was already reviewed.'});
  res.json({ok:true});
 }));
}
