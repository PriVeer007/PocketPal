export const BUILTIN_PROFILE_AVATAR_IDS = [
  'fern',
  'sunny',
  'river',
  'berry',
  'peach',
  'midnight',
];

export function normalizeProfilePicture(
  mode,
  avatarId,
  photoUri,
  legacyAvatarId,
  legacyPhotoUri,
) {
  if (mode === 'custom') {
    const uri = photoUri || legacyPhotoUri;
    return uri ? { mode: 'custom', photoUri: uri } : { mode: 'default' };
  }

  if (mode === 'builtin' && isBuiltinAvatarId(avatarId)) {
    return { mode: 'builtin', avatarId };
  }

  if (mode === 'default') return { mode: 'default' };

  if (legacyAvatarId === 'photo') {
    return legacyPhotoUri ? { mode: 'custom', photoUri: legacyPhotoUri } : { mode: 'default' };
  }
  if (isBuiltinAvatarId(legacyAvatarId) && legacyAvatarId !== 'fern') {
    return { mode: 'builtin', avatarId: legacyAvatarId };
  }
  return { mode: 'default' };
}

export function isBuiltinAvatarId(value) {
  return BUILTIN_PROFILE_AVATAR_IDS.some((avatarId) => avatarId === value);
}

export function getProfilePicturePersistence(selection) {
  if (selection.mode === 'builtin') {
    return { mode: 'builtin', avatarId: selection.avatarId, photoUri: null };
  }
  if (selection.mode === 'custom') {
    return { mode: 'custom', avatarId: null, photoUri: selection.photoUri };
  }
  return { mode: 'default', avatarId: null, photoUri: null };
}

export function resolveHydratedProfilePicture(current, hydrated, preserveCurrent) {
  return preserveCurrent ? current : hydrated;
}
