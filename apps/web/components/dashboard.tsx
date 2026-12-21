'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError, errorMessage, type User, type Project, type Environment, type Secret } from '../lib/api';
import { Brand } from './brand';
import { Icon } from './icon';
import { ResourceDialog, type Operation } from './resource-dialog';
import { AccountSecurity } from './account-security';
import { ImportSecrets } from './import-secrets';
import { V2Tools, type ToolMode } from './v2-tools';

type LoadState<T> = { data: T[]; busy: boolean; error: string };
const empty = <T,>(): LoadState<T> => ({ data: [], busy: false, error: '' });
function useResource<T>(path: string | null, revision: number, onUnauthorized: () => void) {
  const [state, setState] = useState<LoadState<T> & { path: string | null; revision: number }>({ ...empty<T>(), path: null, revision: -1 });
  useEffect(() => {
    if (!path) { setState({ ...empty<T>(), path: null, revision }); return; }
    const controller = new AbortController();
    setState({ ...empty<T>(), path, revision, busy: true });
    api<T[]>(path, 'GET', undefined, controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ data, busy: false, error: '', path, revision });
    }).catch(err => {
      if (controller.signal.aborted) return;
      if (err instanceof ApiError && err.status === 401) onUnauthorized();
      setState({ ...empty<T>(), error: errorMessage(err), path, revision });
    });
    return () => controller.abort();
  }, [path, revision, onUnauthorized]);
  return state.path === path && state.revision === revision ? state : { ...empty<T>(), busy: Boolean(path), path, revision };
}
function dateLabel(value: string) { return new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); }

export function Dashboard({ user, onUnauthorized }: { user: User; onUnauthorized: () => void }) {
  const [revision, setRevision] = useState(0);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [environmentId, setEnvironmentId] = useState<string | null>(null);
  const [tool, setTool] = useState<{mode:ToolMode;secret?:Secret}|null>(null);
  const [operation, setOperation] = useState<Operation | null>(null);
  const [query, setQuery] = useState('');
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [sidebar, setSidebar] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const revealTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const actionController = useRef<AbortController | null>(null);
  const projects = useResource<Project>('/projects', revision, onUnauthorized);
  const environments = useResource<Environment>(projectId ? `/projects/${projectId}/environments` : null, revision, onUnauthorized);
  const secrets = useResource<Secret>(environmentId ? `/environments/${environmentId}/secrets` : null, revision, onUnauthorized);
  const project = projects.data.find(item => item.id === projectId);
  const environment = environments.data.find(item => item.id === environmentId);
  const owner=project?.role==='OWNER';
  const writable=owner||(project?.role==='EDITOR'&&!environment?.ownerOnlyWrites);

  const hideAll = useCallback(() => {
    actionController.current?.abort(); actionController.current = null;
    if (revealTimer.current) clearTimeout(revealTimer.current);
    revealTimer.current = null; setRevealed({}); setPending(null);
  }, []);
  useEffect(() => { hideAll(); setQuery(''); setActionError(''); }, [projectId, environmentId, revision, hideAll]);
  useEffect(() => {
    const hide = () => { if (document.visibilityState !== 'visible') hideAll(); };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', hideAll);
    return () => { document.removeEventListener('visibilitychange', hide); window.removeEventListener('pagehide', hideAll); actionController.current?.abort(); if (revealTimer.current) clearTimeout(revealTimer.current); };
  }, [hideAll]);
  useEffect(() => {
    if (!projects.busy && !projects.error && projects.data.length && !projects.data.some(item => item.id === projectId)) setProjectId(projects.data[0]!.id);
    if (!projects.busy && !projects.error && !projects.data.length && projectId) { setProjectId(null); setEnvironmentId(null); }
  }, [projects, projectId]);
  useEffect(() => {
    if (!environments.busy && !environments.error && environments.data.length && !environments.data.some(item => item.id === environmentId)) {
      setEnvironmentId(environments.data.find(item => item.name === 'development')?.id ?? environments.data[0]!.id);
    }
    if (!environments.busy && !environments.error && !environments.data.length && environmentId) setEnvironmentId(null);
  }, [environments, environmentId]);
  useEffect(() => { if (!notice) return; const timer = setTimeout(()=>setNotice(''), 4000); return () => clearTimeout(timer); }, [notice]);

  function chooseProject(id: string) { hideAll(); setEnvironmentId(null); setProjectId(id); setTool(null); setImportOpen(false); setSidebar(false); }
  function chooseEnvironment(id: string) { hideAll(); setTool(null); setImportOpen(false); setEnvironmentId(id); }
  function refresh() { hideAll(); setRevision(v => v + 1); }
  function openTool(mode:ToolMode,secret?:Secret){hideAll();setTool({mode,secret});}
  function open(op: Operation) { hideAll(); setOperation(op); }
  function success(op: Operation, result: unknown) {
    setOperation(null); hideAll(); setActionError('');
    if (op.kind === 'project' && !op.item) { setProjectId((result as Project).id); setEnvironmentId(null); }
    if (op.kind === 'environment' && !op.item) setEnvironmentId((result as Environment).id);
    if (op.kind === 'delete-project') { setProjectId(null); setEnvironmentId(null); }
    if (op.kind === 'delete-environment') setEnvironmentId(null);
    setNotice(op.kind.startsWith('delete-') ? 'Deleted successfully.' : 'Changes saved.');
    setRevision(v => v + 1);
  }
  async function reveal(secret: Secret) {
    if (Object.hasOwn(revealed, secret.id)) { hideAll(); return; }
    hideAll(); setActionError('');
    const controller = new AbortController(); actionController.current = controller; setPending(secret.id);
    try {
      const result = await api<{ value: string }>(`/environments/${secret.environmentId}/secrets/${secret.id}/reveal`, 'POST', undefined, controller.signal);
      if (controller.signal.aborted) return;
      setRevealed({ [secret.id]: result.value });
      revealTimer.current = setTimeout(hideAll, Math.max(0, Math.min(30000, secret.expiresAt ? Date.parse(secret.expiresAt)-Date.now() : 30000)));
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof ApiError && err.status === 401) onUnauthorized();
      else setActionError(errorMessage(err));
    } finally { if (!controller.signal.aborted) setPending(null); }
  }
  async function copy(secret: Secret) {
    if (!Object.hasOwn(revealed, secret.id)) return;
    try { await navigator.clipboard.writeText(revealed[secret.id]!); setNotice('Copied to clipboard. Clear it when finished.'); hideAll(); }
    catch { setActionError('Clipboard access is unavailable in this browser. Reveal and select the value manually.'); }
  }
  async function logout() {
    hideAll(); setLoggingOut(true); setActionError('');
    try { await api('/auth/logout', 'POST'); onUnauthorized(); }
    catch (err) { setActionError(errorMessage(err)); }
    finally { setLoggingOut(false); }
  }
  const visibleSecrets = secrets.data.filter(secret => secret.name.toLowerCase().includes(query.toLowerCase()));
  return <div className="workspace">
    <aside className={`sidebar ${sidebar ? 'sidebar-open' : ''}`}>
      <Brand/>
      <div className="workspace-label"><span className="workspace-avatar">E</span><div><strong>Personal workspace</strong><small>Self-hosted instance</small></div></div>
      <div className="sidebar-section"><div className="sidebar-heading"><span>PROJECTS</span><button className="icon-btn" type="button" aria-label="Create project" title="Create project" onClick={()=>open({ kind: 'project' })}><Icon name="plus"/></button></div>
        {projects.busy && <p className="sidebar-empty">Loading projects…</p>}
        {!projects.busy && !projects.error && !projects.data.length && <p className="sidebar-empty">No projects yet.</p>}
        {projects.error && <p className="sidebar-empty">{projects.error}</p>}
        <nav aria-label="Projects">{projects.data.map(item=><button key={item.id} type="button" className={`project-link ${item.id === projectId ? 'selected' : ''}`} onClick={()=>chooseProject(item.id)} aria-pressed={item.id === projectId}><Icon name="folder"/><span>{item.name}</span><span className="project-count">{item._count.environments}</span></button>)}</nav>
        <button className="new-project" type="button" onClick={()=>open({ kind: 'project' })}><Icon name="plus"/> New project</button>
      </div>
      <div className="sidebar-bottom"><div className="instance"><Icon name="shield"/><div><strong>Encrypted storage</strong><small>AES-256-GCM</small></div></div><div className="user-info"><span className="user-avatar">{user.email.slice(0,1).toUpperCase()}</span><div><strong title={user.email}>{user.email}</strong><small>Workspace account</small></div><button type="button" className="icon-btn" title="Sign out" aria-label="Sign out" disabled={loggingOut} onClick={logout}><Icon name="logout"/></button></div><button type="button" className="secondary compact account-button" onClick={()=>{hideAll();setSidebar(false);setAccountOpen(true);}}>Account security</button><small className="version">ENVVAULT V4.0.0</small></div>
    </aside>
    {sidebar && <button type="button" className="sidebar-overlay" aria-label="Close navigation" onClick={()=>setSidebar(false)}/>}
    <main className="main-panel">
      <header className="topbar"><button className="icon-btn mobile-menu" type="button" aria-label="Open navigation" onClick={()=>setSidebar(!sidebar)}><Icon name="menu"/></button><div className="breadcrumbs"><span>Workspace</span><Icon name="chevron" width={14} height={14}/><strong>{project?.name ?? 'Projects'}</strong>{environment && <><Icon name="chevron" width={14} height={14}/><span>{environment.name}</span></>}</div><button className="secondary compact" type="button" onClick={refresh}><Icon name="refresh"/> <span>Refresh</span></button></header>
      <div className="content">
        {actionError && <p role="alert" className="error">{actionError}</p>}
        {projects.error && <p role="alert" className="error">{projects.error}</p>}
        {!project && !projects.busy && !projects.error && <section className="welcome"><div className="empty-icon"><Icon name="folder" width={32} height={32}/></div><span className="eyebrow">YOUR WORKSPACE</span><h1>Start with a project.</h1><p>Organize application secrets into isolated development, staging and production environments.</p><button className="primary" type="button" onClick={()=>open({kind:'project'})}><Icon name="plus"/> Create project</button></section>}
        {projects.busy && <p className="muted loading" role="status">Loading workspace…</p>}
        {project && <>
          <section className="project-header"><div><div className="eyebrow"><Icon name="folder" width={15} height={15}/> PROJECT</div><h1>{project.name}</h1><p>{project.description || 'Manage your application environments and secrets.'}</p></div><div className="actions"><span className="role-pill">{project.role}</span>{owner&&<><button type="button" className="secondary compact" onClick={()=>openTool('team')}>Team</button><button type="button" className="secondary compact" onClick={()=>openTool('audit')}>Audit</button><button type="button" className="secondary compact" onClick={()=>open({kind:'project',item:project})}><Icon name="edit"/> Edit</button><button type="button" className="icon-btn outline" aria-label="Delete project" title="Delete project" onClick={()=>open({kind:'delete-project',item:project})}><Icon name="trash"/></button></>}</div></section>
          <section className="summary-grid" aria-label="Project summary"><div className="metric"><span><Icon name="layers"/> Environments</span><strong>{project._count.environments}</strong><small>Isolated configuration scopes</small></div><div className="metric"><span><Icon name="key"/> Selected environment</span><strong>{environment?._count.secrets ?? '—'}</strong><small>{environment ? `Secrets in ${environment.name}` : 'No environment selected'}</small></div><div className="metric"><span><Icon name="shield"/> Encryption</span><strong className="metric-text">AES-256-GCM</strong><small>Server-side authenticated encryption</small></div></section>
          <section className="environment-bar"><div><h2>Environments</h2><p>Choose a configuration scope.</p></div><button className="secondary compact" type="button" disabled={!owner} onClick={()=>open({kind:'environment',projectId:project.id})}><Icon name="plus"/> Environment</button></section>
          {environments.error && <p className="error" role="alert">{environments.error}</p>}
          {environments.busy && <p role="status" className="muted">Loading environments…</p>}
          <div className="environment-tabs" aria-label="Environments">{environments.data.map(item=><button type="button" key={item.id} aria-pressed={item.id===environmentId} className={`env-tab ${item.id===environmentId?'active':''}`} onClick={()=>chooseEnvironment(item.id)}><span className={`env-dot ${item.name==='production'?'production':item.name==='staging'?'staging':''}`}/>{item.ownerOnlyWrites&&<Icon name="shield" width={13} height={13}/>}{item.name}<small>{item._count.secrets}</small></button>)}</div>
          {!environment && !environments.busy && !environments.error && <div className="empty-panel"><Icon name="layers" width={25} height={25}/><h3>No environments</h3><p>Create an environment to start storing secrets.</p></div>}
          {environment && <section className="secret-panel" aria-label="Environment secrets"><div className="panel-header"><div><span className="eyebrow">ENVIRONMENT SECRETS</span><h2>{environment.name}<span className="count-badge">{environment._count.secrets}</span></h2><p>{environment.ownerOnlyWrites ? 'Protected: only the owner can modify secrets.' : 'Values remain hidden until explicitly revealed.'}</p></div><div className="actions">{owner&&<button className="secondary compact" type="button" onClick={()=>openTool('tokens')}>Service tokens</button>}{writable&&<button className="secondary compact" type="button" onClick={()=>{hideAll();setImportOpen(true);}}>Import .env</button>}<button disabled={!owner} type="button" className="icon-btn outline" aria-label="Environment settings" title="Environment settings" onClick={()=>open({kind:'environment',projectId:project.id,item:environment})}><Icon name="edit"/></button><button type="button" className="icon-btn outline" disabled={!owner} aria-label="Delete environment" title="Delete environment" onClick={()=>open({kind:'delete-environment',projectId:project.id,item:environment})}><Icon name="trash"/></button><button type="button" className="primary compact" disabled={!writable} onClick={()=>open({kind:'secret',environmentId:environment.id})}><Icon name="plus"/> Add secret</button></div></div>
          <div className="table-toolbar"><label className="search"><Icon name="search"/><input aria-label="Search variable names" placeholder="Search variables…" value={query} onChange={e=>{hideAll();setQuery(e.target.value);}}/></label><button type="button" className="text-button" disabled={Object.keys(revealed).length===0 && pending===null} onClick={hideAll}><Icon name="eye-off"/> Hide all</button></div>
          {secrets.error && <p className="error panel-error" role="alert">{secrets.error}</p>}
          {secrets.busy && <p className="muted loading" role="status">Loading secrets…</p>}
          {!secrets.busy && !secrets.error && visibleSecrets.length===0 && <div className="empty-panel"><div className="empty-icon"><Icon name="key" width={25} height={25}/></div><h3>{query?'No matching variables':'No secrets yet'}</h3><p>{query?'Try another variable name.':'Add a variable to this environment. Its value is encrypted before storage.'}</p>{!query && <button className="secondary compact" type="button" disabled={!writable} onClick={()=>open({kind:'secret',environmentId:environment.id})}><Icon name="plus"/> Add first secret</button>}</div>}
          {visibleSecrets.length>0 && <div className="table-scroll"><table><thead><tr><th scope="col">VARIABLE</th><th scope="col">VALUE</th><th scope="col">UPDATED</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead><tbody>{visibleSecrets.map(secret=>{const isRevealed=Object.hasOwn(revealed,secret.id);return <tr key={secret.id}><td><code className="secret-name">{secret.name}</code><small className="secret-revision">v{secret.revision}{secret.expiresAt&&<span className={Date.parse(secret.expiresAt)<=Date.now()?'expired-label':''}> · {Date.parse(secret.expiresAt)<=Date.now()?'Expired':`Expires ${dateLabel(secret.expiresAt)}`}</span>}{secret.rotationDays&&Date.now()>=new Date(secret.rotatedAt).getTime()+secret.rotationDays*86400000?' · Rotation due':''}</small></td><td><div className="value-cell">{isRevealed ? <pre className="revealed-value" tabIndex={0}>{revealed[secret.id] || '(empty value)'}</pre> : <span className="masked" aria-label="Hidden secret">••••••••••••</span>}</div></td><td className="updated">{dateLabel(secret.updatedAt)}</td><td><div className="row-actions"><button type="button" className="icon-btn" title={isRevealed?'Hide value':'Reveal for 30 seconds'} aria-label={`${isRevealed?'Hide':'Reveal'} ${secret.name}`} disabled={pending!==null||(!isRevealed&&Boolean(secret.expiresAt&&Date.parse(secret.expiresAt)<=Date.now()))} onClick={()=>reveal(secret)}><Icon name={isRevealed?'eye-off':'eye'}/></button><button type="button" className="icon-btn" aria-label={`Copy ${secret.name}`} title="Copy revealed value" disabled={!isRevealed} onClick={()=>copy(secret)}><Icon name="copy"/></button><button type="button" className="secondary compact" onClick={()=>openTool('history',secret)}>History</button><button disabled={!writable} type="button" className="icon-btn" title="Replace value" aria-label={`Replace ${secret.name}`} onClick={()=>open({kind:'secret',environmentId:environment.id,item:secret})}><Icon name="edit"/></button><button type="button" className="icon-btn delete-action" disabled={!writable} title="Delete secret" aria-label={`Delete ${secret.name}`} onClick={()=>open({kind:'delete-secret',environmentId:environment.id,item:secret})}><Icon name="trash"/></button></div></td></tr>;})}</tbody></table></div>}
          <div className="panel-footer"><Icon name="shield" width={16} height={16}/> Secret values are not included in list responses. Revealed values hide automatically after 30 seconds.</div></section>}
        </>}
        <footer className="workspace-footer"><span>EnvVault · Self-hosted secret workspace</span><span>V4.0.0</span></footer>
      </div>
    </main>
    {accountOpen && <AccountSecurity onClose={()=>setAccountOpen(false)} onSignedOut={onUnauthorized}/>}
    {importOpen && environment && writable && <ImportSecrets environmentId={environment.id} environmentName={environment.name} onClose={()=>setImportOpen(false)} onDone={(count)=>{setImportOpen(false);setNotice(`${count} variables imported.`);refresh();}}/>}
    {tool && project && <V2Tools key={`${tool.mode}:${project.id}:${environment?.id}:${tool.secret?.id}`} mode={tool.mode} project={project} environment={environment} secret={tool.secret} onClose={()=>setTool(null)} onChanged={()=>{setTool(null);refresh();}} onUnauthorized={onUnauthorized}/>}
    {operation && <ResourceDialog operation={operation} onClose={()=>setOperation(null)} onSuccess={success} onUnauthorized={onUnauthorized}/>}
    {notice && <div className="toast" role="status"><Icon name="check"/>{notice}<button className="icon-btn" type="button" aria-label="Dismiss message" onClick={()=>setNotice('')}><Icon name="close"/></button></div>}
  </div>;
}
