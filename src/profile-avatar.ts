import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

const LEGACY_PHOTO_FILE_NAME = 'pocketpal-profile-avatar.jpg';
const LEGACY_WEB_PHOTO_KEY = 'pocketpal.profile-avatar.v1';
const WEB_PHOTO_PREFIX = 'pocketpal-photo://';

function getLegacyPhotoFile() {
  return new File(Paths.document, LEGACY_PHOTO_FILE_NAME);
}

export function getLegacyProfilePhotoUri(): string | null {
  if (Platform.OS === 'web') {
    if (typeof localStorage === 'undefined') return null;
    const legacyUri = localStorage.getItem(LEGACY_WEB_PHOTO_KEY);
    const photoId = 'legacy-v1';
    if (legacyUri) {
      localStorage.setItem(`pocketpal.profile-avatar.v2.${photoId}`, legacyUri);
      return `${WEB_PHOTO_PREFIX}${photoId}`;
    }
    return localStorage.getItem(`pocketpal.profile-avatar.v2.${photoId}`)
      ? `${WEB_PHOTO_PREFIX}${photoId}`
      : null;
  }
  const file = getLegacyPhotoFile();
  return file.exists ? file.uri : null;
}

export function finalizeLegacyProfilePhotoMigration(): void {
  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
    localStorage.removeItem(LEGACY_WEB_PHOTO_KEY);
  }
}

export function resolveProfilePhotoUri(photoUri: string): string | null {
  if (!photoUri.startsWith(WEB_PHOTO_PREFIX)) return photoUri;
  if (typeof localStorage === 'undefined') return null;
  return localStorage.getItem(`pocketpal.profile-avatar.v2.${photoUri.slice(WEB_PHOTO_PREFIX.length)}`);
}

export async function saveProfilePhoto(uri: string, webBase64?: string | null): Promise<string> {
  const photoId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  if (Platform.OS === 'web') {
    if (!webBase64 || typeof localStorage === 'undefined') {
      throw new Error('The selected image could not be saved in this browser.');
    }
    const photoUri = `${WEB_PHOTO_PREFIX}${photoId}`;
    localStorage.setItem(
      `pocketpal.profile-avatar.v2.${photoId}`,
      `data:image/jpeg;base64,${webBase64}`,
    );
    return photoUri;
  }

  const source = new File(uri);
  if (!source.exists) throw new Error('The selected image is no longer available. Please choose it again.');

  const extension = source.name.match(/\.([a-zA-Z0-9]+)$/)?.[1] ?? 'jpg';
  const destination = new File(Paths.document, `pocketpal-profile-avatar-${photoId}.${extension}`);
  const temporary = new File(Paths.document, `pocketpal-profile-avatar-${photoId}.pending`);
  try {
    await source.copy(temporary);
    if (!temporary.exists) throw new Error('The selected image could not be copied to PocketPal storage.');
    temporary.move(destination);
  } catch (copyError) {
    if (temporary.exists) temporary.delete();
    throw copyError;
  }
  return destination.uri;
}

export async function deleteSavedProfilePhoto(photoUri: string): Promise<void> {
  if (photoUri.startsWith(WEB_PHOTO_PREFIX)) {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(`pocketpal.profile-avatar.v2.${photoUri.slice(WEB_PHOTO_PREFIX.length)}`);
    }
    return;
  }

  if (Platform.OS === 'web') {
    if (photoUri.startsWith('data:') && typeof localStorage !== 'undefined') {
      const current = localStorage.getItem(LEGACY_WEB_PHOTO_KEY);
      if (current === photoUri) localStorage.removeItem(LEGACY_WEB_PHOTO_KEY);
    }
    return;
  }

  const file = new File(photoUri);
  if (file.exists) file.delete();
}

export async function deleteLegacyProfilePhoto(): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(LEGACY_WEB_PHOTO_KEY);
    return;
  }
  const file = getLegacyPhotoFile();
  if (file.exists) file.delete();
}
