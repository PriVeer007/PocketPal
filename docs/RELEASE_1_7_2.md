# PocketPal 1.7.2 Release Notes

## Reminder scheduling

Daily check-in reminders use the Expo Notifications wall-clock DAILY trigger with
`delivery: "alarmClock"` on Android. The app declares `SCHEDULE_EXACT_ALARM` and
provides a user action for Android exact-alarm settings. Android notification
permission and exact-alarm permission are handled independently.

When exact alarms are unavailable or revoked, Expo falls back to its best-effort
delivery mechanism. Exact timing cannot be guaranteed across OEM battery policies,
Doze, reboot, timezone changes, or restricted-background devices.

## Haptics

Test Haptic now has a native Android `PocketPalHaptics` module. Pressing and
holding starts a repeating vibration and release, cancellation, unmount, or app
backgrounding stops it. Ordinary haptic events remain Expo Haptics and respect
the independent global Haptics setting.

Native compilation could not complete in this environment because no Android
SDK location was configured.

## Animation controls

Full, Reduced, and Off are persisted preferences. Reusable Reanimated primitives
now consult `usePocketPalMotion`, which combines the saved preference with the
system reduced-motion state. Reduced and Off disable decorative entrance, press,
progress, hero glow, and particle-style movement.

## Backup compatibility

JSON backup schema is now version 2. It preserves current appearance, sound,
haptic, animation, visual style, reminder, and tutorial preferences in addition
to financial records. Schema 1 remains accepted and is migrated into current
defaults safely. Unsupported future schemas are rejected. Import remains atomic.

## Income sound

The income event now uses the verified CC0 Kenney `Glass 001` asset. Details are
recorded in `docs/SOUND_ASSET_CREDITS.md`.

## Version

- PocketPal app version: 1.7.2
- Android versionName: 1.7.2
- Android versionCode: 3
- Android package: com.pocketpal.studentbudget

## Verification

- `npx tsc --noEmit`: passed
- `npx expo lint`: passed with 13 React Native asset `require()` warnings
- Existing tests: 96 passed
- Native Kotlin compilation: blocked by missing Android SDK configuration
- APK build and physical-device haptic/OLED/OEM notification testing: not performed
