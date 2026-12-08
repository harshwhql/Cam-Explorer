// Pure helpers for still-frame capture (filename + caption). Deterministic so they are testable.

const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);

/** Make a string safe for a filename: keep letters/digits, collapse everything else to '-'. */
export function sanitizeForFilename(s: string): string {
  const cleaned = s
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return cleaned || 'camera';
}

/** `YYYY-MM-DD_HH-MM-SS` in local time, for filenames. */
export function snapshotTimestamp(ms: number): string {
  const d = new Date(ms);
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_` +
    `${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`
  );
}

/** e.g. "CamExplorer_Home-NVR_Front-Door_2026-01-02_15-04-05.jpg". */
export function snapshotFilename(deviceName: string, cameraName: string, ms: number): string {
  return `CamExplorer_${sanitizeForFilename(deviceName)}_${sanitizeForFilename(cameraName)}_${snapshotTimestamp(ms)}.jpg`;
}
