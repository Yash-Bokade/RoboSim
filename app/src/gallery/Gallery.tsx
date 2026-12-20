import {useState,useEffect,useMemo} from "react";
import {ArrowUpRight, BookOpen, Boxes, ChevronDown, Download, ExternalLink, Goal, Plus, Search, X} from "lucide-react";
import {catalog, project, type Item, type Dialog, type Project, languages} from "../lab";
import Scene from "../Scene";
import {exampleById, examples, exampleProject, scout, subjects} from "./examples";
import {barriers,col,row,starts,pickup,delivery,pathfind} from "../learning/floor";
import {hardwareGroup, hardwareGroups, hardwareItem, featuredHardware, hardwareMatches, modelImage, yUp, type Hardware} from "./hardware";
import {loadDrafts, draftCount, type Draft} from "./drafts";
import {downloadModel} from "./assets";
import type {Example} from "./types";

type Open=(p:Project)=>void;
export function GalleryBar({doc,show,open}:{doc:Project;show:(d:Dialog)=>void;open:Open}){
  const current=exampleById.get(doc.exampleId??"");
  const [expanded,expand]=useState(false);
  return <div className={"gallery-bar"+(expanded?" expanded":"")}>
    <button aria-label="Examples" onClick={()=>show("Examples")}><BookOpen/>Examples <b>{examples.length}</b></button>
    <button aria-label="3D models" onClick={()=>show("Models")}><Boxes/>3D models</button>
    {current?<button className="example-goal" aria-expanded={expanded} aria-label="Lesson goal" onClick={()=>expand(!expanded)}>
      <Goal/><strong>{current.title}</strong><span>{current.goal}</span><ChevronDown/>
    </button>:<button className="jump-scout" onClick={()=>open(exampleProject(scout))}><img src={scout.image} alt=""/>Open Scout 01<ArrowUpRight/></button>}
  </div>
}
function Filter({query,change,placeholder}:{query:string;change:(s:string)=>void;placeholder:string}){
  return <div className="gallery-search">
    <Search size={16}/><input autoFocus type="search" aria-label={placeholder} placeholder={placeholder} value={query} onChange={e=>change(e.target.value)}/>
    {query&&<button aria-label="Clear search" onClick={()=>change("")}><X size={15}/></button>}
  </div>
}
function CourseMap({example}:{example:Example}){
  const floor=example.create().warehouse!,wall=barriers(floor);
  return <svg className="course-thumb" viewBox="-0.5 -0.5 21 13" aria-hidden>
    {[...wall].map(n=><rect key={n} x={col(n)+.04} y={row(n)+.04} width={.92} height={.92} rx={.12} fill="#7e9ccc"/>)}
    {[starts[0],pickup].map((start,i)=><polyline key={start} fill="none" stroke={i?"#ffbd91":"#74e0b7"} strokeWidth={.21} strokeLinejoin="round" points={pathfind(start,i?delivery:pickup,wall).map(n=>(col(n)+.5)+","+(row(n)+.5)).join(" ")}/>)}
    {[pickup,delivery,...starts.slice(0,floor.robots)].map((n,i)=><circle key={n} cx={col(n)+.5} cy={row(n)+.5} r={.46} fill={i<2?"#ffbd91":"#74e0b7"} stroke="#141628" strokeWidth=".13"/>)}
  </svg>
}
function LessonCard({example:e,open}:{example:Example;open:Open}){
  const caption=e.category==="Programming"?languages[e.create().language]:e.mode;
  return <button data-example={e.id} className="lesson-card" onClick={()=>open(exampleProject(e))}>
    <span className="lesson-cover">{e.id.startsWith("nav-")?<CourseMap example={e}/>:<img src={e.image} alt="" loading="lazy"/>}<ArrowUpRight/></span>
    <span className="lesson-info"><small>{e.category} <i/> {caption}</small><strong>{e.title}</strong><span>{e.summary}</span></span>
  </button>
}
export function ExampleBrowser({open}:{open:Open}){
  const [q,query]=useState(""),[subject,choose]=useState("All");
  const index=useMemo(()=>examples.map(e=>{
    const doc=e.create();
    return {e,words:[e.title,e.summary,e.goal,e.category,e.id,e.mode,e.category==="Programming"?languages[doc.language]:"",...doc.items.map(i=>i.name)].join(" ").toLowerCase()};
  }),[]);
  const visible=index.filter(({e,words})=>(subject==="All"||e.category===subject)&&q.toLowerCase().trim().split(/\s+/).every(w=>words.includes(w)));
  return <div className="gallery-body">
    <div className="gallery-lookup">
      <Filter query={q} change={query} placeholder="Search examples, skills or parts"/>
      <span>{visible.length} of {examples.length} examples · Opens an editable copy</span>
    </div>
    <div className="lesson-filters">{["All",...subjects].map(s=><button key={s} aria-pressed={subject===s} onClick={()=>choose(s)}>{s}</button>)}</div>
    <div className="lesson-list scroll" key={subject+q}>
      {visible.map(({e})=><LessonCard key={e.id} example={e} open={open}/>)}
      {!visible.length&&<button className="link" onClick={()=>{query("");choose("All")}}>No matches. Show all examples</button>}
    </div>
  </div>
}
type Choice=Draft|Hardware;
const isDraft=(part:Choice):part is Draft=>"family" in part;
function previewItem(part:Choice):Item{
  return isDraft(part)?{kind:"hardware",modelId:"draft:"+part.id,id:"part",name:part.id,pos:[0,0,0],rot:[0,0,0],scale:1}:hardwareItem(part,"part");
}
const measure=(coords:number[])=>coords.map(n=>Number(n.toFixed(2))).join(" × ");
function ModelDetails({part,open,add}:{part:Choice;open:Open;add:(i:Item)=>void}){
  const [error,report]=useState("");
  const item=useMemo(()=>previewItem(part),[part]);
  const doc=useMemo(()=>({...project(item.name,"empty","Models"),items:[item]}),[item]);
  const draft=isDraft(part);
  const dims=draft?[...part.body,part.height]:part.bounds[1].map((n,i)=>n-part.bounds[0][i]);
  const link=draft?part.datasheet:part.source;
  const spec=catalog[item.kind];
  return <div className="model-detail scroll">
    <Scene doc={doc} preview selected="" select={()=>{}} update={()=>{}} add={()=>{}} focus={false} toggleFocus={()=>{}} snap={0} setSnap={()=>{}} grid={false} toggleGrid={()=>{}} playing={false} seconds={0}/>
    <div className="model-caption"><span>Drag to orbit · Scroll to zoom</span><button onClick={()=>downloadModel(item.modelId!).catch(()=>report("Could not download. Try again."))}><Download size={14}/>GLB</button></div>
    <h3>{item.name}</h3>
    <div className="model-dims">{measure(dims)} mm · {part.pins.length} contacts</div>
    <div className="model-actions"><button className="primary" onClick={()=>add(item)}><Plus/>Add to workspace</button><button className="outline" onClick={()=>open(doc)}>Open separately</button></div>
    {error&&<p role="alert">{error}</p>}
    {draft?<><strong className="draft-warning">{part.package} · Unverified geometry</strong>
      <p>{part.description}</p><p>For layout study only. Height is estimated. Check pin assignments and dimensions against the datasheet before use.</p>
      </>:<><strong>{spec.pins.length?spec.pins.length+" circuit pins · "+spec.type:spec.type}</strong><p>{part.notes}</p></>}
    {/^https?:\/\//i.test(link)&&<a href={link} target="_blank" rel="noreferrer">Source documentation <ExternalLink size={13}/></a>}
    {!!part.pins.length&&<details><summary>Contacts ({part.pins.length})</summary>
      <table><thead><tr><th>ID</th><th>Function</th>{!draft&&<th>Local X, Y, Z (mm)</th>}</tr></thead>
      <tbody>{draft?part.pins.map(([id,label],i)=><tr key={i}><td>{id}</td><td>{label}</td></tr>):part.pins.map(pin=><tr key={pin.id}><td>{pin.id}</td><td>{pin.label||pin.net||pin.kind}</td><td>{yUp(pin.position).map(n=>+n.toFixed(2)).join(", ")}</td></tr>)}</tbody></table></details>}
  </div>
}
export function ModelBrowser({open,add}:{open:Open;add:(i:Item)=>void}){
  const [drafts,setDrafts]=useState<Draft[]>(),[draft,browse]=useState(false),[error,report]=useState(""),[q,query]=useState(""),[group,filter]=useState("All"),[selected,select]=useState(""),[limit,more]=useState(48);
  useEffect(()=>{
    if(!draft||drafts)return;
    let cancelled=false;
    loadDrafts().then(parts=>{if(!cancelled)setDrafts(parts)}).catch(e=>{if(!cancelled)report(e.message)});
    return ()=>{cancelled=true};
  },[draft,drafts]);
  const groups=draft?[...new Set(drafts?.map(d=>d.family))].sort():hardwareGroups;
  const data:Choice[]=draft?(drafts??[]):featuredHardware;
  const term=q.trim().toLowerCase();
  const visible=data.filter(p=>(group==="All"||(isDraft(p)?p.family:hardwareGroup(p))===group)&&(isDraft(p)?[p.id,p.family,p.description,p.keywords,p.package,p.library].join(" ").toLowerCase().includes(term):hardwareMatches(p,term)));
  const active=visible.find(p=>p.id===selected)??visible[0];
  const reset=()=>{more(48);select("")};
  return <div className="gallery-body">
    <div className="model-tabs">{[false,true].map(d=><button key={String(d)} aria-pressed={draft===d} onClick={()=>{browse(d);filter("All");query("");report("");reset()}}>{d?"IC drafts":"Detailed parts"} <b>{(d?draftCount:featuredHardware.length).toLocaleString("en")}</b></button>)}</div>
    <div className="model-layout">
      <div className="model-catalog">
        <div className="gallery-lookup"><Filter query={q} change={s=>{query(s);reset()}} placeholder={draft?"Search ICs or packages":"Search 3D models"}/>
          <select aria-label="Model family" value={group} onChange={e=>{filter(e.target.value);reset()}}>{["All",...groups].map(s=><option value={s} key={s}>{s==="All"?"All groups":s}</option>)}</select></div>
        <div className="model-cards scroll" key={group+q+draft}>
          {visible.slice(0,limit).map(p=><button key={p.id} data-model={p.id} aria-pressed={p===active} onClick={()=>select(p.id)}>
            <img loading="lazy" src={isDraft(p)?"/hardware/"+p.family+".webp":modelImage(p.id)} alt=""/>
            <span>{isDraft(p)?p.id:p.name}</span><small>{isDraft(p)?p.family+" · "+p.pins.length+" pins":hardwareGroup(p)}</small>
          </button>)}
          {visible.length>limit&&<button className="link more-models" onClick={()=>more(limit+48)}>Show more · {visible.length-limit} remaining</button>}
          {!visible.length&&<span className="more-models">{error||(draft&&!drafts?"Loading package library…":"No models match this search.")}</span>}
        </div>
        {draft&&<a className="draft-credit" href="/drafts/LICENSE.txt" target="_blank" rel="noreferrer">© 2025 KiCad Community · CC BY-SA 4.0 with library exception</a>}
      </div>
      {active&&<ModelDetails key={active.id} part={active} open={open} add={add}/>}
    </div>
  </div>
}
