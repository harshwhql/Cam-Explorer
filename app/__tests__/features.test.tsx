import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { wrap } from '@/core/schema';
import type { DahuaDevice } from '@/core/types';
import { clearPasswordCache } from '@/storage/secrets';
import { DEVICES_KEY, SETTINGS_KEY, useAppStore } from '@/storage/store';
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

const settingsWithGroup = {
  layout: 9,
  groups: [{ id: 'g1', name: 'Perimeter', cameraIds: ['nvr1:1', 'nvr1:2'] }],
  activeGroup: null,
};

async function boot() {
  const r = await renderRouter('./app', { initialUrl: '/' });
  await waitFor(() => expect(useAppStore.getState().hydrated).toBe(true));
  return r;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  clearPasswordCache();
  useAppStore.setState({ hydrated: false, devices: [], networkEpoch: 0, online: true });
  useMotionLogStore.setState({ hydrated: false, log: [] });
});

jest.setTimeout(30_000);

describe('camera groups', () => {
  it('shows group chips and filters the grid by group', async () => {
    await AsyncStorage.setItem(DEVICES_KEY, wrap([nvr]));
    await AsyncStorage.setItem(SETTINGS_KEY, wrap(settingsWithGroup));
    await boot();

    expect(screen.getAllByTestId(/^tile-/)).toHaveLength(6);
    expect(screen.getByText('Perimeter')).toBeTruthy();

    await fireEvent.press(screen.getByText('Perimeter'));
    expect(screen.getAllByTestId(/^tile-/)).toHaveLength(2);
    expect(screen.getByText('Cam 1')).toBeTruthy();
    expect(screen.queryByText('Cam 3')).toBeNull();

    await fireEvent.press(screen.getByText('All'));
    expect(screen.getAllByTestId(/^tile-/)).toHaveLength(6);
  });
});

describe('quick switch', () => {
  it('opens the switcher and jumps to a camera', async () => {
    await AsyncStorage.setItem(DEVICES_KEY, wrap([nvr]));
    await AsyncStorage.setItem(SETTINGS_KEY, wrap({ layout: 9 }));
    const r = await boot();

    await fireEvent.press(screen.getByLabelText('Find a camera'));
    expect(screen.getByLabelText('Search cameras')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Search cameras'), 'Cam 4');
    await fireEvent.press(screen.getByTestId('qs-nvr1:4'));
    expect(r.getPathname()).toBe('/camera/nvr1:4');
  });

  it('surfaces recently-active cameras first when the search is empty', async () => {
    await AsyncStorage.setItem(DEVICES_KEY, wrap([nvr]));
    await AsyncStorage.setItem(SETTINGS_KEY, wrap({ layout: 9 }));
    const now = Date.now();
    await AsyncStorage.setItem(MOTIONLOG_KEY, wrap([{ cameraId: 'nvr1:5', start: now - 60_000, end: now - 30_000 }]));
    await boot();

    await fireEvent.press(screen.getByLabelText('Find a camera'));
    // The "Recently active" section appears and Cam 5 is the first (TV-preferred) row.
    expect(screen.getByText('Recently active')).toBeTruthy();
    expect(screen.getByText('All cameras')).toBeTruthy();
    expect(screen.getByLabelText('Open Cam 5')).toBeTruthy();
  });
});

describe('recent activity', () => {
  it('navigates to the activity screen', async () => {
    await AsyncStorage.setItem(DEVICES_KEY, wrap([nvr]));
    const r = await boot();
    await fireEvent.press(screen.getByLabelText('Recent activity'));
    expect(r.getPathname()).toBe('/activity');
    expect(screen.getByText('No motion yet')).toBeTruthy();
  });

  it('lists logged motion events and opens the recording of a finished event', async () => {
    await AsyncStorage.setItem(DEVICES_KEY, wrap([nvr]));
    const now = Date.now();
    await AsyncStorage.setItem(MOTIONLOG_KEY, wrap([{ cameraId: 'nvr1:2', start: now - 90_000, end: now - 30_000 }]));
    const r = await renderRouter('./app', { initialUrl: '/activity' });
    await waitFor(() => expect(useAppStore.getState().hydrated).toBe(true));
    expect(screen.getByText('Cam 2')).toBeTruthy();
    expect(screen.getByText(/lasted/)).toBeTruthy();
    // A finished episode on a recorder jumps to its recording, seeked to the event time.
    await fireEvent.press(screen.getByLabelText('Play Cam 2 recording'));
    expect(r.getPathname()).toBe('/playback/nvr1:2');
  });
});

describe('keyboard & remote help', () => {
  it('opens from settings and lists the shortcut groups', async () => {
    await renderRouter('./app', { initialUrl: '/shortcuts' });
    await waitFor(() => expect(useAppStore.getState().hydrated).toBe(true));
    expect(screen.getByText('Live grid')).toBeTruthy();
    expect(screen.getByText('Full-screen camera')).toBeTruthy();
    expect(screen.getByText('Move a PTZ camera')).toBeTruthy();
    expect(screen.getByText('Jump to camera by number')).toBeTruthy();
  });
});

describe('groups screen', () => {
  it('toggles a camera into the selected group', async () => {
    await AsyncStorage.setItem(DEVICES_KEY, wrap([nvr]));
    await AsyncStorage.setItem(
      SETTINGS_KEY,
      wrap({ groups: [{ id: 'g1', name: 'Perimeter', cameraIds: [] }], activeGroup: null }),
    );
    await renderRouter('./app', { initialUrl: '/groups' });
    await waitFor(() => expect(useAppStore.getState().hydrated).toBe(true));

    expect(screen.getByText('Cameras · 0 selected')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('group-cam-nvr1:3'));
    expect(useAppStore.getState().settings.groups[0]!.cameraIds).toEqual(['nvr1:3']);
    expect(screen.getByText('Cameras · 1 selected')).toBeTruthy();
  });
});
