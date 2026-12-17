// The keyboard table of section 10.1 (UI-16). The help overlay and the agent guide (AGT-5) show it.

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
