// Slide view (UI-1, UI-3, UI-17): one slide, controls, "slide N of M".
import { SetupControl } from './Setup';
import { openPresenter, setFontScale, toggleOverlay, toggleTheme, toggleView } from './shortcuts';
import { useEffect, useRef } from 'react';
import { RenderTree } from '../render/Render';
import { SlideContext } from '../render/context';
import { next, previous } from './navigation';
import { setState, useStore } from './store';

export function SlideView() {
  const doc = useStore((s) => s.doc)!;
  const slideNo = useStore((s) => s.slide);
  const step = useStore((s) => s.step);
  const slide = doc.slides[slideNo - 1];
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [slideNo]);
  if (!slide) return null;
  return (
    <div className="cs-slide-view">
      <div className="cs-slide-scroll" ref={scroller}>
        <SlideContext.Provider value={{ step, mode: 'slide', slide: slide.index }}>
          <article className="cs-slide" data-slide={slide.index} aria-label={slide.title}>
            <RenderTree tree={slide.content} />
          </article>
        </SlideContext.Provider>
      </div>
      <SlideFooter />
    </div>
  );
}

export function SlideFooter() {
  const doc = useStore((s) => s.doc)!;
  const slideNo = useStore((s) => s.slide);
  const step = useStore((s) => s.step);
  const conn = useStore((s) => s.connection);
  const view = useStore((s) => s.view);
  const fontScale = useStore((s) => s.fontScale);
  const slide = doc.slides[slideNo - 1];
  const errors = doc.diagnostics.filter((d) => d.severity === 'error').length;
  const warnings = doc.diagnostics.length - errors;
  return (
    <footer className="cs-footer">
      <span className="cs-footer-title" title={doc.file}>
        {doc.meta.title}
      </span>
      <span className="cs-footer-nav">
        <button type="button" className="cs-icon-btn" onClick={previous} title="Previous (←)" aria-label="Previous">
          ‹
        </button>
        <span className="cs-position" data-testid="position">
          slide {slideNo} of {doc.slides.length}
          {slide && slide.steps > 0 ? (
            <span className="cs-steps" aria-label={`step ${step} of ${slide.steps}`}>
              {Array.from({ length: slide.steps }, (_, i) => (
                <span key={i} className={`cs-dot${i < step ? ' on' : ''}`} />
              ))}
            </span>
          ) : null}
        </span>
        <button type="button" className="cs-icon-btn" onClick={next} title="Next (→)" aria-label="Next">
          ›
        </button>
      </span>
      <span className="cs-footer-right">
        <SetupControl />
        <span className="cs-tools" role="toolbar" aria-label="View">
          <button type="button" className="cs-icon-btn" onClick={() => toggleOverlay('overview')} title="Overview (o)" aria-label="Overview">
            ▦
          </button>
          <button type="button" className="cs-icon-btn" onClick={toggleView} title={view === 'slides' ? 'Scroll view (v)' : 'Slide view (v)'} aria-label="Switch view" data-testid="view-toggle">
            {view === 'slides' ? '☰' : '▭'}
          </button>
          <button type="button" className="cs-icon-btn" onClick={openPresenter} title="Presenter window (p)" aria-label="Presenter window">
            ⧉
          </button>
          <button type="button" className="cs-icon-btn" onClick={() => setFontScale(fontScale - 0.1)} title="Font smaller (-)" aria-label="Font smaller">
            A−
          </button>
          <button type="button" className="cs-icon-btn" onClick={() => setFontScale(fontScale + 0.1)} title="Font larger (+)" aria-label="Font larger">
            A+
          </button>
          <button type="button" className="cs-icon-btn" onClick={toggleTheme} title="Switch theme (t)" aria-label="Switch theme" data-testid="theme-toggle">
            ◐
          </button>
          <button type="button" className="cs-icon-btn" onClick={() => toggleOverlay('help')} title="Keyboard shortcuts (?)" aria-label="Help">
            ?
          </button>
        </span>
        {errors + warnings > 0 ? (
          <button
            type="button"
            className={`cs-badge-btn ${errors ? 'cs-has-errors' : 'cs-has-warnings'}`}
            onClick={() => setState({ overlay: 'diagnostics' })}
            title="Show the problems of the demo file"
          >
            {errors ? `${errors} error${errors === 1 ? '' : 's'}` : `${warnings} warning${warnings === 1 ? '' : 's'}`}
          </button>
        ) : null}
        <span className="cs-status" data-state={conn} title={`Server ${conn}`}>
          {conn === 'connected' ? '●' : conn === 'connecting' ? '○' : '✕'}
          <span className="cs-sr">{conn}</span>
        </span>
      </span>
    </footer>
  );
}
