import {useEffect,useState} from 'react';
import type {FormEvent} from 'react';
import {ArrowLeft,ArrowRight,CheckCircle2,LogOut,LockKeyhole,ShieldCheck} from 'lucide-react';
import './portal.css';
import {ExpertWorkspace,AdminWorkspace} from './ExpertWorkspace';
type Profile={name:string;country:string;specialty:string;experience:string;portfolio:string};
type Person=Profile&{id:string;email:string;role:'admin'|'applicant';status:string;reviewer_notes:string};
type Applicant=Person&{created_at:string;reviewed_at:string|null};
type Mode='register'|'login'|'dashboard'|'admin'|'forgot'|'reset'|'verify';
const specs=['AI coding evaluation','LLM & agent evaluation','Mathematics & STEM','RAG & content quality','Other specialized evaluation'];
const defaultProfile:Profile={name:'',country:'',specialty:specs[0],experience:'',portfolio:''};
const currentRoute=():Mode=>location.pathname==='/account/register'?'register':location.pathname==='/account/forgot'?'forgot':location.pathname==='/account/reset'?'reset':location.pathname==='/account/verify'?'verify':location.pathname==='/admin'?'admin':location.pathname==='/account/login'?'login':'dashboard';
const url=(mode:Mode)=>mode==='admin'?'/admin':'/account/'+(mode==='dashboard'?'dashboard':mode);
async function request(path:string,method='GET',body?:unknown){
 const response=await fetch('/api/talent/'+path,{method,headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined,credentials:'same-origin',cache:'no-store'});
 const data=await response.json().catch(()=>({error:'Service is temporarily unavailable.'}));
 if(!response.ok)throw new Error(data.error||'Request failed.');return data;
}
const Fields=({value,onChange}:{value:Profile;onChange:(p:Profile)=>void})=><>
 <div className="portal-pair"><label>Full name<input required minLength={2} maxLength={100} value={value.name} onChange={e=>onChange({...value,name:e.target.value})}/></label><label>Country<input required minLength={2} maxLength={80} value={value.country} onChange={e=>onChange({...value,country:e.target.value})}/></label></div>
 <label>Specialized evaluation focus<select required value={value.specialty} onChange={e=>onChange({...value,specialty:e.target.value})}>{specs.map(s=><option key={s}>{s}</option>)}</select></label>
 <label>Relevant professional experience<textarea required minLength={30} maxLength={2000} rows={4} value={value.experience} onChange={e=>onChange({...value,experience:e.target.value})} placeholder="Describe your technical background and evaluation experience (30+ characters)."/></label>
 <label>Portfolio or LinkedIn URL (optional)<input type="url" maxLength={300} value={value.portfolio} onChange={e=>onChange({...value,portfolio:e.target.value})} placeholder="https://..."/></label>
</>;
export function TalentPortal(){
 const [mode,setMode]=useState<Mode>(currentRoute);
 const [profile,setProfile]=useState<Profile>(defaultProfile);
 const [email,setEmail]=useState('');const [password,setPassword]=useState('');const [consent,setConsent]=useState(false);
 const [me,setMe]=useState<Person|null>(null);const [applications,setApplications]=useState<Applicant[]>([]);
 const [status,setStatus]=useState('');const [error,setError]=useState('');const [busy,setBusy]=useState(false);

 const navigate=(next:Mode)=>{history.pushState(null,'',url(next));setMode(next);setError('');setStatus('');window.scrollTo(0,0);};
 useEffect(()=>{const listener=()=>{setMode(currentRoute());setError('');setStatus('')};window.addEventListener('popstate',listener);return()=>window.removeEventListener('popstate',listener)},[]);
 useEffect(()=>{if(mode==='dashboard'||mode==='admin'){request('me').then(d=>{setMe(d.user);setProfile({name:d.user.name,country:d.user.country,specialty:d.user.specialty,experience:d.user.experience,portfolio:d.user.portfolio});if(mode==='admin'&&d.user.role==='admin')request('admin/applications').then(a=>setApplications(a.applications)).catch(e=>setError(e.message))}).catch(()=>{setMe(null);navigate('login')})}},[mode]);
 useEffect(()=>{if(mode==='verify'){const t=new URLSearchParams(location.search).get('token');if(!t){setError('Verification token is missing.');return;}request('verify','POST',{token:t}).then(()=>setStatus('Email verified. You can now sign in.')).catch(e=>setError(e.message));}},[mode]);
 const run=async(fn:()=>Promise<unknown>,done:(v:any)=>void)=>{setBusy(true);setError('');setStatus('');try{done(await fn())}catch(e){setError(e instanceof Error?e.message:'Unable to complete request.')}finally{setBusy(false)}};
 const login=(e:FormEvent)=>{e.preventDefault();void run(()=>request('login','POST',{email,password}),()=>{setPassword('');navigate('dashboard')})};
 const register=(e:FormEvent)=>{e.preventDefault();void run(()=>request('register','POST',{...profile,email,password,consent,website:''}),d=>{setPassword('');setStatus(d.message||'Check your email for a verification link.');})};
 const save=(e:FormEvent)=>{e.preventDefault();void run(()=>request('me','PATCH',profile),()=>setStatus('Your profile has been saved.'))};
 const forgot=(e:FormEvent)=>{e.preventDefault();void run(()=>request('reset-request','POST',{email}),d=>setStatus(d.message||'If an account exists, you will receive a reset link.'))};
 const reset=(e:FormEvent)=>{e.preventDefault();const t=new URLSearchParams(location.search).get('token');void run(()=>request('reset','POST',{token:t,password}),()=>{setPassword('');setStatus('Password updated. You can now sign in.')})};
 const logout=()=>{void run(()=>request('logout','POST',{}),()=>{setMe(null);navigate('login')})};
 const review=async(id:string,nextStatus:string,notes:string)=>{setBusy(true);setError('');setStatus('');try{await request('admin/applications/'+id,'PATCH',{status:nextStatus,reviewer_notes:notes});const a=await request('admin/applications');setApplications(a.applications);setStatus('Review saved.');}catch(e){setError(e instanceof Error?e.message:'Unable to save review.');throw e;}finally{setBusy(false)}};
 return <div className="portal-page"><header className="portal-header"><a className="portal-brand" href="/"><ShieldCheck size={24}/> ground<span>layer</span><b>.</b></a><a href="/" className="portal-back"><ArrowLeft size={16}/> Back to GroundLayer</a></header>
  <main className="portal-main">
   {mode==='register'&&<div className="portal-card"><div className="portal-kicker">EXPERT TALENT NETWORK</div><h1>Join GroundLayer.</h1><p>Create your profile for consideration for future specialized AI evaluation work. There are no guaranteed assignments or earnings.</p><form onSubmit={register} className="portal-form"><Fields value={profile} onChange={setProfile}/><label>Email<input type="email" required maxLength={180} autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password (12+ characters)<input type="password" required minLength={12} maxLength={128} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><label className="portal-check"><input type="checkbox" required checked={consent} onChange={e=>setConsent(e.target.checked)}/><span>I agree to be contacted about evaluation opportunities and understand that my profile will be reviewed and stored for this purpose.</span></label><button disabled={busy} className="portal-btn">{busy?'Creating account…':'Create expert account'} <ArrowRight size={17}/></button></form><button className="portal-link" onClick={()=>navigate('login')}>Already registered? Sign in</button></div>}
   {mode==='login'&&<div className="portal-card portal-small"><div className="portal-kicker">SECURE SIGN IN</div><h1>Welcome back.</h1><p>Sign in to manage your expert profile and application status.</p><form className="portal-form" onSubmit={login}><label>Email<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input required type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><button disabled={busy} className="portal-btn">Sign in <ArrowRight size={17}/></button></form><div className="portal-actions"><button className="portal-link" onClick={()=>navigate('forgot')}>Forgot password?</button><button className="portal-link" onClick={()=>navigate('register')}>Create an account</button></div></div>}
   {(mode==='forgot'||mode==='reset')&&<div className="portal-card portal-small"><div className="portal-kicker">ACCOUNT RECOVERY</div><h1>{mode==='forgot'?'Reset password':'Choose a new password'}</h1><p>{mode==='forgot'?'If the account exists, we will email you a reset link.':'Enter a new password of at least 12 characters.'}</p><form className="portal-form" onSubmit={mode==='forgot'?forgot:reset}>{mode==='forgot'?<label>Email<input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label>:<label>New password<input required minLength={12} maxLength={128} type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>}<button className="portal-btn" disabled={busy}>Continue <ArrowRight size={17}/></button></form><button className="portal-link" onClick={()=>navigate('login')}>Back to sign in</button></div>}
   {mode==='verify'&&<div className="portal-card portal-small"><CheckCircle2 className="portal-green" size={36}/><h1>Verify your email.</h1><p>We're checking your verification link.</p><button className="portal-link" onClick={()=>navigate('login')}>Go to sign in</button></div>}
   {mode==='dashboard'&&me&&<ExpertWorkspace user={me} profile={profile} onChange={setProfile} onSave={save} busy={busy} onAdmin={()=>navigate('admin')} onLogout={logout}/>}
   {mode==='admin'&&me?.role==='admin'&&<AdminWorkspace applications={applications} onReview={review} busy={busy} onBack={()=>navigate('dashboard')} onLogout={logout}/>}
   {(mode==='dashboard'||mode==='admin')&&!me&&<div className="portal-card portal-small"><h1>Loading your workspace…</h1><p>Checking your secure session.</p></div>}
   {mode==='admin'&&me&&me.role!=='admin'&&<div className="portal-card portal-small"><h1>Restricted access</h1><p>This area is for verified GroundLayer administrators only.</p><button className="portal-link" onClick={()=>navigate('dashboard')}>Back to your dashboard</button></div>}
   {error&&<div className="portal-notice portal-error" role="alert">{error}</div>}
   {status&&<div className="portal-notice portal-success" role="status">{status}</div>}
   <p className="portal-footnote"><LockKeyhole size={15}/> Do not upload private client data or identity documents. <a href="/#contact">Privacy questions / Contact us</a> · <a href="/">GroundLayer homepage</a></p>
  </main></div>;
}
