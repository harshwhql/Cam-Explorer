import { fireEvent, render, screen } from '@testing-library/react-native';

import type { PtzPreset } from '@/core/types';
import { PtzPresets } from '../PtzPresets';

const presets: PtzPreset[] = [
  { slot: 1, name: 'Driveway' },
  { slot: 2, name: 'Gate' },
];

async function setup(overrides: Partial<React.ComponentProps<typeof PtzPresets>> = {}) {
  const onGoto = jest.fn();
  const onSave = jest.fn();
  const onRename = jest.fn();
  const onDelete = jest.fn();
  const onClose = jest.fn();
  await render(
    <PtzPresets
      presets={presets}
      suggestedName="Preset 3"
      onGoto={onGoto}
      onSave={onSave}
      onRename={onRename}
      onDelete={onDelete}
      onClose={onClose}
      {...overrides}
    />,
  );
  return { onGoto, onSave, onRename, onDelete, onClose };
}

describe('PtzPresets', () => {
  it('recalls a preset by slot', async () => {
    const { onGoto } = await setup();
    await fireEvent.press(screen.getByLabelText('Go to Gate'));
    expect(onGoto).toHaveBeenCalledWith(2);
  });

  it('deletes a preset by slot', async () => {
    const { onDelete } = await setup();
    await fireEvent.press(screen.getByLabelText('Delete Driveway'));
    expect(onDelete).toHaveBeenCalledWith(1);
  });

  it('saves a new preset with the edited name', async () => {
    const { onSave } = await setup();
    await fireEvent.press(screen.getByText('Save current view'));
    const field = screen.getByLabelText('Preset name');
    expect(field.props.value).toBe('Preset 3'); // pre-filled suggestion
    await fireEvent.changeText(field, 'Back fence');
    await fireEvent.press(screen.getByText('Save'));
    expect(onSave).toHaveBeenCalledWith('Back fence');
  });

  it('renames a preset inline, pre-filling its current name', async () => {
    const { onRename } = await setup();
    await fireEvent.press(screen.getByLabelText('Rename Driveway'));
    const field = screen.getByLabelText('Preset name');
    expect(field.props.value).toBe('Driveway'); // pre-filled with current label
    await fireEvent.changeText(field, 'Front drive');
    await fireEvent.press(screen.getByText('Save'));
    expect(onRename).toHaveBeenCalledWith(1, 'Front drive');
  });

  it('cancels a rename without calling onRename', async () => {
    const { onRename } = await setup();
    await fireEvent.press(screen.getByLabelText('Rename Gate'));
    await fireEvent.changeText(screen.getByLabelText('Preset name'), 'Nope');
    await fireEvent.press(screen.getByText('Cancel'));
    expect(onRename).not.toHaveBeenCalled();
    // Back to the normal row.
    expect(screen.getByLabelText('Go to Gate')).toBeTruthy();
  });

  it('disables saving when all slots are used', async () => {
    const full: PtzPreset[] = Array.from({ length: 6 }, (_, i) => ({ slot: i + 1, name: `P${i + 1}` }));
    await setup({ presets: full });
    expect(screen.getByText('All 6 presets used')).toBeTruthy();
    expect(screen.queryByText('Save current view')).toBeNull();
  });

  it('invites the user to save when there are no presets', async () => {
    await setup({ presets: [] });
    expect(screen.getByText(/No presets yet/)).toBeTruthy();
  });
});
