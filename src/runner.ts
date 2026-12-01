import {callSchema,model,params} from '../shared/contracts'
import type {History,Recipe,Step} from '../shared/contracts'
import {clip,execute,hash,profile,rowId} from './data'
import type {Dataset,Result} from './data'

export const syntheticGoal='Trim success and note. Map TRUE, 1, yes, success to true and FALSE, 0, no, failure to false. Keep true and false; preserve and flag other values. Convert duration to duration_s in seconds. Bare duration is ms; explicit suffixes take priority. Keep all rows, mark missing fields and exact duplicates.'
export type Entry={turn:number,ms:number,tool?:string,callId?:string,args?:unknown,result?:unknown,error?:string,responseId?:string,usage?:{prompt_tokens?:number,completion_tokens?:number,total_tokens?:number}|null}
export type Preview={id:string,recipe:Recipe,result:Result}
export type Run={id:string,model:string,started:string,goal:string,trace:Entry[],preview:Preview,summary:string,unresolved:string[]}
const measure=(s:string)=>new TextEncoder().encode(s).byteLength
function requestBody(run:string,d:Dataset,goal:string,history:History,missing:Recipe['missing']){
  const fields=d.columns.map((c,i)=>({...c,name:clip(c.name),example:clip(d.rows[0]?.[i]??''),missing_tokens:missing[c.id]||['']}))
  const object={run,dataset:d.sha256,goal,context:JSON.stringify({records:d.rows.length,fields}),history:history.map(h=>({...h}))}
  let body=JSON.stringify(object)
  if(measure(body)<=49152)return body
  object.context=JSON.stringify({records:d.rows.length,fields:fields.map(({id,name,missing_tokens})=>({id,name,missing_tokens}))})
  object.history=history.map(h=>{
    const result=JSON.parse(h.result)
    if(h.call.function.name==='profile_dataset' && result.fields)result.fields=result.fields.map((f:{id:string,name:string,missing:number})=>({id:f.id,name:f.name,missing:f.missing}))
    if(h.call.function.name==='inspect_rows' && result.records)result.records=result.records.slice(0,1)
    if(result.diffExamples)result.diffExamples=result.diffExamples.slice(0,1)
    return {...h,result:JSON.stringify(result)}
  })
  body=JSON.stringify(object)
  if(measure(body)>49152)throw Error('Summary exceeds 48 KiB. Narrow the goal or select a smaller input.')
  return body
}
function validateBasis(d:Dataset,goal:string,steps:Step[]){
  for(const s of steps){
    if(s.op!=='convert_unit'||!s.default_unit)continue
    const name=d.columns.find(c=>c.id===s.column)?.name
    const evidence=s.basis.trim()
    const unit=new RegExp('(?:^|[^a-zA-Z])'+s.default_unit+'(?:$|[^a-zA-Z])','i')
    if(!evidence || (evidence!==name && !goal.includes(evidence)) || !unit.test(evidence))
      throw Error('Source unit needs an exact quote of the source header or goal that states '+s.default_unit+'. Otherwise use null.')
  }
}
export async function analyze(d:Dataset,goal:string,missing:Recipe['missing'],signal:AbortSignal,progress:(trace:Entry[])=>void):Promise<Run>{
  const id=crypto.randomUUID(), started=new Date().toISOString(),history:History=[],trace:Entry[]=[]
  let preview:Preview|undefined,previews=0,retried=false
  for(let turn=1;turn<=6;turn++){
    signal.throwIfAborted()
    const body=requestBody(id,d,goal,history,missing)
    const t=performance.now(), entry:Entry={turn,ms:0}
    trace.push(entry); progress([...trace])
    const timeout=AbortSignal.timeout(60000)
    let response:Response
    try{response=await fetch('/api/agent/step',{method:'POST',headers:{'content-type':'application/json'},body,signal:AbortSignal.any([signal,timeout])})}
    catch(cause){
      signal.throwIfAborted()
      entry.error=timeout.aborted?'Model request timed out.':'Network request failed.'
      entry.ms=Math.round(performance.now()-t);progress([...trace])
      if(!retried && turn<6){retried=true;continue}
      throw Error(entry.error,{cause})
    }
    entry.ms=Math.round(performance.now()-t)
    const reply=await response.json()
    if(!response.ok){entry.error=reply.error||'Model request failed ('+response.status+').';entry.usage=reply.usage??null;progress([...trace]);throw Error(entry.error)}
    signal.throwIfAborted()
    const call=callSchema.parse(reply.call)
    Object.assign(entry,{tool:call.function.name,callId:call.id,usage:reply.trace?.usage??null,responseId:reply.trace?.responseId})
    let result:unknown
    try{
      const name=call.function.name
      if(name==='preview_recipe'){preview=undefined;if(++previews>2)throw Error('Two preview attempts have already been used.')}
      const args=JSON.parse(call.function.arguments);entry.args=args
      if(name==='profile_dataset'){const p=params[name].parse(args);result=profile(d,missing,p.columns)}
      if(name==='inspect_rows'){
        const p=params[name].parse(args)
        const cols=p.columns.map(id=>{const i=d.columns.findIndex(c=>c.id===id);if(i<0)throw Error('Unknown column '+id);return i})
        result={records:p.rows.map(id=>{const j=Number(id.slice(1))-1;if(j<0||j>=d.rows.length)throw Error('Unknown record '+id)
          return {row:rowId(j),values:cols.map(i=>clip(d.rows[j][i])),issues:preview?.result.issues.filter(x=>x.row_id===id).slice(0,8).map(x=>x.type)??[]}})}
      }
      if(name==='preview_recipe'){
        const {steps}=params[name].parse(typeof args.recipe_json==='string'?{steps:JSON.parse(args.recipe_json)}:args)
        validateBasis(d,goal,steps)
        const recipe:Recipe={version:1,sha256:d.sha256,columns:d.columns,missing,steps}
        const output=execute(d,recipe)
        const fingerprint=await hash(new TextEncoder().encode(JSON.stringify(recipe)).buffer)
        preview={id:'p_'+fingerprint.slice(0,16),recipe,result:output}
        result={preview_id:preview.id,metrics:output.metrics,diffExamples:output.diffs.slice(0,20).map(x=>({...x,raw:clip(x.raw),final:clip(x.final)})),
          derivedExamples:output.derived.slice(0,3).map(x=>({row_id:x.row_id,input:clip(x.input),value:x.result,status:x.status}))}
      }
      if(name==='finish_plan'){
        const p=params[name].parse(args)
        if(!preview||p.preview_id!==preview.id)throw Error('finish_plan must reference the latest valid preview_id.')
        entry.result={confirmedPreview:preview.id};progress([...trace])
        return {id,model,started,goal,trace,preview,summary:p.summary,unresolved:p.unresolved}
      }
    }catch(cause){result={error:clip(cause instanceof Error?cause.message:'Invalid tool parameters.')}}
    entry.result=result;progress([...trace])
    if(call.function.name==='preview_recipe' && !preview && previews===2)throw Error('Analysis incomplete after two invalid previews. Review the tool errors and refine the goal.')
    history.push({call,result:JSON.stringify(result)})
  }
  throw Error('Analysis incomplete after six requests. Review the trace and refine the goal.')
}
