// Navigation: next and previous step or slide (UI-4), position in the URL hash (UI-5).
import { getState, setState } from './store';

export function slideCount(): number {
  return getState().doc?.slides.length ?? 0;
}

function stepsOf(slide: number): number {
  return getState().doc?.slides[slide - 1]?.steps ?? 0;
}

// Presenter window sync (UI-7, A-15): both windows have the same origin and share a BroadcastChannel.
// The main window owns the position: it posts "pos"; the presenter window posts "goto".
type SyncMessage = { type: 'pos'; slide: number; step: number } | { type: 'goto'; slide: number; step: number } | { type: 'hello' };

export const isPresenter = (): boolean => location.hash.startsWith('#/presenter');
let channel: BroadcastChannel | null = null;

export function startSync(): void {
  if (channel || typeof BroadcastChannel === 'undefined') return;
  channel = new BroadcastChannel(`codestage-${location.port}`);
  channel.onmessage = (e: MessageEvent<SyncMessage>) => {
    const m = e.data;
    if (isPresenter()) {
      if (m.type === 'pos') setState({ slide: m.slide, step: m.step });
    } else if (m.type === 'goto') {
      goTo(m.slide, m.step);
    } else if (m.type === 'hello') {
      const { slide, step } = getState();
      channel?.postMessage({ type: 'pos', slide, step } satisfies SyncMessage);
    }
  };
  if (isPresenter()) channel.postMessage({ type: 'hello' } satisfies SyncMessage);
}

export function goTo(slide: number, step = 0): void {
  const count = slideCount();
  if (count === 0) return;
  const s = Math.min(Math.max(1, slide), count);
  const st = Math.min(Math.max(0, step), stepsOf(s));
  setState({ slide: s, step: st });
  if (isPresenter()) {
    channel?.postMessage({ type: 'goto', slide: s, step: st } satisfies SyncMessage);
    return;
  }
  writeHash();
  channel?.postMessage({ type: 'pos', slide: s, step: st } satisfies SyncMessage);
}

export function next(): void {
  const { slide, step, view } = getState();
  if (view === 'slides' && step < stepsOf(slide)) return goTo(slide, step + 1);
  if (slide < slideCount()) goTo(slide + 1, 0);
}

export function previous(): void {
  const { slide, step, view } = getState();
  if (view === 'slides' && step > 0) return goTo(slide, step - 1);
  if (slide > 1) goTo(slide - 1, view === 'slides' ? stepsOf(slide - 1) : 0);
}

export function first(): void {
  goTo(1, 0);
}

export function last(): void {
  goTo(slideCount(), 0);
}

export function writeHash(): void {
  const { slide, step } = getState();
  const hash = `#/${slide}${step ? `/${step}` : ''}`;
  if (location.hash !== hash && !location.hash.startsWith('#/presenter')) history.replaceState(null, '', hash);
}

export function readHash(): { slide: number; step: number } | null {
  const m = /^#\/(\d+)(?:\/(\d+))?$/.exec(location.hash);
  if (!m) return null;
  return { slide: Number(m[1]), step: Number(m[2] ?? 0) };
}

/** Keeps the position valid after the document changed (UI-12). */
export function clampPosition(): void {
  const { slide, step } = getState();
  const count = slideCount();
  if (count === 0) return;
  const s = Math.min(Math.max(1, slide), count);
  const st = Math.min(step, stepsOf(s));
  if (s !== slide || st !== step) setState({ slide: s, step: st });
}
