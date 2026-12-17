// Scroll view (UI-2), overview (UI-6), presenter window (UI-7), help overlay (UI-16).
import { useEffect, useRef, useState } from 'react';
import { RenderTree } from '../render/Render';
import { SlideContext } from '../render/context';
import { goTo, next, previous } from './navigation';
import { SHORTCUTS } from './shortcuts';
import { getState, setState, useStore } from './store';
import { SlideFooter } from './SlideView';

/** All slides as one document, with an outline. The slide at the top of the window is the position. */
export function ScrollView() {
  const doc = useStore((s) => s.doc)!;
  const current = useStore((s) => s.slide);
  const box = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  // After a jump, the target slide stays at the top while content above it changes size (a diagram
  // that finishes drawing). A scroll by the presenter ends the pin.
  const pinned = useRef<number | null>(null);
  const fromScroll = useRef(false);

  const scrollToSlide = (n: number) => {
    const el = box.current?.querySelector<HTMLElement>(`[data-slide="${n}"]`);
    if (el && box.current) box.current.scrollTop = el.offsetTop;
  };

  useEffect(() => {
    if (fromScroll.current) {
      fromScroll.current = false;
      return;
    }
    pinned.current = current;
    scrollToSlide(current);
  }, [current]);

  useEffect(() => {
    const ro = new ResizeObserver(() => {
      if (pinned.current !== null) scrollToSlide(pinned.current);
    });
    if (content.current) ro.observe(content.current);
    return () => ro.disconnect();
  }, []);

  const unpin = () => {
    pinned.current = null;
  };

  const onScroll = () => {
    const root = box.current;
    if (!root || pinned.current !== null) return;
    const articles = root.querySelectorAll<HTMLElement>('article[data-slide]');
    let at = 1;
    for (const a of articles) {
      if (a.offsetTop - root.scrollTop <= 80) at = Number(a.dataset.slide);
      else break;
    }
    if (at !== getState().slide) {
      fromScroll.current = true;
      goTo(at, 0);
    }
  };

  return (
    <div className="cs-scroll-view">
      <nav className="cs-outline" aria-label="Outline">
        <ol>
          {doc.slides.map((s) => (
            <li key={s.index}>
              <button type="button" className={s.index === current ? 'active' : ''} onClick={() => goTo(s.index, 0)} aria-current={s.index === current ? 'true' : undefined}>
                <span className="cs-outline-no">{s.index}</span> {s.title}
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <div className="cs-scroll-doc" ref={box} onScroll={onScroll} onWheel={unpin} onTouchStart={unpin} onPointerDown={unpin} onKeyDown={unpin}>
        <div ref={content}>
          {doc.slides.map((s) => (
            <SlideContext.Provider key={s.index} value={{ step: s.steps, mode: 'scroll', slide: s.index }}>
              <article className="cs-slide cs-slide-in-doc" data-slide={s.index} aria-label={s.title}>
                <RenderTree tree={s.content} />
              </article>
            </SlideContext.Provider>
          ))}
        </div>
      </div>
      <SlideFooter />
    </div>
  );
}

export function Overview() {
  const doc = useStore((s) => s.doc)!;
  const current = useStore((s) => s.slide);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector('.cs-ov-card.active')?.scrollIntoView({ block: 'nearest' });
  }, [current]);
  return (
    <div className="cs-overlay cs-overview" role="dialog" aria-label="Overview" aria-modal="true" ref={ref}>
      <div className="cs-ov-head">
        <strong>Overview</strong> <span className="cs-muted">{doc.slides.length} slides · click a slide, or press Esc</span>
      </div>
      <div className="cs-ov-grid">
        {doc.slides.map((s) => (
          <button
            key={s.index}
            type="button"
            className={`cs-ov-card${s.index === current ? ' active' : ''}`}
            onClick={() => {
              goTo(s.index, 0);
              setState({ overlay: null });
            }}
            aria-label={`Slide ${s.index}: ${s.title}`}
          >
            <span className="cs-ov-title">
              <span className="cs-outline-no">{s.index}</span> {s.title}
            </span>
            <span className="cs-ov-thumb" aria-hidden>
              <SlideContext.Provider value={{ step: s.steps, mode: 'preview', slide: s.index }}>
                <span className="cs-slide cs-ov-slide">
                  <RenderTree tree={s.content} />
                </span>
              </SlideContext.Provider>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function HelpOverlay() {
  return (
    <div className="cs-overlay" role="dialog" aria-label="Keyboard shortcuts" aria-modal="true" onClick={() => setState({ overlay: null })}>
      <div className="cs-overlay-panel cs-help" onClick={(e) => e.stopPropagation()}>
        <h2>Keyboard shortcuts</h2>
        <table>
          <tbody>
            {SHORTCUTS.map((r) => (
              <tr key={r.action}>
                <td>
                  {r.keys.map((k, i) => (
                    <span key={k}>
                      {i ? ' ' : ''}
                      <kbd>{k}</kbd>
                    </span>
                  ))}
                </td>
                <td>{r.action}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="cs-muted">Keys do not act while the focus is in a terminal, an editable command, or a search field. Press Esc to leave the field.</p>
      </div>
    </div>
  );
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function Timer() {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [kept, setKept] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const ms = kept + (startedAt ? now - startedAt : 0);
  const sec = Math.floor(ms / 1000);
  const text = `${pad(Math.floor(sec / 60))}:${pad(sec % 60)}`;
  const clock = new Date(now);
  return (
    <div className="cs-pr-time">
      <span className="cs-pr-timer" data-testid="timer">
        {text}
      </span>
      <button
        type="button"
        className="cs-btn"
        onClick={() => {
          if (startedAt) {
            setKept(kept + Date.now() - startedAt);
            setStartedAt(null);
          } else setStartedAt(Date.now());
        }}
        data-testid="timer-toggle"
      >
        {startedAt ? 'Pause' : 'Start'}
      </button>
      <button
        type="button"
        className="cs-btn"
        onClick={() => {
          setKept(0);
          setStartedAt(startedAt ? Date.now() : null);
        }}
      >
        Reset
      </button>
      <span className="cs-pr-clock" data-testid="clock">
        {pad(clock.getHours())}:{pad(clock.getMinutes())}
      </span>
    </div>
  );
}

/** The presenter window: notes, next slide, timer, clock (UI-7). It renders no blocks, so it starts nothing. */
export function PresenterView() {
  const doc = useStore((s) => s.doc)!;
  const slideNo = useStore((s) => s.slide);
  const step = useStore((s) => s.step);
  const slide = doc.slides[slideNo - 1];
  const nextSlide = doc.slides[slideNo];
  const upNext = slide && step < slide.steps ? `Step ${step + 1} of ${slide.steps} on this slide` : nextSlide ? nextSlide.title : 'End of the demo';
  return (
    <main className="cs-presenter">
      <header className="cs-pr-head">
        <span className="cs-pr-pos" data-testid="presenter-position">
          Slide {slideNo} of {doc.slides.length}
          {slide && slide.steps ? ` · step ${step} of ${slide.steps}` : ''}
        </span>
        <Timer />
      </header>
      <section className="cs-pr-now">
        <h1 data-testid="presenter-title">{slide?.title}</h1>
        <div className="cs-pr-notes" data-testid="presenter-notes">
          {slide?.notes ? (
            <SlideContext.Provider value={{ step: slide.steps, mode: 'notes', slide: slide.index }}>
              <RenderTree tree={slide.notes} />
            </SlideContext.Provider>
          ) : (
            <p className="cs-muted">No notes for this slide.</p>
          )}
        </div>
      </section>
      <footer className="cs-pr-foot">
        <button type="button" className="cs-btn" onClick={previous} aria-label="Previous">
          ‹ Previous
        </button>
        <span className="cs-pr-next" data-testid="presenter-next">
          Next: <strong>{upNext}</strong>
        </span>
        <button type="button" className="cs-btn cs-btn-primary" onClick={next} aria-label="Next">
          Next ›
        </button>
      </footer>
    </main>
  );
}
