import { validateBackupPayload } from './finance.mjs';

let exportSequence = 0;

function isPickerCancellation(error) {
  return error instanceof Error &&
    error.message.toLowerCase().includes('the file picker was cancelled by the user');
}

function makeBackupFileName(now) {
  exportSequence += 1;
  const timestamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, '');
  return `PocketPal-Backup-${timestamp}-${exportSequence}.json`;
}

export async function saveBackupWithDirectoryPicker(json, {
  pickDirectory,
  now = () => new Date(),
  logger = console,
  inProgressRef = { current: false },
}) {
  if (inProgressRef.current) {
    logger.info('[backup-export] Ignored duplicate export request.');
    return { status: 'busy' };
  }

  inProgressRef.current = true;
  let stage = 'validate-json';
  try {
    if (typeof json !== 'string' || !json.trim()) {
      throw new Error('The generated backup is empty.');
    }
    validateBackupPayload(JSON.parse(json));
    logger.info('[backup-export] JSON validated.');

    stage = 'launch-directory-picker';
    logger.info('[backup-export] Launching Android Storage Access Framework picker.');
    let directory;
    try {
      directory = await pickDirectory();
    } catch (error) {
      if (isPickerCancellation(error)) {
        logger.info('[backup-export] User cancelled the directory picker.');
        return { status: 'cancelled' };
      }
      throw error;
    }

    if (!directory || typeof directory.createFile !== 'function') {
      throw new Error('The directory picker returned no writable directory.');
    }
    logger.info('[backup-export] Directory picker returned a writable directory.');

    const fileName = makeBackupFileName(now());
    stage = 'create-backup-file';
    logger.info(`[backup-export] Creating ${fileName}.`);
    const file = directory.createFile(fileName, 'application/json');
    if (!file || typeof file.write !== 'function' || typeof file.text !== 'function') {
      throw new Error('The selected document provider did not return a readable, writable file.');
    }

    stage = 'write-backup-file';
    logger.info('[backup-export] Writing JSON to the selected document provider.');
    await file.write(json);

    stage = 'verify-backup-file';
    const savedJson = await file.text();
    if (savedJson !== json) {
      throw new Error('The saved backup did not match the generated JSON.');
    }
    logger.info('[backup-export] JSON write verified.');
    return { status: 'saved', fileName };
  } catch (error) {
    const stack = error instanceof Error ? error.stack : undefined;
    logger.error(`[backup-export] Failed during ${stage}.`, error, stack);
    throw error;
  } finally {
    inProgressRef.current = false;
  }
}
