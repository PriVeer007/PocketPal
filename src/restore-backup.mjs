import { validateBackupPayload } from './finance.mjs';

export const MAX_PASTED_BACKUP_CHARS = 5 * 1024 * 1024;
export const DEFAULT_RESTORE_FILE_SIZE_BYTES = 5 * 1024 * 1024;
export const MAX_RESTORE_FILE_SIZE_BYTES = 20 * 1024 * 1024;

export function getRestoreFileSizeLimitBytes({ appHeapBytes, deviceMemoryBytes }) {
  const limits = [];
  if (Number.isFinite(appHeapBytes) && appHeapBytes > 0) limits.push(appHeapBytes * 0.02);
  if (Number.isFinite(deviceMemoryBytes) && deviceMemoryBytes > 0) limits.push(deviceMemoryBytes * 0.005);
  if (limits.length === 0) return DEFAULT_RESTORE_FILE_SIZE_BYTES;
  return Math.min(MAX_RESTORE_FILE_SIZE_BYTES, Math.floor(Math.min(...limits)));
}

export function validateRestoreBackupData(data) {
  return { data, info: validateBackupPayload(data) };
}

export function parseRestoreBackupJSON(jsonText, maxCharacters = MAX_PASTED_BACKUP_CHARS) {
  if (typeof jsonText !== 'string') {
    throw new Error('Invalid PocketPal backup file.');
  }
  if (jsonText.length > maxCharacters) {
    throw new Error(`Backup exceeds the ${maxCharacters.toLocaleString()} character limit.`);
  }

  let data;
  try {
    data = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid PocketPal backup file.');
  }

  return validateRestoreBackupData(data);
}
