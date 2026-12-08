import AsyncStorage from '@react-native-async-storage/async-storage';
import { renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { wrap } from '@/core/schema';
import type { DahuaDevice } from '@/core/types';
import { clearPasswordCache } from '@/storage/secrets';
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
  channels: [{ number: 1, name: 'Gate', enabled: true }, { number: 2, name: 'Yard', enabled: true }],
};

let clock = 0;

beforeEach(async () => {
  await AsyncStorage.clear();
  clearPasswordCache();
  useAppStore.setState({ hydrated: false, devices: [], networkEpoch: 0, online: true });
  await AsyncStorage.setItem(DEVICES_KEY, wrap([nvr]));
  clock = new Date(2026, 10, 9, 12, 0, 0).getTime();
  // Controllable clock (real timers): the auto-cycle interval compares Date.now() to the last
  // interaction time, so advancing this makes the idle timeout elapse deterministically.
  jest.spyOn(Date, 'now').mockImplementation(() => clock);
});

afterEach(() => {
  jest.restoreAllMocks();
});

it('auto-cycles to the next camera after the idle interval', async () => {
  await AsyncStorage.setItem(SETTINGS_KEY, wrap({ fullscreenCycle: true, cycleIntervalSec: 5 }));
  await renderRouter('./app', { initialUrl: '/camera/nvr1:1' });
  await waitFor(() => expect(screen.getByText('Gate')).toBeTruthy());

  // Jump the clock past the 5s idle window; the 1s interval tick then advances to the next camera.
  clock += 10_000;
  await waitFor(() => expect(screen.getByText('Yard')).toBeTruthy(), { timeout: 5000 });
});

it('does not cycle when the setting is off', async () => {
  await AsyncStorage.setItem(SETTINGS_KEY, wrap({ fullscreenCycle: false, cycleIntervalSec: 5 }));
  await renderRouter('./app', { initialUrl: '/camera/nvr1:1' });
  await waitFor(() => expect(screen.getByText('Gate')).toBeTruthy());

  clock += 10_000;
  // Poll for an advance that must never come; waitFor rejects after its window, proving we held.
  await expect(
    waitFor(() => expect(screen.getByText('Yard')).toBeTruthy(), { timeout: 1500 }),
  ).rejects.toThrow();
  expect(screen.getByText('Gate')).toBeTruthy();
});
