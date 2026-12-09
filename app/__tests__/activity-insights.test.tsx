import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { wrap } from '@/core/schema';
import type { DahuaDevice } from '@/core/types';
import { clearPasswordCache } from '@/storage/secrets';
import { DEVICES_KEY, useAppStore } from '@/storage/store';
import { MOTIONLOG_KEY, useMotionLogStore } from '@/storage/motionLogStore';

jest.mock('@react-native-community/netinfo', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn() }));

const nvr: DahuaDevice = {
  id: 'nvr1',
  kind: 'dahua',
  name: 'Home NVR',
  host: '192.168.1.108',
  rtspPort: 554,
  httpPort: 80,
  username: 'admin',
  transport: 'tcp',
  createdAt: 0,
  channels: Array.from({ length: 6 }, (_, i) => ({ number: i + 1, name: `Cam ${i + 1}`, enabled: true })),
};

beforeEach(async () => {
  await AsyncStorage.clear();
  clearPasswordCache();
  useAppStore.setState({ hydrated: false, devices: [], networkEpoch: 0, online: true });
  useMotionLogStore.setState({ hydrated: false, log: [] });
});

jest.setTimeout(30_000);

async function bootActivity() {
  await renderRouter('./app', { initialUrl: '/activity' });
  await waitFor(() => expect(useAppStore.getState().hydrated).toBe(true));
}

describe('activity insights', () => {
  it('shows a per-camera filter and narrows the list to one camera', async () => {
    await AsyncStorage.setItem(DEVICES_KEY, wrap([nvr]));
    const now = Date.now();
    await AsyncStorage.setItem(
      MOTIONLOG_KEY,
      wrap([
        { cameraId: 'nvr1:2', start: now - 90_000, end: now - 30_000 },
        { cameraId: 'nvr1:2', start: now - 20 * 60_000, end: now - 19 * 60_000 },
        { cameraId: 'nvr1:4', start: now - 5 * 60_000, end: now - 4 * 60_000 },
      ]),
    );
    await bootActivity();

    // Both cameras appear as rows initially (Cam 2 has two episodes). Finished episodes on a
    // recorder open their recording, so the row reads "Play … recording".
    expect(screen.getAllByLabelText('Play Cam 2 recording')).toHaveLength(2);
    expect(screen.getByLabelText('Play Cam 4 recording')).toBeTruthy();

    // Filter to Cam 4 via its chip (role button) — Cam 2 rows disappear.
    await fireEvent.press(screen.getByRole('button', { name: 'Cam 4' }));
    await waitFor(() => expect(screen.queryAllByLabelText('Play Cam 2 recording')).toHaveLength(0));
    expect(screen.getByLabelText('Play Cam 4 recording')).toBeTruthy();
    // A per-camera clear action appears while filtered.
    expect(screen.getByText('Clear Cam 4 history')).toBeTruthy();

    // Back to All.
    await fireEvent.press(screen.getByRole('button', { name: 'All' }));
    await waitFor(() => expect(screen.getAllByLabelText('Play Cam 2 recording')).toHaveLength(2));
  });

  it('narrows the list to the chosen time window', async () => {
    await AsyncStorage.setItem(DEVICES_KEY, wrap([nvr]));
    const now = Date.now();
    await AsyncStorage.setItem(
      MOTIONLOG_KEY,
      wrap([
        { cameraId: 'nvr1:2', start: now - 3 * 60 * 60_000, end: now - 3 * 60 * 60_000 + 30_000 }, // 3 h ago
        { cameraId: 'nvr1:4', start: now - 5 * 60_000, end: now - 4 * 60_000 }, // 5 min ago
      ]),
    );
    await bootActivity();

    // 24 h (default) shows both cameras.
    expect(screen.getByLabelText('Play Cam 2 recording')).toBeTruthy();
    expect(screen.getByLabelText('Play Cam 4 recording')).toBeTruthy();

    // Switch to the last hour → the 3 h-old Cam 2 episode drops out.
    await fireEvent.press(screen.getByLabelText('Show the last 1 h'));
    await waitFor(() => expect(screen.queryByLabelText('Play Cam 2 recording')).toBeNull());
    expect(screen.getByLabelText('Play Cam 4 recording')).toBeTruthy();
  });

  it('offers the recording for finished events but the live view for active ones', async () => {
    await AsyncStorage.setItem(DEVICES_KEY, wrap([nvr]));
    const now = Date.now();
    await AsyncStorage.setItem(
      MOTIONLOG_KEY,
      wrap([
        { cameraId: 'nvr1:2', start: now - 60_000, end: null }, // active → live
        { cameraId: 'nvr1:4', start: now - 10 * 60_000, end: now - 9 * 60_000 }, // finished → recording
      ]),
    );
    await bootActivity();

    expect(screen.getByLabelText('Open Cam 2')).toBeTruthy(); // active → live view
    expect(screen.getByLabelText('Play Cam 4 recording')).toBeTruthy(); // finished → playback
  });

  it('opens a shareable report listing the busiest camera', async () => {
    await AsyncStorage.setItem(DEVICES_KEY, wrap([nvr]));
    const now = Date.now();
    await AsyncStorage.setItem(
      MOTIONLOG_KEY,
      wrap([
        { cameraId: 'nvr1:2', start: now - 90_000, end: now - 30_000 },
        { cameraId: 'nvr1:2', start: now - 20 * 60_000, end: now - 19 * 60_000 },
        { cameraId: 'nvr1:4', start: now - 5 * 60_000, end: now - 4 * 60_000 },
      ]),
    );
    await bootActivity();

    await fireEvent.press(screen.getByText('Report'));
    await waitFor(() => expect(screen.getByLabelText('Activity report — select all to copy')).toBeTruthy());
    const report = screen.getByLabelText('Activity report — select all to copy').props.value as string;
    expect(report).toContain('CamExplorer — recent activity');
    expect(report).toContain('Cam 2');
    expect(report).toContain('Total: 3 events across 2 cameras');
    // never leaks the recorder password/username
    expect(report).not.toContain('admin');
  });
});
