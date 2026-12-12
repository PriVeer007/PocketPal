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
import { hapticFinancialSuccess } from "@/components/motion";
import { Spacing } from "@/constants/theme";
import {
  currencyDigits,
  generateBackupJSON,
  generateExpensesCSV,
  getBudgetModeState,
  nextCycleStart,
  toMinorUnits,
} from "@/finance.mjs";
import {
  getNotificationPermissionStatus,
  reconcileDailyCheckInNotification,
  requestNotificationPermission,
} from "@/notifications";
import { CATEGORIES, Category, useFinance } from "@/store";
import { markTutorialAction } from "@/tutorial-state-machine.mjs";
import DateTimePicker, {
  DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Linking,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from "react-native";

function formatMinorToInput(minor: number, currency: string) {
  const digits = currencyDigits(currency);
  return (minor / 10 ** digits).toFixed(digits);
}

export default function ProfileScreen() {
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
    startTutorial,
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
  const tutorialStartingRef = useRef(false);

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
    try {
      const backup = generateBackupJSON(
        preferences,
        expenses,
        goalRecords,
        budgets,
        zeroSpendDays,
        incomes,
        goalTransactions,
      );
      await Share.share({
        title: "PocketPal SQLite Backup",
        message: backup,
      });
      setNotice("Database backup ready to save.");
    } catch {
      setError("Could not generate backup file.");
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

  const openTutorial = async () => {
    if (tutorialStartingRef.current) return;
    tutorialStartingRef.current = true;
    try {
      setError("");
      await startTutorial();
      router.push("./tutorial?source=profile");
    } catch (tutorialError) {
      setError(
        tutorialError instanceof Error
          ? `Could not start the tutorial. ${tutorialError.message}`
          : "Could not start the tutorial.",
      );
    } finally {
      tutorialStartingRef.current = false;
    }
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
            if (!tutorialMode) void hapticFinancialSuccess("selection");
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
    const resetDate = nextCycleStart(new Date(), preferences.cycleStartDay);
    const message =
      "Monthly Cycle will resume immediately using your saved allowance and existing reset schedule. Existing spending, income, savings, and transaction history remain unchanged; current-cycle spending is not reset.";
    const confirmSwitch = () => {
      setBudgetModeSaving(true);
      void savePreferences({
        budgetingMode: "monthly_cycle",
        allowanceMinor,
      })
        .then(() => {
          setError("");
          if (!tutorialMode) void hapticFinancialSuccess("selection");
          setNotice(
            `Monthly Cycle resumed. Your current cycle resets on ${resetDate.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}.`,
          );
          if (tutorialMode) markTutorialAction("preview-budget-mode");
        })
        .catch(() => setError("Could not change budgeting mode."))
        .finally(() => setBudgetModeSaving(false));
    };
    requestBudgetModeConfirmation({
      platform: Platform.OS,
      title: "Switch To Monthly Cycle?",
      message,
      confirmLabel: "Switch Mode",
      onConfirm: confirmSwitch,
      confirmInBrowser: (prompt) => window.confirm(prompt),
      showNativeAlert: (title, alertMessage, buttons) =>
        Alert.alert(title, alertMessage, buttons),
    });
  };

  const changeAppearance = async (mode: "system" | "light" | "dark") => {
    try {
      await savePreferences({ themeMode: mode });
      if (!tutorialMode) void hapticFinancialSuccess("selection");
      if (tutorialMode) markTutorialAction("preview-theme");
      setError("");
      setNotice("Appearance updated.");
    } catch {
      setError("Could not update appearance.");
    }
  };

  const changePacingMode = async (mode: "adaptive" | "fixed") => {
    try {
      await savePreferences({ pacingMode: mode });
      if (!tutorialMode) void hapticFinancialSuccess("selection");
      setError("");
      setNotice(`Pacing set to ${mode === "adaptive" ? "Adaptive" : "Fixed"}.`);
    } catch {
      setError("Could not update daily pacing mode.");
    }
  };

  const changeBudgetNotifications = async (enabled: boolean) => {
    if (tutorialMode) {
      await savePreferences({ budgetNotificationsEnabled: enabled });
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
    setNotice(
      enabled
        ? "In-app budget pop-ups enabled."
        : "In-app budget pop-ups disabled.",
    );
  };

  const changeDailyReminder = async (enabled: boolean) => {
    if (tutorialMode) {
      await savePreferences({ dailyCheckInEnabled: enabled });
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
      <Screen
        tutorialScrollRoute="/profile"
        eyebrow="Your Setup"
        title="Profile & Settings"
      >
        {/* Profile Card */}
        <Surface>
          <View style={[ui.row, { gap: Spacing.twelve }]}>
            <View
              style={[
                styles.avatarLarge,
                {
                  backgroundColor: p.accentSoft,
                  borderColor: p.border,
                },
              ]}
            >
              <AppText variant="headline" color={p.accent}>
                {(name ? name.slice(0, 1) : "P").toUpperCase()}
              </AppText>
            </View>

            <View style={{ flex: 1, gap: Spacing.eight }}>
              <AppText variant="eyebrow" color={p.textSecondary}>
                STUDENT PROFILE
              </AppText>
              <View style={[ui.row, { gap: 8 }]}>
                <TextInput
                  value={name}
                  onChangeText={(v) => {
                    setName(v);
                    setNotice("");
                  }}
                  maxLength={32}
                  placeholder="First name (optional)"
                  placeholderTextColor={p.textSecondary}
                  style={[
                    styles.nameInput,
                    { color: p.text, borderBottomColor: p.border },
                  ]}
                />
                <Pressable
                  onPress={() => {
                    void saveName();
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  style={ui.textAction}
                >
                  <AppText variant="captionMedium" color={p.accent}>
                    Save
                  </AppText>
                </Pressable>
              </View>
              <AppText variant="caption" color={p.textSecondary}>
                Local SQLite · Currency: {preferences.currency}
              </AppText>
            </View>
          </View>
        </Surface>

        {/* Feedback message */}
        {notice || error ? (
          <Surface
            style={{
              padding: Spacing.twelve,
              backgroundColor: error ? p.warning + "22" : p.accentSoft,
              borderColor: error ? p.warning : p.accent,
            }}
          >
            <AppText
              variant="captionMedium"
              color={error ? p.warning : p.accent}
            >
              {error || notice}
            </AppText>
          </Surface>
        ) : null}

        {/* Budgeting Mode */}
        <SpotlightTarget targetId="profile-budget-mode">
          <View style={{ gap: Spacing.twelve }}>
            <SectionTitle
              title="Budgeting Mode"
              detail={
                isMonthlyCycleScheduled
                  ? "A previously scheduled Monthly Cycle activates on the reset date. Select Monthly Cycle to resume it immediately."
                  : "Choose whether your available balance follows a monthly allowance cycle."
              }
            />
            <Surface style={{ gap: Spacing.twelve }}>
              {[
                { id: "monthly_cycle" as const, label: "Monthly Cycle" },
                { id: "no_cycle" as const, label: "No Fixed Cycle" },
              ].map((option) => {
                const active = budgetModeState.activeMode === option.id;
                return (
                  <Pressable
                    key={option.id}
                    onPress={() => changeBudgetingMode(option.id)}
                    disabled={budgetModeSaving}
                    accessibilityRole="button"
                    accessibilityState={{
                      selected: active,
                      disabled: budgetModeSaving,
                    }}
                    style={[
                      styles.cycleChip,
                      {
                        backgroundColor: active
                          ? p.accent
                          : p.backgroundSelected,
                        borderColor: active ? p.accent : p.border,
                        borderWidth: 1,
                        alignSelf: "flex-start",
                      },
                    ]}
                  >
                    <AppText
                      variant="captionMedium"
                      color={active ? onAccent : p.text}
                    >
                      {option.label}
                    </AppText>
                  </Pressable>
                );
              })}
              {isMonthlyCycleScheduled && budgetModeState.effectiveAt ? (
                <Surface
                  style={{ gap: Spacing.four, backgroundColor: p.accentSoft }}
                >
                  <AppText variant="bodyMedium" weight="700" color={p.accent}>
                    Monthly Cycle Scheduled
                  </AppText>
                  <AppText variant="caption" color={p.textSecondary}>
                    Your existing Monthly Cycle will activate on{" "}
                    {budgetModeState.effectiveAt.toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                    . No Fixed Cycle remains active until then. Select Monthly
                    Cycle above to resume it now.
                  </AppText>
                </Surface>
              ) : null}
            </Surface>
          </View>
        </SpotlightTarget>

        {/* Budget and check-in notifications */}
        <SpotlightTarget targetId="profile-reminders">
          <View style={{ gap: Spacing.twelve }}>
            <SectionTitle
              title="Alerts & Reminders"
              detail="Configure budget warnings and daily check-ins independently."
            />
            <Surface style={{ gap: Spacing.sixteen }}>
              <View style={[ui.row, { gap: Spacing.twelve }]}>
                <View style={{ flex: 1, gap: Spacing.four }}>
                  <AppText variant="bodyMedium" weight="700">
                    Budget Alerts
                  </AppText>
                  <AppText variant="caption" color={p.textSecondary}>
                    Android notifications at 20%, 10%, and 0% remaining.
                  </AppText>
                </View>
                <Switch
                  value={preferences.budgetNotificationsEnabled}
                  onValueChange={(enabled) => {
                    void changeBudgetNotifications(enabled);
                  }}
                  trackColor={{ false: p.backgroundSelected, true: p.accent }}
                  thumbColor="#FFFFFF"
                />
              </View>
              <View style={[ui.row, { gap: Spacing.twelve }]}>
                <View style={{ flex: 1, gap: Spacing.four }}>
                  <AppText variant="bodyMedium" weight="700">
                    In-App Budget Pop-Ups
                  </AppText>
                  <AppText variant="caption" color={p.textSecondary}>
                    Show an interactive budget warning inside PocketPal.
                  </AppText>
                </View>
                <Switch
                  value={preferences.inAppBudgetAlertsEnabled}
                  onValueChange={(enabled) => {
                    void changeInAppAlerts(enabled);
                  }}
                  trackColor={{ false: p.backgroundSelected, true: p.accent }}
                  thumbColor="#FFFFFF"
                />
              </View>
              <View style={[ui.row, { gap: Spacing.twelve }]}>
                <View style={{ flex: 1, gap: Spacing.four }}>
                  <AppText variant="bodyMedium" weight="700">
                    Daily Check-In Reminder
                  </AppText>
                  <AppText variant="caption" color={p.textSecondary}>
                    Daily reminder to record spending or mark a Zero-Spend Day.
                  </AppText>
                </View>
                <Switch
                  value={preferences.dailyCheckInEnabled}
                  onValueChange={(enabled) => {
                    void changeDailyReminder(enabled);
                  }}
                  trackColor={{ false: p.backgroundSelected, true: p.accent }}
                  thumbColor="#FFFFFF"
                />
              </View>
              <Pressable
                onPress={() => setShowReminderPicker(true)}
                accessibilityRole="button"
                style={[
                  styles.reminderTime,
                  {
                    backgroundColor: p.backgroundSelected,
                    borderColor: p.border,
                  },
                ]}
              >
                <AppText variant="caption" color={p.textSecondary}>
                  Reminder time
                </AppText>
                <AppText variant="bodyMedium" weight="700">
                  {new Date(
                    2000,
                    0,
                    1,
                    preferences.dailyCheckInHour,
                    preferences.dailyCheckInMinute,
                  ).toLocaleTimeString(undefined, {
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </AppText>
              </Pressable>
              {showReminderPicker ? (
                <DateTimePicker
                  value={
                    new Date(
                      2000,
                      0,
                      1,
                      preferences.dailyCheckInHour,
                      preferences.dailyCheckInMinute,
                    )
                  }
                  mode="time"
                  is24Hour={false}
                  display="default"
                  onChange={changeReminderTime}
                />
              ) : null}
              <Pressable
                onPress={() => {
                  void Linking.openSettings();
                }}
                accessibilityRole="button"
                style={ui.textAction}
              >
                <AppText variant="captionMedium" color={p.accent}>
                  Open Android notification settings
                </AppText>
              </Pressable>
            </Surface>
          </View>
        </SpotlightTarget>

        {/* Allowance & Cycle */}
        <View style={{ gap: Spacing.twelve }}>
          <SectionTitle
            title="Monthly Allowance"
            detail={
              budgetModeState.scheduledMode === "monthly_cycle" &&
              budgetModeState.effectiveAt
                ? `The monthly allowance becomes active on ${budgetModeState.effectiveAt.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}.`
                : budgetModeState.activeMode === "monthly_cycle"
                  ? "The recurring amount you plan your everyday spending around."
                  : "Configure this amount before switching to Monthly Cycle."
            }
          />
          <Surface style={{ gap: Spacing.twelve }}>
            <AppText variant="eyebrow" color={p.textSecondary}>
              MONTHLY ALLOWANCE ({preferences.currency})
            </AppText>
            <View style={[ui.row, { gap: Spacing.eight }]}>
              <TextInput
                value={allowance}
                onChangeText={(v) => {
                  setAllowance(v.replace(/[^0-9.]/g, ""));
                  setNotice("");
                }}
                keyboardType="decimal-pad"
                style={[
                  ui.input,
                  styles.allowanceInput,
                  {
                    color: p.text,
                    backgroundColor: p.background,
                    borderColor: p.border,
                  },
                ]}
                accessibilityLabel="Monthly Allowance"
              />
              <ActionButton
                label="Update"
                onPress={() => {
                  void saveAllowance();
                }}
              />
            </View>

            <View style={{ gap: Spacing.eight, marginTop: Spacing.four }}>
              <AppText variant="caption" color={p.textSecondary}>
                Cycle Reset Day Of Each Month
              </AppText>
              <View style={styles.cycleChips}>
                {[1, 5, 10, 15, 20, 25].map((day) => {
                  const active = preferences.cycleStartDay === day;
                  return (
                    <Pressable
                      key={day}
                      onPress={() => {
                        void changeCycleDay(day);
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={[
                        styles.cycleChip,
                        {
                          backgroundColor: active
                            ? p.accent
                            : p.backgroundSelected,
                        },
                      ]}
                    >
                      <AppText
                        variant="captionMedium"
                        color={active ? onAccent : p.text}
                      >
                        {day}
                        {day === 1 ? "st" : "th"}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </Surface>
        </View>

        {/* Category Budgets */}
        <View style={{ gap: Spacing.twelve }}>
          <SectionTitle
            title="Category Budgets"
            detail="Optional guardrails for categories that matter to you"
          />
          <Surface style={{ gap: Spacing.sixteen }}>
            {CATEGORIES.map((cat) => (
              <View key={cat} style={{ gap: Spacing.eight }}>
                <AppText variant="bodyMedium" weight="600">
                  {cat}
                </AppText>
                <View style={[ui.row, { gap: Spacing.eight }]}>
                  <TextInput
                    value={budgetDrafts[cat] ?? "0"}
                    onChangeText={(v) =>
                      setBudgetDrafts((old) => ({
                        ...old,
                        [cat]: v.replace(/[^0-9.]/g, ""),
                      }))
                    }
                    keyboardType="decimal-pad"
                    placeholder="0"
                    placeholderTextColor={p.textSecondary}
                    style={[
                      ui.input,
                      styles.categoryBudgetInput,
                      {
                        color: p.text,
                        backgroundColor: p.background,
                        borderColor: p.border,
                      },
                    ]}
                    accessibilityLabel={`${cat} budget`}
                  />
                  <ActionButton
                    label={budgets[cat] ? "Update" : "Set Limit"}
                    variant="quiet"
                    onPress={() => {
                      void saveCategoryBudget(cat);
                    }}
                  />
                </View>
              </View>
            ))}
          </Surface>
        </View>

        {/* Appearance Mode */}
        <SpotlightTarget targetId="profile-theme">
          <View style={{ gap: Spacing.twelve }}>
            <SectionTitle
              title="Appearance"
              detail="Follows system appearance by default"
            />
            <Surface style={styles.appearanceRow}>
              {(["system", "light", "dark"] as const).map((mode) => {
                const active = preferences.themeMode === mode;
                const label =
                  mode === "system"
                    ? "Device"
                    : mode[0].toUpperCase() + mode.slice(1);
                return (
                  <Pressable
                    key={mode}
                    onPress={() => {
                      void changeAppearance(mode);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[
                      styles.appearanceOption,
                      {
                        backgroundColor: active ? p.accent : "transparent",
                      },
                    ]}
                  >
                    <AppText
                      variant="captionMedium"
                      color={active ? onAccent : p.text}
                    >
                      {label}
                    </AppText>
                  </Pressable>
                );
              })}
            </Surface>
          </View>
        </SpotlightTarget>

        {/* Daily Budget Pacing Mode */}
        <View style={{ gap: Spacing.twelve }}>
          <SectionTitle
            title="Daily Budget Pacing"
            detail="Choose how unspent daily allowance is handled"
          />
          <Surface style={{ gap: Spacing.twelve }}>
            <View style={styles.appearanceRow}>
              {(
                [
                  { id: "adaptive" as const, label: "Adaptive" },
                  { id: "fixed" as const, label: "Fixed" },
                ] as const
              ).map((opt) => {
                const active = pendingPacingMode === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => setPendingPacingMode(opt.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[
                      styles.appearanceOption,
                      {
                        backgroundColor: active ? p.accent : "transparent",
                      },
                    ]}
                  >
                    <AppText
                      variant="captionMedium"
                      color={active ? onAccent : p.text}
                    >
                      {opt.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>

            <Surface
              style={{
                gap: Spacing.eight,
                backgroundColor: p.accentSoft,
                borderColor: p.accentSoft,
              }}
            >
              <AppText variant="captionMedium" color={p.accent}>
                {pendingPacingMode === "adaptive"
                  ? "HOW ADAPTIVE WORKS"
                  : "HOW FIXED WORKS"}
              </AppText>
              <AppText variant="body" color={p.text}>
                {pendingPacingMode === "adaptive"
                  ? "Didn't spend today? That money rolls over to tomorrow. Your daily budget grows when you save on zero-spend days."
                  : "Your allowance is split equally across every day. The daily target stays the same regardless of how much you spend or save."}
              </AppText>
              <AppText variant="caption" color={p.textSecondary}>
                {pendingPacingMode === "adaptive"
                  ? "Example: \u20B96,000 for 30 days = \u20B9200/day. Skip a day \u2192 tomorrow becomes \u20B9207."
                  : "Example: \u20B96,000 for 30 days = \u20B9200/day, every day, no matter what."}
              </AppText>
            </Surface>

            {pendingPacingMode !== preferences.pacingMode ? (
              <ActionButton
                label="Apply"
                onPress={() => {
                  void changePacingMode(pendingPacingMode);
                }}
              />
            ) : null}
          </Surface>
        </View>

        {/* Currency Protection Info */}
        <Surface style={{ gap: Spacing.four }}>
          <AppText variant="headline">Currency &amp; Records</AppText>
          <AppText variant="body" color={p.textSecondary}>
            Active currency: {preferences.currency}. Currency is locked once
            configured to prevent historical transaction records from being
            silently reinterpreted with different exchange units.
          </AppText>
        </Surface>

        {/* Tutorial */}
        <View style={{ gap: Spacing.twelve }}>
          <SectionTitle
            title="Learn PocketPal"
            detail="A quick guided tour of the app"
          />
          <Surface
            onPress={() => {
              void openTutorial();
            }}
            accessibilityLabel="Tutorial. Learn how to use PocketPal."
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: Spacing.twelve,
            }}
          >
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: 14,
                backgroundColor: p.accentSoft,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <SymbolView
                name={{
                  ios: "book.closed.fill",
                  android: "menu_book",
                  web: "menu_book",
                }}
                size={21}
                tintColor={p.accent}
              />
            </View>
            <View style={{ flex: 1, gap: Spacing.four }}>
              <AppText variant="bodyMedium" weight="700">
                Tutorial
              </AppText>
              <AppText variant="caption" color={p.textSecondary}>
                Learn how to use PocketPal
              </AppText>
            </View>
            <SymbolView
              name={{
                ios: "chevron.right",
                android: "chevron_right",
                web: "chevron_right",
              }}
              size={17}
              tintColor={p.textSecondary}
            />
          </Surface>
        </View>

        {/* About Section */}
        <View style={{ gap: Spacing.twelve }}>
          <SectionTitle
            title="About PocketPal"
            detail="Created for mindful student finance"
          />
          <Surface style={{ gap: Spacing.twelve }}>
            <View style={[ui.row, { gap: Spacing.eight }]}>
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 12,
                  backgroundColor: p.accent,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <AppText variant="headline" color={onAccent} size={18}>
                  P
                </AppText>
              </View>
              <View style={{ flex: 1 }}>
                <AppText variant="headline">PocketPal</AppText>
                <AppText variant="caption" color={p.textSecondary}>
                  Version 1.6.23 · Offline Edition
                </AppText>
              </View>
            </View>

            <View
              style={{
                height: StyleSheet.hairlineWidth,
                backgroundColor: p.border,
              }}
            />

            <View style={{ gap: 4 }}>
              <AppText variant="eyebrow" color={p.accent}>
                DEVELOPMENT TEAM
              </AppText>
              <AppText variant="title" weight="700">
                Team PocketPal
              </AppText>
              <AppText variant="captionMedium" color={p.text}>
                Frontend by Raj Tivari
              </AppText>
              <AppText variant="captionMedium" color={p.text}>
                Backend by Prithvi Veeresh
              </AppText>
              <AppText variant="body" color={p.textSecondary}>
                Engineered with dedication to help college students navigate
                allowance cycles, build savings habits, and make everyday
                spending visible without judgment or cloud tracking.
              </AppText>
            </View>

            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: Spacing.eight,
                marginTop: Spacing.four,
              }}
            >
              {[
                "100% Offline SQLite",
                "Zero Cloud Telemetry",
                "No Bank Credentials",
                "Open Architecture",
              ].map((badge) => (
                <View
                  key={badge}
                  style={{
                    backgroundColor: p.accentSoft,
                    borderRadius: 10,
                    paddingHorizontal: Spacing.eight,
                    paddingVertical: Spacing.four,
                  }}
                >
                  <AppText variant="captionMedium" color={p.accent} size={11}>
                    {badge}
                  </AppText>
                </View>
              ))}
            </View>
          </Surface>
        </View>

        {/* Data Portability & Backup */}
        <SpotlightTarget targetId="profile-backup">
          <View style={{ gap: Spacing.twelve }}>
            <SectionTitle
              title="Data & Offline Backup"
              detail="Export your records anytime or create portable backups"
            />
            <Surface style={{ gap: Spacing.twelve }}>
              <View style={{ gap: Spacing.four }}>
                <AppText variant="headline">Export Spreadsheet (CSV)</AppText>
                <AppText variant="caption" color={p.textSecondary}>
                  Open your spending history in Excel, Google Sheets, or
                  Numbers.
                </AppText>
              </View>
              <ActionButton
                label="Share Expenses As CSV"
                variant="quiet"
                onPress={() => {
                  void exportCSV();
                }}
              />

              <View
                style={{
                  height: StyleSheet.hairlineWidth,
                  backgroundColor: p.border,
                  marginVertical: Spacing.four,
                }}
              />

              <View style={{ gap: Spacing.four }}>
                <AppText variant="headline">
                  Full Database Backup (JSON)
                </AppText>
                <AppText variant="caption" color={p.textSecondary}>
                  Save an offline snapshot of your preferences, spends, and
                  goals.
                </AppText>
              </View>
              <ActionButton
                label="Export Database Backup"
                variant="quiet"
                onPress={() => {
                  void exportJSON();
                }}
              />

              <ActionButton
                label="Restore From JSON Backup"
                variant="quiet"
                onPress={() => {
                  if (tutorialMode) {
                    setNotice(
                      "Restore is disabled while the tutorial demo is active.",
                    );
                    return;
                  }
                  router.push("/restore");
                }}
              />

              <View
                style={{
                  height: StyleSheet.hairlineWidth,
                  backgroundColor: p.border,
                  marginVertical: Spacing.four,
                }}
              />

              <View style={{ gap: Spacing.four }}>
                <AppText variant="headline">Reset All Records</AppText>
                <AppText variant="caption" color={p.textSecondary}>
                  Clear all SQLite data and start fresh for a new semester.
                </AppText>
              </View>
              <ActionButton
                label="Reset All Data"
                variant="danger"
                onPress={handleResetAllData}
              />
            </Surface>
          </View>
        </SpotlightTarget>

        {/* Privacy & Storage Transparency */}
        <Surface style={{ gap: Spacing.four }}>
          <AppText variant="headline">Private By Design</AppText>
          <AppText variant="body" color={p.textSecondary}>
            {expenses.length} {expenses.length === 1 ? "expense" : "expenses"}{" "}
            and {goals.length} {goals.length === 1 ? "goal is" : "goals are"}{" "}
            active in SQLite directly on this device. PocketPal does not connect
            to banks, cloud services, or external trackers.
          </AppText>
        </Surface>
      </Screen>
    </AppScaffold>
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
  appearanceRow: {
    flexDirection: "row",
    gap: Spacing.eight,
    padding: Spacing.eight,
  },
  appearanceOption: {
    flex: 1,
    minHeight: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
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
});
