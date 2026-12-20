/**
 * The release build declares no permission the app does not use (20 Dec 2026).
 *
 * The prebuilt Android manifest declared RECORD_AUDIO and SYSTEM_ALERT_WINDOW
 * (`dumpsys package` on the release APK), and nothing in the app records sound or
 * draws over other apps. Google Play asks an app to justify both, and a member
 * reading the permission list sees the microphone. `app.json` blocks them, so
 * `expo prebuild` writes them as `tools:node="remove"` (checked with
 * `npx expo config --type introspect`).
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..', '..', '..');
const SRC = path.join(ROOT, 'src');

const BLOCKED = ['android.permission.RECORD_AUDIO', 'android.permission.SYSTEM_ALERT_WINDOW'];

/** Calls that record sound, or video with sound, in the Expo libraries the app could use. */
const RECORDING = /Audio\.Recording|useAudioRecorder|requestRecordingPermissionsAsync|\.recordAsync\(|MediaTypeOptions\.(Videos|All)|mediaTypes:\s*\[?\s*['"](videos|livePhotos)/;

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' || entry.name === 'mocks' ? [] : sources(full);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

it('blocks the microphone and drawing over other apps', () => {
  const appJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));

  expect(appJson.expo.android.blockedPermissions).toEqual(expect.arrayContaining(BLOCKED));
});

it('records no sound anywhere, so blocking the microphone breaks nothing', () => {
  // A feature that starts recording audio or video needs RECORD_AUDIO: unblock
  // it in app.json in the same change, and say why in the permission's prompt.
  const recording = sources(SRC)
    .filter((file) => RECORDING.test(fs.readFileSync(file, 'utf8')))
    .map((file) => path.relative(SRC, file));

  expect(recording).toEqual([]);
});
