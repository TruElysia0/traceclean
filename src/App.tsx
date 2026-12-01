import {useRef,useState} from 'react'
import type {ChangeEvent} from 'react'
import {analyze,syntheticGoal} from './runner'
import type {Entry,Run} from './runner'
import {csv,execute,isMissing,readCSV} from './data'
import type {Dataset,Result} from './data'
import type {Recipe} from '../shared/contracts'

function download(name:string,text:string,type='application/json'){
  const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a')
  a.href=url;a.download='traceclean.'+name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
export function FileButton({label,accept,disabled,onFile}:{label:string,accept:string,disabled:boolean,onFile:(f:File)=>void}){
  const input=useRef<HTMLInputElement>(null)
  return <><button disabled={disabled} onClick={()=>input.current?.click()}>{label}</button><input ref={input} aria-label={label} hidden type="file" accept={accept} onChange={(e:ChangeEvent<HTMLInputElement>)=>{const f=e.target.files?.[0];e.target.value='';if(f)onFile(f)}}/></>
}
function Table({headers,rows,page,setPage}:{headers:string[],rows:string[][],page:number,setPage:(p:number)=>void}){
  return <><div className="scroll"><table><thead><tr><th>Record</th>{headers.map((h,i)=><th key={i}>{h}</th>)}</tr></thead><tbody>{rows.slice(page*50,page*50+50).map((r,j)=><tr key={j}><th>#{page*50+j+1}</th>{r.map((v,i)=><td key={i} title={v}>{v===''?<em>empty</em>:v}</td>)}</tr>)}</tbody></table></div>
    <div className="pager"><span>{rows.length?'Records '+(page*50+1)+'–'+Math.min(rows.length,(page+1)*50):'0 records'} of {rows.length}</span><button disabled={!page} onClick={()=>setPage(page-1)}>Previous</button><button disabled={(page+1)*50>=rows.length} onClick={()=>setPage(page+1)}>Next</button></div></>
}
export default function App(){
  const [d,setD]=useState<Dataset>(),[goal,setGoal]=useState(''),[missing,setMissing]=useState<Recipe['missing']>({})
  const [run,setRun]=useState<Run>(),[applied,setApplied]=useState<Result>(),[trace,setTrace]=useState<Entry[]>([])
  const [busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState(false)
  const [view,setView]=useState('Original'),[page,setPage]=useState(0)
  const controller=useRef<AbortController|null>(null)
  const locked=busy||loading
  function clear(){setRun(undefined);setApplied(undefined);setTrace([]);setView('Original');setMessage('');setError(false);setPage(0)}
  function fail(e:unknown){setError(true);setMessage(e instanceof Error?e.message:'Could not complete the operation.')}
  async function load(file?:File){
    setLoading(true)
    try{
      if(file && file.size>2000000)throw Error('CSV exceeds 2,000,000 bytes.')
      let bytes:ArrayBuffer
      if(file)bytes=await file.arrayBuffer()
      else{const r=await fetch('/samples/synthetic.csv');if(!r.ok)throw Error('Sample unavailable.');bytes=await r.arrayBuffer()}
      const next=await readCSV(bytes,file?.name||'synthetic.csv',file?'User file':'Synthetic experiment log')
      clear();setD(next);setMissing({});setGoal(file?'':syntheticGoal)
    }catch(e){fail(e)}finally{setLoading(false)}
  }
  async function start(){
    if(!d||controller.current)return
    const ctl=new AbortController();controller.current=ctl;setBusy(true);setRun(undefined);setApplied(undefined);setTrace([]);setView('Original');setError(false);setMessage('')
    try{
      const done=await analyze(d,goal,missing,ctl.signal,t=>{if(!ctl.signal.aborted)setTrace(t)})
      if(!ctl.signal.aborted){setRun(done);setView('Preview');setPage(0)}
    }catch(e){if(!ctl.signal.aborted)fail(e)}
    finally{if(controller.current===ctl){controller.current=null;setBusy(false)}}
  }
  function cancel(){controller.current?.abort();controller.current=null;setBusy(false);setMessage('Analysis canceled. Your source data is available.')}
  function apply(){
    if(!run||!d)return
    try{setApplied(execute(d,run.preview.recipe));setView('Applied');setPage(0);setMessage('Applied locally. Your downloads are ready.');setError(false)}catch(e){fail(e)}
  }
  const preview=run?.preview.result,chosen=view==='Applied'?applied:view==='Preview'?preview:undefined
  const metrics=(applied||preview)?.metrics
  function audit(){
    if(!applied||!run||!d)return
    const {rows:_,...records}=applied
    download('audit.json',JSON.stringify({appVersion:'1.0',engineVersion:1,input:{filename:d.name,bytes:d.bytes.byteLength,sha256:d.sha256,rows:d.rows.length,columns:d.columns.length,source:d.source},recipe:run.preview.recipe,
      execution:{id:run.id,started:run.started,model:run.model,goal:run.goal,trace:run.trace,summary:run.summary,unresolved:run.unresolved,preview_id:run.preview.id},...records},null,2))
  }
  const stage=busy?'Analyzing':applied?'Applied':run?'Ready to apply':d?'File loaded':'Awaiting CSV'
  return <><header className="top"><div><strong><b className="logo" aria-hidden="true">≋</b> TraceClean</strong><nav><a href="https://github.com/TruElysia0/traceclean#readme">Guide</a><a href="https://github.com/TruElysia0/traceclean">GitHub ↗</a></nav></div></header>
  <main><div className="title"><div><h1>CSV workbench</h1><p>Describe a change, inspect the evidence, then apply it to your data.</p></div><span className="stage">{stage}</span></div>
  <div className="layout"><aside><section><h2>Source file</h2><p className="muted">UTF-8 CSV · 2 MB · up to 5,000 records and 40 columns</p>
  <FileButton label="Choose CSV…" accept=".csv,text/csv" disabled={locked} onFile={f=>void load(f)}/>
  <h3>Sample datasets</h3><button className="sample" disabled={locked} onClick={()=>void load()}>Synthetic experiment log <span>↗</span></button>
  {d&&<p className="file"><strong>{d.name}</strong><br/>{d.source} · {d.bytes.byteLength.toLocaleString()} bytes</p>}</section>
  <section><h2><label htmlFor="goal">Cleaning goal</label></h2><textarea id="goal" value={goal} maxLength={2000} disabled={!d||locked} onChange={e=>{clear();setGoal(e.target.value)}} placeholder="Describe columns, mappings and any known source units."/>
  <p className="muted">Analyze sends your goal, column names, statistics and a few sample values to Workers AI. The CSV stays in this browser.</p>
  {busy?<button onClick={cancel}>Cancel analysis</button>:<button className="primary" disabled={!d||locked||!goal.trim()} onClick={start}>Analyze with AI <span>→</span></button>}</section></aside>
  <article>{message&&<p className={error?'alert':'notice'} role={error?'alert':'status'}>{message}</p>}
  {busy&&<p className="notice" role="status">Analyzing · model request {trace.length} of 6…</p>}
  {!d?<section className="emptyState"><div aria-hidden="true" className="sheet">▦</div><h2>Open a CSV to inspect its records</h2><p>Select a sample or choose a file from your device.</p></section>:<>
  <section><div className="secHead"><h2>Dataset overview</h2><small>{d.name}</small></div><div className="stats">
  {[['Records',d.rows.length],['Input columns',d.columns.length],['Original missing',metrics?.rawMissing??d.rows.reduce((n,r)=>n+r.filter((v,i)=>isMissing(v,missing[d.columns[i].id])).length,0)],['Duplicate groups',d.duplicates.length]].map(([k,v])=><div key={k}><label>{k}</label><b>{v}</b></div>)}</div>
  {metrics&&<p className="metrics">{metrics.changed} original cells changed · {metrics.added} new columns · {metrics.successful} of {metrics.derivedCells} derived values generated · {metrics.unfilled} unfilled · {metrics.normalizedMissing} normalized missing · {metrics.duplicateRecords} duplicate records</p>}</section>
  {run&&<section><div className="secHead"><h2>Recipe review</h2>{!applied&&<button className="primary" onClick={apply}>Apply recipe</button>}</div>
    <p>{run.summary}</p><ol>{run.preview.recipe.steps.map((s,i)=><li key={i}><strong>{s.op.replaceAll('_',' ')}</strong> · {s.op==='trim_whitespace'?s.columns.map(id=>d.columns.find(c=>c.id===id)?.name).join(', '):d.columns.find(c=>c.id===s.column)?.name}
    {s.op==='convert_unit'&&<div>→ {s.name} ({s.target}) · {s.default_unit?'Default '+s.default_unit+' from “'+s.basis+'”':'Explicit suffixes only'}</div>}
    {s.op==='map_values'&&<div>{Object.entries(s.mapping).map(([a,b])=>a+' → '+b).join(' · ')}</div>}</li>)}</ol>
    <small>Missing tokens · empty string{Object.entries(run.preview.recipe.missing).map(([id,v])=>' · '+id+' '+JSON.stringify(v)).join('')}</small>
    <details><summary>Changes, derived values and issues</summary><p>{Object.entries(metrics?.issueCounts||{}).map(([k,v])=>k+' '+v).join(' · ')||'No issues.'}</p>
    <pre>{JSON.stringify({changes:preview?.diffs.slice(0,20),derived:preview?.derived.slice(0,10),issues:preview?.issues.slice(0,20),duplicateGroups:d.duplicates.slice(0,20)},null,2)}</pre><small>First examples shown. Download the audit for every record.</small></details></section>}
  {applied&&run&&<section><h2>Download results</h2><div className="buttons"><button onClick={()=>download('cleaned.csv',csv(applied.headers,applied.rows),'text/csv;charset=utf-8')}>Cleaned CSV</button><button onClick={audit}>Audit JSON</button>
    <button onClick={()=>download('recipe.json',JSON.stringify(run.preview.recipe,null,2))}>Recipe JSON</button>
    {!!applied.export.escaped.length&&<button onClick={()=>download('spreadsheet-safe.csv',csv(applied.headers,applied.rows,true),'text/csv;charset=utf-8')}>Excel / LibreOffice safe copy</button>}</div></section>}
  <section><div className="secHead"><h2>Data records</h2><div className="tabs">{['Original',...(preview?['Preview']:[]),...(applied?['Applied']:[])].map(v=><button key={v} aria-pressed={v===view} onClick={()=>{setView(v);setPage(0)}}>{v}</button>)}</div></div>
    <Table headers={chosen?.headers||d.columns.map(c=>c.name)} rows={chosen?.rows||d.rows} page={page} setPage={setPage}/></section>
  </>}
  {!!trace.length&&<section><details><summary>Agent trace · {trace.length} model requests · {trace.filter(t=>t.tool).length} tool calls</summary>{trace.map(t=><details key={t.turn}><summary>{t.turn}. {t.tool||t.error||'Model request'} · {t.ms} ms · {t.usage?.total_tokens??'unknown'} tokens</summary><pre>{JSON.stringify(t,null,2)}</pre></details>)}</details></section>}
  </article></div></main></>
}
