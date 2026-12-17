// The keyboard table of section 10.1. The help overlay shows it; keyboard.ts and the views act on it (UI-16).
import { getState, setState } from './store';
import { goTo } from './navigation';

export interface ShortcutRow {
  keys: string[];
  action: string;
}

export const SHORTCUTS: ShortcutRow[] = [
  { keys: ['→', 'Space', 'PageDown'], action: 'Next step or slide' },
  { keys: ['←', 'PageUp'], action: 'Previous step or slide' },
  { keys: ['Home', 'End'], action: 'First slide, last slide' },
  { keys: ['Ctrl+Alt+→', 'Ctrl+Alt+←'], action: 'Next, previous. Acts also in a terminal or a field' },
  { keys: ['o'], action: 'Overview' },
  { keys: ['v'], action: 'Switch between slide view and scroll view' },
  { keys: ['p'], action: 'Open the presenter window' },
  { keys: ['f'], action: 'Full screen for the block under the pointer' },
  { keys: ['r'], action: 'Run the first visible run block of the slide that has no output yet' },
  { keys: ['t'], action: 'Switch theme' },
  { keys: ['+', '-', '0'], action: 'Font larger, smaller, reset' },
  { keys: ['?'], action: 'Help' },
  { keys: ['Esc'], action: 'Close an overlay; leave full screen; leave an editable command' },
];

const MIN_SCALE = 0.6;
const MAX_SCALE = 2;

export function setFontScale(next: number): void {
  const v = Math.round(Math.min(MAX_SCALE, Math.max(MIN_SCALE, next)) * 10) / 10;
  setState({ fontScale: v });
}

export function toggleTheme(): void {
  setState((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' }));
}

export function toggleOverlay(name: 'overview' | 'help'): void {
  setState((s) => ({ overlay: s.overlay === name ? null : name }));
}

/** Switches the view and keeps the position (UI-2). */
export function toggleView(): void {
  const s = getState();
  setState({ view: s.view === 'slides' ? 'scroll' : 'slides' });
  goTo(s.slide, s.view === 'slides' ? 0 : s.step);
}

export function openPresenter(): void {
  window.open(`${location.origin}/#/presenter`, 'codestage-presenter', 'popup,width=960,height=720');
}

/** The frame under the pointer, for the f key. */
let pointerFrame: string | null = null;
export function trackPointer(e: MouseEvent): void {
  const frame = (e.target as HTMLElement | null)?.closest?.('.cs-frame') as HTMLElement | null;
  pointerFrame = frame?.dataset.blockId ?? null;
}

export function toggleFullscreen(): void {
  const s = getState();
  if (s.fullscreen) return setState({ fullscreen: null });
  const id = pointerFrame ?? (document.querySelector('.cs-slide .cs-frame:not(.cs-step-hidden .cs-frame)') as HTMLElement | null)?.dataset.blockId;
  if (id) setState({ fullscreen: id });
}
