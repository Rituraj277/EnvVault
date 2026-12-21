'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { api, errorMessage, type User } from '../lib/api';
import { Brand } from './brand';
import { Icon } from './icon';

export function AuthScreen({ setup, oidcEnabled, onAuthenticated, onRefresh }: { setup: boolean; oidcEnabled: boolean; onAuthenticated: (user: User) => void; onRefresh: () => void }) {
  const [invite, setInvite] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('sso') === 'failed') {
      setError('Single sign-on failed. Confirm your account is linked or use your local password.');
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);
  async function sso() {
    setBusy(true); setError('');
    try {
      const result = await api<{url: string}>('/auth/oidc/start','POST');
      const url = new URL(result.url);
      if (url.protocol !== 'https:') throw new Error('Invalid provider URL');
      window.location.assign(url.href);
    } catch(err) {setError(errorMessage(err));setBusy(false);}
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const result = await api<{ user: User }>(setup ? '/auth/setup' : invite ? '/auth/accept-invite' : '/auth/login', 'POST', invite&&!setup?{token,password}:{ email, password, ...(setup ? { setupToken: token } : {}) });
      setPassword(''); setToken(''); onAuthenticated(result.user);
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }
  return <main className="auth-layout">
    <section className="auth-hero">
      <Brand/>
      <div className="hero-content"><span className="eyebrow"><span className="status-dot"/> SELF-HOSTED INFRASTRUCTURE</span><h1>Secrets belong<br/>in a <em>vault.</em></h1><p>One controlled workspace for your application credentials, environment variables and configuration.</p><div className="hero-detail"><Icon name="shield" width={22} height={22}/><div><strong>Encrypted by default</strong><small>Authenticated encryption at rest. Your infrastructure, your key.</small></div></div></div>
      <footer className="hero-footer">ENVVAULT / V4.0.0 <span>SELF-HOSTED EDITION</span></footer>
    </section>
    <section className="auth-panel"><div className="auth-card"><div className="auth-mobile-brand"><Brand/></div><span className="eyebrow">{setup ? 'INITIAL CONFIGURATION' : 'WORKSPACE ACCESS'}</span><h2>{setup ? 'Create your vault' : invite ? 'Accept invitation' : 'Welcome back'}</h2><p className="muted">{setup ? 'Set up the first administrator with the token generated during installation.' : 'Sign in to your EnvVault workspace.'}</p>
      <form onSubmit={submit} className="form-stack">
        {!invite&&<label>Email address<input type="email" autoComplete="username" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@company.com"/></label>}
        <label>Password<input type="password" required minLength={setup ? 12 : 1} maxLength={128} autoComplete={setup ? 'new-password' : invite ? 'off' : 'current-password'} value={password} onChange={e=>setPassword(e.target.value)}/>{setup && <small>At least 12 characters; use a unique passphrase.</small>}</label>
        {invite&&!setup&&<label>Invitation token<input required minLength={64} maxLength={64} type="password" autoComplete="off" spellCheck={false} value={token} onChange={e=>setToken(e.target.value)}/><small>Existing account: use your current password. New account: choose at least 12 characters.</small></label>}
        {setup && <label>Setup token<input type="password" autoComplete="off" required minLength={64} maxLength={64} value={token} onChange={e=>setToken(e.target.value)} spellCheck={false}/><small>The ENVVAULT_SETUP_TOKEN from your server configuration.</small></label>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" type="submit" disabled={busy}>{busy ? 'Please wait…' : setup ? 'Create administrator' : invite ? 'Join project' : 'Sign in'}<Icon name="chevron"/></button>
        {!setup&&!invite&&oidcEnabled&&<button className="secondary" type="button" disabled={busy} onClick={sso}>Continue with single sign-on</button>}
        {!setup&&<button className="text-button" type="button" disabled={busy} onClick={()=>{setInvite(!invite);setPassword('');setToken('');setError('');}}>{invite?'Return to sign in':'Have an invitation?'}</button>}
        {setup && <button className="text-button" type="button" onClick={onRefresh}>Already configured? Refresh setup status</button>}
      </form><p className="auth-note"><Icon name="shield" width={16} height={16}/> Local credentials stay within your self-hosted instance.</p>
    </div></section>
  </main>;
}
