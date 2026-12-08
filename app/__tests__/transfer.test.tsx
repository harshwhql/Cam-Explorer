import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { DahuaClient } from '@/core/dahua';
import { exportSetup } from '@/core/transfer';
import { DEFAULT_SETTINGS, type DahuaDevice, type Settings } from '@/core/types';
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
});

describe('backup & transfer', () => {
  it('imports a pasted backup into an empty install and applies display settings', async () => {
    const source: Settings = { ...DEFAULT_SETTINGS, layout: 16 };
    const bundle = exportSetup([nvr], source, 0);

    await renderRouter('./app', { initialUrl: '/transfer' });
    await waitFor(() => expect(useAppStore.getState().hydrated).toBe(true));

    await fireEvent.changeText(screen.getByLabelText('Paste backup text'), bundle);
    await fireEvent.press(screen.getByText('Preview'));
    await waitFor(() => expect(screen.getByText(/in this backup/)).toBeTruthy());

    await fireEvent.press(screen.getByText('Import'));
    await waitFor(() => expect(useAppStore.getState().devices.map((d) => d.id)).toContain('nvr1'));
    expect(useAppStore.getState().settings.layout).toBe(16);
  });

  it('rejects text that is not a backup', async () => {
    await renderRouter('./app', { initialUrl: '/transfer' });
    await waitFor(() => expect(useAppStore.getState().hydrated).toBe(true));

    await fireEvent.changeText(screen.getByLabelText('Paste backup text'), 'not a backup');
    await fireEvent.press(screen.getByText('Preview'));
    await waitFor(() => expect(screen.getByText(/does not look like a CamExplorer backup/)).toBeTruthy());
    expect(useAppStore.getState().devices).toHaveLength(0);
  });
});

describe('device health', () => {
  it('renders the fleet overview with a seeded device', async () => {
    await AsyncStorage.setItem(DEVICES_KEY, exportSetupStore([nvr]));
    await renderRouter('./app', { initialUrl: '/health' });
    await waitFor(() => expect(screen.getByText('Home NVR')).toBeTruthy());
    // Static summary tiles are always present.
    expect(screen.getByText('Online')).toBeTruthy();
    expect(screen.getByText('Offline')).toBeTruthy();
  });
});

describe('recorder diagnostics', () => {
  it('renders the diagnostics screen for a recorder', async () => {
    await AsyncStorage.setItem(DEVICES_KEY, exportSetupStore([nvr]));
    await renderRouter('./app', { initialUrl: '/recorder/nvr1' });
    await waitFor(() => expect(screen.getByText('Home NVR')).toBeTruthy());
    // Probe can't reach a real recorder in the test env, so it resolves to a non-online status.
    await waitFor(() => expect(screen.getByText(/Offline|Unexpected response|Sign-in failed/)).toBeTruthy());
  });
});

describe('snapshot', () => {
  it('captures a still and offers to save it', async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a]).buffer;
    const spy = jest.spyOn(DahuaClient.prototype, 'snapshot').mockResolvedValue(jpeg);
    await AsyncStorage.setItem(DEVICES_KEY, exportSetupStore([nvr]));
    await renderRouter('./app', { initialUrl: '/snapshot/nvr1:1' });
    await waitFor(() => expect(screen.getByText('Gate')).toBeTruthy());
    // On a successful capture the save control appears (jest runs as a native platform).
    await waitFor(() => expect(screen.getByText(/Save \/ Share|Download/)).toBeTruthy());
    expect(spy).toHaveBeenCalledWith(1);
    spy.mockRestore();
  });
});

// Devices are persisted with the storage wrapper, not the transfer bundle format.
function exportSetupStore(devices: DahuaDevice[]): string {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('@/core/schema').wrap(devices);
}
