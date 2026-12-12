export const MAX_PASTED_BACKUP_CHARS: number;
export const DEFAULT_RESTORE_FILE_SIZE_BYTES: number;
export const MAX_RESTORE_FILE_SIZE_BYTES: number;

export function getRestoreFileSizeLimitBytes(capabilities: {
  appHeapBytes?: number | null;
  deviceMemoryBytes?: number | null;
}): number;

export function validateRestoreBackupData(data: unknown): {
  data: Record<string, unknown>;
  info: {
    version: number;
    expenseCount: number;
    incomeCount: number;
    goalCount: number;
    goalTransactionCount: number;
    zeroSpendCount: number;
  };
};

export function parseRestoreBackupJSON(jsonText: string, maxCharacters?: number): ReturnType<typeof validateRestoreBackupData>;
