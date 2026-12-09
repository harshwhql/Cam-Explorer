# CamExplorer

A fast, private live viewer for CCTV cameras on **Android TVs, tablets and phones**.
Works with **CP Plus / Dahua** recorders and any **RTSP** or **ONVIF** camera on your local network.

## Features

- Live grid (1, 2×2, 3×3, 4×4) and full-screen view, with touch or a TV remote
- Layout adapts to the screen: full-screen grid on TVs, tablets and landscape phones,
  scrolling 16:9 tiles on portrait phones
- **Camera groups**: organise cameras into named groups (e.g. Perimeter, Indoors) and filter the
  live grid with a one-tap chip bar
- **Quick switcher**: find and jump to any camera by name, recorder or number — touch, D-pad or keyboard;
  with the search empty it leads with recently-active cameras, then favourites, then the rest
- **Recent activity**: a local, on-device motion history you can review and tap to open the camera —
  with a live badge on the grid (nothing is uploaded; camera and time only). An insights header
  (events, cameras, active now), a **1 h / 24 h / 7 d** time-window selector, a per-camera filter,
  and a plain-text **activity report** (per-camera counts and time-in-motion) you can share or copy
- **Device health**: a fleet overview of which recorders are online, offline or need a sign-in fix,
  plus video-loss channels — checked with a single login attempt that never retries (no lockouts);
  export a plain-text **health report** to share or keep (names and LAN addresses only, never passwords)
- **Recorder diagnostics**: tap a recorder for model, serial, firmware, storage usage, clock drift
  vs this device, and a per-channel signal list
- **Snapshot**: capture a crisp still of any CP Plus / Dahua camera, read it full-screen, and
  save or share it (download on web)
- **Auto-cycle in full screen**: slideshow through cameras on a timer, pausing the instant you touch
  the remote
- **Backup & transfer**: move your whole setup to another TV as plain text — recorders and display
  preferences only, never passwords (they stay in the Keystore and are re-entered once)
- Self-healing streams: auto-reconnect, frozen-stream detection, network recovery
- Adapts to each device's hardware: tiles beyond its video-decoder limit refresh as snapshots,
  and the selected tile always plays live
- Motion aware: cameras with motion are highlighted (pulsing) and get live video first; idle tiles
  show a compact "last motion" age (e.g. 11m) from the local history; optional pop-up window on
  motion while you watch something else
- **Active cameras first** (optional): reorder the live grid so cameras with motion float to the front
- **Favourites**: star a camera from the manage screen or straight from its full-screen view
  (button, badge, or the `f` key), then filter the live grid to just your favourites with a one-tap chip
- Custom camera order, digital zoom, number-key camera jump, picture-in-picture
- Display options: letterbox or fill-and-crop tiles, 12/24-hour clock with optional seconds
- **Keyboard & remote help**: a built-in reference for every control (TV remote and keyboard), from
  Settings or by pressing `?` on web/desktop
- Optional PIN lock for settings or the whole app, with brute-force protection
- Recording playback (CP Plus / Dahua): 24 h timeline with motion markers, jump between events
- Pan/tilt/zoom control for PTZ cameras (hold to move, with remote or touch), plus **presets**:
  save, recall, rename and delete camera positions in a tap (positions live on the recorder;
  names stay on-device)
- Finds recorders on the network (ONVIF) and auto-detects channels and camera names
- **Stored on this device**: a transparent, counts-only inventory of everything kept locally
  (recorders, cameras, groups, favourites, presets, motion events) with one-tap links to review,
  clear or move it — under Settings → Privacy & security
- Private by design: LAN only, no cloud, no account, no analytics; passwords stored encrypted
  (Android Keystore) and never auto-retried, to avoid recorder account lockouts

## Build

Requires Node.js 22+ and Docker. The APK is built inside Docker, so no Android Studio or SDK is needed.

```bash
npm install
npm run check        # typecheck, lint, tests
npm run build:apk    # → dist/camexplorer-<version>-release.apk (TVs, tablets and phones)
```

For cameras whose streams the standard player can't handle, `npm run build:apk:compat` builds a larger
APK that also includes a libVLC compatibility engine; choose it per recorder under **Devices → Video engine**.

The first build creates a local signing key in `.signing/`. Keep it safe: updates must be signed with the same key.

## Install

Copy the APK to the device and open it (allow installing unknown apps), or install over the network:

- **TV:** Developer options → USB debugging, then `npm run install:device -- <tv-ip>`
- **Phone / tablet:** Developer options → Wireless debugging (pair once with `adb pair`),
  then `npm run install:device -- <ip>:<port>`

## Testing without cameras

```bash
npm run fake-nvr     # fake CP Plus/Dahua recorder in Docker
```

Add a *CP Plus / Dahua* device with your computer's IP, RTSP port `8554`, HTTP port `8080`,
user `admin`, password `test1234`. It also simulates motion (channel 2), PTZ (channel 1) and recordings for playback.

## Viewing away from home

Don't forward recorder ports to the internet. Put a VPN such as Tailscale (subnet routing) or WireGuard on an
always-on device at home, connect your phone to it, and keep using the recorder's home IP in the app.
The app shows the full guide under **Settings → Viewing away from home**.

## Controls

| Where | Touch | TV remote | Action |
|---|---|---|---|
| Grid | Tap a tile | D-pad + OK | Open a camera full screen |
| Grid | ‹ › in the top bar | CH+ / CH− | Next / previous page |
| Full screen | ‹ › buttons | ◀ ▶ | Previous / next camera |
| Full screen | Sound button | OK | Sound on/off |
| Full screen | Pinch / drag, double-tap, zoom buttons | ▲ to zoom, arrows to move, OK zoom more | Digital zoom (double-tap zooms 2× on that spot) |
| Full screen | Star button (`f` on web) | ▼ → Favourite | Star / unstar this camera |
| Anywhere | — | Number keys | Jump to camera N |
| Full screen | Recordings button | ▼ → Recordings | Timeline playback (◀ ▶ 1 min, CH± 10 min, ⏪ ⏩ events) |
| Full screen (PTZ camera) | PTZ button, hold arrows | ▼, then hold arrows / CH± | Move / zoom the camera |
| Full screen | Home | Home | Keep watching in a picture-in-picture window |
| Anywhere | Back | Back | Go back |

## License

[MIT](LICENSE)
