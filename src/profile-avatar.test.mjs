import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  getProfilePicturePersistence,
  normalizeProfilePicture,
  resolveHydratedProfilePicture,
} from './profile-picture-state.mjs';

test('profile avatars persist only their selection in preferences and images in app files', () => {
  const store = readFileSync('src/store.tsx', 'utf8');
  const profile = readFileSync('src/app/profile.tsx', 'utf8');
  const dashboard = readFileSync('src/app/index.tsx', 'utf8');
  const screen = readFileSync('src/app/profile-picture.tsx', 'utf8');
  const storage = readFileSync('src/profile-avatar.ts', 'utf8');
  const artwork = readFileSync('src/components/profile-avatar.tsx', 'utf8');
  const appConfig = readFileSync('app.json', 'utf8');

  assert.match(store, /profile_avatar_id TEXT NOT NULL DEFAULT 'fern'/);
  assert.match(store, /profilePicture: ProfilePictureSelection/);
  assert.match(store, /profile_picture_mode=\?/);
  assert.match(storage, /new File\(Paths\.document, `pocketpal-profile-avatar-\$\{photoId\}\.\$\{extension\}`\)/);
  assert.match(storage, /await source\.copy\(temporary\)/);
  assert.match(storage, /temporary\.move\(destination\)/);
  assert.match(screen, /allowsEditing: true/);
  assert.match(screen, /aspect: \[1, 1\]/);
  assert.match(screen, /Apply Picture/);
  assert.match(screen, /Remove Custom Photo/);
  assert.match(screen, /Reset Avatar/);
  assert.match(screen, /PROFILE_AVATARS\.map/);
  assert.match(profile, /<ProfileAvatar/);
  assert.match(dashboard, /<ProfileAvatar/);
  assert.match(artwork, /onError=\{\(\) => setFailedPhotoUri\(photoUri\)\}/);
  assert.match(artwork, /selection\.mode === 'custom'/);
  assert.match(appConfig, /expo-image-picker/);
});

test('profile-picture modes round-trip without retaining stale photo references', () => {
  const customA = { mode: 'custom', photoUri: 'photo://A' };
  const customB = { mode: 'custom', photoUri: 'photo://B' };
  const builtinA = { mode: 'builtin', avatarId: 'sunny' };
  const builtinB = { mode: 'builtin', avatarId: 'river' };
  const roundTrip = (selection) => {
    const stored = getProfilePicturePersistence(selection);
    return normalizeProfilePicture(stored.mode, stored.avatarId, stored.photoUri);
  };

  assert.deepEqual(roundTrip(customA), customA);
  assert.deepEqual(roundTrip(builtinA), builtinA);
  assert.deepEqual(roundTrip(builtinB), builtinB);
  assert.deepEqual(roundTrip({ mode: 'default' }), { mode: 'default' });
  assert.deepEqual(getProfilePicturePersistence(builtinB), {
    mode: 'builtin',
    avatarId: 'river',
    photoUri: null,
  });
  assert.deepEqual(getProfilePicturePersistence({ mode: 'default' }), {
    mode: 'default',
    avatarId: null,
    photoUri: null,
  });
  assert.notDeepEqual(roundTrip(customB), roundTrip(customA));
});

test('profile-picture hydration migrates legacy photo state and falls back when its image is unavailable', () => {
  assert.deepEqual(
    normalizeProfilePicture(undefined, undefined, undefined, 'photo', 'file://legacy-photo.jpg'),
    { mode: 'custom', photoUri: 'file://legacy-photo.jpg' },
  );
  assert.deepEqual(
    normalizeProfilePicture('custom', null, null),
    { mode: 'default' },
  );
  assert.deepEqual(
    normalizeProfilePicture('builtin', 'river', 'file://stale-photo.jpg'),
    { mode: 'builtin', avatarId: 'river' },
  );
  assert.deepEqual(
    resolveHydratedProfilePicture(
      { mode: 'builtin', avatarId: 'river' },
      { mode: 'custom', photoUri: 'file://stale-photo.jpg' },
      true,
    ),
    { mode: 'builtin', avatarId: 'river' },
  );
});

