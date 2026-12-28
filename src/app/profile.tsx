import { requestBudgetModeConfirmation } from "@/budget-mode-confirmation.mjs";
import {
  ActionButton,
  AppScaffold,
  AppText,
  Screen,
  SectionTitle,
  SpotlightTarget,
  Surface,
  ui,
  useAccentForeground,
  usePalette,
} from "@/components/app-ui";
import { Spacing } from "@/constants/theme";
import { ProfileAvatar } from "@/components/profile-avatar";
import {
  currencyDigits,
  generateBackupJSON,
  generateExpensesCSV,
  getBudgetModeState,
  nextCycleStart,
  toMinorUnits,
  validateBackupPayload,
} from "@/finance.mjs";
import { saveBackupWithDirectoryPicker } from "@/backup-export.mjs";
import { Directory } from "expo-file-system";
import {
  getNotificationPermissionStatus,
  getExactAlarmPermissionStatus,
  reconcileDailyCheckInNotification,
  requestNotificationPermission,
  requestExactAlarmPermission,
} from "@/notifications";
import { CATEGORIES, Category, useFinance } from "@/store";
import { markTutorialAction } from "@/tutorial-state-machine.mjs";
import { playPocketPalSound, stopPocketPalSound } from "@/fx/sound-manager";
import { startHoldHaptic, stopHoldHaptic, triggerHaptic } from "@/fx/haptics-manager";
import DateTimePicker, {
  DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { router, type RelativePathString } from "expo-router";
import { SymbolView, type AndroidSymbol, type SFSymbol } from "expo-symbols";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  AppState,
  Linking,
  PanResponder,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Switch,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";

function DraggableVolumeSlider({
  value,
  soundEnabled,
  p,
  onCommit,
}: {
  value: number;
  soundEnabled: boolean;
  p: ReturnType<typeof usePalette>;
  onCommit: (volume: number) => void;
}) {
  const [draftVolume, setDraftVolume] = useState(value);
  const [trackWidth, setTrackWidth] = useState(1);

  const updateFromX = useCallback((x: number) => {
    const width = Math.max(1, trackWidth);
    const volume = Math.round(Math.min(1, Math.max(0, x / width)) * 100) / 100;
    setDraftVolume(volume);
  }, [trackWidth]);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (event) => updateFromX(event.nativeEvent.locationX),
        onPanResponderMove: (event) => updateFromX(event.nativeEvent.locationX),
        onPanResponderRelease: () => onCommit(draftVolume),
        onPanResponderTerminate: () => onCommit(draftVolume),
      }),
    [draftVolume, onCommit, updateFromX],
  );

  return (
    <View
      {...responder.panHandlers}
      onLayout={(event) => {
        setTrackWidth(event.nativeEvent.layout.width);
      }}
      accessibilityRole="adjustable"
      accessibilityLabel="Sound volume"
      accessibilityValue={{
        min: 0,
        max: 100,
        now: Math.round(draftVolume * 100),
        text: `${Math.round(draftVolume * 100)} percent`,
      }}
      style={styles.volumeTrackTouch}
    >
      <View style={[styles.volumeTrack, { backgroundColor: p.backgroundSelected }]}>
        <View
          style={[
            styles.volumeFill,
            {
              width: `${Math.round(draftVolume * 100)}%`,
              backgroundColor: p.accent,
            },
          ]}
        />
        <View
          pointerEvents="none"
          style={[
            styles.volumeThumb,
            {
              left: `${Math.round(draftVolume * 100)}%`,
              backgroundColor: p.accent,
              borderColor: p.backgroundElement,
              opacity: soundEnabled ? 1 : 0.45,
              marginLeft: -10,
            },
          ]}
        />
      </View>
    </View>
  );
}

function formatMinorToInput(minor: number, currency: string) {
  const digits = currencyDigits(currency);
  return (minor / 10 ** digits).toFixed(digits);
}

export type SettingsCategory =
  | "budget-spending-mode"
  | "alerts"
  | "appearance"
  | "data"
  | "about";

export default function ProfileScreen({
  category,
}: {
  category?: SettingsCategory;
} = {}) {
  const p = usePalette();
  const onAccent = useAccentForeground();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const nextDay = new Date();
    nextDay.setHours(24, 0, 0, 0);
    const timeout = setTimeout(
      () => setNow(new Date()),
      nextDay.getTime() - Date.now() + 1,
    );
    return () => clearTimeout(timeout);
  }, [now]);
  const {
    preferences,
    expenses,
    incomes,
    goals,
    goalRecords,
    goalTransactions,
    budgets,
    zeroSpendDays,
    savePreferences,
    saveBudget,
    resetAllData,
    tutorialMode,
  } = useFinance();

  const [name, setName] = useState(preferences.name);
  const [allowance, setAllowance] = useState(
    formatMinorToInput(preferences.allowanceMinor, preferences.currency),
  );
  const [budgetDrafts, setBudgetDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      CATEGORIES.map((cat) => [
        cat,
        formatMinorToInput(budgets[cat] ?? 0, preferences.currency),
      ]),
    ),
  );
  const [pendingPacingMode, setPendingPacingMode] = useState(
    preferences.pacingMode,
  );
  const [showReminderPicker, setShowReminderPicker] = useState(false);
  const [budgetModeSaving, setBudgetModeSaving] = useState(false);
  const budgetModeState = getBudgetModeState(preferences, now);
  const isMonthlyCycleScheduled =
    budgetModeState.scheduledMode === "monthly_cycle";

  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const backupExportInProgressRef = useRef(false);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") stopHoldHaptic();
    });
    return () => {
      stopHoldHaptic();
      subscription.remove();
    };
  }, []);

  const exportCSV = async () => {
    if (tutorialMode) {
      setNotice(
        "Exports are paused during the tutorial; demo records are not included.",
      );
      return;
    }
    try {
      const csv = generateExpensesCSV(expenses, preferences.currency);
      await Share.share({
        title: "PocketPal Expenses Export",
        message: csv,
      });
      setNotice("Expense CSV ready to share.");
    } catch {
      setError("Could not export your spending CSV.");
    }
  };

  const exportJSON = async () => {
    if (tutorialMode) {
      setNotice(
        "Backups are paused during the tutorial; demo records are not included.",
      );
      return;
    }
    if (backupExportInProgressRef.current) return;
    setError("");
    setNotice("");
    try {
      console.info("[backup-export] Generating database backup JSON.");
      const backup = generateBackupJSON(
        preferences,
        expenses,
        goalRecords,
        budgets,
        zeroSpendDays,
        incomes,
        goalTransactions,
      );
      if (!backup.trim()) {
        throw new Error("The generated backup is empty.");
      }
      console.info(`[backup-export] Generated JSON (${backup.length} characters).`);
      validateBackupPayload(JSON.parse(backup));

      if (Platform.OS === "android") {
        const result = await saveBackupWithDirectoryPicker(backup, {
          pickDirectory: () => Directory.pickDirectoryAsync(),
          inProgressRef: backupExportInProgressRef,
        });
        if (result.status === "cancelled") {
          setNotice("Database backup export cancelled.");
          return;
        }
        if (result.status === "busy") return;
      } else {
        backupExportInProgressRef.current = true;
        try {
          console.info("[backup-export] Sharing JSON through the platform share sheet.");
          await Share.share({
            title: "PocketPal SQLite Backup",
            message: backup,
          });
        } finally {
          backupExportInProgressRef.current = false;
        }
      }

      playPocketPalSound(
        "backup_complete",
        preferences.soundEffectsEnabled,
        preferences.soundVolume,
      );
      setNotice("Database backup saved successfully.");
    } catch (exportError) {
      console.error(
        "[backup-export] Export failed in the Settings screen.",
        exportError,
        exportError instanceof Error ? exportError.stack : undefined,
      );
      const message = exportError instanceof Error
        ? exportError.message
        : String(exportError);
      setError(`We can't save this file. ${message}`);
    } finally {
      backupExportInProgressRef.current = false;
    }
  };

  const handleResetAllData = () => {
    if (tutorialMode) {
      setNotice("Reset All Data is preview-blocked during this tutorial.");
      return;
    }
    Alert.alert(
      "Reset All Data?",
      "All local SQLite records (expenses, incomes, zero-spend days, goals, and budgets) will be permanently cleared from this device.",
      [
        { text: "Keep My Data", style: "cancel" },
        {
          text: "Reset Everything",
          style: "destructive",
          onPress: () => {
            void resetAllData().catch((resetError: unknown) => {
              setError(
                resetError instanceof Error
                  ? `Could not reset all data. ${resetError.message}`
                  : "Could not reset all data.",
              );
            });
          },
        },
      ],
    );
  };

  const openTutorial = () => {
    router.push("/tutorial-selection" as never);
  };

  const saveAllowance = async () => {
    const num = Number(allowance.replace(/,/g, ""));
    const minor = toMinorUnits(num, preferences.currency);
    if (!minor) {
      setError("Enter an allowance amount greater than zero.");
      return;
    }
    try {
      await savePreferences({ allowanceMinor: minor });
      setError("");
      setNotice("Monthly allowance updated.");
    } catch {
      setError("Could not update your allowance.");
    }
  };

  const saveName = async () => {
    if (name.trim().length > 32) {
      setError("Keep your name under 32 characters.");
      return;
    }
    try {
      await savePreferences({ name: name.trim() });
      setError("");
      setNotice("Profile name updated.");
    } catch {
      setError("Could not update your profile name.");
    }
  };

  const saveCategoryBudget = async (category: Category) => {
    const parsed = Number((budgetDrafts[category] ?? "").replace(/,/g, ""));
    if (!Number.isFinite(parsed) || parsed < 0) {
      setError("Enter a valid category amount (0 to remove).");
      return;
    }
    try {
      const minor = toMinorUnits(parsed, preferences.currency) ?? 0;
      await saveBudget(category, minor);
      if (tutorialMode) markTutorialAction("preview-category-budget");
      setError("");
      setNotice(`${category} budget updated.`);
    } catch {
      setError("Could not update category budget.");
    }
  };

  const changeCycleDay = async (day: number) => {
    try {
      await savePreferences({ cycleStartDay: day });
      setError("");
      setNotice(
        budgetModeState.scheduledMode === "monthly_cycle"
          ? `Scheduled Monthly Cycle will begin on ${nextCycleStart(new Date(), day).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}.`
          : `Allowance cycle now starts on day ${day}.`,
      );
    } catch {
      setError("Could not update cycle start day.");
    }
  };

  const changeBudgetingMode = (mode: "monthly_cycle" | "no_cycle") => {
    if (tutorialMode) {
      markTutorialAction("preview-budget-mode");
    }
    if (
      (mode === budgetModeState.activeMode &&
        budgetModeState.scheduledMode === null) ||
      budgetModeSaving
    )
      return;
    if (mode === "no_cycle") {
      const confirmSwitch = () => {
        setBudgetModeSaving(true);
        void savePreferences({ budgetingMode: "no_cycle" })
          .then(() => {
            setError("");
            setNotice("No Fixed Cycle budgeting enabled.");
            if (!tutorialMode) void triggerHaptic("selection", preferences.hapticsEnabled);
            if (tutorialMode) markTutorialAction("preview-budget-mode");
          })
          .catch(() => setError("Could not change budgeting mode."))
          .finally(() => setBudgetModeSaving(false));
      };
      const message =
        "Your current available balance will become the opening balance. Your existing Monthly Cycle, transaction history, and savings records will be preserved. New income, expenses, and savings activity will update this balance without a monthly reset.";
      requestBudgetModeConfirmation({
        platform: Platform.OS,
        title: "Switch To No Fixed Cycle?",
        message,
        confirmLabel: "Switch Mode",
        onConfirm: confirmSwitch,
        confirmInBrowser: (prompt) => window.confirm(prompt),
        showNativeAlert: (title, alertMessage, buttons) =>
          Alert.alert(title, alertMessage, buttons),
      });
      return;
    }

    const parsed = Number(allowance.replace(/,/g, ""));
    const allowanceMinor = toMinorUnits(parsed, preferences.currency);
    if (!allowanceMinor) {
      setError(
        "Set a monthly allowance greater than zero before switching modes.",
      );
      return;
    }
    const effectiveDate = nextCycleStart(new Date(), preferences.cycleStartDay);
    const message =
      `Monthly Cycle will begin on ${effectiveDate.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}. Until then, No Fixed Cycle remains active and your current balance continues to update. Existing spending, income, savings, and transaction history remain unchanged; the configured allowance starts on that reset date.`;
    const confirmSwitch = () => {
      setBudgetModeSaving(true);
      void savePreferences({
        budgetingMode: "monthly_cycle",
        allowanceMinor,
      })
        .then(() => {
          setError("");
          if (!tutorialMode) void triggerHaptic("selection", preferences.hapticsEnabled);
          setNotice(
            `Monthly Cycle scheduled for ${effectiveDate.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}.`,
          );
          if (tutorialMode) markTutorialAction("preview-budget-mode");
        })
        .catch(() => setError("Could not change budgeting mode."))
        .finally(() => setBudgetModeSaving(false));
    };
    requestBudgetModeConfirmation({
      platform: Platform.OS,
      title: "Schedule Monthly Cycle?",
      message,
      confirmLabel: "Schedule",
      onConfirm: confirmSwitch,
      confirmInBrowser: (prompt) => window.confirm(prompt),
      showNativeAlert: (title, alertMessage, buttons) =>
        Alert.alert(title, alertMessage, buttons),
    });
  };

  const changeAppearance = async (mode: "system" | "light" | "dark") => {
    try {
      await savePreferences({ themeMode: mode });
      if (!tutorialMode) void triggerHaptic("selection", preferences.hapticsEnabled);
      if (tutorialMode) markTutorialAction("preview-theme");
      setError("");
      setNotice("Appearance updated.");
    } catch {
      setError("Could not update appearance.");
    }
  };

  const changeFXPreferences = async (
    patch: Partial<typeof preferences>,
  ) => {
    if (patch.soundEffectsEnabled === false) stopPocketPalSound();
    try {
      await savePreferences(patch);
      if (tutorialMode) {
        if (patch.visualStyle) markTutorialAction("preview-visual-style");
        markTutorialAction("preview-appearance-feel");
      }
      if (patch.soundEffectsEnabled === true) {
        playPocketPalSound("ui_select", true, preferences.soundVolume);
      }
      if (patch.hapticsEnabled === true) {
        void triggerHaptic("selection", true);
      }
      setNotice("Appearance & feel updated.");
    } catch {
      setError("Could not update Appearance & feel.");
    }
  };

  const changePacingMode = async (mode: "adaptive" | "fixed") => {
    try {
      await savePreferences({ pacingMode: mode });
      if (tutorialMode) markTutorialAction("preview-pacing");
      if (!tutorialMode) void triggerHaptic("selection", preferences.hapticsEnabled);
      setError("");
      setNotice(`Pacing set to ${mode === "adaptive" ? "Adaptive" : "Fixed"}.`);
    } catch {
      setError("Could not update daily pacing mode.");
    }
  };

  const changeBudgetNotifications = async (enabled: boolean) => {
    if (tutorialMode) {
      await savePreferences({ budgetNotificationsEnabled: enabled });
      markTutorialAction("preview-reminders");
      setNotice(
        "Tutorial preview: budget notification preference changed without Android permission.",
      );
      return;
    }
    if (enabled) {
      const status = await getNotificationPermissionStatus();
      if (status !== "granted") {
        const requested = await requestNotificationPermission();
        if (requested !== "granted") {
          setError(
            "Android notification permission was denied. Budget alerts will remain disabled.",
          );
          await savePreferences({ budgetNotificationsEnabled: false });
          return;
        }
      }
    }
    await savePreferences({ budgetNotificationsEnabled: enabled });
    setNotice(
      enabled
        ? "Budget notifications enabled."
        : "Budget notifications disabled.",
    );
  };

  const changeInAppAlerts = async (enabled: boolean) => {
    await savePreferences({ inAppBudgetAlertsEnabled: enabled });
    if (tutorialMode) markTutorialAction("preview-reminders");
    setNotice(
      enabled
        ? "In-app budget pop-ups enabled."
        : "In-app budget pop-ups disabled.",
    );
  };

  const requestExactReminderPermission = async () => {
    if (tutorialMode) {
      setNotice("Tutorial preview: exact reminder permission is unchanged.");
      return;
    }
    try {
      const status = await getExactAlarmPermissionStatus();
      if (status === "granted") {
        setNotice("Exact reminder scheduling is already allowed.");
        await reconcileDailyCheckInNotification(
          preferences.dailyCheckInEnabled,
          preferences.dailyCheckInHour,
          preferences.dailyCheckInMinute,
        );
        return;
      }
      const requested = await requestExactAlarmPermission();
      if (requested === "granted") {
        setNotice("Exact reminder scheduling enabled.");
        await reconcileDailyCheckInNotification(
          preferences.dailyCheckInEnabled,
          preferences.dailyCheckInHour,
          preferences.dailyCheckInMinute,
        );
      } else {
        setError("Exact alarms are restricted. PocketPal will use the Android fallback schedule.");
      }
    } catch {
      setError("Could not open exact alarm settings.");
    }
  };

  const changeDailyReminder = async (enabled: boolean) => {
    if (tutorialMode) {
      await savePreferences({ dailyCheckInEnabled: enabled });
      markTutorialAction("preview-reminders");
      setNotice("Tutorial preview: daily reminder changed without scheduling.");
      return;
    }
    if (enabled) {
      const status = await getNotificationPermissionStatus();
      if (status !== "granted") {
        const requested = await requestNotificationPermission();
        if (requested !== "granted") {
          setError(
            "Android notification permission was denied. The reminder was not enabled.",
          );
          await savePreferences({ dailyCheckInEnabled: false });
          await reconcileDailyCheckInNotification(
            false,
            preferences.dailyCheckInHour,
            preferences.dailyCheckInMinute,
          );
          return;
        }
      }
    }
    await savePreferences({ dailyCheckInEnabled: enabled });
    await reconcileDailyCheckInNotification(
      enabled,
      preferences.dailyCheckInHour,
      preferences.dailyCheckInMinute,
    );
    setNotice(
      enabled
        ? "Daily check-in reminder enabled."
        : "Daily check-in reminder disabled.",
    );
  };

  const changeReminderTime = async (
    event: DateTimePickerEvent,
    selected?: Date,
  ) => {
    setShowReminderPicker(false);
    if (event.type === "dismissed" || !selected) return;
    const hour = selected.getHours();
    const minute = selected.getMinutes();
    await savePreferences({
      dailyCheckInHour: hour,
      dailyCheckInMinute: minute,
    });
    if (tutorialMode) {
      markTutorialAction("preview-reminders");
      setNotice("Tutorial preview: reminder time changed without scheduling.");
      return;
    }
    if (preferences.dailyCheckInEnabled) {
      await reconcileDailyCheckInNotification(true, hour, minute);
    }
    setNotice(
      `Check-in reminder set for ${selected.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}.`,
    );
  };

  return (
    <AppScaffold showFloatingAdd={false}>
      {category ? (
        <Screen
          tutorialScrollRoute={`/settings/${category}`}
          eyebrow="Settings"
          title={category === "budget-spending-mode" ? "Budget, Spending & Mode" :
            category === "alerts" ? "Alerts & Reminders" :
            category === "appearance" ? "Appearance & Feel" :
            category === "data" ? "Data & Offline Backups" :
            category === "about" ? "About PocketPal" :
            "Settings"}
          action={
            <Pressable
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Back to Settings"
              hitSlop={10}
              style={styles.backButton}
            >
              <SymbolView
                name={{ ios: "chevron.left", android: "arrow_back", web: "arrow_back" }}
                size={19}
                tintColor={p.text}
              />
            </Pressable>
          }
        >
          {notice || error ? (
            <Surface style={{ padding: Spacing.twelve, backgroundColor: error ? p.warning + "22" : p.accentSoft, borderColor: error ? p.warning : p.accent }}>
              <AppText variant="captionMedium" color={error ? p.warning : p.accent}>{error || notice}</AppText>
            </Surface>
          ) : null}

          {category === "budget-spending-mode" ? (
            <>
              <View style={{ gap: Spacing.twelve }}>
                <SectionTitle title="Monthly Allowance" detail="Plan your everyday spending around a recurring amount." />
                <Surface style={{ gap: Spacing.twelve }}>
                  <AppText variant="eyebrow" color={p.textSecondary}>MONTHLY ALLOWANCE ({preferences.currency})</AppText>
                  <View style={[ui.row, { gap: Spacing.eight }]}>
                    <TextInput value={allowance} onChangeText={(v) => { setAllowance(v.replace(/[^0-9.]/g, "")); setNotice(""); }} keyboardType="decimal-pad" accessibilityLabel="Monthly Allowance" style={[ui.input, styles.allowanceInput, { color: p.text, backgroundColor: p.background, borderColor: p.border }]} />
                    <ActionButton label="Update" onPress={() => { void saveAllowance(); }} />
                  </View>
                  <View style={{ gap: Spacing.eight }}>
                    <AppText variant="caption" color={p.textSecondary}>Cycle reset day</AppText>
                    <View style={styles.cycleChips}>
                      {[1, 5, 10, 15, 20, 25].map((day) => {
                        const active = preferences.cycleStartDay === day;
                        return (
                          <Pressable key={day} onPress={() => { void changeCycleDay(day); }} accessibilityRole="button" accessibilityState={{ selected: active }} style={[styles.cycleChip, { backgroundColor: active ? p.accent : p.backgroundSelected }]}>
                            <AppText variant="captionMedium" color={active ? onAccent : p.text}>{day}{day === 1 ? "st" : "th"}</AppText>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                </Surface>
              </View>

              <SpotlightTarget targetId="profile-category-budgets">
              <View style={{ gap: Spacing.twelve }}>
                <SectionTitle title="Category Budgets" detail="Set optional guardrails for each spending category." />
                <Surface style={{ gap: Spacing.sixteen }}>
                  {CATEGORIES.map((cat) => (
                    <View key={cat} style={{ gap: Spacing.eight }}>
                      <AppText variant="bodyMedium" weight="600">{cat}</AppText>
                      <View style={[ui.row, { gap: Spacing.eight }]}>
                        <TextInput value={budgetDrafts[cat] ?? "0"} onChangeText={(v) => setBudgetDrafts((old) => ({ ...old, [cat]: v.replace(/[^0-9.]/g, "") }))} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={p.textSecondary} accessibilityLabel={`${cat} budget`} style={[ui.input, styles.categoryBudgetInput, { color: p.text, backgroundColor: p.background, borderColor: p.border }]} />
                        <ActionButton label={budgets[cat] ? "Update" : "Set Limit"} variant="quiet" onPress={() => { void saveCategoryBudget(cat); }} />
                      </View>
                    </View>
                  ))}
                </Surface>
              </View>
              </SpotlightTarget>

              <SpotlightTarget targetId="profile-pacing">
                <View style={{ gap: Spacing.twelve }}>
                  <SectionTitle title="Daily Budget Pacing" detail="Choose how unspent daily allowance is handled." />
                  <Surface style={{ gap: Spacing.twelve }}>
                    <View style={styles.appearanceRow}>
                      {([{ id: "adaptive" as const, label: "Adaptive" }, { id: "fixed" as const, label: "Fixed" }] as const).map((opt) => {
                        const active = pendingPacingMode === opt.id;
                        return (
                          <Pressable key={opt.id} onPress={() => setPendingPacingMode(opt.id)} accessibilityRole="button" accessibilityState={{ selected: active }} style={[styles.appearanceOption, { backgroundColor: active ? p.accent : "transparent" }]}>
                            <AppText variant="captionMedium" color={active ? onAccent : p.text}>{opt.label}</AppText>
                          </Pressable>
                        );
                      })}
                    </View>
                    <Surface style={{ gap: Spacing.eight, backgroundColor: p.accentSoft, borderColor: p.accentSoft }}>
                      <AppText variant="captionMedium" color={p.accent}>{pendingPacingMode === "adaptive" ? "HOW ADAPTIVE WORKS" : "HOW FIXED WORKS"}</AppText>
                      <AppText variant="body" color={p.text}>{pendingPacingMode === "adaptive" ? "Didn't spend today? That money rolls over to tomorrow." : "Your allowance is split equally across every day."}</AppText>
                    </Surface>
                    {pendingPacingMode !== preferences.pacingMode ? <ActionButton label="Apply" onPress={() => { void changePacingMode(pendingPacingMode); }} /> : null}
                  </Surface>
                </View>
              </SpotlightTarget>

              <SpotlightTarget targetId="profile-budget-mode">
                <View style={{ gap: Spacing.twelve }}>
                  <SectionTitle title="Budgeting Cycle" detail={isMonthlyCycleScheduled ? "Monthly Cycle is scheduled; No Fixed Cycle remains active until the reset date." : "Choose how your available balance is calculated."} />
                  <Surface style={{ gap: Spacing.twelve }}>
                    <View style={styles.budgetModeRow}>
                      {[{ id: "monthly_cycle" as const, label: "Monthly Cycle" }, { id: "no_cycle" as const, label: "No Fixed Cycle" }].map((option) => {
                        const active = budgetModeState.activeMode === option.id;
                        return (
                          <Pressable key={option.id} onPress={() => changeBudgetingMode(option.id)} disabled={budgetModeSaving} accessibilityRole="button" accessibilityState={{ selected: active, disabled: budgetModeSaving }} style={[styles.budgetModeChip, { backgroundColor: active ? p.accent : p.backgroundSelected, borderColor: active ? p.accent : p.border }]}>
                            <AppText variant="captionMedium" color={active ? onAccent : p.text} numberOfLines={1}>{option.label}</AppText>
                          </Pressable>
                        );
                      })}
                    </View>
                    {isMonthlyCycleScheduled && budgetModeState.effectiveAt ? (
                      <Surface style={{ gap: Spacing.four, backgroundColor: p.accentSoft }}>
                        <AppText variant="bodyMedium" weight="700" color={p.accent}>Monthly Cycle Scheduled</AppText>
                        <AppText variant="caption" color={p.textSecondary}>It will activate on {budgetModeState.effectiveAt.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}. Your current balance remains active until then.</AppText>
                      </Surface>
                    ) : null}
                  </Surface>
                </View>
              </SpotlightTarget>

              <Surface style={{ gap: Spacing.four }}>
                <AppText variant="headline">Currency & Records</AppText>
                <AppText variant="body" color={p.textSecondary}>Active currency: {preferences.currency}. Currency is locked once configured to prevent historical records from being reinterpreted.</AppText>
              </Surface>
            </>
          ) : null}

          {category === "alerts" ? (
            <SpotlightTarget targetId="profile-reminders">
              <View style={{ gap: Spacing.twelve }}>
                <SectionTitle title="Notifications" detail="Configure budget warnings and daily check-ins independently." />
                <Surface style={{ gap: Spacing.sixteen }}>
                  {([
                    ["Budget Alerts", "Android notifications at 20%, 10%, and 0% remaining.", preferences.budgetNotificationsEnabled, changeBudgetNotifications],
                    ["In-App Budget Pop-Ups", "Show an interactive warning inside PocketPal.", preferences.inAppBudgetAlertsEnabled, changeInAppAlerts],
                    ["Daily Check-In Reminder", "A daily prompt to log spending or mark a Zero-Spend Day.", preferences.dailyCheckInEnabled, changeDailyReminder],
                  ] as const).map(([label, detail, value, onChange]) => (
                    <View key={label} style={[ui.row, { gap: Spacing.twelve }]}>
                      <View style={{ flex: 1, gap: Spacing.four }}>
                        <AppText variant="bodyMedium" weight="700">{label}</AppText>
                        <AppText variant="caption" color={p.textSecondary}>{detail}</AppText>
                      </View>
                      <Switch value={value} onValueChange={(enabled) => { void onChange(enabled); }} trackColor={{ false: p.backgroundSelected, true: p.accent }} thumbColor="#FFFFFF" />
                    </View>
                  ))}
                  <Pressable onPress={() => setShowReminderPicker(true)} accessibilityRole="button" style={[styles.reminderTime, { backgroundColor: p.backgroundSelected, borderColor: p.border }]}>
                    <AppText variant="caption" color={p.textSecondary}>Reminder time</AppText>
                    <AppText variant="bodyMedium" weight="700">{new Date(2000, 0, 1, preferences.dailyCheckInHour, preferences.dailyCheckInMinute).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</AppText>
                  </Pressable>
                  {showReminderPicker ? <DateTimePicker value={new Date(2000, 0, 1, preferences.dailyCheckInHour, preferences.dailyCheckInMinute)} mode="time" is24Hour={false} display="default" onChange={changeReminderTime} /> : null}
                  <Pressable onPress={() => { void Linking.openSettings(); }} accessibilityRole="button" style={ui.textAction}>
                    <AppText variant="captionMedium" color={p.accent}>Open Android notification settings</AppText>
                  </Pressable>
                  {Platform.OS === "android" ? (
                    <Pressable onPress={() => { void requestExactReminderPermission(); }} accessibilityRole="button" style={ui.textAction}>
                      <AppText variant="captionMedium" color={p.accent}>Allow exact reminder alarms</AppText>
                    </Pressable>
                  ) : null}
                </Surface>
              </View>
            </SpotlightTarget>
          ) : null}

          {category === "appearance" ? (
            <View style={{ gap: Spacing.twelve }}>
              <SpotlightTarget targetId="profile-theme">
                <View style={{ gap: Spacing.twelve }}>
                  <SectionTitle title="Theme" detail="Choose the color mode PocketPal uses." />
                  <Surface style={styles.appearanceRow}>
                    {(["system", "light", "dark"] as const).map((mode) => {
                      const active = preferences.themeMode === mode;
                      const label = mode === "system" ? "Device" : mode[0].toUpperCase() + mode.slice(1);
                      return (
                        <Pressable key={mode} onPress={() => { void changeAppearance(mode); }} accessibilityRole="button" accessibilityState={{ selected: active }} style={[styles.appearanceOption, { backgroundColor: active ? p.accent : "transparent" }]}>
                          <AppText variant="captionMedium" color={active ? onAccent : p.text}>{label}</AppText>
                        </Pressable>
                      );
                    })}
                  </Surface>
                </View>
              </SpotlightTarget>

              <SpotlightTarget targetId="profile-appearance-feel">
                <View style={{ gap: Spacing.twelve }}>
                  <SectionTitle title="Appearance & Feel" detail="Visual style, motion, sound and haptics." />
                  <Surface style={{ gap: Spacing.twelve }}>
                    <View style={{ gap: Spacing.eight }}>
                      <AppText variant="bodyMedium" weight="600">Visual Style</AppText>
                      <View style={styles.appearanceRow}>
                        {(["original", "glass"] as const).map((style) => {
                          const active = preferences.visualStyle === style;
                          return (
                            <Pressable key={style} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => { void changeFXPreferences({ visualStyle: style }); void triggerHaptic("selection", preferences.hapticsEnabled); }} style={[styles.appearanceOption, { backgroundColor: active ? p.accent : "transparent" }]}>
                              <AppText variant="captionMedium" color={active ? onAccent : p.text}>{style === "original" ? "Original" : "Glass"}</AppText>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>

                    <View style={ui.row}>
                      <View style={{ flex: 1, gap: Spacing.two }}>
                        <AppText variant="bodyMedium" weight="600">Sound effects</AppText>
                        <AppText variant="caption" color={p.textSecondary}>Warm, compact feedback for meaningful actions.</AppText>
                      </View>
                      <Switch value={preferences.soundEffectsEnabled} onValueChange={(enabled) => { void changeFXPreferences({ soundEffectsEnabled: enabled }); }} />
                    </View>

                    <View style={{ gap: Spacing.eight }}>
                      <View style={[ui.row, { justifyContent: "space-between" }]}>
                        <AppText variant="bodyMedium" weight="600">Volume</AppText>
                        <AppText variant="captionMedium" color={p.textSecondary} tabular>{Math.round(preferences.soundVolume * 100)}%</AppText>
                      </View>
                      <DraggableVolumeSlider value={preferences.soundVolume} soundEnabled={preferences.soundEffectsEnabled} p={p} onCommit={(volume) => { void changeFXPreferences({ soundVolume: volume }); playPocketPalSound("ui_select", preferences.soundEffectsEnabled, volume); }} />
                    </View>

                    <View style={{ gap: Spacing.eight }}>
                      <AppText variant="captionMedium" color={p.textSecondary}>Preview PocketPal sounds</AppText>
                      <View style={styles.previewGrid}>
                        {([["Signature", "success"], ["Income", "transaction_income"], ["Expense", "transaction_expense"], ["Savings", "savings_allocate"], ["Achievement", "goal_complete"]] as const).map(([label, sound]) => (
                          <Pressable key={label} accessibilityRole="button" onPress={() => playPocketPalSound(sound, preferences.soundEffectsEnabled, preferences.soundVolume)} style={[styles.previewButton, { backgroundColor: p.backgroundSelected }]}>
                            <AppText variant="captionMedium" color={p.text} numberOfLines={1}>{label}</AppText>
                          </Pressable>
                        ))}
                      </View>
                    </View>

                    <View style={ui.row}>
                      <View style={{ flex: 1, gap: Spacing.two }}>
                        <AppText variant="bodyMedium" weight="600">Haptic feedback</AppText>
                        <AppText variant="caption" color={p.textSecondary}>Touch feedback for important actions.</AppText>
                      </View>
                      <Switch value={preferences.hapticsEnabled} onValueChange={(enabled) => { void changeFXPreferences({ hapticsEnabled: enabled }); }} />
                    </View>
                    <Pressable accessibilityRole="button" accessibilityLabel="Test Haptic" onPressIn={() => startHoldHaptic(preferences.hapticsEnabled)} onPressOut={stopHoldHaptic} style={[styles.appearanceOption, { minHeight: 48, backgroundColor: p.accentSoft, borderRadius: 14 }]}>
                      <AppText variant="bodyMedium" weight="600" color={p.accent}>Test Haptic</AppText>
                    </Pressable>

                    <View style={{ gap: Spacing.eight }}>
                      <AppText variant="bodyMedium" weight="600">Animation</AppText>
                      <View style={styles.appearanceRow}>
                        {(["full", "reduced", "off"] as const).map((mode) => {
                          const active = preferences.animationMode === mode;
                          return (
                            <Pressable key={mode} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => { void changeFXPreferences({ animationMode: mode }); }} style={[styles.appearanceOption, { backgroundColor: active ? p.accent : "transparent" }]}>
                              <AppText variant="captionMedium" color={active ? onAccent : p.text}>{mode[0].toUpperCase() + mode.slice(1)}</AppText>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>

                    <View style={ui.row}>
                      <View style={{ flex: 1, gap: Spacing.two }}>
                        <AppText variant="bodyMedium" weight="600">Celebrations</AppText>
                        <AppText variant="caption" color={p.textSecondary}>Goal milestones and achievement effects.</AppText>
                      </View>
                      <Switch value={preferences.celebrationsEnabled} onValueChange={(enabled) => { void changeFXPreferences({ celebrationsEnabled: enabled }); }} />
                    </View>
                  </Surface>
                </View>
              </SpotlightTarget>
            </View>
          ) : null}

          {category === "data" ? (
            <View style={{ gap: Spacing.twelve }}>
              <SpotlightTarget targetId="profile-backup">
                <View style={{ gap: Spacing.twelve }}>
                  <SectionTitle title="Backups" detail="Export, restore or reset your local data." />
                  <Surface style={{ gap: Spacing.twelve }}>
                    <View style={{ gap: Spacing.four }}>
                      <AppText variant="headline">Expense Spreadsheet</AppText>
                      <AppText variant="caption" color={p.textSecondary}>Open spending history in Excel, Google Sheets or Numbers.</AppText>
                    </View>
                    <ActionButton label="Share Expenses As CSV" variant="quiet" onPress={() => { void exportCSV(); }} />
                    <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: p.border }} />
                    <View style={{ gap: Spacing.four }}>
                      <AppText variant="headline">Full Database Backup</AppText>
                      <AppText variant="caption" color={p.textSecondary}>Save an offline JSON snapshot of preferences, spending and goals.</AppText>
                    </View>
                    <ActionButton label="Export Database Backup" variant="quiet" onPress={() => { void exportJSON(); }} />
                    <ActionButton label="Restore From JSON Backup" variant="quiet" onPress={() => { if (tutorialMode) { setNotice("Restore is disabled while the tutorial demo is active."); return; } router.push("/restore"); }} />
                    <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: p.border }} />
                    <View style={{ gap: Spacing.four }}>
                      <AppText variant="headline">Reset All Records</AppText>
                      <AppText variant="caption" color={p.textSecondary}>Clear all SQLite data and start a new semester.</AppText>
                    </View>
                    <ActionButton label="Reset All Data" variant="danger" onPress={handleResetAllData} />
                  </Surface>
                </View>
              </SpotlightTarget>
              <Surface style={{ gap: Spacing.four }}>
                <AppText variant="headline">Private By Design</AppText>
                <AppText variant="body" color={p.textSecondary}>{expenses.length} {expenses.length === 1 ? "expense" : "expenses"} and {goals.length} {goals.length === 1 ? "goal" : "goals"} are stored locally in SQLite. PocketPal does not connect to banks or cloud trackers.</AppText>
              </Surface>
            </View>
          ) : null}

          {category === "about" ? (
            <SpotlightTarget targetId="profile-about">
              <View style={{ gap: Spacing.twelve }}>
                <AppText variant="body" color={p.textSecondary} style={styles.aboutIntro}>
                  Managing money as a student shouldn&apos;t feel complicated.
                </AppText>

                <Surface style={styles.aboutSection}>
                  <AppText variant="headline">About PocketPal</AppText>
                  <AppText variant="body" color={p.textSecondary}>
                    PocketPal was created to help students take control of their everyday finances. It brings budgeting, expense tracking and savings goals together in one simple place, helping students understand where their money goes and make more informed spending decisions.
                  </AppText>
                  <AppText variant="caption" color={p.textSecondary}>Version 1.7.2 · Offline Edition</AppText>
                </Surface>

                <Surface style={styles.aboutSection}>
                  <AppText variant="headline">A Student-Centred Project</AppText>
                  <AppText variant="body" color={p.textSecondary}>
                    Developed as part of our Design Thinking and Innovation project, PocketPal began with a simple observation: many students struggle to track their spending, plan their monthly allowance and save consistently.
                  </AppText>
                  <AppText variant="body" color={p.textSecondary}>
                    Our goal was to turn that everyday problem into a practical, accessible solution — with an offline-first experience designed around student needs.
                  </AppText>
                </Surface>

                <Surface style={styles.aboutSection}>
                  <AppText variant="headline">Made for Everyday Student Finance</AppText>
                  {([
                    "Track income and daily expenses.",
                    "Organise spending with categories and budgets.",
                    "Set savings goals and monitor progress.",
                    "Understand spending patterns through financial insights.",
                    "Manage finances offline, without depending on a constant internet connection.",
                  ]).map((feature) => (
                    <View key={feature} style={styles.featureRow}>
                      <View style={[styles.featureBullet, { backgroundColor: p.accent }]} />
                      <AppText variant="body" color={p.textSecondary} style={styles.featureCopy}>{feature}</AppText>
                    </View>
                  ))}
                </Surface>

                <Surface style={styles.aboutSection}>
                  <AppText variant="headline">Credits</AppText>
                  <AppText variant="bodyMedium" weight="700">Built by Prithvi Veeresh and Raj Tivari</AppText>
                </Surface>

                <View style={{ gap: Spacing.eight }}>
                  {([
                    ["PocketPal Website", "https://priveer007.github.io/PocketPal/", "globe"],
                    ["Feedback", "https://docs.google.com/forms/d/e/1FAIpQLScaCpfu5523qb_Ck7kdXsqP-pq45AMBB8uyY7_C578hS3HqrQ/viewform", "feedback"],
                  ] as const).map(([label, url, icon]) => (
                    <Pressable key={label} accessibilityRole="link" accessibilityLabel={label} onPress={async () => { try { await Linking.openURL(url); } catch { setError(`Could not open ${label}.`); } }} style={[styles.linkButton, { backgroundColor: p.backgroundSelected, borderColor: p.border }]}>
                      <SymbolView name={{ ios: label === "Feedback" ? "bubble.left" : "globe", android: icon, web: icon }} size={18} tintColor={p.accent} />
                      <AppText variant="captionMedium" color={p.text} style={{ flex: 1 }}>{label}</AppText>
                      <SymbolView name={{ ios: "arrow.up.right", android: "open_in_new", web: "open_in_new" }} size={17} tintColor={p.textSecondary} />
                    </Pressable>
                  ))}
                </View>
              </View>
            </SpotlightTarget>
          ) : null}
        </Screen>
      ) : (
        <LandingSettings name={name} setName={setName} saveName={saveName} openTutorial={openTutorial} preferences={preferences} p={p} notice={notice} error={error} />
      )}
    </AppScaffold>
  );
}

function LandingSettings({
  name,
  setName,
  saveName,
  openTutorial,
  preferences,
  p,
  notice,
  error,
}: {
  name: string;
  setName: (value: string) => void;
  saveName: () => Promise<void>;
  openTutorial: () => void;
  preferences: ReturnType<typeof useFinance>["preferences"];
  p: ReturnType<typeof usePalette>;
  notice: string;
  error: string;
}) {
  const { width } = useWindowDimensions();
  const columns = width >= 360 ? 2 : 1;
  const categories: { id: SettingsCategory; title: string; detail: string; icon: { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol } }[] = [
    { id: "budget-spending-mode", title: "Budget, Spending & Mode", detail: "Allowance, spending limits and budget cycles", icon: { ios: "creditcard.fill", android: "account_balance_wallet", web: "account_balance_wallet" } },
    { id: "alerts", title: "Alerts & Reminders", detail: "Budget alerts and daily check-ins", icon: { ios: "bell.badge.fill", android: "notifications_active", web: "notifications_active" } },
    { id: "appearance", title: "Appearance & Feel", detail: "Theme, sound and motion", icon: { ios: "paintpalette.fill", android: "palette", web: "palette" } },
    { id: "data", title: "Data & Offline Backups", detail: "Export, restore and local data", icon: { ios: "externaldrive.fill", android: "database", web: "database" } },
  ];
  const categoryRows = Array.from({ length: Math.ceil(categories.length / columns) }, (_, row) =>
    categories.slice(row * columns, row * columns + columns),
  );
  const styleLabel = preferences.visualStyle === "glass" ? `Glass · ${preferences.themeMode === "system" ? "System" : preferences.themeMode === "dark" ? "Dark" : "Light"}` : `Original · ${preferences.themeMode === "system" ? "System" : preferences.themeMode === "dark" ? "Dark" : "Light"}`;

  return (
    <Screen tutorialScrollRoute="/profile" eyebrow="PocketPal" title="Settings">
      {notice || error ? (
        <Surface style={{ padding: Spacing.twelve, backgroundColor: error ? p.warning + "22" : p.accentSoft, borderColor: error ? p.warning : p.accent }}>
          <AppText variant="captionMedium" color={error ? p.warning : p.accent}>{error || notice}</AppText>
        </Surface>
      ) : null}
      <Surface style={[styles.profileCard, { gap: Spacing.twelve }]}>
        <View style={[ui.row, { gap: Spacing.twelve }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change profile picture"
            onPress={() => router.push("/profile-picture" as RelativePathString)}
            style={[styles.avatarLarge, { backgroundColor: p.accentSoft, borderColor: p.border }]}
          >
            <ProfileAvatar
              selection={preferences.profilePicture}
              size={48}
            />
          </Pressable>
          <View style={{ flex: 1, gap: Spacing.eight }}>
            <AppText variant="eyebrow" color={p.textSecondary}>STUDENT PROFILE</AppText>
            <View style={[ui.row, { gap: 8 }]}>
              <TextInput value={name} onChangeText={setName} maxLength={32} placeholder="First name (optional)" placeholderTextColor={p.textSecondary} style={[styles.nameInput, { color: p.text, borderBottomColor: p.border }]} />
              <Pressable onPress={() => { void saveName(); }} hitSlop={8} accessibilityRole="button" style={ui.textAction}>
                <AppText variant="captionMedium" color={p.accent}>Save</AppText>
              </Pressable>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Personalize profile picture"
              onPress={() => router.push("/profile-picture" as RelativePathString)}
              hitSlop={6}
              style={ui.textAction}
            >
              <AppText variant="captionMedium" color={p.accent}>Change profile picture</AppText>
            </Pressable>
          </View>
        </View>
        <AppText variant="caption" color={p.textSecondary}>Local SQLite · Currency: {preferences.currency}</AppText>
      </Surface>
      <SpotlightTarget targetId="profile-appearance-feel">
        <Surface onPress={() => router.push("/settings/appearance" as RelativePathString)} accessibilityLabel={`App style: ${styleLabel}`} style={styles.appStyleCard}>
          <View style={[styles.appStyleIcon, { backgroundColor: p.accentSoft, borderColor: p.border }]}><SymbolView name={{ ios: "rectangle.on.rectangle", android: "view_quilt", web: "view_quilt" }} size={21} tintColor={p.textSecondary} /></View>
          <View style={{ flex: 1 }}><AppText variant="bodyMedium" weight="700">App style</AppText></View>
          <AppText variant="captionMedium" color={p.textSecondary}>{styleLabel}</AppText>
        </Surface>
      </SpotlightTarget>
      <View style={styles.categoryGrid}>
        {categoryRows.map((row) => (
          <View key={row[0].id} style={styles.categoryRow}>
            {row.map((item) => (
              <SpotlightTarget key={item.id} targetId={`settings-${item.id}`} style={styles.categoryCell}>
                <Surface onPress={() => {
                  if (item.id === "budget-spending-mode") markTutorialAction("open-budget-settings");
                  if (item.id === "alerts") markTutorialAction("open-alerts-settings");
                  if (item.id === "appearance") markTutorialAction("open-appearance-settings");
                  if (item.id === "data") markTutorialAction("open-data-settings");
                  router.push(`/settings/${item.id}` as RelativePathString);
                }} accessibilityLabel={item.title} style={styles.categoryCard}>
                  <View style={[styles.categoryIcon, { backgroundColor: p.accentSoft, borderColor: p.border }]}>
                    <SymbolView name={item.icon} size={21} tintColor={p.accent} />
                  </View>
                  <AppText variant="headline" style={styles.categoryTitle}>{item.title}</AppText>
                  <AppText variant="caption" color={p.textSecondary} style={styles.categoryDetail}>{item.detail}</AppText>
                </Surface>
              </SpotlightTarget>
            ))}
          </View>
        ))}
      </View>
      <SpotlightTarget targetId="profile-tutorial">
        <Surface
          onPress={() => { void openTutorial(); }}
          accessibilityLabel="Tutorial. Choose a tutorial"
          style={styles.tutorialCard}
        >
          <View style={[styles.aboutIcon, { backgroundColor: p.accentSoft, borderColor: p.border }]}>
            <SymbolView name={{ ios: "book.closed.fill", android: "menu_book", web: "menu_book" }} size={21} tintColor={p.accent} />
          </View>
          <View style={{ flex: 1, gap: Spacing.four }}>
            <AppText variant="headline">Tutorial</AppText>
            <AppText variant="caption" color={p.textSecondary}>Choose a tutorial</AppText>
          </View>
        </Surface>
      </SpotlightTarget>
      <SpotlightTarget targetId="profile-about">
        <Surface onPress={() => {
          markTutorialAction("open-about-settings");
          router.push("/settings/about" as RelativePathString);
        }} accessibilityLabel="About this app" style={styles.aboutCard}>
          <View style={[styles.aboutIcon, { backgroundColor: p.accentSoft, borderColor: p.border }]}><SymbolView name={{ ios: "info.circle.fill", android: "info", web: "info" }} size={21} tintColor={p.accent} /></View>
          <AppText variant="headline" style={{ flex: 1 }}>About this app</AppText>
        </Surface>
      </SpotlightTarget>
    </Screen>
  );
}

const styles = StyleSheet.create({
  avatarLarge: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  nameInput: {
    flex: 1,
    fontSize: 15,
    borderBottomWidth: 1,
    paddingVertical: 4,
  },
  allowanceInput: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    paddingHorizontal: Spacing.twelve,
    fontSize: 16,
  },
  cycleChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.eight,
  },
  cycleChip: {
    borderRadius: 16,
    minHeight: 36,
    paddingHorizontal: Spacing.twelve,
    alignItems: "center",
    justifyContent: "center",
  },
  categoryBudgetInput: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    paddingHorizontal: Spacing.twelve,
    fontSize: 14,
  },
  collapsibleHeader: {
    minHeight: 64,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    paddingHorizontal: Spacing.sixteen,
    paddingVertical: Spacing.twelve,
    flexDirection: "row",
    alignItems: "center",
  },
  appearanceRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.eight,
    padding: Spacing.eight,
  },
  budgetModeRow: {
    flexDirection: "row",
    gap: Spacing.eight,
  },
  budgetModeChip: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.eight,
  },
  previewGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.eight,
  },
  previewButton: {
    minWidth: 104,
    minHeight: 48,
    paddingHorizontal: Spacing.twelve,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  appearanceOption: {
    flex: 1,
    minHeight: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  volumeTrackTouch: {
    height: 48,
    justifyContent: "center",
  },
  volumeTrack: {
    height: 8,
    borderRadius: 4,
  },
  volumeFill: {
    height: 8,
    borderRadius: 4,
  },
  volumeThumb: {
    position: "absolute",
    top: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
  },
  reminderTime: {
    minHeight: 56,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.twelve,
    paddingVertical: Spacing.eight,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  profileCard: {
    minHeight: 112,
  },
  appStyleCard: {
    minHeight: 72,
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.twelve,
  },
  appStyleIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  categoryGrid: {
    gap: Spacing.twelve,
  },
  categoryRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "stretch",
    gap: Spacing.twelve,
  },
  categoryCell: {
    flex: 1,
    minWidth: 0,
  },
  categoryCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 148,
    borderRadius: 20,
    padding: Spacing.twelve,
    gap: Spacing.eight,
  },
  categoryIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  categoryTitle: {
    flexShrink: 1,
  },
  categoryDetail: {
    lineHeight: 19,
    flexShrink: 1,
  },
  aboutCard: {
    minHeight: 72,
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.twelve,
  },
  tutorialCard: {
    minHeight: 72,
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.twelve,
  },
  aboutIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  rowCard: {
    minHeight: 72,
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
  },
  iconContainer: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  aboutIntro: {
    lineHeight: 24,
  },
  aboutSection: {
    gap: Spacing.eight,
    borderRadius: 18,
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.eight,
  },
  featureBullet: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginTop: 8,
  },
  featureCopy: {
    flex: 1,
    lineHeight: 22,
  },
  linkButton: {
    minHeight: 52,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.twelve,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.eight,
  },
});
