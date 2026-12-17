// Application shell: connection, document loading, live reload, views, overlays.
import { useEffect } from 'react';
import type { DemoDocument } from '../../shared/model';
import { DiagnosticsOverlay, DiagnosticList } from './Diagnostics';
import { handleKey } from './keyboard';
import { clampPosition, goTo, isPresenter, readHash, startSync } from './navigation';
import { HelpOverlay, Overview, PresenterView, ScrollView } from './views';
import { trackPointer } from './shortcuts';
import { SlideView } from './SlideView';
import { getState, initialTheme, setState, useStore } from './store';
import { Connection, wsUrl } from './ws';
import { setConnection } from './connection';
import { installRunHandler } from './runs';
import '../blocks/Run';
import '../blocks/Diff';
import '../blocks/Terminal';

async function loadDocument(): Promise<void> {
  const res = await fetch('/api/document', { headers: { accept: 'application/json' } });
  if (!res.ok) return;
  const doc = (await res.json()) as DemoDocument;
  const prev = getState().doc;
  if (!prev) initialTheme(doc);
  setState({ doc });
  if (!prev) {
    startSync();
    const h = readHash();
    // The presenter window takes its position from the main window (UI-7).
    if (isPresenter()) clampPosition();
    else if (h) goTo(h.slide, h.step);
    else goTo(1, 0);
  } else clampPosition();
  // Show the overlay for a new revision with errors (UI-13).
  const hasErrors = doc.diagnostics.some((d) => d.severity === 'error');
  if (hasErrors && getState().diagnosticsDismissed !== doc.revision && getState().overlay === null) {
    setState({ overlay: 'diagnostics' });
  }
  if (!hasErrors && getState().overlay === 'diagnostics') setState({ overlay: null });
}

export function App() {
  const doc = useStore((s) => s.doc);
  const overlay = useStore((s) => s.overlay);
  const theme = useStore((s) => s.theme);
  const fontScale = useStore((s) => s.fontScale);
  const view = useStore((s) => s.view);

  useEffect(() => {
    const conn = new Connection(wsUrl());
    setConnection(conn);
    installRunHandler();
    const offState = conn.onState((connection) => setState({ connection }));
    const offMsg = conn.onMessage((msg) => {
      if (msg.type === 'hello' || msg.type === 'doc.changed') void loadDocument();
    });
    conn.start();
    const onHash = () => {
      const h = readHash();
      if (h && !isPresenter()) goTo(h.slide, h.step);
    };
    window.addEventListener('hashchange', onHash);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('mouseover', trackPointer);
    return () => {
      window.removeEventListener('mouseover', trackPointer);
      offState();
      offMsg();
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('keydown', handleKey);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    document.documentElement.style.setProperty('--scale', String(fontScale));
  }, [fontScale]);
  useEffect(() => {
    if (doc) document.title = doc.meta.title;
  }, [doc]);

  if (!doc) {
    return (
      <main className="cs-empty">
        <p className="cs-status" data-state={getState().connection}>
          Loading…
        </p>
      </main>
    );
  }
  if (isPresenter() && doc.slides.length > 0) return <PresenterView />;
  return (
    <>
      {doc.slides.length === 0 ? <EmptyDocument doc={doc} /> : view === 'scroll' ? <ScrollView /> : <SlideView />}
      {overlay === 'diagnostics' ? <DiagnosticsOverlay /> : null}
      {overlay === 'overview' && doc.slides.length > 0 ? <Overview /> : null}
      {overlay === 'help' ? <HelpOverlay /> : null}
    </>
  );
}

/** A file with a fatal error and no valid earlier version still gives a page with the diagnostics (NFR-11). */
function EmptyDocument({ doc }: { doc: DemoDocument }) {
  return (
    <main className="cs-empty">
      <h1>{doc.meta.title}</h1>
      {doc.diagnostics.length ? (
        <>
          <p>The demo file has errors. Correct them; the page updates when you save the file.</p>
          <DiagnosticList items={doc.diagnostics} />
        </>
      ) : (
        <p>The demo file has no slides yet. Write a heading and some text, then save the file.</p>
      )}
    </main>
  );
}
