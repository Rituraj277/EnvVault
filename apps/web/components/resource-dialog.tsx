'use client';
import { useState, type FormEvent } from 'react';
import type { Environment, Project, Secret } from '../lib/api';
import { api, errorMessage } from '../lib/api';
import { Dialog } from './dialog';

export type Operation =
  | { kind: 'project'; item?: Project }
  | { kind: 'environment'; projectId: string; item?: Environment }
  | { kind: 'secret'; environmentId: string; item?: Secret }
  | { kind: 'delete-project'; item: Project }
  | { kind: 'delete-environment'; projectId: string; item: Environment }
  | { kind: 'delete-secret'; environmentId: string; item: Secret };

export function ResourceDialog({ operation, onClose, onSuccess, onUnauthorized }: { operation: Operation; onClose: () => void; onSuccess: (op: Operation, result: unknown) => void; onUnauthorized: () => void }) {
  const [name, setName] = useState(operation.item?.name ?? '');
  const [description, setDescription] = useState(operation.kind === 'project' ? operation.item?.description ?? '' : '');
  const [value, setValue] = useState('');
  const [ownerOnlyWrites, setOwnerOnlyWrites] = useState(operation.kind === 'environment' ? operation.item?.ownerOnlyWrites ?? false : false);
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const deletion = operation.kind.startsWith('delete-');
  const noun = operation.kind.replace('delete-', '');
  const title = deletion ? `Delete ${noun}` : operation.item ? `Edit ${noun}` : `New ${noun}`;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      let result: unknown;
      switch (operation.kind) {
        case 'project': result = await api(operation.item ? `/projects/${operation.item.id}` : '/projects', operation.item ? 'PATCH' : 'POST', { name, description }); break;
        case 'environment': result = await api(`/projects/${operation.projectId}/environments${operation.item ? `/${operation.item.id}` : ''}`, operation.item ? 'PATCH' : 'POST', { name, ownerOnlyWrites }); break;
        case 'secret': result = await api(`/environments/${operation.environmentId}/secrets${operation.item ? `/${operation.item.id}` : ''}`, operation.item ? 'PATCH' : 'POST', operation.item ? { value, expectedRevision: operation.item.revision } : { name, value }); break;
        case 'delete-project': result = await api(`/projects/${operation.item.id}`, 'DELETE'); break;
        case 'delete-environment': result = await api(`/projects/${operation.projectId}/environments/${operation.item.id}`, 'DELETE'); break;
        case 'delete-secret': result = await api(`/environments/${operation.environmentId}/secrets/${operation.item.id}`, 'DELETE'); break;
      }
      setValue(''); onSuccess(operation, result);
    } catch (err) {
      if (err && typeof err === 'object' && 'status' in err && err.status === 401) onUnauthorized();
      else setError(errorMessage(err));
    } finally { setBusy(false); }
  }
  const requiresName = operation.kind === 'delete-project' || operation.kind === 'delete-environment';
  return <Dialog title={title} busy={busy} onClose={onClose} description={deletion ? 'This action cannot be undone.' : operation.kind === 'secret' ? 'Secret values are encrypted before they are written to storage.' : undefined}>
    <form className="form-stack" onSubmit={submit}>
      {deletion ? <><p className="delete-warning">Permanently delete <strong>{name}</strong>{requiresName ? ' and all nested secrets' : ''}?</p>{requiresName && <label>Type the name to confirm<input value={confirmation} onChange={e=>setConfirmation(e.target.value)} autoComplete="off" required/></label>}</> : <>
        {!(operation.kind === 'secret' && operation.item) && <label>{operation.kind === 'secret' ? 'Variable name' : 'Name'}<input autoFocus required maxLength={operation.kind === 'secret' ? 128 : operation.kind === 'environment' ? 64 : 80} pattern={operation.kind === 'secret' ? '[A-Za-z_][A-Za-z0-9_]*' : operation.kind === 'environment' ? '[a-z0-9][a-z0-9_\\-]*' : undefined} value={name} spellCheck={false} onChange={e=>setName(e.target.value)} placeholder={operation.kind === 'secret' ? 'DATABASE_URL' : operation.kind === 'environment' ? 'preview' : 'Application name'} autoComplete="off"/></label>}
        {operation.kind === 'environment' && <><label className="check-row"><input type="checkbox" checked={ownerOnlyWrites} onChange={e=>setOwnerOnlyWrites(e.target.checked)}/> Protect environment writes</label><small className="muted">Only the project owner can create, replace, import, roll back or delete secrets when enabled. Existing read permissions and service tokens are unchanged.</small></>}
        {operation.kind === 'project' && <label>Description<textarea value={description} onChange={e=>setDescription(e.target.value)} maxLength={500} rows={3} placeholder="What is this project used for?"/></label>}
        {operation.kind === 'secret' && <>{operation.item && <div className="fixed-name">{operation.item.name}</div>}<label>{operation.item ? 'Replacement value' : 'Value'}<textarea autoFocus={Boolean(operation.item)} className="secret-input" value={value} onChange={e=>setValue(e.target.value)} maxLength={16384} rows={4} spellCheck={false} autoComplete="off" autoCorrect="off" autoCapitalize="none"/><small>Multiline and empty values are supported. Maximum 16 KiB.</small></label></>}
      </>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dialog-actions"><button type="button" className="secondary" onClick={onClose} disabled={busy}>Cancel</button><button type="submit" className={deletion ? 'danger' : 'primary'} disabled={busy || (requiresName && confirmation !== name)}>{busy ? 'Saving…' : deletion ? 'Delete permanently' : 'Save changes'}</button></div>
    </form>
  </Dialog>;
}
