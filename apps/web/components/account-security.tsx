'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError, errorMessage } from '../lib/api';
import { Dialog } from './dialog';

type Session={id:string;createdAt:string;expiresAt:string;current:boolean};
export function AccountSecurity({onClose,onSignedOut}:{onClose:()=>void;onSignedOut:()=>void}){
  const [sessions,setSessions]=useState<Session[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [current,setCurrent]=useState('');
  const [next,setNext]=useState('');
  const [confirm,setConfirm]=useState('');
  const [notice,setNotice]=useState('');
  useEffect(()=>{const c=new AbortController();api<Session[]>('/auth/sessions','GET',undefined,c.signal).then(setSessions).catch(err=>{if(!c.signal.aborted){if(err instanceof ApiError&&err.status===401)onSignedOut();else setError(errorMessage(err));}});return()=>c.abort();},[onSignedOut]);
  async function revoke(id:string){setBusy(true);setError('');setNotice('');try{await api(`/auth/sessions/${id}`,'DELETE');setSessions(await api<Session[]>('/auth/sessions'));setNotice('Session access revoked.');}catch(err){if(err instanceof ApiError&&err.status===401)onSignedOut();else setError(errorMessage(err));}finally{setBusy(false);}}
  async function password(e:FormEvent){e.preventDefault();setError('');setNotice('');if(next!==confirm){setError('New passwords do not match.');return;}setBusy(true);try{await api('/auth/password','POST',{currentPassword:current,newPassword:next});setCurrent('');setNext('');setConfirm('');onSignedOut();}catch(err){setError(errorMessage(err));}finally{setBusy(false);}}
  return <Dialog title="Account security" description="Manage signed-in sessions and your local password." onClose={onClose} busy={busy}>
    <section className="security-section"><h3>Active sessions</h3><div className="session-list">{sessions.map(s=><div className="session-row" key={s.id}><div><strong>{s.current?'Current session':'Signed-in session'}</strong><small>Created {new Date(s.createdAt).toLocaleString()} · expires {new Date(s.expiresAt).toLocaleDateString()}</small></div>{!s.current&&<button className="secondary compact" type="button" disabled={busy} onClick={()=>revoke(s.id)}>Revoke</button>}</div>)}</div>{sessions.some(s=>!s.current)&&<button className="secondary compact" disabled={busy} type="button" onClick={()=>revoke('others')}>Revoke all other sessions</button>}</section>
    <form className="form-stack security-section" onSubmit={password}><h3>Change local password</h3><label>Current password<input type="password" autoComplete="current-password" required maxLength={128} value={current} onChange={e=>setCurrent(e.target.value)}/></label><label>New password<input type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={next} onChange={e=>setNext(e.target.value)}/></label><label>Confirm new password<input type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={confirm} onChange={e=>setConfirm(e.target.value)}/></label><small>Changing your password signs out every local session, including this one.</small><button className="primary" disabled={busy} type="submit">Change password and sign out</button></form>
    {notice&&<p role="status" className="muted">{notice}</p>}{error&&<p role="alert" className="error">{error}</p>}
  </Dialog>;
}
