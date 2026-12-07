import {useEffect,useMemo,useState} from 'react';
import type {FormEvent} from 'react';
import {ArrowRight,BriefcaseBusiness,Check,CheckCircle2,ChevronRight,ClipboardList,FileUser,LayoutDashboard,Search,ShieldCheck,Sparkles,UserRound,Users,Clock3,ExternalLink,Filter,LogOut,Mail} from 'lucide-react';
import './workspace.css';
import {QualificationPanel,QualificationReview} from './QualificationPanel';
import {ClientRequestQueue} from './ClientRequestQueue';
import {EvaluationConsole} from './EvaluationConsole';
import {ExpertTasks,AdminTasks} from './TaskWorkspace';
export type ExpertProfile={name:string;country:string;specialty:string;experience:string;portfolio:string};
export type ExpertUser=ExpertProfile&{id:string;email:string;role:'admin'|'applicant';status:string};
export type ExpertApplicant=ExpertUser&{created_at:string;reviewed_at:string|null;reviewer_notes:string};
type Tab='overview'|'profile'|'qualification'|'applications'|'tasks';
const statusLabel=(status:string)=>status==='under_review'?'Under review':status==='approved'?'Approved':status==='declined'?'Not selected':'Pending review';
const statusDescription=(status:string)=>status==='approved'?'Your expert profile has been approved for consideration when relevant work is available.':status==='declined'?'Your application was not selected at this time.':status==='under_review'?'Our team is reviewing your qualifications.':'Your application has been received and is awaiting review.';
const specialties=['AI coding evaluation','LLM & agent evaluation','Mathematics & STEM','RAG & content quality','Other specialized evaluation'];
function NavItem({active,icon:Icon,label,onClick}:{active:boolean;icon:typeof LayoutDashboard;label:string;onClick:()=>void}){return <button type="button" className={'glw-nav-item '+(active?'active':'')} onClick={onClick}><Icon size={18}/>{label}{active&&<ChevronRight size={15}/>}</button>}
export function ExpertWorkspace({user,profile,onChange,onSave,busy,onAdmin,onLogout}:{user:ExpertUser;profile:ExpertProfile;onChange:(p:ExpertProfile)=>void;onSave:(e:FormEvent)=>void;busy:boolean;onAdmin:()=>void;onLogout:()=>void}){
 const [tab,setTab]=useState<Tab>('overview');
 const [avatarAvailable,setAvatarAvailable]=useState(false);
 const [avatarRevision,setAvatarRevision]=useState(0);
 useEffect(()=>{
  let active=true;
  const refresh=()=>fetch('/api/talent/qualification/me',{credentials:'same-origin',cache:'no-store'}).then(r=>r.ok?r.json():null).then(d=>{if(active&&d)setAvatarAvailable((d.files||[]).some((f:{kind:string})=>f.kind==='avatar'))}).catch(()=>{});
  const changed=()=>{setAvatarRevision(v=>v+1);void refresh()};
  void refresh();window.addEventListener('groundlayer-avatar-updated',changed);
  return()=>{active=false;window.removeEventListener('groundlayer-avatar-updated',changed)};
 },[]);

 const completed=[Boolean(user.name.trim()),Boolean(user.country.trim()),Boolean(user.specialty.trim()),user.experience.trim().length>=30,Boolean(user.portfolio.trim())];
 const pct=Math.round(completed.slice(0,4).filter(Boolean).length/4*100);
 const select=(next:Tab)=>{setTab(next);window.scrollTo({top:0,behavior:'smooth'})};
 const profileFields=<form className="glw-profile-form" onSubmit={onSave}>
  <div className="glw-form-cols"><label>Full name<input required minLength={2} maxLength={100} value={profile.name} onChange={e=>onChange({...profile,name:e.target.value})}/></label><label>Country<input required minLength={2} maxLength={80} value={profile.country} onChange={e=>onChange({...profile,country:e.target.value})}/></label></div>
  <label>Specialization<select value={profile.specialty} onChange={e=>onChange({...profile,specialty:e.target.value})}>{specialties.map(s=><option key={s}>{s}</option>)}</select></label>
  <label>Relevant experience<textarea rows={5} required minLength={30} maxLength={2000} value={profile.experience} onChange={e=>onChange({...profile,experience:e.target.value})}/></label>
  <label>Portfolio / LinkedIn (optional)<input type="url" maxLength={300} placeholder="https://..." value={profile.portfolio} onChange={e=>onChange({...profile,portfolio:e.target.value})}/></label>
  <button className="glw-primary" disabled={busy} type="submit">{busy?'Saving…':'Save profile'} <ArrowRight size={16}/></button>
 </form>;
 return <div className="glw-layout"><aside className="glw-sidebar"><div className="glw-sidebar-caption">EXPERT WORKSPACE</div>
  <NavItem icon={LayoutDashboard} label="Overview" active={tab==='overview'} onClick={()=>select('overview')}/>
  <NavItem icon={UserRound} label="My profile" active={tab==='profile'} onClick={()=>select('profile')}/>
  <NavItem icon={ShieldCheck} label="Qualification" active={tab==='qualification'} onClick={()=>select('qualification')}/>
  <NavItem icon={BriefcaseBusiness} label="My tasks" active={tab==='tasks'} onClick={()=>select('tasks')}/>
  <NavItem icon={ClipboardList} label="Application status" active={tab==='applications'} onClick={()=>select('applications')}/>

  <div className="glw-sidebar-foot"><div className="glw-avatar">{avatarAvailable?<img src={"/api/talent/qualification/files/avatar?v="+avatarRevision} alt="Profile avatar" onError={()=>setAvatarAvailable(false)}/>:user.name.slice(0,1).toUpperCase()}</div><div><strong>{user.name}</strong><small>{user.email}</small></div></div>
  {user.role==='admin'&&<button className="glw-side-action" onClick={onAdmin}><Users size={17}/> Admin reviews</button>}
  <button className="glw-side-action" onClick={onLogout}><LogOut size={17}/> Sign out</button>
 </aside><section className="glw-content">
 {tab==='overview'&&<><div className="glw-topline"><span>MY WORKSPACE</span><span><ShieldCheck size={14}/> Verified expert account</span></div>
 <div className="glw-hero"><div><span className="glw-eyebrow">WELCOME TO GROUNDLAYER</span><h1>Welcome back, {user.name.split(' ')[0]}.</h1><p>Just three steps: finish your profile, complete one assessment, and follow your review status.</p><button onClick={()=>select('profile')} className="glw-hero-link">Complete your profile <ArrowRight size={17}/></button></div><div className="glw-hero-symbol"><Sparkles size={50}/></div></div>
 <div className="glw-metrics"><div><span><FileUser size={17}/> Profile</span><strong>{pct}%</strong><small>Information completed</small></div><div><span><ClipboardList size={17}/> Application</span><strong className="glw-text-status">{statusLabel(user.status)}</strong><small>Current review stage</small></div><div><span><BriefcaseBusiness size={17}/> Active opportunities</span><strong>By invitation</strong><small><button className="glw-text-button" onClick={()=>select('tasks')}>See assigned tasks</button></small></div></div>
 <div className="gl-lite-note"><Mail size={16}/> Need help? Email <a href="mailto:info@cristmascription.com?subject=GroundLayer%20expert%20support">info@cristmascription.com</a>. No chat account or support ticket required.</div>
 <div className="glw-two"><article className="glw-panel"><div className="glw-panel-title"><div><span>GET STARTED</span><h2>Your next steps</h2></div><span className="glw-step-count">{completed.slice(0,4).filter(Boolean).length}/4 required</span></div><div className="glw-progress"><div style={{width:pct+'%'}}/></div>
 {['Add your name','Confirm your country','Select your specialization','Describe relevant experience'].map((item,i)=><div className="glw-check-item" key={item}><span className={completed[i]?'done':''}>{completed[i]?<Check size={14}/>:String(i+1)}</span><span>{item}</span>{completed[i]&&<small>Done</small>}</div>)}<button className="glw-text-button" onClick={()=>select('profile')}>Edit your profile <ArrowRight size={15}/></button></article>
 <article className="glw-panel"><div className="glw-panel-title"><div><span>APPLICATION TRACKER</span><h2>Where you stand</h2></div><ClipboardList size={20}/></div><div className="glw-status-bubble">{statusLabel(user.status)}</div><p>{statusDescription(user.status)}</p><div className="glw-timeline"><div className="complete"><CheckCircle2 size={19}/><span>Application submitted</span></div><div className={user.status!=='pending'?'complete':''}><Clock3 size={19}/><span>Expert qualification review</span></div><div className={user.status==='approved'?'complete':''}><ShieldCheck size={19}/><span>Approved for future consideration</span></div></div><button className="glw-text-button" onClick={()=>select('qualification')}>Upload documents & take assessment <ArrowRight size={15}/></button><button className="glw-text-button" onClick={()=>select('applications')}>View application details <ArrowRight size={15}/></button></article></div>
 </>}
 {tab==='profile'&&<><div className="glw-topline"><span>MY PROFILE</span></div><div className="glw-page-title"><h1>Your professional profile</h1><p>Keep your expertise current so our team can assess suitable evaluation opportunities.</p></div><div className="glw-panel glw-form-panel">{profileFields}</div></>}
 {tab==='qualification'&&<><div className="glw-topline"><span>QUALIFICATION</span></div><QualificationPanel profileReady={profile.country.trim().length>=2&&profile.experience.trim().length>=30}/></>}
 {tab==='tasks'&&<><div className="glw-topline"><span>MY ASSIGNMENTS</span></div><ExpertTasks/></>}
 {tab==='applications'&&<><div className="glw-topline"><span>APPLICATIONS</span></div><div className="glw-page-title"><h1>Application tracker</h1><p>Clear status updates without repeated applications or unnecessary assessments.</p></div><div className="glw-panel"><span className="glw-eyebrow">GROUNDLAYER TALENT NETWORK</span><h2>{user.specialty}</h2><div className="glw-status-bubble">{statusLabel(user.status)}</div><p>{statusDescription(user.status)}</p><div className="glw-timeline"><div className="complete"><CheckCircle2 size={19}/> Profile received</div><div className={user.status!=='pending'?'complete':''}><Clock3 size={19}/> Qualification review</div><div className={user.status==='approved'?'complete':''}><ShieldCheck size={19}/> Approved for future consideration</div></div><p className="glw-foot">This is a talent-network application, not a paid project application. Status updates do not guarantee assignments.</p></div></>}

 </section></div>;
}
export function AdminWorkspace({applications,onReview,onBack,onLogout,busy}:{applications:ExpertApplicant[];onReview:(id:string,status:string,notes:string)=>Promise<void>;onBack:()=>void;onLogout:()=>void;busy:boolean}){
 const [search,setSearch]=useState('');const [filter,setFilter]=useState('all');const [selected,setSelected]=useState<ExpertApplicant|null>(null);
 const [queue,setQueue]=useState<'experts'|'clients'|'evaluations'|'tasks'>('experts');
 const [draftStatus,setDraftStatus]=useState('pending');const [draftNotes,setDraftNotes]=useState('');
 const count=(name:string)=>applications.filter(a=>a.status===name).length;
 const results=useMemo(()=>applications.filter(a=>(filter==='all'||a.status===filter)&&[a.name,a.email,a.specialty,a.country].some(v=>v.toLowerCase().includes(search.toLowerCase()))),[applications,filter,search]);
 const select=(a:ExpertApplicant)=>{setSelected(a);setDraftStatus(a.status);setDraftNotes(a.reviewer_notes||'')};
 const save=async()=>{if(!selected)return;await onReview(selected.id,draftStatus,draftNotes);setSelected(null)};
 return <div className="glw-admin"><div className="glw-admin-top"><div><span className="glw-eyebrow">GROUNDLAYER / OPERATIONS</span><h1>Expert applications</h1><p>A compact workspace to review experts, handle client requests, assign tasks and verify results. Review evidence before approval.</p></div><div className="glw-admin-actions"><button className="glw-outline" onClick={onBack}><ArrowRight size={16}/> Expert view</button><button className="glw-outline" onClick={onLogout}><LogOut size={16}/> Sign out</button></div></div>
 <div className="glq-admin-switch"><button className={queue==='experts'?'active':''} onClick={()=>setQueue('experts')}>Experts</button><button className={queue==='clients'?'active':''} onClick={()=>setQueue('clients')}>Client requests</button><button className={queue==='evaluations'?'active':''} onClick={()=>setQueue('evaluations')}>QA cases</button><button className={queue==='tasks'?'active':''} onClick={()=>setQueue('tasks')}>Assignments</button></div>
 {queue==='clients'?<ClientRequestQueue/>:queue==='evaluations'?<EvaluationConsole/>:queue==='tasks'?<AdminTasks/>:<>
 <div className="glw-metrics glw-admin-metrics"><div><span><Users size={17}/> All applicants</span><strong>{applications.length}</strong><small>Most recent 200</small></div><div><span><Clock3 size={17}/> Awaiting review</span><strong>{count('pending')}</strong><small>New applications</small></div><div><span><CheckCircle2 size={17}/> Approved</span><strong>{count('approved')}</strong><small>Qualified for consideration</small></div></div>
 <div className="glw-panel"><div className="glw-list-head"><div><h2>Application directory</h2><p>Search and filter the saved application records.</p></div><span><Filter size={16}/> {results.length} results</span></div><div className="glw-controls"><div className="glw-search"><Search size={17}/><input aria-label="Search candidates" placeholder="Search name, email or specialization" value={search} onChange={e=>setSearch(e.target.value)}/></div><select aria-label="Filter application status" value={filter} onChange={e=>setFilter(e.target.value)}>{[['all','All statuses'],['pending','Pending review'],['under_review','Under review'],['approved','Approved'],['declined','Not selected']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></div>
 <div className="glw-table-wrap"><table className="glw-table"><thead><tr><th>Expert</th><th>Specialization</th><th>Status</th><th>Received</th><th></th></tr></thead><tbody>{results.map(a=><tr key={a.id}><td><strong>{a.name}</strong><small>{a.email}</small></td><td>{a.specialty}<small>{a.country}</small></td><td><span className="glw-table-status">{statusLabel(a.status)}</span></td><td>{new Date(a.created_at).toLocaleDateString()}</td><td><button onClick={()=>select(a)} className="glw-review-btn">Review <ArrowRight size={14}/></button></td></tr>)}</tbody></table>{results.length===0&&<div className="glw-empty-row">No applications match this search.</div>}</div></div>
 {selected&&<div className="glw-modal-backdrop" onClick={()=>setSelected(null)}><div className="glw-review-modal" role="dialog" aria-modal="true" aria-label="Review expert application" onClick={e=>e.stopPropagation()}><div className="glw-panel-title"><div><span>APPLICATION REVIEW</span><h2>{selected.name}</h2></div><button className="glw-outline" onClick={()=>setSelected(null)}>Close</button></div><div className="glw-review-detail"><span>{selected.email} · {selected.country}</span><strong>{selected.specialty}</strong><p>{selected.experience}</p>{selected.portfolio&&<a target="_blank" rel="noopener noreferrer" href={selected.portfolio}>View portfolio <ExternalLink size={14}/></a>}</div><QualificationReview id={selected.id} afterReview={()=>{}}/><label>Review status<select value={draftStatus} onChange={e=>setDraftStatus(e.target.value)}>{[['pending','Pending'],['under_review','Under review'],['approved','Approved'],['declined','Not selected']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label><label>Internal notes<textarea rows={4} maxLength={2000} value={draftNotes} onChange={e=>setDraftNotes(e.target.value)} placeholder="Notes visible only to administrators"/></label><button disabled={busy} onClick={()=>void save()} className="glw-primary">{busy?'Saving…':'Save review'} <ArrowRight size={16}/></button></div></div>}
 </>}
 </div>;
}
