'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { api, errorMessage } from '../lib/api';
import { parseDotenv, type ImportEntry } from '../lib/dotenv';
import { Dialog } from './dialog';

export function ImportSecrets({environmentId,environmentName,onClose,onDone}:{environmentId:string;environmentName:string;onClose:()=>void;onDone:(count:number)=>void}) {
  const [raw,setRaw]=useState('');
  const [entries,setEntries]=useState<ImportEntry[]|null>(null);
  const [overwrite,setOverwrite]=useState(false);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    const hide=()=>{if(document.visibilityState!=='visible'){setRaw('');setEntries(null);}};
    document.addEventListener('visibilitychange',hide);
    return()=>document.removeEventListener('visibilitychange',hide);
  },[]);
  async function submit(e:FormEvent) {
    e.preventDefault();setError('');
    if(!entries){try{const parsed=parseDotenv(raw);if(new TextEncoder().encode(JSON.stringify({mode:'overwrite',secrets:parsed})).length>120*1024)throw new Error('Encoded import exceeds 120 KiB. Split the file.');setEntries(parsed);setRaw('');}catch(err){setError(err instanceof Error?err.message:'Invalid input.');}return;}
    setBusy(true);
    try {const result=await api<{created:number;updated:number}>(`/environments/${environmentId}/secrets/import`,'POST',{mode:overwrite?'overwrite':'create',secrets:entries});setEntries(null);onDone(result.created+result.updated);}
    catch(err){setError(errorMessage(err));}finally{setBusy(false);}
  }
  return <Dialog title="Import environment variables" description={`Target: ${environmentName}. Review the variable names before saving.`} onClose={onClose} busy={busy}>
    <form className="form-stack" onSubmit={submit}>
      {!entries?<label>Paste .env contents<textarea value={raw} onChange={e=>setRaw(e.target.value)} rows={8} required spellCheck={false} autoComplete="off" autoCorrect="off" autoCapitalize="off"/><small>Supports single-line assignments, quoted values and comments. No expansion or shell execution.</small></label>:<><div className="import-preview"><strong>{entries.length} variables ready</strong><ul>{entries.map(item=><li key={item.name}><code>{item.name}</code></li>)}</ul></div><label className="check-row"><input type="checkbox" checked={overwrite} onChange={e=>setOverwrite(e.target.checked)}/> Replace existing variables (creates new versions)</label><small>By default the entire import fails if any variable already exists.</small></>}
      {error&&<p className="error" role="alert">{error}</p>}
      <div className="actions"><button className="secondary" type="button" disabled={busy} onClick={()=>{if(entries){setEntries(null);setOverwrite(false);setError('');}else onClose();}}>{entries?'Start over':'Cancel'}</button><button className="primary" disabled={busy} type="submit">{busy?'Importing…':entries?'Confirm import':'Review names'}</button></div>
    </form>
  </Dialog>;
}
