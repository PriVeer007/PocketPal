import { AppState } from 'react-native';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import type { AudioPlayer } from 'expo-audio';

export type PocketPalSound =
  | 'ui_press'
  | 'ui_select'
  | 'navigation_transition'
  | 'transaction_expense'
  | 'transaction_income'
  | 'savings_allocate'
  | 'savings_withdraw'
  | 'goal_complete'
  | 'goal_milestone'
  | 'budget_warning'
  | 'budget_exhausted'
  | 'backup_complete'
  | 'restore_complete'
  | 'success'
  | 'error'
  | 'delete'
  | 'undo';

const savingsAllocateSource = require('../../assets/sfx/savings_allocate.ogg');
const errorSource = require('../../assets/sfx/error.ogg');
const successSource = require('../../assets/sfx/success.ogg');

const sources: Record<PocketPalSound, number> = {
  ui_press: require('../../assets/sfx/ui_press.ogg'),
  ui_select: require('../../assets/sfx/ui_select.ogg'),
  navigation_transition: require('../../assets/sfx/navigation_transition.ogg'),
  transaction_expense: require('../../assets/sfx/transaction_expense.ogg'),
  transaction_income: require('../../assets/sfx/transaction_income.ogg'),
  savings_allocate: savingsAllocateSource,
  savings_withdraw: require('../../assets/sfx/savings_withdraw.ogg'),
  goal_complete: require('../../assets/sfx/goal_complete.ogg'),
  goal_milestone: savingsAllocateSource,
  budget_warning: require('../../assets/sfx/budget_warning.ogg'),
  budget_exhausted: errorSource,
  backup_complete: successSource,
  restore_complete: successSource,
  success: successSource,
  error: errorSource,
  delete: require('../../assets/sfx/delete.ogg'),
  undo: require('../../assets/sfx/undo.ogg'),
};

let configured = false;
let configurationPromise: Promise<void> | null = null;
let lastPlayedAt = 0;
let lastEvent: PocketPalSound | null = null;
let playbackGeneration = 0;
let activePlayer: AudioPlayer | null = null;
let activePlaybackCleanup: (() => void) | null = null;

function stopActivePlayback() {
  const cleanup = activePlaybackCleanup;
  activePlaybackCleanup = null;
  activePlayer = null;
  cleanup?.();
}

function releasePlayer(player: AudioPlayer) {
  if (activePlayer !== player) return;
  stopActivePlayback();
}

export function stopPocketPalSound() {
  playbackGeneration += 1;
  lastEvent = null;
  stopActivePlayback();
}

export async function configurePocketPalAudio() {
  if (configured) return;
  if (configurationPromise) return configurationPromise;

  configurationPromise = setAudioModeAsync({
    playsInSilentMode: true,
    shouldPlayInBackground: false,
    interruptionMode: 'doNotMix',
  })
    .then(() => {
      configured = true;
    })
    .catch((error: unknown) => {
      configured = false;
      console.warn('PocketPal audio configuration failed.', error);
    })
    .finally(() => {
      configurationPromise = null;
    });

  return configurationPromise;
}

export function playPocketPalSound(
  event: PocketPalSound,
  enabled: boolean,
  volume = 0.6
) {
  if (!enabled) return;
  const now = Date.now();
  if (event === lastEvent && now - lastPlayedAt < 70) return;
  lastEvent = event;
  lastPlayedAt = now;
  const generation = ++playbackGeneration;
  void (async () => {
    let player: AudioPlayer | null = null;
    try {
      await configurePocketPalAudio();
      if (generation !== playbackGeneration) return;
      stopActivePlayback();
      const nextPlayer = createAudioPlayer(sources[event]);
      player = nextPlayer;
      activePlayer = nextPlayer;
      let removeStatusSubscription: (() => void) | null = null;
      const timeout = setTimeout(() => releasePlayer(nextPlayer), 5000);
      activePlaybackCleanup = () => {
        clearTimeout(timeout);
        try {
          removeStatusSubscription?.();
        } catch (error) {
          console.warn('PocketPal audio listener could not be removed.', error);
        }
        try {
          nextPlayer.pause();
        } catch (error) {
          console.warn('PocketPal audio playback could not be paused during cleanup.', error);
        }
        try {
          nextPlayer.remove();
        } catch (error) {
          console.warn('PocketPal audio player could not be released.', error);
        }
      };
      nextPlayer.volume = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 0.6;
      const subscription = nextPlayer.addListener('playbackStatusUpdate', (status) => {
        if (status.didJustFinish) releasePlayer(nextPlayer);
      });
      removeStatusSubscription = () => subscription.remove();
      nextPlayer.play();
    } catch (error) {
      if (player && activePlayer === player) releasePlayer(player);
      console.warn('PocketPal sound playback failed.', error);
    }
  })();
}

AppState.addEventListener('change', (state) => {
  if (state !== 'active') stopPocketPalSound();
});
