import React, { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import type { BuiltinProfileAvatarId, ProfilePictureSelection } from '@/profile-picture-state.mjs';
import { resolveProfilePhotoUri } from '@/profile-avatar';

type AvatarPalette = {
  background: string;
  skin: string;
  hair: string;
  shirt: string;
  accent: string;
  hairStyle: 'crop' | 'wave' | 'curl' | 'part' | 'bun' | 'cap';
  accessory?: 'glasses' | 'freckles' | 'headband';
};

const palettes: Record<BuiltinProfileAvatarId, AvatarPalette> = {
  fern: { background: '#DDEFE2', skin: '#C9825F', hair: '#26392F', shirt: '#347B58', accent: '#8BC59A', hairStyle: 'crop' },
  sunny: { background: '#FFF0CF', skin: '#E5A57D', hair: '#5A362B', shirt: '#E29A42', accent: '#F5CF73', hairStyle: 'curl', accessory: 'freckles' },
  river: { background: '#DCECF4', skin: '#A96E51', hair: '#242F3D', shirt: '#397C9A', accent: '#82B8CE', hairStyle: 'wave', accessory: 'glasses' },
  berry: { background: '#F0E3F4', skin: '#E0A17D', hair: '#3D2941', shirt: '#8B5A95', accent: '#C597D0', hairStyle: 'bun', accessory: 'headband' },
  peach: { background: '#FBE5D9', skin: '#8F583E', hair: '#211C1B', shirt: '#D9785D', accent: '#F0AA8C', hairStyle: 'part', accessory: 'freckles' },
  midnight: { background: '#DFE4F2', skin: '#D38D69', hair: '#2B3046', shirt: '#586C9C', accent: '#9AA9D1', hairStyle: 'cap', accessory: 'glasses' },
};

export const PROFILE_AVATARS: { id: BuiltinProfileAvatarId; name: string }[] = [
  { id: 'fern', name: 'Fern' },
  { id: 'sunny', name: 'Sunny' },
  { id: 'river', name: 'River' },
  { id: 'berry', name: 'Berry' },
  { id: 'peach', name: 'Peach' },
  { id: 'midnight', name: 'Midnight' },
];

export function ProfileAvatar({
  selection,
  size,
}: {
  selection: ProfilePictureSelection;
  size: number;
}) {
  const [failedPhotoUri, setFailedPhotoUri] = useState<string | null>(null);

  const storedPhotoUri = selection.mode === 'custom' ? selection.photoUri : null;
  const photoUri = storedPhotoUri ? resolveProfilePhotoUri(storedPhotoUri) : null;
  const photo = photoUri && failedPhotoUri !== photoUri;
  const avatarId = selection.mode === 'builtin' ? selection.avatarId : 'fern';
  const colors = palettes[avatarId];

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={photo ? 'Custom profile picture' : selection.mode === 'default' ? 'Default avatar' : `${PROFILE_AVATARS.find((item) => item.id === avatarId)?.name ?? 'Fern'} avatar`}
      style={[styles.frame, { width: size, height: size, borderRadius: size / 2 }]}
    >
      {photo ? (
        <Image
          source={{ uri: photoUri }}
          onError={() => setFailedPhotoUri(photoUri)}
          resizeMode="cover"
          style={[StyleSheet.absoluteFill, { borderRadius: size / 2 }]}
        />
      ) : (
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Circle cx="50" cy="50" r="50" fill={colors.background} />
          <Path d="M10 100c2-22 17-34 40-34s38 12 40 34" fill={colors.shirt} />
          <Path d="M39 61h22v17H39z" fill={colors.skin} />
          <Ellipse cx="50" cy="43" rx="23" ry="27" fill={colors.skin} />
          {renderHair(colors)}
          <Circle cx="41" cy="45" r="2" fill="#29241F" />
          <Circle cx="59" cy="45" r="2" fill="#29241F" />
          <Path d="M45 56q5 4 10 0" fill="none" stroke="#74483A" strokeWidth="2" strokeLinecap="round" />
          {colors.accessory === 'glasses' ? (
            <>
              <Circle cx="41" cy="45" r="7" fill="none" stroke={colors.hair} strokeWidth="2" />
              <Circle cx="59" cy="45" r="7" fill="none" stroke={colors.hair} strokeWidth="2" />
              <Path d="M48 45h4" stroke={colors.hair} strokeWidth="2" />
            </>
          ) : null}
          {colors.accessory === 'freckles' ? (
            <>
              <Circle cx="34" cy="53" r="1" fill="#A7654D" />
              <Circle cx="38" cy="55" r="1" fill="#A7654D" />
              <Circle cx="66" cy="53" r="1" fill="#A7654D" />
              <Circle cx="62" cy="55" r="1" fill="#A7654D" />
            </>
          ) : null}
          {colors.accessory === 'headband' ? (
            <Path d="M28 37q22-17 44 0" fill="none" stroke={colors.accent} strokeWidth="5" />
          ) : null}
        </Svg>
      )}
    </View>
  );
}

function renderHair(colors: AvatarPalette) {
  if (colors.hairStyle === 'crop') {
    return <Path d="M27 46c-4-24 8-34 24-34 18 0 28 11 23 35l-6-13c-10 5-25 5-35 0z" fill={colors.hair} />;
  }
  if (colors.hairStyle === 'wave') {
    return <Path d="M27 47c-7-25 9-37 24-37 19 0 30 14 23 37l-7-9-5 7-7-9-7 8-8-8z" fill={colors.hair} />;
  }
  if (colors.hairStyle === 'curl') {
    return (
      <>
        <Path d="M27 48c-6-20 5-35 23-35 18 0 30 14 23 35l-7-5-5 4-7-5-7 5-7-5z" fill={colors.hair} />
        <Circle cx="31" cy="24" r="8" fill={colors.hair} />
        <Circle cx="43" cy="17" r="8" fill={colors.hair} />
        <Circle cx="57" cy="17" r="8" fill={colors.hair} />
        <Circle cx="69" cy="25" r="8" fill={colors.hair} />
      </>
    );
  }
  if (colors.hairStyle === 'part') {
    return <Path d="M27 45c-5-21 7-34 25-34 18 0 26 13 22 32-6-10-11-17-17-20-7 7-17 11-30 12z" fill={colors.hair} />;
  }
  if (colors.hairStyle === 'bun') {
    return (
      <>
        <Path d="M27 46c-6-22 7-34 24-34 18 0 28 13 22 35l-8-10-8-5-9 6-13-1z" fill={colors.hair} />
        <Circle cx="69" cy="17" r="10" fill={colors.hair} />
      </>
    );
  }
  return (
    <>
      <Path d="M25 42q3-30 25-30t25 30l-9-7q-14 6-32 1z" fill={colors.hair} />
      <Rect x="27" y="31" width="46" height="7" rx="3.5" fill={colors.accent} />
    </>
  );
}

const styles = StyleSheet.create({
  frame: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
