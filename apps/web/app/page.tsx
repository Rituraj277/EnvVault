'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage, type AuthStatus, type User } from '../lib/api';
import { AuthScreen } from '../components/auth-screen';
import { Dashboard } from '../components/dashboard';
import { Brand } from '../components/brand';

export default function Home() {
  const [status, setStatus] = useState<AuthStatus | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => { setStatus(null); setError(''); setRevision(v=>v+1); }, []);
  useEffect(() => {
    const controller = new AbortController();
    api<AuthStatus>('/auth/status', 'GET', undefined, controller.signal).then(value => {
      if (!controller.signal.aborted) setStatus(value);
    }).catch(err => { if (!controller.signal.aborted) setError(errorMessage(err)); });
    return () => controller.abort();
  }, [revision]);
  const authenticated = (user: User) => setStatus(previous => ({ setupRequired: false, user, oidcEnabled: previous?.oidcEnabled ?? false }));
  if (error) return <main className="startup"><Brand/><h1>Unable to connect</h1><p role="alert" className="error">{error}</p><button className="primary" type="button" onClick={refresh}>Try again</button></main>;
  if (!status) return <main className="startup"><Brand/><p className="muted" role="status">Connecting to your workspace…</p></main>;
  if (!status.user) return <AuthScreen setup={status.setupRequired} oidcEnabled={status.oidcEnabled} onAuthenticated={authenticated} onRefresh={refresh}/>;
  return <Dashboard user={status.user} onUnauthorized={refresh}/>;
}
