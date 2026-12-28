export const BUILTIN_PROFILE_AVATAR_IDS: readonly [
  'fern',
  'sunny',
  'river',
  'berry',
  'peach',
  'midnight',
];

export type BuiltinProfileAvatarId = (typeof BUILTIN_PROFILE_AVATAR_IDS)[number];
export type ProfilePictureSelection =
  | { mode: 'default' }
  | { mode: 'builtin'; avatarId: BuiltinProfileAvatarId }
  | { mode: 'custom'; photoUri: string };

export function normalizeProfilePicture(
  mode: string | null | undefined,
  avatarId: string | null | undefined,
  photoUri: string | null | undefined,
  legacyAvatarId?: string | null,
  legacyPhotoUri?: string | null,
): ProfilePictureSelection;
export function isBuiltinAvatarId(value: string | null | undefined): value is BuiltinProfileAvatarId;
export function getProfilePicturePersistence(
  selection: ProfilePictureSelection,
): { mode: ProfilePictureSelection['mode']; avatarId: string | null; photoUri: string | null };
export function resolveHydratedProfilePicture(
  current: ProfilePictureSelection,
  hydrated: ProfilePictureSelection,
  preserveCurrent: boolean,
): ProfilePictureSelection;
