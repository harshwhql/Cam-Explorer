// A single, testable source of truth for the app's remote-control and keyboard shortcuts.
// Pure data — the help screen renders it, and tests guard its shape. Keep it in step with
// useRemote(.web).ts, useDigitKeys(.web).ts and the camera screen's key handling.

export interface Shortcut {
  /** What it does, e.g. "Switch camera". */
  action: string;
  /** The TV remote / D-pad buttons, e.g. "◀ ▶". Empty when there is no remote equivalent. */
  remote: string;
  /** The web/desktop keyboard keys, e.g. "← →". Empty when there is no keyboard equivalent. */
  keyboard: string;
}

export interface ShortcutGroup {
  title: string;
  hint?: string;
  items: Shortcut[];
}

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'Live grid',
    items: [
      { action: 'Move between cameras', remote: 'D-pad', keyboard: '← → ↑ ↓' },
      { action: 'Open the highlighted camera', remote: 'OK', keyboard: 'Enter' },
      { action: 'Jump to camera by number', remote: '1–9', keyboard: '1–9' },
      { action: 'Change layout / page', remote: 'CH+ / CH−', keyboard: 'Page Up / Page Down' },
      { action: 'Find a camera (quick switch)', remote: 'Menu', keyboard: 'm' },
    ],
  },
  {
    title: 'Full-screen camera',
    items: [
      { action: 'Previous / next camera', remote: '◀ ▶', keyboard: '← →' },
      { action: 'Zoom in', remote: '▲', keyboard: '↑' },
      { action: 'More actions (recordings, PTZ…)', remote: '▼', keyboard: '↓' },
      { action: 'Toggle sound', remote: 'OK', keyboard: 'Enter' },
      { action: 'Play / pause sound', remote: 'Play/Pause', keyboard: 'Space' },
      { action: 'Star / unstar this camera', remote: '▼ (More)', keyboard: 'f' },
      { action: 'Back to the grid', remote: 'Back', keyboard: 'Esc' },
    ],
  },
  {
    title: 'Move a PTZ camera',
    hint: 'Hold to move, release to stop.',
    items: [
      { action: 'Pan and tilt', remote: 'D-pad', keyboard: '← → ↑ ↓' },
      { action: 'Zoom the lens', remote: 'CH+ / CH−', keyboard: 'Page Up / Page Down' },
      { action: 'Done', remote: 'OK / Back', keyboard: 'Enter / Esc' },
    ],
  },
  {
    title: 'Anywhere',
    items: [{ action: 'Show this help', remote: 'Info', keyboard: '?' }],
  },
];

/** Flattened list of every shortcut (handy for search or a compact view). */
export function allShortcuts(groups: ShortcutGroup[] = SHORTCUT_GROUPS): Shortcut[] {
  return groups.flatMap((g) => g.items);
}
