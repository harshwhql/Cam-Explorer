import { SHORTCUT_GROUPS, allShortcuts } from '../shortcuts';

describe('SHORTCUT_GROUPS', () => {
  it('has groups, each with a title and at least one item', () => {
    expect(SHORTCUT_GROUPS.length).toBeGreaterThan(0);
    for (const g of SHORTCUT_GROUPS) {
      expect(g.title).toBeTruthy();
      expect(g.items.length).toBeGreaterThan(0);
    }
  });

  it('every shortcut names an action and at least one of remote/keyboard', () => {
    for (const s of allShortcuts()) {
      expect(s.action.trim()).not.toBe('');
      expect((s.remote + s.keyboard).trim()).not.toBe('');
    }
  });

  it('does not repeat an action within a group', () => {
    for (const g of SHORTCUT_GROUPS) {
      const actions = g.items.map((i) => i.action);
      expect(new Set(actions).size).toBe(actions.length);
    }
  });

  it('documents the number-key camera jump and the help key', () => {
    const all = allShortcuts();
    expect(all.some((s) => s.keyboard.includes('1–9'))).toBe(true);
    expect(all.some((s) => s.keyboard === '?')).toBe(true);
  });

  it('documents the star/unstar shortcut', () => {
    expect(allShortcuts().some((s) => /star/i.test(s.action) && s.keyboard === 'f')).toBe(true);
  });

  it('allShortcuts flattens every item', () => {
    const total = SHORTCUT_GROUPS.reduce((n, g) => n + g.items.length, 0);
    expect(allShortcuts()).toHaveLength(total);
  });
});
