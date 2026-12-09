import AsyncStorage from '@react-native-async-storage/async-storage';
import { renderRouter, screen, waitFor } from 'expo-router/testing-library';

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
jest.setTimeout(30_000);

const nvr: DahuaDevice = {
  id: 'nvr1', kind: 'dahua', name: 'Home NVR', host: '192.168.1.108', rtspPort: 554, httpPort: 80,
  username: 'admin', transport: 'tcp', createdAt: 0,
  channels: [
    { number: 1, name: 'Gate', enabled: true },
    { number: 2, name: 'Yard', enabled: true },
    { number: 3, name: 'Door', enabled: true },
  ],
};

beforeEach(async () => {
  await AsyncStorage.clear();
  clearPasswordCache();
  useAppStore.setState({ hydrated: false, devices: [], networkEpoch: 0, online: true });
  useMotionLogStore.setState({ hydrated: false, log: [] });
});

it('summarises what is stored on this device and never shows the recorder password', async () => {
  await AsyncStorage.setItem(DEVICES_KEY, wrap([nvr]));
  await AsyncStorage.setItem(
    SETTINGS_KEY,
    wrap({ favorites: ['nvr1:1'], groups: [{ id: 'g1', name: 'Outside', cameraIds: ['nvr1:1'] }], ptzPresets: { 'nvr1:1': [{ slot: 1, name: 'Gate' }] } }),
  );
  await AsyncStorage.setItem(MOTIONLOG_KEY, wrap([{ cameraId: 'nvr1:1', start: Date.now() - 1000, end: Date.now() }]));

  await renderRouter('./app', { initialUrl: '/data' });
  await waitFor(() => expect(useAppStore.getState().hydrated).toBe(true));
  await waitFor(() => expect(screen.getByText('Stored on this device')).toBeTruthy());

  // The transparency promise is present, and no credential leaks onto the screen.
  expect(screen.getByText('Private by design')).toBeTruthy();
  expect(screen.queryByText(/admin/)).toBeNull();
});
