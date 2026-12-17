// Keyboard shortcuts (UI-3, UI-14, section 10.1 of the specification).
import { first, last, next, previous } from './navigation';
import { getState, setState } from './store';
import { openPresenter, setFontScale, toggleFullscreen, toggleOverlay, toggleTheme, toggleView } from './shortcuts';

export interface ShortcutHandlers {
  [key: string]: (() => void) | undefined;
}

const extra: ShortcutHandlers = {};

/** Later features add their shortcuts here (overview, presenter, theme …). */
export function registerShortcut(key: string, fn: () => void): void {
  extra[key] = fn;
}

/** True when the focus is in a field that takes keys: a terminal, an editable command, a search field (UI-14). */
export function focusTakesKeys(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || !el.tagName) return false;
  if (el.isContentEditable) return true;
  if (el.closest?.('.xterm, [data-takes-keys]')) return true;
  const tag = el.tagName.toLowerCase();
  if (tag === 'textarea' || tag === 'select') return true;
  if (tag === 'input') {
    const type = (el as HTMLInputElement).type;
    return !['button', 'checkbox', 'radio', 'submit', 'reset'].includes(type);
  }
  return false;
}

export function handleKey(e: KeyboardEvent): void {
  // Ctrl+Alt+→ and Ctrl+Alt+← act in all cases (UI-14).
  if (e.ctrlKey && e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
    e.preventDefault();
    if (e.key === 'ArrowRight') next();
    else previous();
    return;
  }
  if (e.key === 'Escape') {
    const s = getState();
    if (focusTakesKeys(e.target) && !(e.target as HTMLElement).closest?.('.xterm')) {
      (e.target as HTMLElement).blur();
      return;
    }
    if (s.overlay) return setState({ overlay: null, diagnosticsDismissed: s.doc?.revision ?? 0 });
    if (s.fullscreen) return setState({ fullscreen: null });
    return;
  }
  if (focusTakesKeys(e.target)) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  switch (e.key) {
    case 'ArrowRight':
    case 'PageDown':
    case ' ':
      e.preventDefault();
      next();
      return;
    case 'ArrowLeft':
    case 'PageUp':
      e.preventDefault();
      previous();
      return;
    case 'Home':
      e.preventDefault();
      first();
      return;
    case 'End':
      e.preventDefault();
      last();
      return;
  }
  const fn = extra[e.key] ?? BUILT_IN[e.key];
  if (fn) {
    e.preventDefault();
    fn();
  }
}

const BUILT_IN: ShortcutHandlers = {
  o: () => toggleOverlay('overview'),
  v: toggleView,
  p: openPresenter,
  f: toggleFullscreen,
  t: toggleTheme,
  '+': () => setFontScale(getState().fontScale + 0.1),
  '=': () => setFontScale(getState().fontScale + 0.1),
  '-': () => setFontScale(getState().fontScale - 0.1),
  '0': () => setFontScale(1),
  '?': () => toggleOverlay('help'),
};
