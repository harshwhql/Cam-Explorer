import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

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

// 10 channels so the search box (shown only past 8 cameras) appears.
const nvr: DahuaDevice = {
  id: 'nvr1', kind: 'dahua', name: 'Home NVR', host: '192.168.1.108', rtspPort: 554, httpPort: 80,
  username: 'admin', transport: 'tcp', createdAt: 0,
  channels: [
    { number: 1, name: 'Front Door', enabled: true },
    { number: 2, name: 'Driveway', enabled: true },
    { number: 3, name: 'Back Garden', enabled: true },
    { number: 4, name: 'Garage', enabled: true },
    { number: 5, name: 'Side Gate', enabled: true },
    { number: 6, name: 'Kitchen', enabled: true },
    { number: 7, name: 'Hallway', enabled: true },
    { number: 8, name: 'Landing', enabled: true },
    { number: 9, name: 'Garden Shed', enabled: true },
    { number: 10, name: 'Porch', enabled: true },
  ],
};

beforeEach(async () => {
  await AsyncStorage.clear();
  clearPasswordCache();
  useAppStore.setState({ hydrated: false, devices: [], networkEpoch: 0, online: true });
  await AsyncStorage.setItem(DEVICES_KEY, wrap([nvr]));
  await AsyncStorage.setItem(SETTINGS_KEY, wrap({ groups: [{ id: 'g1', name: 'Outdoor', cameraIds: [] }], activeGroup: null }));
});

it('filters the camera checklist by name in the group editor', async () => {
  await renderRouter('./app', { initialUrl: '/groups' });
  await waitFor(() => expect(useAppStore.getState().hydrated).toBe(true));
  await waitFor(() => expect(screen.getByLabelText('Find a camera')).toBeTruthy());

  // All cameras listed initially.
  expect(screen.getByLabelText('Front Door')).toBeTruthy();
  expect(screen.getByLabelText('Garage')).toBeTruthy();

  await fireEvent.changeText(screen.getByLabelText('Find a camera'), 'gard');
  await waitFor(() => expect(screen.queryByLabelText('Front Door')).toBeNull());
  // "Back Garden" and "Garden Shed" survive.
  expect(screen.getByLabelText('Back Garden')).toBeTruthy();
  expect(screen.getByLabelText('Garden Shed')).toBeTruthy();
});
