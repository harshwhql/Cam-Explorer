export type Transport = 'tcp' | 'udp';
export type StreamQuality = 'main' | 'sub';
export type GridLayout = 1 | 4 | 9 | 16;
/** How video fills a tile: 'contain' letterboxes (whole frame), 'cover' crops to fill. */
export type GridFill = 'contain' | 'cover';

/** Grid ordering: the user's manual arrangement, or cameras with motion floated to the top. */
export type GridSort = 'manual' | 'activity';

/** A named, user-defined set of cameras used to filter the live grid. */
export interface CameraGroup {
  id: string;
  name: string;
  /** Camera ids belonging to this group (may reference cameras that no longer exist). */
  cameraIds: string[];
}

export interface ChannelConfig {
  /** 1-based channel number as used by the recorder. */
  number: number;
  name: string;
  enabled: boolean;
}

interface DeviceBase {
  id: string;
  name: string;
  username: string;
  transport: Transport;
  createdAt: number;
  /** Video engine: standard (Media3) or compat (libVLC, only in compat builds). */
  engine?: 'standard' | 'compat';
}

/** CP Plus / Dahua NVR, DVR or standalone camera (Dahua RTSP + HTTP API). */
export interface DahuaDevice extends DeviceBase {
  kind: 'dahua';
  host: string;
  rtspPort: number;
  httpPort: number;
  channels: ChannelConfig[];
}

/** Any camera reachable by a plain RTSP URL. URLs are stored WITHOUT credentials. */
export interface RtspDevice extends DeviceBase {
  kind: 'rtsp';
  mainUrl: string;
  subUrl?: string;
}

export type Device = DahuaDevice | RtspDevice;
export type DeviceKind = Device['kind'];

/** A single viewable feed (one channel of a device). */
export interface Camera {
  id: string;
  deviceId: string;
  deviceName: string;
  name: string;
  channel: number;
}

/** What the native player needs to open a stream. Password is attached at the edge. */
export interface StreamSource {
  uri: string;
  username?: string;
  password?: string;
  transport: Transport;
}

export interface Settings {
  layout: GridLayout;
  page: number;
  gridQuality: StreamQuality;
  fullscreenQuality: StreamQuality;
  /** How video fills each tile (letterbox vs crop-to-fill). */
  gridFill: GridFill;
  /** Grid ordering: manual arrangement, or cameras with motion first. */
  gridSort: GridSort;
  showLabels: boolean;
  /** 24-hour clock (false = 12-hour with AM/PM). */
  clock24h: boolean;
  /** Show seconds on the grid clock. */
  showSeconds: boolean;
  tourEnabled: boolean;
  tourIntervalSec: number;
  /** Full screen: auto-advance to the next camera when idle. */
  fullscreenCycle: boolean;
  /** Seconds each camera is shown when full-screen cycling. */
  cycleIntervalSec: number;
  stallTimeoutSec: number;
  /** Highlight cameras with motion and give them the live video decoders first. */
  motionAware: boolean;
  /** Pop the app up (picture-in-picture) on motion while watching something else. */
  motionPopup: boolean;
  /** Keep a local history of motion episodes (camera + time only; never leaves the device). */
  motionHistory: boolean;
  /** With a PIN set: ask for it when the app opens, not only for Settings/Devices. */
  pinLockApp: boolean;
  /** Camera ids in the user's preferred order. */
  cameraOrder: string[];
  /** Camera ids pinned to the top of the grid. */
  favorites: string[];
  /** User-defined camera groups for filtering the grid. */
  groups: CameraGroup[];
  /** Group currently filtering the grid (id), or null for all cameras. */
  activeGroup: string | null;
  /**
   * Saved PTZ preset positions, keyed by camera id. The recorder stores the actual position
   * (by slot number); only the user's friendly label is kept here, on-device.
   */
  ptzPresets: Record<string, PtzPreset[]>;
}

/** A saved pan/tilt/zoom position. `slot` is the recorder preset number (1–255). */
export interface PtzPreset {
  slot: number;
  name: string;
}

export const DEFAULT_SETTINGS: Settings = {
  layout: 4,
  page: 0,
  gridQuality: 'sub',
  fullscreenQuality: 'main',
  gridFill: 'contain',
  gridSort: 'manual',
  showLabels: true,
  clock24h: true,
  showSeconds: false,
  tourEnabled: false,
  tourIntervalSec: 15,
  fullscreenCycle: false,
  cycleIntervalSec: 10,
  stallTimeoutSec: 8,
  motionAware: true,
  motionPopup: false,
  motionHistory: true,
  pinLockApp: false,
  cameraOrder: [],
  favorites: [],
  groups: [],
  activeGroup: null,
  ptzPresets: {},
};
