import AsyncStorage from '@react-native-async-storage/async-storage';
import { renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { wrap } from '@/core/schema';
import { startOfDay } from '@/core/timeline';
import type { DahuaDevice } from '@/core/types';
import { clearPasswordCache } from '@/storage/secrets';
import { DEVICES_KEY, useAppStore } from '@/storage/store';

jest.mock('@react-native-community/netinfo', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn() }));
jest.setTimeout(30_000);

const nvr: DahuaDevice = {
  id: 'nvr1', kind: 'dahua', name: 'Home NVR', host: '192.168.1.108', rtspPort: 554, httpPort: 80,
  username: 'admin', transport: 'tcp', createdAt: 0,
  channels: [{ number: 1, name: 'Gate', enabled: true }],
};

beforeEach(async () => {
  await AsyncStorage.clear();
  clearPasswordCache();
  useAppStore.setState({ hydrated: false, devices: [], networkEpoch: 0, online: true });
  await AsyncStorage.setItem(DEVICES_KEY, wrap([nvr]));
});

it('opens playback on the day of the `t` deep-link (from a motion event)', async () => {
  // A fixed past moment; the screen should open on that day, not today.
  const t = new Date(2026, 0, 5, 14, 30, 0).getTime();
  const dayLabel = new Date(startOfDay(t)).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });

  await renderRouter('./app', { initialUrl: `/playback/nvr1:1?t=${t}` });
  await waitFor(() => expect(useAppStore.getState().hydrated).toBe(true));

  // The header subtitle carries the deep-linked day (escape regex metachars in the locale string).
  const escaped = dayLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await waitFor(() => expect(screen.getByText(new RegExp(escaped))).toBeTruthy());
});
