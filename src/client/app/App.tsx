import { useEffect, useState } from 'react';
import type { DemoDocument } from '../../shared/model';
import { Connection, type ConnectionState, wsUrl } from './ws';

export function App() {
  const [state, setState] = useState<ConnectionState>('connecting');
  const [doc, setDoc] = useState<DemoDocument | null>(null);

  useEffect(() => {
    const conn = new Connection(wsUrl());
    const offState = conn.onState(setState);
    const offMsg = conn.onMessage((msg) => {
      if (msg.type === 'hello' || msg.type === 'doc.changed') {
        void fetch('/api/document', { headers: { accept: 'application/json' } })
          .then((r) => r.json() as Promise<DemoDocument>)
          .then(setDoc);
      }
    });
    conn.start();
    return () => {
      offState();
      offMsg();
    };
  }, []);

  return (
    <main className="cs-shell">
      <h1>{doc?.meta.title ?? 'Codestage'}</h1>
      <p className="cs-status" data-state={state}>
        {state}
      </p>
    </main>
  );
}
