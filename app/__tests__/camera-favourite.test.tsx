import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { wrap } from '@/core/schema';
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
  channels: [{ number: 1, name: 'Gate', enabled: true }, { number: 2, name: 'Yard', enabled: true }],
};

beforeEach(async () => {
  await AsyncStorage.clear();
  clearPasswordCache();
  useAppStore.setState({ hydrated: false, devices: [], networkEpoch: 0, online: true });
  await AsyncStorage.setItem(DEVICES_KEY, wrap([nvr]));
});

it('stars and unstars the camera from the full-screen controls', async () => {
  await renderRouter('./app', { initialUrl: '/camera/nvr1:1' });
  await waitFor(() => expect(screen.getByText('Gate')).toBeTruthy());

  // Not a favourite yet.
  expect(useAppStore.getState().settings.favorites).not.toContain('nvr1:1');

  await fireEvent.press(screen.getByLabelText('Add to favourites'));
  await waitFor(() => expect(useAppStore.getState().settings.favorites).toContain('nvr1:1'));

  // The control flips to the unstar affordance.
  await fireEvent.press(screen.getByLabelText('Remove favourite'));
  await waitFor(() => expect(useAppStore.getState().settings.favorites).not.toContain('nvr1:1'));
});

it('double-tap on the video toggles 2× zoom, then back to fit', async () => {
  await renderRouter('./app', { initialUrl: '/camera/nvr1:1' });
  await waitFor(() => expect(screen.getByText('Gate')).toBeTruthy());

  const video = screen.getByLabelText('Gate live');
  const tap = { nativeEvent: { locationX: 600, locationY: 1000 } };
  const zoomOf = () => screen.getAllByTestId('rtsp-player').map((n) => n.props.zoom as number);

  expect(zoomOf()).not.toContain(2);

  // Two quick taps near the same point → 2× zoom (the player receives zoom=2).
  await fireEvent.press(video, tap);
  await fireEvent.press(video, tap);
  await waitFor(() => expect(zoomOf()).toContain(2));

  // A second double-tap returns to fit.
  await fireEvent.press(video, tap);
  await fireEvent.press(video, tap);
  await waitFor(() => expect(zoomOf()).not.toContain(2));
});
