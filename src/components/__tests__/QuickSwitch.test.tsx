import { fireEvent, render, screen } from '@testing-library/react-native';

import type { MotionMap } from '@/core/motion';
import type { Camera } from '@/core/types';
import { QuickSwitch } from '../QuickSwitch';

const cam = (id: string, name: string, deviceName = 'Home NVR'): Camera => {
  const [deviceId, ch] = id.split(':');
  return { id, deviceId: deviceId!, deviceName, name, channel: Number(ch) };
};
const cameras = [cam('d1:1', 'Front Door'), cam('d1:2', 'Back Garden'), cam('d1:3', 'Driveway')];

async function renderQS(
  motion: MotionMap = {},
  favorites: string[] = [],
  extra: Partial<React.ComponentProps<typeof QuickSwitch>> = {},
) {
  const onSelect = jest.fn();
  const onClose = jest.fn();
  await render(
    <QuickSwitch cameras={cameras} motion={motion} favorites={favorites} onSelect={onSelect} onClose={onClose} {...extra} />,
  );
  return { onSelect, onClose };
}

describe('QuickSwitch', () => {
  it('lists every camera initially, numbered in grid order', async () => {
    await renderQS();
    expect(screen.getByTestId('qs-d1:1')).toBeTruthy();
    expect(screen.getByTestId('qs-d1:2')).toBeTruthy();
    expect(screen.getByTestId('qs-d1:3')).toBeTruthy();
  });

  it('filters as you type', async () => {
    await renderQS();
    await fireEvent.changeText(screen.getByLabelText('Search cameras'), 'garden');
    expect(screen.queryByTestId('qs-d1:1')).toBeNull();
    expect(screen.getByTestId('qs-d1:2')).toBeTruthy();
  });

  it('opens a camera when its row is pressed', async () => {
    const { onSelect } = await renderQS();
    fireEvent.press(screen.getByTestId('qs-d1:3'));
    expect(onSelect).toHaveBeenCalledWith(cameras[2]);
  });

  it('submitting the search opens the top result', async () => {
    const { onSelect } = await renderQS();
    const input = screen.getByLabelText('Search cameras');
    await fireEvent.changeText(input, 'front');
    await fireEvent(input, 'submitEditing');
    expect(onSelect).toHaveBeenCalledWith(cameras[0]);
  });

  it('shows an empty message for no matches', async () => {
    await renderQS();
    await fireEvent.changeText(screen.getByLabelText('Search cameras'), 'zzzz');
    expect(screen.getByText(/No cameras match/)).toBeTruthy();
  });

  it('shows a last-motion age for cameras that have one, but not under live motion', async () => {
    await renderQS(
      { 'd1:1': { since: 1, lastSeen: 2 } }, // Front Door is live → dot, no age
      [],
      { lastSeenLabel: (id) => (id === 'd1:2' ? '3m' : undefined) },
    );
    // Back Garden shows its age; Front Door (live) and Driveway (none) do not.
    expect(screen.getByText('3m')).toBeTruthy();
    expect(screen.queryAllByText('3m')).toHaveLength(1);
  });

  it('closes when the close button is pressed', async () => {
    const { onClose } = await renderQS();
    fireEvent.press(screen.getByLabelText('Close'));
    expect(onClose).toHaveBeenCalled();
  });
});
