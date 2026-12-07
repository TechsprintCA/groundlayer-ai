import {useEffect,useState} from 'react';
import {ArrowRight,CheckCircle2,ClipboardCheck,Copy,RefreshCw,ShieldCheck} from 'lucide-react';
import './task-workspace.css';

type WorkTask={id:string;project_id:string;project_name?:string;title:string;instructions:string;acceptance:string;due_at:string|null;assignee_id:string|null;assignee_name?:string|null;state:string;answer:string;feedback:string};
type Project={id:string;name:string;workflow:string;task_count:number;completed:number;awaiting_review:number};
type Expert={id:string;name:string;specialty:string};
type ClientProject={id:string;name:string;workflow:string;objective:string};
const api=async(url:string,method='GET',payload?:unknown)=>{
 const r=await fetch(url,{method,credentials:'same-origin',cache:'no-store',headers:payload?{'Content-Type':'application/json'}:undefined,body:payload?JSON.stringify(payload):undefined});
 const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'Request failed');return d;
};
const label=(s:string)=>({draft:'Draft',assigned:'Assigned',submitted:'Awaiting QA',revision_requested:'Revision needed',approved:'Approved'} as Record<string,string>)[s]||s;

export function ExpertTasks(){
 const [tasks,setTasks]=useState<WorkTask[]>([]),[selected,setSelected]=useState<string|null>(null);
 const [answer,setAnswer]=useState(''),[loading,setLoading]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const refresh=async()=>{try{const d=await api('/api/tasks/expert');setTasks(d.tasks);setError('')}catch(e){setError(e instanceof Error?e.message:'Failed to load tasks')}};
 useEffect(()=>{void refresh()},[]);
 const submit=async(t:WorkTask)=>{setLoading(true);setError('');setMessage('');try{await api('/api/tasks/expert/'+t.id+'/submit','POST',{answer});setMessage('Task submitted for independent review.');setAnswer('');setSelected(null);await refresh()}catch(e){setError(e instanceof Error?e.message:'Could not submit work')}finally{setLoading(false)}};
 return <div className="glw-panel glt-panel"><div className="glw-panel-title"><div><span>MY ASSIGNMENTS</span><h2>Assigned AI evaluation tasks</h2></div><button className="glw-outline" onClick={()=>void refresh()}><RefreshCw size={15}/> Refresh</button></div>
 <p>Only tasks assigned to your approved expert account appear here. Work must follow each project's instructions and acceptance criteria.</p>
 {!tasks.length&&<div className="glt-empty"><ClipboardCheck size={28}/><h3>No tasks assigned yet</h3><p>GroundLayer will invite approved specialists when a confirmed client project requires their expertise.</p></div>}
 {tasks.map(t=><article className="glt-item" key={t.id}><div className="glt-item-top"><div><span className="glw-eyebrow">{t.project_name} · TASK #{t.id}</span><h3>{t.title}</h3></div><span className="glt-status">{label(t.state)}</span></div><p><b>Instructions:</b> {t.instructions}</p><p><b>Acceptance criteria:</b> {t.acceptance}</p>{t.due_at&&<small>Target deadline: {new Date(t.due_at).toLocaleString()}</small>}
 {t.feedback&&<div className="glt-feedback"><b>Reviewer feedback:</b> {t.feedback}</div>}
 {t.state==='submitted'&&<div className="glt-info">Submitted for review. Your work is locked until a reviewer requests changes.</div>}
 {t.state==='approved'&&<div className="glt-info"><CheckCircle2 size={15}/> Accepted by GroundLayer QA.</div>}
 {['assigned','revision_requested'].includes(t.state)&&<>{selected===t.id?<div className="glt-editor"><label>Evidence and findings<textarea minLength={60} maxLength={12000} rows={7} value={answer} onChange={e=>setAnswer(e.target.value)} placeholder="Describe the test steps, observed result, evidence, and recommendation. Do not include passwords or client PII."/></label><button className="glw-primary" disabled={loading||answer.trim().length<60} onClick={()=>void submit(t)}>Submit for QA <ArrowRight size={16}/></button><button className="glw-outline" onClick={()=>setSelected(null)}>Cancel</button></div>:<button className="glw-primary" onClick={()=>{setSelected(t.id);setAnswer(t.answer||'')}}>{t.state==='revision_requested'?'Revise submission':'Start task'} <ArrowRight size={15}/></button>}</>}
 </article>)}
 {error&&<div role="alert" className="glq-error">{error}</div>}{message&&<div role="status" className="glq-success">{message}</div>}</div>;
}

export function AdminTasks(){
 const [projects,setProjects]=useState<Project[]>([]),[experts,setExperts]=useState<Expert[]>([]),[projectId,setProjectId]=useState(''),[tasks,setTasks]=useState<WorkTask[]>([]);
 const [draft,setDraft]=useState({title:'',instructions:'',acceptance:'',due_at:''});
 const [selectedExpert,setSelectedExpert]=useState<Record<string,string>>({}),[feedback,setFeedback]=useState<Record<string,string>>({});
 const [email,setEmail]=useState(''),[clientLink,setClientLink]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const load=async()=>{try{const [p,e]=await Promise.all([api('/api/tasks/admin/projects'),api('/api/tasks/admin/experts')]);setProjects(p.projects);setExperts(e.experts);setError('')}catch(err){setError(err instanceof Error?err.message:'Could not load task manager')}};
 const open=async(id:string)=>{setProjectId(id);setClientLink('');if(!id){setTasks([]);return;}try{const d=await api('/api/tasks/admin/projects/'+id);setTasks(d.tasks);setError('')}catch(err){setError(err instanceof Error?err.message:'Could not open project')}};
 useEffect(()=>{void load()},[]);
 const action=async(url:string,payload:unknown,after?:()=>void)=>{setBusy(true);setError('');setMessage('');try{await api(url,'POST',payload);setMessage('Saved successfully.');after?.();if(projectId)await open(projectId);await load()}catch(err){setError(err instanceof Error?err.message:'Update failed')}finally{setBusy(false)}};
 const link=async()=>{setBusy(true);setError('');try{const d=await api('/api/tasks/admin/projects/'+projectId+'/client-link','POST',{email});setClientLink(d.url);setMessage('Read-only access link created. Share only with the authorized client. It expires in 7 days; issuing a new one revokes the old link.')}catch(err){setError(err instanceof Error?err.message:'Could not create link')}finally{setBusy(false)}};
 return <div className="glw-panel glt-panel"><div className="glw-panel-title"><div><span>LEAN OPERATIONS</span><h2>Assignments and review</h2></div><button className="glw-outline" onClick={()=>void load()}><RefreshCw size={15}/> Refresh</button></div>
 <p>Create small, clearly scoped assignments only after the client authorizes the project. Approved experts can submit; admins accept or request revisions.</p>
 <label>Evaluation project<select value={projectId} onChange={e=>void open(e.target.value)}><option value="">Select a project</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name} · {p.task_count} tasks · {p.awaiting_review} pending QA</option>)}</select></label>
 {!projectId?<div className="glt-empty"><ClipboardCheck size={27}/><p>First create a project in the QA cases tab, then return here to assign expert tasks.</p></div>:<>
 <div className="glt-editor"><h3>New task</h3><label>Task name<input maxLength={160} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})} placeholder="Evaluate chatbot citation grounding"/></label><label>Instructions<textarea rows={3} maxLength={3000} value={draft.instructions} onChange={e=>setDraft({...draft,instructions:e.target.value})} placeholder="Describe what to test and what evidence to capture."/></label><label>Acceptance criteria<textarea rows={3} maxLength={2000} value={draft.acceptance} onChange={e=>setDraft({...draft,acceptance:e.target.value})} placeholder="Specify the required cases, evidence and grading rubric."/></label><label>Target date (optional)<input type="datetime-local" value={draft.due_at} onChange={e=>setDraft({...draft,due_at:e.target.value})}/></label><button className="glw-primary" disabled={busy||draft.title.trim().length<4||draft.instructions.trim().length<20||draft.acceptance.trim().length<20} onClick={()=>void action('/api/tasks/admin/tasks',{project_id:Number(projectId),title:draft.title,instructions:draft.instructions,acceptance:draft.acceptance,due_at:draft.due_at?new Date(draft.due_at).toISOString():null},()=>setDraft({title:'',instructions:'',acceptance:'',due_at:''}))}>Create draft task</button></div>
 <div className="glt-stats"><span>{tasks.length} tasks</span><span>{tasks.filter(t=>t.state==='submitted').length} awaiting review</span><span>{tasks.filter(t=>t.state==='approved').length} accepted</span></div>
 {tasks.map(t=><article key={t.id} className="glt-item"><div className="glt-item-top"><h3>#{t.id} — {t.title}</h3><span className="glt-status">{label(t.state)}</span></div><p>{t.instructions}</p><p><b>Acceptance:</b> {t.acceptance}</p>{t.assignee_name&&<p><b>Expert:</b> {t.assignee_name}</p>}
 {t.state==='draft'&&<div className="glt-controls"><select aria-label={'Assign expert for '+t.title} value={selectedExpert[t.id]||''} onChange={e=>setSelectedExpert({...selectedExpert,[t.id]:e.target.value})}><option value="">Choose approved expert</option>{experts.map(e=><option key={e.id} value={e.id}>{e.name} · {e.specialty}</option>)}</select><button className="glw-primary" disabled={!selectedExpert[t.id]||busy} onClick={()=>void action('/api/tasks/admin/tasks/'+t.id+'/assign',{expert_id:Number(selectedExpert[t.id])})}>Assign task</button></div>}
 {t.state==='submitted'&&<div className="glt-editor"><b>Expert submission</b><div className="glt-submission">{t.answer}</div><label>QA feedback (15+ characters)<textarea rows={3} maxLength={2000} value={feedback[t.id]||''} onChange={e=>setFeedback({...feedback,[t.id]:e.target.value})}/></label><div className="glt-controls"><button className="glw-primary" disabled={busy||(feedback[t.id]||'').trim().length<15} onClick={()=>void action('/api/tasks/admin/tasks/'+t.id+'/review',{decision:'approved',feedback:feedback[t.id]})}>Accept work</button><button className="glw-outline" disabled={busy||(feedback[t.id]||'').trim().length<15} onClick={()=>void action('/api/tasks/admin/tasks/'+t.id+'/review',{decision:'revision_requested',feedback:feedback[t.id]})}>Request revision</button></div></div>}
 {t.feedback&&t.state!=='submitted'&&<p><b>QA feedback:</b> {t.feedback}</p>}</article>)}
 <div className="glt-editor"><h3>Client progress view</h3><p>Generate a private read-only link for one authorized client. The link displays task progress, not private expert submissions or staff details.</p><label>Client's email<input type="email" maxLength={180} value={email} onChange={e=>setEmail(e.target.value)} placeholder="authorized@client.com"/></label><button className="glw-primary" disabled={busy||!email.includes('@')} onClick={()=>void link()}>Create 7-day client link</button>{clientLink&&<div className="glt-share"><code>{clientLink}</code><button className="glw-outline" onClick={()=>navigator.clipboard?.writeText(clientLink)}><Copy size={15}/> Copy</button></div>}</div>
 </>}
 {error&&<div className="glq-error" role="alert">{error}</div>}{message&&<div className="glq-success" role="status">{message}</div>}
 </div>;
}

export function ClientProjectView(){
 const [project,setProject]=useState<ClientProject|null>(null),[tasks,setTasks]=useState<{title:string;state:string}[]>([]);
 const [summary,setSummary]=useState({total:0,approved:0,pending_review:0}),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 useEffect(()=>{const token=new URLSearchParams(location.search).get('token');
  if(!token){setError('Missing project access token.');setLoading(false);return;}
  void api('/api/client-view/project','POST',{token}).then(d=>{setProject(d.project);setTasks(d.tasks);setSummary(d.summary)}).catch(e=>setError(e.message)).finally(()=>setLoading(false));
 },[]);
 return <div className="portal-page"><header className="portal-header"><a href="/" className="portal-brand"><ShieldCheck size={22}/> ground<span>layer</span><b>.</b></a><a href="/" className="portal-back">Back to website</a></header><main className="portal-main"><div className="portal-card portal-wide glt-client"><span className="portal-kicker">CONFIDENTIAL CLIENT PROJECT VIEW</span>{loading?<h1>Loading project…</h1>:error?<><h1>Link unavailable</h1><p role="alert">{error}</p></>:project&&<><h1>{project.name}</h1><p>{project.objective}</p><div className="glt-stats"><span>{summary.total} assigned tasks</span><span>{summary.approved} accepted</span><span>{summary.pending_review} awaiting QA</span></div><h2>Task progress</h2>{tasks.map((t,i)=><div className="glt-client-row" key={i}><span>{t.title}</span><span className="glt-status">{t.state==='completed'?'Completed':'In progress'}</span></div>)}{!tasks.length&&<p>No approved project work has been assigned yet.</p>}<p className="glt-foot">This view only reports status. Final deliverables are shared by GroundLayer after quality review. For questions, contact <a href="mailto:info@cristmascription.com">info@cristmascription.com</a>.</p></>}</div></main></div>;
}
