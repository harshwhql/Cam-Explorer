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

const nvr: DahuaDevice = {
  id: 'nvr1', kind: 'dahua', name: 'Home NVR', host: '192.168.1.108', rtspPort: 554, httpPort: 80,
  username: 'admin', transport: 'tcp', createdAt: 0,
  channels: [{ number: 1, name: 'Gate', enabled: true }, { number: 2, name: 'Yard', enabled: true }],
};

beforeEach(async () => {
  await AsyncStorage.clear();
  clearPasswordCache();
  useAppStore.setState({ hydrated: false, devices: [], networkEpoch: 0, online: true });
  await AsyncStorage.setItem(DEVICES_KEY, wrap([nvr]));
  await AsyncStorage.setItem(
    SETTINGS_KEY,
    wrap({
      activeGroup: null,
      groups: [
        { id: 'a', name: 'Outdoor', cameraIds: ['nvr1:1'] },
        { id: 'b', name: 'Indoor', cameraIds: ['nvr1:2'] },
      ],
    }),
  );
});

it('reorders groups from the editor', async () => {
  await renderRouter('./app', { initialUrl: '/groups' });
  await waitFor(() => expect(useAppStore.getState().hydrated).toBe(true));
  // The first group (Outdoor) is selected by default.
  await waitFor(() => expect(screen.getByLabelText('Move Outdoor later')).toBeTruthy());

  // Can't move the first group earlier.
  expect(screen.getByLabelText('Move Outdoor earlier').props.accessibilityState?.disabled).toBe(true);

  await fireEvent.press(screen.getByLabelText('Move Outdoor later'));
  await waitFor(() => expect(useAppStore.getState().settings.groups.map((g) => g.id)).toEqual(['b', 'a']));
});
