import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { wrap } from '@/core/schema';
import type { DahuaDevice } from '@/core/types';
import { clearPasswordCache } from '@/storage/secrets';
import { useMotionStore } from '@/storage/motionStore';
import { DEVICES_KEY, SETTINGS_KEY, useAppStore } from '@/storage/store';

jest.mock('@react-native-community/netinfo', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn() }));
jest.setTimeout(30_000);

const nvr: DahuaDevice = {
  id: 'nvr1', kind: 'dahua', name: 'Home NVR', host: '192.168.1.108', rtspPort: 554, httpPort: 80,
  username: 'admin', transport: 'tcp', createdAt: 0,
  channels: Array.from({ length: 6 }, (_, i) => ({ number: i + 1, name: `Cam ${i + 1}`, enabled: true })),
};

beforeEach(async () => {
  await AsyncStorage.clear();
  clearPasswordCache();
  useAppStore.setState({ hydrated: false, devices: [], networkEpoch: 0, online: true });
  useMotionStore.setState({ motion: {} });
});

async function boot() {
  await renderRouter('./app', { initialUrl: '/' });
  await waitFor(() => expect(useAppStore.getState().hydrated).toBe(true));
}

it('floats a camera with motion onto the first page when activity sort is on', async () => {
  // Layout 4 → cameras 5 and 6 start on page 2.
  await AsyncStorage.setItem(DEVICES_KEY, wrap([nvr]));
  await AsyncStorage.setItem(SETTINGS_KEY, wrap({ layout: 4, gridSort: 'activity', motionAware: true }));
  await boot();

  expect(screen.queryByText('Cam 6')).toBeNull();

  // The recorder reports motion on channel 6 → it should jump to the front of the grid.
  await act(async () => {
    useMotionStore.setState({ motion: { 'nvr1:6': { since: 1000, lastSeen: 1000 } } });
  });
  await waitFor(() => expect(screen.getByText('Cam 6')).toBeTruthy());
});

it('leaves order unchanged when activity sort is off', async () => {
  await AsyncStorage.setItem(DEVICES_KEY, wrap([nvr]));
  await AsyncStorage.setItem(SETTINGS_KEY, wrap({ layout: 4, gridSort: 'manual', motionAware: true }));
  await boot();

  await act(async () => {
    useMotionStore.setState({ motion: { 'nvr1:6': { since: 1000, lastSeen: 1000 } } });
  });
  // Cam 6 must stay on page 2.
  await waitFor(() => expect(screen.getByText('Cam 1')).toBeTruthy());
  expect(screen.queryByText('Cam 6')).toBeNull();
});
