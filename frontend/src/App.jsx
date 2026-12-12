import React, {useEffect, useMemo, useRef, useState} from "react";
import {Cloud, Search, Plus, Folder, File, Upload, Download, Trash2, LogOut, Grid2X2, List, HardDrive, Clock3, ShieldCheck, ChevronRight, Menu, X, ArrowUp, FolderPlus, Activity, LockKeyhole} from "lucide-react";

const API="/api";
const token=()=>sessionStorage.getItem("token");
async function request(path, options={}) {
  const headers={...(options.headers||{})};
  if(token()) headers.Authorization=`Bearer ${token()}`;
  const res=await fetch(`${API}${path}`,{...options,headers});
  if(!res.ok){let msg="Request failed";try{msg=(await res.json()).detail||msg}catch{};throw new Error(msg)}
  if(res.headers.get("content-type")?.includes("application/json")) return res.json();
  return res;
}
function Auth({onLogin}) {
 const [mode,setMode]=useState("login"),[name,setName]=useState(""),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 async function submit(e){e.preventDefault();setBusy(true);setError("");try{
  if(mode==="register") await request("/auth/register",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,email,password})});
  const data=await request("/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password})});
  sessionStorage.setItem("token",data.access_token);sessionStorage.setItem("user",JSON.stringify(data.user));onLogin(data.user);
 }catch(err){setError(err.message)}finally{setBusy(false)}}
 return <main className="auth-shell"><div className="auth-art"><div className="brand"><span className="brand-mark"><Cloud size={20}/></span> vault<span className="dot">.</span></div><div className="art-copy"><div className="eyebrow">YOUR SPACE. YOUR CONTROL.</div><h1>Everything you need.<br/><em>Nothing you don't.</em></h1><p>A calmer place for all your files, folders and ideas.</p><div className="art-orbit"><div className="orbit-card"><Folder size={23}/><span>Projects</span><small>12 items</small></div><div className="orbit-card second"><File size={22}/><span>Design brief.pdf</span><small>2.4 MB</small></div><div className="orbit-center"><LockKeyhole size={28}/></div></div></div><div className="art-foot">PRIVATE BY DESIGN <span>·</span> BUILT FOR YOU</div></div>
 <div className="auth-panel"><form className="auth-card" onSubmit={submit}><div className="eyebrow">WELCOME TO VAULT</div><h2>{mode==="login"?"Good to see you.":"Create your space."}</h2><p className="muted">{mode==="login"?"Sign in to access your workspace.":"A few details and you're ready to go."}</p>
 {mode==="register"&&<label>Your name<input value={name} onChange={e=>setName(e.target.value)} required minLength="2" placeholder="Alex Morgan"/></label>}
 <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="you@example.com"/></label>
 <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength="8" placeholder="At least 8 characters"/></label>
 {error&&<div className="error">{error}</div>}<button className="primary full" disabled={busy}>{busy?"Please wait…":mode==="login"?"Sign in":"Create account"} <ArrowUp size={16}/></button>
 <p className="switch">{mode==="login"?"New to Vault?":"Already have an account?"} <button type="button" className="text-btn" onClick={()=>{setMode(mode==="login"?"register":"login");setError("")}}>{mode==="login"?"Create an account":"Sign in"}</button></p><div className="secure-note"><ShieldCheck size={14}/> Your files stay private and secure.</div></form></div></main>
}
function App(){
 const [user,setUser]=useState(()=>{try{return JSON.parse(sessionStorage.getItem("user"))}catch{return null}});
 const [folder,setFolder]=useState(null),[folders,setFolders]=useState([]),[files,setFiles]=useState([]),[query,setQuery]=useState(""),[view,setView]=useState("grid"),[loading,setLoading]=useState(false),[error,setError]=useState(""),[toast,setToast]=useState(""),[modal,setModal]=useState(false),[folderName,setFolderName]=useState(""),[activity,setActivity]=useState([]),[section,setSection]=useState("files");
 const input=useRef(null);
 const notify=(s)=>{setToast(s);setTimeout(()=>setToast(""),2800)};
 async function load(){if(!token())return;setLoading(true);setError("");try{const d=await request(`/files/items${folder?`?folder_id=${folder.id}`:""}`);setFolders(d.folders);setFiles(d.files)}catch(e){setError(e.message)}finally{setLoading(false)}}
 useEffect(()=>{load()},[folder,user]);
 useEffect(()=>{if(section==="activity")request("/audit/").then(setActivity).catch(e=>setError(e.message))},[section]);
 async function createFolder(e){e.preventDefault();try{await request("/files/folders",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:folderName,parent_id:folder?.id??null})});setFolderName("");setModal(false);load();notify("Folder created")}catch(e){setError(e.message)}}
 async function upload(e){const f=e.target.files?.[0];if(!f)return;const body=new FormData();body.append("file",f);try{await request(`/files/upload${folder?`?folder_id=${folder.id}`:""}`,{method:"POST",body});load();notify("File uploaded successfully")}catch(err){setError(err.message)}e.target.value=""}
 async function download(f){try{const r=await request(`/files/download/${f.id}`);const blob=await r.blob();const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=f.name;a.click();URL.revokeObjectURL(url)}catch(e){setError(e.message)}}
 async function removeFile(f){if(!confirm(`Delete ${f.name}?`))return;try{await request(`/files/${f.id}`,{method:"DELETE"});load();notify("File deleted")}catch(e){setError(e.message)}}
 async function removeFolder(f){if(!confirm(`Delete folder ${f.name}? It must be empty.`))return;try{await request(`/files/folders/${f.id}`,{method:"DELETE"});load();notify("Folder deleted")}catch(e){setError(e.message)}}
 function logout(){sessionStorage.clear();setUser(null)}
 const visibleFolders=folders.filter(f=>f.name.toLowerCase().includes(query.toLowerCase()));
 const visibleFiles=files.filter(f=>f.name.toLowerCase().includes(query.toLowerCase()));
 const totalSize=files.reduce((a,f)=>a+(f.size||0),0);
 const fmt=n=>n<1024?`${n} B`:n<1048576?`${(n/1024).toFixed(1)} KB`:`${(n/1048576).toFixed(1)} MB`;
 if(!user)return <Auth onLogin={setUser}/>;
 return <div className="app-shell"><aside className="sidebar"><div className="brand"><span className="brand-mark"><Cloud size={19}/></span> vault<span className="dot">.</span></div><button className="new-btn" onClick={()=>setModal(true)}><Plus size={17}/> New folder</button>
 <div className="nav-label">WORKSPACE</div><button className={`nav-item ${section==="files"?"active":""}`} onClick={()=>{setSection("files");setFolder(null)}}><HardDrive size={17}/> My files</button><button className={`nav-item ${section==="activity"?"active":""}`} onClick={()=>setSection("activity")}><Clock3 size={17}/> Recent activity</button>
 <div className="storage"><div className="storage-head"><span>STORAGE</span><span> S3 </span></div><div className="storage-track"><i style={{width:"18%"}}/></div><p>Secure cloud storage</p><div className="storage-foot"><ShieldCheck size={14}/> Encrypted at rest</div></div>
 <div className="sidebar-user"><div className="avatar">{user.name?.[0]?.toUpperCase()||"U"}</div><div className="user-meta"><b>{user.name}</b><small>{user.email}</small></div><button className="icon-btn" title="Sign out" onClick={logout}><LogOut size={17}/></button></div></aside>
 <main className="main"><header className="topbar"><div className="mobile-brand">vault<span className="dot">.</span></div><div className="search"><Search size={17}/><input placeholder="Search your files..." value={query} onChange={e=>setQuery(e.target.value)}/><kbd>⌘ K</kbd></div><div className="top-actions"><span className="status"><i/> All systems normal</span><div className="avatar small">{user.name?.[0]?.toUpperCase()||"U"}</div></div></header>
 <section className="content"><div className="welcome"><div><div className="eyebrow">YOUR WORKSPACE</div><h1>{section==="activity"?"Recent activity":folder?folder.name:"My files"}<span className="title-dot">.</span></h1><p>{section==="activity"?"A timeline of what's been happening.":"A little space for everything that matters."}</p></div>{section==="files"&&<div className="actions"><button className="secondary" onClick={()=>setModal(true)}><FolderPlus size={16}/> New folder</button><button className="primary" onClick={()=>input.current.click()}><Upload size={16}/> Upload files</button><input ref={input} type="file" hidden onChange={upload}/></div>}</div>
 {error&&<div className="error-banner">{error}<button onClick={()=>setError("")}>Dismiss</button></div>}
 {section==="files"?<><div className="stats"><div className="stat"><span>FOLDERS</span><b>{folders.length.toString().padStart(2,"0")}</b><Folder size={18}/></div><div className="stat"><span>FILES IN THIS FOLDER</span><b>{files.length.toString().padStart(2,"0")}</b><File size={18}/></div><div className="stat"><span>VISIBLE FILE SIZE</span><b>{fmt(totalSize)}</b><HardDrive size={18}/></div></div>
 <div className="toolbar"><div className="crumb"><button onClick={()=>setFolder(null)}>My files</button>{folder&&<><ChevronRight size={14}/><span>{folder.name}</span></>}</div><div className="view-switch"><button className={view==="grid"?"chosen":""} onClick={()=>setView("grid")}><Grid2X2 size={16}/></button><button className={view==="list"?"chosen":""} onClick={()=>setView("list")}><List size={17}/></button></div></div>
 {loading?<div className="empty">Loading your workspace…</div>:visibleFolders.length+visibleFiles.length===0?<div className="empty-state"><div className="empty-icon"><Folder size={27}/></div><h3>This space is yours.</h3><p>Create a folder or upload your first file to get started.</p><button className="primary" onClick={()=>setModal(true)}><Plus size={16}/> Create a folder</button></div>:<div className={view==="grid"?"item-grid":"item-list"}>
 {visibleFolders.map(f=><div className="item-card folder-card" key={`d${f.id}`}><div className="item-top"><div className="file-icon folder-icon"><Folder size={22}/></div><button className="more" onClick={()=>removeFolder(f)} title="Delete empty folder"><Trash2 size={15}/></button></div><button className="item-name" onClick={()=>setFolder(f)}>{f.name}</button><small>Folder</small></div>)}
 {visibleFiles.map(f=><div className="item-card" key={`f${f.id}`}><div className="item-top"><div className="file-icon"><File size={21}/></div><div className="item-actions"><button className="more" onClick={()=>download(f)} title="Download"><Download size={15}/></button><button className="more" onClick={()=>removeFile(f)} title="Delete"><Trash2 size={15}/></button></div></div><div className="item-name" title={f.name}>{f.name}</div><small>{fmt(f.size)} · {f.content_type||"File"}</small></div>)}
 </div>}</>:<div className="activity-list">{activity.length===0?<div className="empty">No activity yet.</div>:activity.map(a=><div className="activity-row" key={a.id}><span className="activity-icon"><Activity size={17}/></span><div><b>{a.action.replaceAll("_"," ")}</b><small>{a.detail}</small></div><time>{a.created_at?new Date(a.created_at).toLocaleString():""}</time></div>)}</div>}
 <footer>VAULT WORKSPACE <span>·</span> YOUR FILES, YOUR CONTROL</footer></section></main>
 {modal&&<div className="modal-backdrop" onClick={()=>setModal(false)}><form className="modal" onSubmit={createFolder} onClick={e=>e.stopPropagation()}><button type="button" className="modal-close" onClick={()=>setModal(false)}><X size={18}/></button><div className="eyebrow">NEW DIRECTORY</div><h2>Create a folder</h2><p className="muted">Give this space a name to keep things organized.</p><label>Folder name<input autoFocus value={folderName} onChange={e=>setFolderName(e.target.value)} placeholder="e.g. Project files" required maxLength="255"/></label><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setModal(false)}>Cancel</button><button className="primary"><FolderPlus size={16}/> Create folder</button></div></form></div>}
 {toast&&<div className="toast"><ShieldCheck size={16}/>{toast}</div>}</div>
}
export default App;
