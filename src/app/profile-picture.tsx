import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Platform, StyleSheet, View } from 'react-native';
import { AppText, Screen, Surface, useAccentForeground, usePalette } from '@/components/app-ui';
import { ProfileAvatar, PROFILE_AVATARS } from '@/components/profile-avatar';
import { Spacing } from '@/constants/theme';
import { deleteSavedProfilePhoto, saveProfilePhoto } from '@/profile-avatar';
import { type BuiltinProfileAvatarId } from '@/profile-picture-state.mjs';
import { useFinance } from '@/store';

export default function ProfilePictureScreen() {
  const p = usePalette();
  const { preferences, savePreferences } = useFinance();
  const onAccent = useAccentForeground();
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [previewBase64, setPreviewBase64] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const choosePhoto = async () => {
    setError('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        base64: Platform.OS === 'web',
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      setPreviewUri(asset.uri);
      setPreviewBase64(asset.base64 ?? null);
    } catch (pickerError) {
      console.error('Could not open the profile picture picker.', pickerError);
      setError(pickerError instanceof Error ? pickerError.message : 'Could not open your photo library.');
    }
  };

  const clearPreviousPhoto = async () => {
    if (preferences.profilePicture.mode === 'custom') {
      await cleanUnusedPhoto(preferences.profilePicture.photoUri);
    }
  };

  const cleanUnusedPhoto = async (photoUri: string) => {
    try {
      await deleteSavedProfilePhoto(photoUri);
    } catch (cleanupError) {
      console.error('An unreferenced profile photo could not be removed.', cleanupError);
      setError('Your avatar changed, but the previous photo could not be removed from this device.');
    }
  };

  const selectAvatar = async (avatarId: BuiltinProfileAvatarId) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await savePreferences({ profilePicture: { mode: 'builtin', avatarId } });
      await clearPreviousPhoto();
      setPreviewUri(null);
      setPreviewBase64(null);
    } catch (saveError) {
      console.error('Could not save the selected PocketPal avatar.', saveError);
      setError(saveError instanceof Error ? saveError.message : 'Could not save this avatar.');
    } finally {
      setBusy(false);
    }
  };

  const applyPhoto = async () => {
    if (!previewUri || busy) return;
    setBusy(true);
    setError('');
    let newPhotoUri: string | null = null;
    try {
      newPhotoUri = await saveProfilePhoto(previewUri, previewBase64);
      await savePreferences({ profilePicture: { mode: 'custom', photoUri: newPhotoUri } });
      if (
        preferences.profilePicture.mode === 'custom' &&
        preferences.profilePicture.photoUri !== newPhotoUri
      ) {
        await cleanUnusedPhoto(preferences.profilePicture.photoUri);
      }
      setPreviewUri(null);
      setPreviewBase64(null);
    } catch (saveError) {
      console.error('Could not save the PocketPal profile picture.', saveError);
      setError(saveError instanceof Error ? saveError.message : 'Could not save this picture.');
    } finally {
      setBusy(false);
    }
  };

  const resetAvatar = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await savePreferences({ profilePicture: { mode: 'default' } });
      await clearPreviousPhoto();
      setPreviewUri(null);
      setPreviewBase64(null);
    } catch (removeError) {
      console.error('Could not remove the PocketPal profile picture.', removeError);
      setError(removeError instanceof Error ? removeError.message : 'Could not remove this picture.');
    } finally {
      setBusy(false);
    }
  };

  const showingPreview = Boolean(previewUri);
  const displaySelection =
    showingPreview && previewUri
      ? { mode: 'custom' as const, photoUri: previewUri }
      : preferences.profilePicture;

  return (
    <Screen eyebrow="STUDENT PROFILE" title="Profile Picture" hasBottomNav={false}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back to Settings"
        onPress={() => router.back()}
        style={styles.backButton}
      >
        <AppText variant="captionMedium" color={p.accent}>‹  Back to Settings</AppText>
      </Pressable>

      <Surface style={styles.previewCard}>
        <ProfileAvatar selection={displaySelection} size={112} />
        <View style={styles.previewCopy}>
          <AppText variant="headline">{showingPreview ? 'Preview your picture' : 'Your profile picture'}</AppText>
          <AppText variant="caption" color={p.textSecondary}>
            {showingPreview ? 'This square crop is shown before you apply it.' : 'Choose an original PocketPal avatar or a photo from your gallery.'}
          </AppText>
        </View>
      </Surface>

      <View style={styles.section}>
        <View style={styles.sectionHeading}>
          <AppText variant="headline">Choose Built-in Avatar</AppText>
          <AppText variant="caption" color={p.textSecondary}>Pick an illustrated style</AppText>
        </View>
        <View style={styles.avatarGrid}>
          {PROFILE_AVATARS.map((avatar) => {
            const selected =
              !showingPreview &&
              preferences.profilePicture.mode === 'builtin' &&
              preferences.profilePicture.avatarId === avatar.id;
            return (
              <Pressable
                key={avatar.id}
                accessibilityRole="button"
                accessibilityLabel={`${avatar.name} avatar`}
                accessibilityState={{ selected, disabled: busy }}
                disabled={busy}
                onPress={() => { void selectAvatar(avatar.id); }}
                style={[
                  styles.avatarOption,
                  {
                    borderColor: selected ? p.accent : p.border,
                    backgroundColor: selected ? p.accentSoft : p.backgroundElement,
                  },
                ]}
              >
                <ProfileAvatar selection={{ mode: 'builtin', avatarId: avatar.id }} size={54} />
                <AppText variant="captionMedium" color={selected ? p.accent : p.text}>{avatar.name}</AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Surface style={styles.photoActions}>
        <View style={styles.sectionHeading}>
          <AppText variant="headline">Change Photo</AppText>
          <AppText variant="caption" color={p.textSecondary}>Cropped to a square and saved on this device.</AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Change Photo"
          disabled={busy}
          onPress={() => { void choosePhoto(); }}
          style={[styles.actionButton, { backgroundColor: p.accentSoft, borderColor: p.border }]}
        >
          <AppText variant="bodyMedium" weight="600" color={p.accent}>Choose from Gallery</AppText>
        </Pressable>
        {showingPreview ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Apply profile picture"
            disabled={busy}
            onPress={() => { void applyPhoto(); }}
            style={[styles.actionButton, { backgroundColor: p.accent, borderColor: p.accent }]}
          >
            <AppText variant="bodyMedium" weight="600" color={onAccent}>Apply Picture</AppText>
          </Pressable>
        ) : null}
        {preferences.profilePicture.mode !== 'default' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              preferences.profilePicture.mode === 'custom'
                ? 'Remove Custom Photo'
                : 'Reset Avatar'
            }
            disabled={busy}
            onPress={() => { void resetAvatar(); }}
            style={styles.removeButton}
          >
            <AppText variant="captionMedium" color={p.destructive}>
              {preferences.profilePicture.mode === 'custom' ? 'Remove Custom Photo' : 'Reset Avatar'}
            </AppText>
          </Pressable>
        ) : null}
        {busy ? <AppText variant="caption" color={p.textSecondary}>Saving…</AppText> : null}
        {error ? <AppText variant="caption" color={p.warning}>{error}</AppText> : null}
      </Surface>
    </Screen>
  );
}

const styles = StyleSheet.create({
  backButton: {
    minHeight: 40,
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
  previewCard: {
    alignItems: 'center',
    gap: Spacing.twelve,
    paddingVertical: Spacing.twentyFour,
  },
  previewCopy: {
    alignItems: 'center',
    gap: Spacing.four,
  },
  section: {
    gap: Spacing.twelve,
  },
  sectionHeading: {
    gap: Spacing.four,
  },
  avatarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.eight,
  },
  avatarOption: {
    flexGrow: 1,
    flexBasis: '30%',
    minWidth: 92,
    minHeight: 100,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.eight,
    borderWidth: 1,
    borderRadius: 18,
  },
  photoActions: {
    gap: Spacing.twelve,
  },
  actionButton: {
    minHeight: 48,
    paddingHorizontal: Spacing.sixteen,
    borderWidth: 1,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeButton: {
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
