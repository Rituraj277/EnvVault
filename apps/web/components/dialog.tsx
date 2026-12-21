'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './icon';

export function Dialog({ title, description, children, onClose, busy }: { title: string; description?: string; children: ReactNode; onClose: () => void; busy: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, []);
  return <dialog ref={ref} className="dialog" aria-labelledby="dialog-title" onCancel={event => { event.preventDefault(); if (!busy) onClose(); }} onClick={event => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <div className="dialog-body">
      <div className="dialog-header"><div><h2 id="dialog-title">{title}</h2>{description && <p>{description}</p>}</div><button className="icon-btn" type="button" title="Close dialog" aria-label="Close dialog" onClick={onClose} disabled={busy}><Icon name="close"/></button></div>
      {children}
    </div>
  </dialog>;
}
