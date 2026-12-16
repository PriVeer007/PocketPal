import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, Pressable, Platform, StyleSheet, TextInput, View } from 'react-native';
import * as Device from 'expo-device';
import { File } from 'expo-file-system';
import { ActionButton, AppText, Screen, Surface, ui, usePalette } from '@/components/app-ui';
import {
  getRestoreFileSizeLimitBytes,
  MAX_PASTED_BACKUP_CHARS,
  parseRestoreBackupJSON,
  validateRestoreBackupData,
} from '@/restore-backup.mjs';
import { useFinance } from '@/store';
import { playPocketPalSound } from '@/fx/sound-manager';

function formatFileSize(bytes: number) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function RestoreBackupScreen() {
  const p = usePalette();
  const { preferences, restoreBackup } = useFinance();
  const [jsonText, setJsonText] = useState('');
  const [rejectedPasteLength, setRejectedPasteLength] = useState<number | null>(null);
  const [validatedBackup, setValidatedBackup] = useState<Record<string, unknown> | null>(null);
  const [preview, setPreview] = useState<null | {
    exportedAt: string | null;
    version: number;
    expenseCount: number;
    incomeCount: number;
    goalCount: number;
    goalTransactionCount: number;
    zeroSpendCount: number;
    budgetCount: number;
    source: string;
    sizeBytes: number | null;
  }>(null);
  const [error, setError] = useState('');
  const [restoring, setRestoring] = useState(false);
  const [readingFile, setReadingFile] = useState(false);
  const [progress, setProgress] = useState('');
  const [appHeapBytes, setAppHeapBytes] = useState<number | null>(null);
  const [fileLimitReady, setFileLimitReady] = useState(Platform.OS !== 'android');
  const [memoryInfoUnavailable, setMemoryInfoUnavailable] = useState(false);
  const fileSizeLimitBytes = getRestoreFileSizeLimitBytes({
    appHeapBytes,
    deviceMemoryBytes: Device.totalMemory,
  });

  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    let active = true;
    Device.getMaxMemoryAsync().then((memory) => {
      if (!active) return;
      setAppHeapBytes(memory);
      setFileLimitReady(true);
    }).catch(() => {
      if (!active) return;
      setMemoryInfoUnavailable(true);
      setFileLimitReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const setValidatedPreview = (
    data: Record<string, unknown>,
    info: ReturnType<typeof validateRestoreBackupData>['info'],
    source: string,
    sizeBytes: number | null
  ) => {
    const budgets = data.budgets;
    setValidatedBackup(data);
    setPreview({
      exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : null,
      version: info.version,
      expenseCount: info.expenseCount,
      incomeCount: info.incomeCount,
      goalCount: info.goalCount,
      goalTransactionCount: info.goalTransactionCount,
      zeroSpendCount: info.zeroSpendCount,
      budgetCount: typeof budgets === 'object' && budgets !== null ? Object.keys(budgets).length : 0,
      source,
      sizeBytes,
    });
  };

  const validateAndPreview = () => {
    try {
      const { data, info } = parseRestoreBackupJSON(jsonText);
      setValidatedPreview(data, info, 'Pasted JSON', null);
      setError('');
      setProgress('Backup validated and ready to restore.');
    } catch (err) {
      setValidatedBackup(null);
      setPreview(null);
      setProgress('');
      setError(err instanceof Error ? err.message : 'This backup could not be validated.');
    }
  };

  const pickBackupFile = async () => {
    if (!fileLimitReady) {
      setError('Checking this device’s available memory. Please try again in a moment.');
      return;
    }

    setReadingFile(true);
    setError('');
    setProgress('Opening Android file picker…');
    try {
      const result = await File.pickFileAsync({ mimeTypes: ['application/json', 'text/json'] });
      if (result.canceled) {
        setProgress('');
        return;
      }

      const file = result.result;
      if (!file.name.toLowerCase().endsWith('.json')) {
        throw new Error('Choose a file with a .json extension.');
      }
      if (!Number.isSafeInteger(file.size) || file.size <= 0) {
        throw new Error('The selected JSON file has an invalid or unavailable file size.');
      }
      if (file.size > fileSizeLimitBytes) {
        throw new Error(
          `This file is ${formatFileSize(file.size)}. The current device limit is ${formatFileSize(fileSizeLimitBytes)}.`
        );
      }

      setProgress(`Reading ${file.name} (${formatFileSize(file.size)})…`);
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      const parsedFile = await file.json();
      setProgress('Validating backup data…');
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      const { data, info } = validateRestoreBackupData(parsedFile);
      setJsonText('');
      setRejectedPasteLength(null);
      setValidatedPreview(data, info, file.name, file.size);
      setError('');
      setProgress('Backup validated and ready to restore.');
    } catch (err) {
      setValidatedBackup(null);
      setPreview(null);
      setProgress('');
      setError(
        err instanceof SyntaxError
          ? 'Invalid PocketPal backup file.'
          : err instanceof Error
            ? err.message
            : 'The selected backup could not be read.'
      );
    } finally {
      setReadingFile(false);
    }
  };

  const confirmRestore = () => {
    if (!preview || !validatedBackup) {
      setError('Validate the backup before restoring it.');
      return;
    }

    Alert.alert(
      'Replace Local Data?',
      `This will replace your existing local PocketPal data with the imported backup.\n\n` +
        `Created: ${preview.exportedAt ?? 'Unknown'}\n` +
        `Schema: ${preview.version}\n` +
        `Expenses: ${preview.expenseCount}\n` +
        `Incomes: ${preview.incomeCount}\n` +
        `Goals: ${preview.goalCount}\n` +
        `Savings ledger: ${preview.goalTransactionCount}\n` +
        `Budget entries: ${preview.budgetCount}\n` +
        `Zero-spend days: ${preview.zeroSpendCount}\n\n` +
        'A snapshot of the current database is available in memory for a safe rollback attempt if the import fails.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Replace Data',
          style: 'destructive',
          onPress: async () => {
            setRestoring(true);
            setError('');
            setProgress('Restoring validated backup…');
            try {
              await restoreBackup(validatedBackup);
              playPocketPalSound(
                'restore_complete',
                preferences.soundEffectsEnabled,
                preferences.soundVolume,
              );
              Alert.alert('Restore Complete', 'Your backup was validated and applied successfully.');
              router.back();
            } catch (err) {
              setError(err instanceof Error ? err.message : 'The backup could not be restored.');
            } finally {
              setRestoring(false);
              setProgress('');
            }
          },
        },
      ]
    );
  };

  return (
    <Screen
      hasBottomNav={false}
      title="Restore Backup"
      action={
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Cancel Restore"
          hitSlop={8}
          style={ui.textAction}
        >
          <AppText variant="bodyMedium" color={p.accent} weight="600">
            Cancel
          </AppText>
        </Pressable>
      }
    >
      <Surface style={{ gap: 12 }}>
        <AppText variant="body" color={p.textSecondary}>
          Paste a backup up to {formatFileSize(MAX_PASTED_BACKUP_CHARS)} or choose a JSON file. The complete backup is checked before local records are replaced.
        </AppText>

        <TextInput
          value={jsonText}
          onChangeText={(value) => {
            setValidatedBackup(null);
            setPreview(null);
            setProgress('');
            if (value.length > MAX_PASTED_BACKUP_CHARS) {
              setJsonText('');
              setRejectedPasteLength(value.length);
              setError(`Pasted backup exceeds the ${MAX_PASTED_BACKUP_CHARS.toLocaleString()} character paste limit. Choose a JSON file for larger backups.`);
              return;
            }
            setJsonText(value);
            setRejectedPasteLength(null);
            setError('');
          }}
          multiline
          scrollEnabled
          editable={!readingFile && !restoring}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder='{"app": "PocketPal", ...}'
          placeholderTextColor={p.textSecondary}
          style={[ui.input, styles.input, { color: p.text, backgroundColor: p.backgroundElement, borderColor: p.border }]}
          accessibilityLabel="PocketPal Backup JSON"
        />
        <View style={styles.inputFooter}>
          <AppText variant="caption" color={rejectedPasteLength !== null ? p.warning : p.textSecondary}>
            {(rejectedPasteLength ?? jsonText.length).toLocaleString()} / {MAX_PASTED_BACKUP_CHARS.toLocaleString()} characters
          </AppText>
          <Pressable
            onPress={() => {
              setJsonText('');
              setRejectedPasteLength(null);
              setValidatedBackup(null);
              setPreview(null);
              setError('');
              setProgress('');
            }}
            disabled={jsonText.length === 0 && rejectedPasteLength === null}
            accessibilityRole="button"
            accessibilityLabel="Clear backup JSON"
            hitSlop={8}
          >
            <AppText
              variant="caption"
              color={jsonText.length === 0 && rejectedPasteLength === null ? p.textSecondary : p.accent}
              weight="600"
            >
              Clear
            </AppText>
          </Pressable>
        </View>

        {Platform.OS === 'android' ? (
          <View style={{ gap: 8 }}>
            <ActionButton
              label={readingFile ? 'Reading JSON File…' : 'Choose JSON File'}
              variant="quiet"
              onPress={pickBackupFile}
              disabled={readingFile || restoring || !fileLimitReady}
            />
            <AppText variant="caption" color={p.textSecondary}>
              Android file limit for this device: {formatFileSize(fileSizeLimitBytes)}
            </AppText>
            {memoryInfoUnavailable ? (
              <AppText variant="caption" color={p.warning}>
                App memory information is unavailable; this limit uses device memory only.
              </AppText>
            ) : null}
          </View>
        ) : null}

        <ActionButton
          label="Validate Backup"
          variant="quiet"
          onPress={validateAndPreview}
          disabled={readingFile || restoring || rejectedPasteLength !== null}
        />
      </Surface>

      {preview ? (
        <Surface style={{ gap: 8 }}>
          <AppText variant="headline">Backup Preview</AppText>
          <AppText variant="caption" color={p.textSecondary}>Created: {preview.exportedAt ?? 'Unknown'}</AppText>
          <AppText variant="caption" color={p.textSecondary}>Schema Version: {preview.version}</AppText>
          <AppText variant="caption" color={p.textSecondary}>Expenses: {preview.expenseCount}</AppText>
          <AppText variant="caption" color={p.textSecondary}>Incomes: {preview.incomeCount}</AppText>
          <AppText variant="caption" color={p.textSecondary}>Goals: {preview.goalCount}</AppText>
          <AppText variant="caption" color={p.textSecondary}>Savings Ledger Entries: {preview.goalTransactionCount}</AppText>
          <AppText variant="caption" color={p.textSecondary}>Budget Entries: {preview.budgetCount}</AppText>
          <AppText variant="caption" color={p.textSecondary}>Zero-Spend Days: {preview.zeroSpendCount}</AppText>
          <AppText variant="caption" color={p.textSecondary}>Source: {preview.source}</AppText>
          {preview.sizeBytes !== null ? (
            <AppText variant="caption" color={p.textSecondary}>File size: {formatFileSize(preview.sizeBytes)}</AppText>
          ) : null}
        </Surface>
      ) : null}

      {progress ? (
        <AppText variant="caption" color={p.textSecondary}>
          {progress}
        </AppText>
      ) : null}

      {error ? (
        <AppText variant="body" color={p.warning}>
          {error}
        </AppText>
      ) : null}

      <ActionButton
        label={restoring ? 'Restoring…' : 'Restore Now'}
        onPress={confirmRestore}
        disabled={!preview || !validatedBackup || restoring || readingFile}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 220,
    textAlignVertical: 'top',
    fontSize: 13,
  },
  inputFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
