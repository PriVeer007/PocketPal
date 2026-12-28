import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  advanceMonthlyRollover,
  calculateBudgetSummary,
  calculateCycleLedgerTotals,
  calculateLoggingStreak,
  calculateNoCycleSummary,
  calculateSpendingProfile,
  generateBackupJSON,
  generateExpensesCSV,
  getBudgetModeState,
  goalLedgerSummary,
  reconcileGoalBalances,
  sumReservedSavingsMinor,
  validateBackupPayload,
  weeklySpendTrend,
} from './finance.mjs';
import { saveBackupWithDirectoryPicker } from './backup-export.mjs';
import {
  DEFAULT_RESTORE_FILE_SIZE_BYTES,
  MAX_PASTED_BACKUP_CHARS,
  MAX_RESTORE_FILE_SIZE_BYTES,
  getRestoreFileSizeLimitBytes,
  parseRestoreBackupJSON,
} from './restore-backup.mjs';

const demoPath = path.join(process.cwd(), 'demo-backups', 'presentation-demo-backup.json');

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ',') {
      row.push(field);
      field = '';
    } else if (character === '\r' && text[index + 1] === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      index += 1;
    } else {
      field += character;
    }
  }
  row.push(field);
  rows.push(row);
  return rows;
}

function createIsolatedDatabase() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE preferences (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      currency TEXT NOT NULL,
      allowance_minor INTEGER NOT NULL,
      cycle_start_day INTEGER NOT NULL,
      budgeting_mode TEXT NOT NULL,
      no_cycle_opening_balance_minor INTEGER NOT NULL,
      no_cycle_expenses_through_id INTEGER NOT NULL,
      no_cycle_incomes_through_id INTEGER NOT NULL,
      no_cycle_goal_transactions_through_id INTEGER NOT NULL,
      monthly_effective_at TEXT,
      monthly_rollover_minor INTEGER NOT NULL DEFAULT 0,
      monthly_rollover_cycle_start TEXT,
      theme_mode TEXT NOT NULL,
      pacing_mode TEXT NOT NULL,
      onboarded INTEGER NOT NULL,
      budget_notifications_enabled INTEGER NOT NULL DEFAULT 1,
      in_app_budget_alerts_enabled INTEGER NOT NULL DEFAULT 1,
      daily_check_in_enabled INTEGER NOT NULL DEFAULT 0,
      daily_check_in_hour INTEGER NOT NULL DEFAULT 20,
      daily_check_in_minute INTEGER NOT NULL DEFAULT 0,
      sound_effects_enabled INTEGER NOT NULL DEFAULT 1,
      sound_volume REAL NOT NULL DEFAULT 0.6,
      haptics_enabled INTEGER NOT NULL DEFAULT 1,
      animation_mode TEXT NOT NULL DEFAULT 'full',
      celebrations_enabled INTEGER NOT NULL DEFAULT 1,
      visual_style TEXT NOT NULL DEFAULT 'original',
      profile_picture_mode TEXT NOT NULL DEFAULT 'default',
      profile_builtin_avatar_id TEXT,
      profile_photo_uri TEXT,
      tutorial_status TEXT NOT NULL DEFAULT 'not_started',
      tutorial_step INTEGER NOT NULL DEFAULT 1,
      tutorial_version INTEGER NOT NULL DEFAULT 2
    );
    CREATE TABLE expenses (id INTEGER PRIMARY KEY, amount_minor INTEGER NOT NULL, title TEXT NOT NULL, category TEXT NOT NULL, occurred_at TEXT NOT NULL, reflection TEXT, note TEXT, created_at TEXT NOT NULL);
    CREATE TABLE incomes (id INTEGER PRIMARY KEY, amount_minor INTEGER NOT NULL, title TEXT NOT NULL, source TEXT NOT NULL, occurred_at TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL);
    CREATE TABLE goals (id INTEGER PRIMARY KEY, name TEXT NOT NULL, target_minor INTEGER NOT NULL, saved_minor INTEGER NOT NULL, created_at TEXT NOT NULL, deleted_at TEXT);
    CREATE TABLE goal_transactions (id INTEGER PRIMARY KEY, goal_id INTEGER NOT NULL REFERENCES goals(id) ON DELETE CASCADE, kind TEXT NOT NULL, amount_minor INTEGER NOT NULL, occurred_at TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL, goal_name_snapshot TEXT, operation_type TEXT);
    CREATE TABLE category_budgets (category TEXT PRIMARY KEY, amount_minor INTEGER NOT NULL);
    CREATE TABLE zero_spend_days (date_key TEXT PRIMARY KEY, created_at TEXT NOT NULL);
  `);
  return db;
}

function restoreIntoIsolatedDatabase(db, backup) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const p = backup.preferences;
    db.prepare(`INSERT OR REPLACE INTO preferences (
      id, name, currency, allowance_minor, cycle_start_day, budgeting_mode,
      no_cycle_opening_balance_minor, no_cycle_expenses_through_id,
      no_cycle_incomes_through_id, no_cycle_goal_transactions_through_id,
      monthly_effective_at, monthly_rollover_minor, monthly_rollover_cycle_start,
      theme_mode, pacing_mode, onboarded, budget_notifications_enabled,
      in_app_budget_alerts_enabled, daily_check_in_enabled,
      daily_check_in_hour, daily_check_in_minute, sound_effects_enabled,
      sound_volume, haptics_enabled, animation_mode, celebrations_enabled,
      visual_style, profile_picture_mode, profile_builtin_avatar_id,
      profile_photo_uri, tutorial_status, tutorial_step, tutorial_version
    ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      p.name, p.currency, p.allowanceMinor, p.cycleStartDay, p.budgetingMode,
      p.noCycleOpeningBalanceMinor, p.noCycleExpensesThroughId,
      p.noCycleIncomesThroughId, p.noCycleGoalTransactionsThroughId,
      p.monthlyEffectiveAt, p.monthlyRolloverMinor ?? 0, p.monthlyRolloverCycleStart ?? null,
      p.themeMode, p.pacingMode, Number(p.onboarded),
      Number(p.budgetNotificationsEnabled ?? true), Number(p.inAppBudgetAlertsEnabled ?? true),
      Number(p.dailyCheckInEnabled ?? false), p.dailyCheckInHour ?? 20, p.dailyCheckInMinute ?? 0,
      Number(p.soundEffectsEnabled ?? true), p.soundVolume ?? 0.6, Number(p.hapticsEnabled ?? true),
      p.animationMode ?? 'full', Number(p.celebrationsEnabled ?? true), p.visualStyle ?? 'original',
      p.profilePicture?.mode ?? 'default',
      p.profilePicture?.mode === 'builtin' ? p.profilePicture.avatarId : null,
      p.profilePicture?.mode === 'custom' ? p.profilePicture.photoUri : null,
      p.tutorialStatus ?? 'not_started', p.tutorialStep ?? 1, 2
    );
    db.exec('DELETE FROM expenses; DELETE FROM incomes; DELETE FROM goals; DELETE FROM goal_transactions; DELETE FROM category_budgets; DELETE FROM zero_spend_days;');
    for (const e of backup.expenses) {
      db.prepare('INSERT INTO expenses VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
        e.id, e.amountMinor, e.title, e.category, e.occurredAt, e.reflection ?? null, e.note ?? null, e.occurredAt
      );
    }
    for (const income of backup.incomes ?? []) {
      db.prepare('INSERT INTO incomes VALUES (?, ?, ?, ?, ?, ?, ?)').run(
        income.id, income.amountMinor, income.title, income.source, income.occurredAt, income.note ?? null, income.occurredAt
      );
    }
    for (const goal of backup.goals) {
      db.prepare('INSERT INTO goals VALUES (?, ?, ?, ?, ?, ?)').run(
        goal.id, goal.name, goal.targetMinor, goal.savedMinor, goal.createdAt, goal.deletedAt ?? null
      );
    }
    for (const tx of backup.goalTransactions ?? []) {
      db.prepare('INSERT INTO goal_transactions VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
        tx.id, tx.goalId, tx.kind, tx.amountMinor, tx.occurredAt, tx.note ?? null, tx.occurredAt,
        tx.goalNameSnapshot ?? null, tx.operationType ?? null
      );
    }
    for (const [category, amountMinor] of Object.entries(backup.budgets)) {
      db.prepare('INSERT INTO category_budgets VALUES (?, ?)').run(category, amountMinor);
    }
    for (const dateKey of backup.zeroSpendDays ?? []) {
      db.prepare('INSERT INTO zero_spend_days VALUES (?, ?)').run(dateKey, new Date().toISOString());
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function exportIsolatedDatabase(db) {
  const row = db.prepare('SELECT * FROM preferences WHERE id=1').get();
  const preferences = {
    name: row.name,
    currency: row.currency,
    allowanceMinor: row.allowance_minor,
    cycleStartDay: row.cycle_start_day,
    budgetingMode: row.budgeting_mode,
    noCycleOpeningBalanceMinor: row.no_cycle_opening_balance_minor,
    noCycleExpensesThroughId: row.no_cycle_expenses_through_id,
    noCycleIncomesThroughId: row.no_cycle_incomes_through_id,
    noCycleGoalTransactionsThroughId: row.no_cycle_goal_transactions_through_id,
    monthlyEffectiveAt: row.monthly_effective_at,
    monthlyRolloverMinor: row.monthly_rollover_minor,
    monthlyRolloverCycleStart: row.monthly_rollover_cycle_start,
    themeMode: row.theme_mode,
    pacingMode: row.pacing_mode,
    onboarded: Boolean(row.onboarded),
    budgetNotificationsEnabled: Boolean(row.budget_notifications_enabled),
    inAppBudgetAlertsEnabled: Boolean(row.in_app_budget_alerts_enabled),
    dailyCheckInEnabled: Boolean(row.daily_check_in_enabled),
    dailyCheckInHour: row.daily_check_in_hour,
    dailyCheckInMinute: row.daily_check_in_minute,
    soundEffectsEnabled: Boolean(row.sound_effects_enabled),
    soundVolume: row.sound_volume,
    hapticsEnabled: Boolean(row.haptics_enabled),
    animationMode: row.animation_mode,
    celebrationsEnabled: Boolean(row.celebrations_enabled),
    visualStyle: row.visual_style,
    profilePicture: row.profile_picture_mode === 'builtin'
      ? { mode: 'builtin', avatarId: row.profile_builtin_avatar_id }
      : row.profile_picture_mode === 'custom'
        ? { mode: 'custom', photoUri: row.profile_photo_uri }
        : { mode: 'default' },
    tutorialStatus: row.tutorial_status,
    tutorialStep: row.tutorial_step,
    tutorialVersion: row.tutorial_version,
  };
  const expenses = db.prepare('SELECT id, amount_minor AS amountMinor, title, category, occurred_at AS occurredAt, reflection, note FROM expenses ORDER BY id').all();
  const incomes = db.prepare('SELECT id, amount_minor AS amountMinor, title, source, occurred_at AS occurredAt, note FROM incomes ORDER BY id').all();
  const goals = db.prepare('SELECT id, name, target_minor AS targetMinor, saved_minor AS savedMinor, created_at AS createdAt, deleted_at AS deletedAt FROM goals ORDER BY id').all();
  const goalTransactions = db.prepare(`SELECT id, goal_id AS goalId, kind, amount_minor AS amountMinor,
    occurred_at AS occurredAt, note, goal_name_snapshot AS goalNameSnapshot,
    operation_type AS operationType FROM goal_transactions ORDER BY id`).all();
  const budgets = Object.fromEntries(db.prepare('SELECT category, amount_minor FROM category_budgets').all().map((entry) => [entry.category, entry.amount_minor]));
  const zeroSpendDays = db.prepare('SELECT date_key FROM zero_spend_days ORDER BY date_key').all().map(({ date_key }) => date_key);
  return JSON.parse(generateBackupJSON(preferences, expenses, goals, budgets, zeroSpendDays, incomes, goalTransactions));
}

function financialSummary(backup) {
  const transactions = [...backup.expenses, ...(backup.incomes ?? []), ...(backup.goalTransactions ?? [])];
  const earliest = transactions
    .map(({ occurredAt }) => Date.parse(occurredAt))
    .filter(Number.isFinite)
    .sort((left, right) => left - right)[0];
  const cycleStart = backup.preferences.monthlyRolloverCycleStart ??
    (earliest === undefined ? '2026-11-01' : new Date(earliest).toISOString().slice(0, 7) + '-01');
  const start = new Date(`${cycleStart.slice(0, 10)}T00:00:00.000Z`);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  const through = new Date(end.getTime() - 1);
  const totals = calculateCycleLedgerTotals({
    cycleStartDate: start,
    cycleEndDate: end,
    expenses: backup.expenses,
    incomes: backup.incomes,
    goalTransactions: backup.goalTransactions,
  });
  const budget = calculateBudgetSummary({
    allowanceMinor: backup.preferences.allowanceMinor,
    rolloverMinor: backup.preferences.monthlyRolloverMinor,
    incomes: backup.incomes,
    cycleStartDate: start,
    cycleThroughDate: through,
    expenseMinor: totals.expenseMinor,
    savingsActivityMinor: totals.savingsActivityMinor,
  });
  const noCycle = calculateNoCycleSummary({
    openingBalanceMinor: backup.preferences.noCycleOpeningBalanceMinor,
    expensesThroughId: backup.preferences.noCycleExpensesThroughId,
    incomesThroughId: backup.preferences.noCycleIncomesThroughId,
    goalTransactionsThroughId: backup.preferences.noCycleGoalTransactionsThroughId,
    expenses: backup.expenses,
    incomes: backup.incomes,
    goalTransactions: backup.goalTransactions,
  });
  return { totals, budget, noCycle, savings: goalLedgerSummary(backup.goalTransactions) };
}

test('backup export round-trips financial records and IDs', () => {
  const preferences = {
    name: 'Test Student',
    currency: 'INR',
    allowanceMinor: 1200000,
    cycleStartDay: 1,
    budgetingMode: 'monthly_cycle',
    noCycleOpeningBalanceMinor: 0,
    noCycleExpensesThroughId: 0,
    noCycleIncomesThroughId: 0,
    noCycleGoalTransactionsThroughAt: 0,
    monthlyEffectiveAt: null,
    themeMode: 'system',
    pacingMode: 'adaptive',
    onboarded: true,
  };
  const expenses = [
    { id: 11, amountMinor: 12550, title: 'Tiffin', category: 'Food', occurredAt: '2026-11-10T06:30:00.000Z', reflection: 'Needed', note: null },
  ];
  const incomes = [
    { id: 21, amountMinor: 900000, title: 'Allowance', source: 'Family transfer', occurredAt: '2026-11-01T06:30:00.000Z', note: null },
  ];
  const goals = [
    { id: 31, name: 'Books', targetMinor: 400000, savedMinor: 50000, createdAt: '2026-11-01T06:30:00.000Z', deletedAt: null },
  ];
  const transactions = [
    { id: 41, goalId: 31, kind: 'deposit', amountMinor: 50000, occurredAt: '2026-11-05T06:30:00.000Z', note: null, goalNameSnapshot: 'Books', operationType: 'Added Savings' },
  ];
  const backup = JSON.parse(generateBackupJSON(preferences, expenses, goals, { Food: 300000 }, ['2026-11-12'], incomes, transactions));
  assert.doesNotThrow(() => validateBackupPayload(backup));

  const restored = backup;
  assert.deepEqual(restored.expenses, expenses);
  assert.deepEqual(restored.incomes, incomes);
  assert.deepEqual(restored.goals, goals);
  assert.deepEqual(restored.goalTransactions, transactions);
  assert.deepEqual(restored.preferences, preferences);
});

test('portable backup preserves built-in avatars and never exports device-local photo URIs', () => {
  const preferences = {
    profilePicture: { mode: 'builtin', avatarId: 'fern' },
  };
  const builtIn = JSON.parse(generateBackupJSON(preferences, [], [], {}));
  assert.deepEqual(builtIn.preferences.profilePicture, { mode: 'builtin', avatarId: 'fern' });

  preferences.profilePicture = { mode: 'custom', photoUri: 'file:///private/profile/photo.jpg' };
  const portable = JSON.parse(generateBackupJSON(preferences, [], [], {}));
  assert.deepEqual(portable.preferences.profilePicture, { mode: 'default' });
  const localSnapshot = JSON.parse(generateBackupJSON(preferences, [], [], {}, [], [], [], {
    includeLocalProfilePhotoUri: true,
  }));
  assert.deepEqual(localSnapshot.preferences.profilePicture, preferences.profilePicture);

  for (const profilePicture of [
    { mode: 'builtin', avatarId: 'not-a-pocketpal-avatar' },
    { mode: 'custom', photoUri: '' },
    { mode: 'default', photoUri: 'file:///stale.jpg' },
  ]) {
    const malformed = JSON.parse(generateBackupJSON({}, [], [], {}));
    malformed.preferences.profilePicture = profilePicture;
    assert.throws(() => validateBackupPayload(malformed), /Invalid PocketPal backup file/);
  }
});

test('backup validator rejects malformed records, duplicate IDs, and invalid zero-spend dates', () => {
  assert.throws(() => validateBackupPayload({ app: 'PocketPal', version: 99 }), /Invalid PocketPal backup file/);
  assert.throws(() => validateBackupPayload({ app: 'PocketPal', expenses: [{ id: 1, amountMinor: 100, title: 'Tea', category: 'Invalid', occurredAt: '2026-11-01T10:00:00.000Z' }] }), /Invalid PocketPal backup file/);
  assert.throws(() => validateBackupPayload({ app: 'PocketPal', expenses: [{ id: 1, amountMinor: 100, category: 'Food', occurredAt: '2026-11-01T10:00:00.000Z' }, { id: 1, amountMinor: 200, category: 'Food', occurredAt: '2026-11-02T10:00:00.000Z' }] }), /Invalid PocketPal backup file/);
  assert.throws(() => validateBackupPayload({ app: 'PocketPal', incomes: [{ id: 1, amountMinor: 100, title: 'Allowance', source: 'Family transfer', occurredAt: '2026-11-01T10:00:00.000Z' }, { id: 1, amountMinor: 200, title: 'Top-up', source: 'Allowance', occurredAt: '2026-11-02T10:00:00.000Z' }] }), /Invalid PocketPal backup file/);
  assert.throws(() => validateBackupPayload({ app: 'PocketPal', zeroSpendDays: ['2026-02-30'] }), /Invalid PocketPal backup file/);
  assert.throws(() => validateBackupPayload({ app: 'PocketPal', zeroSpendDays: ['2026-11-01', '2026-11-01'] }), /Invalid PocketPal backup file/);
  assert.throws(() => validateBackupPayload({ app: 'PocketPal', version: 1 }), /Invalid PocketPal backup file/);
  assert.throws(() => validateBackupPayload({
    app: 'PocketPal', version: 1, schemaVersion: 2, preferences: {}, expenses: [], goals: [], budgets: {},
  }), /Invalid PocketPal backup file/);
  assert.throws(() => validateBackupPayload({
    app: 'PocketPal', version: 1, schemaVersion: 1, preferences: { dailyCheckInHour: 24 },
    expenses: [], goals: [], budgets: {},
  }), /Invalid PocketPal backup file/);
  assert.throws(() => JSON.parse('{"app":"PocketPal",'), SyntaxError);
  assert.throws(() => validateBackupPayload({
    app: 'PocketPal', version: 1, preferences: {}, expenses: [], budgets: {},
  }), /Invalid PocketPal backup file/);
});

test('restore limits scale to device memory and bound paste/file sizes', () => {
  const mib = 1024 * 1024;
  assert.equal(getRestoreFileSizeLimitBytes({ appHeapBytes: 256 * mib, deviceMemoryBytes: 4 * 1024 * mib }), Math.floor(256 * mib * 0.02));
  assert.equal(getRestoreFileSizeLimitBytes({ appHeapBytes: 4 * 1024 * mib, deviceMemoryBytes: 16 * 1024 * mib }), MAX_RESTORE_FILE_SIZE_BYTES);
  assert.equal(getRestoreFileSizeLimitBytes({ deviceMemoryBytes: 1024 * mib }), Math.floor(1024 * mib * 0.005));
  assert.equal(getRestoreFileSizeLimitBytes({}), DEFAULT_RESTORE_FILE_SIZE_BYTES);
  assert.equal(MAX_PASTED_BACKUP_CHARS, 5 * mib);
});

test('Android SAF backup export validates, writes, verifies, and prevents duplicate picker launches', async () => {
  const json = generateBackupJSON({ name: 'Export test', currency: 'INR' }, [], [], {});
  const savedFiles = [];
  let releasePicker;
  const pickerPromise = new Promise((resolve) => {
    releasePicker = resolve;
  });
  const directory = {
    createFile(name, mimeType) {
      assert.equal(mimeType, 'application/json');
      const file = {
        name,
        contents: '',
        async write(contents) {
          this.contents = contents;
        },
        async text() {
          return this.contents;
        },
      };
      savedFiles.push(file);
      return file;
    },
  };
  const inProgressRef = { current: false };
  const logger = { info() {}, error() {} };
  const firstExport = saveBackupWithDirectoryPicker(json, {
    pickDirectory: () => pickerPromise,
    now: () => new Date('2026-12-18T12:00:00.000Z'),
    logger,
    inProgressRef,
  });
  const duplicateExport = await saveBackupWithDirectoryPicker(json, {
    pickDirectory: async () => directory,
    logger,
    inProgressRef,
  });

  assert.deepEqual(duplicateExport, { status: 'busy' });
  releasePicker(directory);
  const firstResult = await firstExport;
  assert.equal(firstResult.status, 'saved');
  assert.match(firstResult.fileName, /^PocketPal-Backup-20261218T120000-\d+\.json$/);
  assert.equal(savedFiles[0].contents, json);
  assert.deepEqual(validateBackupPayload(JSON.parse(savedFiles[0].contents)), {
    version: 2,
    expenseCount: 0,
    incomeCount: 0,
    goalCount: 0,
    goalTransactionCount: 0,
    zeroSpendCount: 0,
  });
  assert.equal(inProgressRef.current, false);

  const secondResult = await saveBackupWithDirectoryPicker(json, {
    pickDirectory: async () => directory,
    now: () => new Date('2026-12-18T12:00:00.000Z'),
    logger,
    inProgressRef,
  });
  assert.equal(secondResult.status, 'saved');
  assert.notEqual(secondResult.fileName, firstResult.fileName);
  assert.equal(savedFiles.length, 2);
});

test('Android SAF backup export treats picker cancellation separately from errors', async () => {
  const json = generateBackupJSON({ name: 'Export test', currency: 'INR' }, [], [], {});
  const loggerCalls = [];
  const logger = {
    info: (...args) => loggerCalls.push(['info', ...args]),
    error: (...args) => loggerCalls.push(['error', ...args]),
  };
  const inProgressRef = { current: false };
  let fileCreated = false;
  const result = await saveBackupWithDirectoryPicker(json, {
    pickDirectory: async () => {
      throw new Error('The file picker was cancelled by the user');
    },
    logger,
    inProgressRef,
  });
  assert.deepEqual(result, { status: 'cancelled' });
  assert.equal(fileCreated, false);
  assert.equal(inProgressRef.current, false);
  assert.equal(loggerCalls.some(([level]) => level === 'error'), false);

  await assert.rejects(
    saveBackupWithDirectoryPicker(json, {
      pickDirectory: async () => ({
        createFile() {
          fileCreated = true;
          return {
            async write() {
              throw new Error('Provider write failed');
            },
            async text() {
              return '';
            },
          };
        },
      }),
      logger,
      inProgressRef,
    }),
    /Provider write failed/
  );
  assert.equal(fileCreated, true);
  assert.equal(inProgressRef.current, false);
  const failureLog = loggerCalls.find(([level]) => level === 'error');
  assert.ok(failureLog);
  assert.match(failureLog[2].stack, /Provider write failed/);
});

test('Android SAF backup export rejects invalid JSON before opening the picker', async () => {
  let pickerOpened = false;
  await assert.rejects(
    saveBackupWithDirectoryPicker('{not json', {
      pickDirectory: async () => {
        pickerOpened = true;
        return null;
      },
      logger: { info() {}, error() {} },
    }),
    SyntaxError
  );
  assert.equal(pickerOpened, false);
});

test('progressively larger JSON backup files restore with exact counts and financial totals', () => {
  const payload = {
    app: 'PocketPal',
    version: 1,
    schemaVersion: 1,
    preferences: {
      name: 'Large Backup Test',
      currency: 'INR',
      allowanceMinor: 1200000,
      cycleStartDay: 1,
      budgetingMode: 'monthly_cycle',
      noCycleOpeningBalanceMinor: 0,
      noCycleExpensesThroughId: 0,
      noCycleIncomesThroughId: 0,
      noCycleGoalTransactionsThroughId: 0,
      monthlyEffectiveAt: null,
      monthlyRolloverMinor: 0,
      monthlyRolloverCycleStart: null,
      themeMode: 'system',
      pacingMode: 'adaptive',
      onboarded: true,
      budgetNotificationsEnabled: true,
      inAppBudgetAlertsEnabled: true,
      dailyCheckInEnabled: false,
      dailyCheckInHour: 20,
      dailyCheckInMinute: 0,
    },
    expenses: [{
      id: 1,
      amountMinor: 12500,
      title: 'Lunch',
      category: 'Food',
      occurredAt: '2026-12-05T10:00:00.000Z',
      note: '',
    }],
    incomes: [{
      id: 2,
      amountMinor: 500000,
      title: 'Allowance',
      source: 'Allowance',
      occurredAt: '2026-12-01T09:00:00.000Z',
      note: null,
    }],
    goals: [],
    budgets: { Food: 300000 },
    zeroSpendDays: [],
    goalTransactions: [],
  };
  const base = JSON.stringify(payload);
  const baseLength = base.length;
  const sizes = [Math.max(1024, baseLength), 1024 * 1024, 2 * 1024 * 1024, MAX_PASTED_BACKUP_CHARS];
  const tempDirectory = fs.mkdtempSync(path.join(process.cwd(), 'restore-backup-test-'));

  try {
    for (const [index, targetLength] of sizes.entries()) {
      payload.expenses[0].note = 'x'.repeat(targetLength - baseLength);
      const sourceJSON = JSON.stringify(payload);
      assert.equal(sourceJSON.length, targetLength);
      const sourcePath = path.join(tempDirectory, `backup-${index}.json`);
      fs.writeFileSync(sourcePath, sourceJSON, 'utf8');

      const contents = fs.readFileSync(sourcePath, 'utf8');
      const { data: parsed, info } = parseRestoreBackupJSON(contents);
      assert.equal(info.expenseCount, 1);
      assert.equal(info.incomeCount, 1);
      assert.equal(parsed.expenses[0].note, payload.expenses[0].note);

      const db = createIsolatedDatabase();
      try {
        restoreIntoIsolatedDatabase(db, parsed);
        const restored = exportIsolatedDatabase(db);
        assert.equal(restored.expenses.length, 1);
        assert.equal(restored.incomes.length, 1);
        assert.equal(financialSummary(restored).totals.expenseMinor, 12500);
        assert.equal(financialSummary(restored).totals.incomeMinor, 500000);
      } finally {
        db.close();
      }
    }

    const oversized = `${fs.readFileSync(path.join(tempDirectory, 'backup-3.json'), 'utf8')} `;
    assert.throws(
      () => parseRestoreBackupJSON(oversized),
      new RegExp(`${MAX_PASTED_BACKUP_CHARS.toLocaleString()} character limit`)
    );
    assert.throws(() => parseRestoreBackupJSON('{"app":"PocketPal",'), /Invalid PocketPal backup file/);
    const unsupported = JSON.parse(base);
    unsupported.version = 99;
    unsupported.schemaVersion = 99;
    assert.throws(() => parseRestoreBackupJSON(JSON.stringify(unsupported)), /Invalid PocketPal backup file/);
  } finally {
    fs.rmSync(tempDirectory, { recursive: true, force: true });
  }
});

test('restore screen retains controlled paste and forwards only validated data to import', () => {
  const restoreScreen = fs.readFileSync(path.join(process.cwd(), 'src', 'app', 'restore.tsx'), 'utf8');
  const restoreStore = fs.readFileSync(path.join(process.cwd(), 'src', 'store.tsx'), 'utf8');
  const input = restoreScreen.match(/<TextInput[\s\S]*?\/>/)?.[0] ?? '';

  assert.match(input, /value=\{jsonText\}/);
  assert.match(input, /setJsonText\(value\)/);
  assert.doesNotMatch(input, /maxLength=/);
  assert.match(restoreScreen, /await restoreBackup\(validatedBackup\)/);
  assert.match(restoreScreen, /File\.pickFileAsync\(\{ mimeTypes: \['application\/json', 'text\/json'\] \}\)/);
  assert.match(restoreScreen, /file\.json\(\)/);
  assert.match(restoreScreen, /file\.size > fileSizeLimitBytes/);
  assert.match(restoreScreen, /setProgress\('Validating backup data…'\)/);
  assert.match(restoreStore, /parseRestoreBackupJSON\(backup\)/);
  assert.match(restoreStore, /validateRestoreBackupData\(backup\)/);
  assert.doesNotMatch(restoreScreen, /setJsonText\(parsedFile/);
});

test('all bundled backups validate with their supported schema versions', () => {
  const backupDirectory = path.join(process.cwd(), 'demo-backups');
  const backupFiles = fs.readdirSync(backupDirectory).filter((file) => file.endsWith('.json'));
  assert.ok(backupFiles.length > 0);
  for (const file of backupFiles) {
    const backup = JSON.parse(fs.readFileSync(path.join(backupDirectory, file), 'utf8'));
    assert.ok([1, 2].includes(validateBackupPayload(backup).version), `${file} should remain supported`);
  }
  const presentationBackup = JSON.parse(fs.readFileSync(demoPath, 'utf8'));
  assert.equal(validateBackupPayload(presentationBackup).version, 2);
});

test('synthetic JSON backup restores in isolation with matching ledger totals and re-export state', () => {
  const preferences = {
    name: 'Integrity Test', currency: 'INR', allowanceMinor: 1200000, cycleStartDay: 1,
    budgetingMode: 'monthly_cycle', noCycleOpeningBalanceMinor: 0,
    noCycleExpensesThroughId: 0, noCycleIncomesThroughId: 0,
    noCycleGoalTransactionsThroughId: 0, monthlyEffectiveAt: null,
    monthlyRolloverMinor: 3779000, monthlyRolloverCycleStart: '2026-12-01',
    themeMode: 'dark', pacingMode: 'adaptive', onboarded: true,
    budgetNotificationsEnabled: true, inAppBudgetAlertsEnabled: false,
    dailyCheckInEnabled: true, dailyCheckInHour: 19, dailyCheckInMinute: 25,
  };
  const expenses = [
    { id: 101, amountMinor: 12550, title: 'Lunch, "special"', category: 'Food', occurredAt: '2026-12-05T12:30:00.000Z', reflection: 'Planned', note: 'With friends' },
    { id: 102, amountMinor: 7500, title: 'Café 🫖', category: 'Social', occurredAt: '2026-12-12T08:15:00.000Z', reflection: null, note: 'दोपहर' },
  ];
  const incomes = [
    { id: 201, amountMinor: 450000, title: 'Scholarship', source: 'Scholarship', occurredAt: '2026-12-03T09:00:00.000Z', note: null },
    { id: 202, amountMinor: 125000, title: 'Weekend work', source: 'Part-time work', occurredAt: '2026-12-14T10:00:00.000Z', note: 'December shift' },
  ];
  const goals = [
    { id: 301, name: 'Textbooks', targetMinor: 800000, savedMinor: 65000, createdAt: '2026-11-01T00:00:00.000Z', deletedAt: null },
    { id: 302, name: 'Closed goal', targetMinor: 90000, savedMinor: 0, createdAt: '2026-10-01T00:00:00.000Z', deletedAt: '2026-12-10T12:00:00.000Z' },
  ];
  const goalTransactions = [
    { id: 401, goalId: 301, kind: 'deposit', amountMinor: 80000, occurredAt: '2026-12-06T00:00:00.000Z', note: null, goalNameSnapshot: 'Textbooks', operationType: 'Added Savings' },
    { id: 402, goalId: 301, kind: 'withdrawal', amountMinor: 15000, occurredAt: '2026-12-09T00:00:00.000Z', note: 'Returned item', goalNameSnapshot: 'Textbooks', operationType: 'Withdrawal' },
    { id: 403, goalId: 302, kind: 'deposit', amountMinor: 90000, occurredAt: '2026-12-02T00:00:00.000Z', note: null, goalNameSnapshot: 'Closed goal', operationType: 'Added Savings' },
    { id: 404, goalId: 302, kind: 'withdrawal', amountMinor: 90000, occurredAt: '2026-12-10T12:00:00.000Z', note: 'Withdrawn from deleted Closed goal', goalNameSnapshot: 'Closed goal', operationType: 'Deleted Goal Withdrawal' },
  ];
  const zeroSpendDays = ['2026-12-07', '2026-12-15', '2026-12-17'];
  const budgets = { Food: 300000, Social: 100000 };
  const original = JSON.parse(generateBackupJSON(
    preferences, expenses, goals, budgets, zeroSpendDays, incomes, goalTransactions
  ));
  assert.equal(validateBackupPayload(original).expenseCount, 2);

  const csv = generateExpensesCSV(expenses, preferences.currency);
  assert.equal((csv.match(/(?:^|\r\n)\d+,/g) ?? []).length, expenses.length);
  assert.match(csv, /"Lunch, ""special"""/);
  assert.match(csv, /Café 🫖/);
  assert.ok(!csv.includes('Scholarship'));
  const csvRows = parseCsv(csv);
  assert.deepEqual(csvRows[0], ['ID', 'Date', 'Title', 'Category', 'Amount', 'Currency', 'Reflection', 'Note']);
  assert.deepEqual(
    csvRows.slice(1).map((row) => ({
      id: Number(row[0]),
      occurredAt: row[1],
      title: row[2],
      category: row[3],
      amountMinor: Math.round(Number(row[4]) * 100),
      currency: row[5],
      reflection: row[6] || null,
      note: row[7] || null,
    })),
    expenses.map((expense) => ({ ...expense, currency: 'INR' }))
  );

  const originalSummary = financialSummary(original);
  assert.equal(originalSummary.totals.incomeMinor, 575000);
  assert.equal(originalSummary.totals.expenseMinor, 20050);
  assert.equal(originalSummary.totals.savingsAllocatedMinor, 170000);
  assert.equal(originalSummary.totals.savingsWithdrawnMinor, 105000);
  assert.equal(originalSummary.totals.savingsActivityMinor, 65000);
  assert.equal(originalSummary.budget.adjustedCycleBudgetMinor, 5554000);
  assert.equal(originalSummary.budget.availableMinor, 5468950);
  assert.equal(originalSummary.noCycle.availableMinor, 489950);

  const db = createIsolatedDatabase();
  restoreIntoIsolatedDatabase(db, original);
  const restored = exportIsolatedDatabase(db);
  const restoredSummary = financialSummary(restored);
  for (const key of ['expenses', 'incomes', 'goals', 'goalTransactions', 'budgets', 'zeroSpendDays']) {
    assert.deepEqual(restored[key], original[key], `restored ${key} should match the exported value`);
  }
  for (const [key, value] of Object.entries(original.preferences)) {
    assert.equal(restored.preferences[key], value, `restored preference ${key} should match the exported value`);
  }
  assert.deepEqual(restoredSummary, originalSummary);
  const reexported = exportIsolatedDatabase(db);
  for (const key of ['expenses', 'incomes', 'goals', 'goalTransactions', 'budgets', 'zeroSpendDays']) {
    assert.deepEqual(reexported[key], original[key], `re-exported ${key} should preserve the financial state`);
  }
  for (const [key, value] of Object.entries(original.preferences)) {
    assert.equal(reexported.preferences[key], value, `re-exported preference ${key} should be preserved`);
  }
  assert.equal(getBudgetModeState(restored.preferences, new Date('2026-12-20')).activeMode, 'monthly_cycle');
  assert.equal(sumReservedSavingsMinor(reconcileGoalBalances(restored.goals, restored.goalTransactions)), 65000);
  db.close();
});

test('failed isolated restore rolls back prior records instead of leaving a partial import', () => {
  const db = createIsolatedDatabase();
  const preferences = {
    name: 'Atomicity', currency: 'INR', allowanceMinor: 100000, cycleStartDay: 1,
    budgetingMode: 'monthly_cycle', noCycleOpeningBalanceMinor: 0,
    noCycleExpensesThroughId: 0, noCycleIncomesThroughId: 0,
    noCycleGoalTransactionsThroughId: 0, monthlyEffectiveAt: null,
    monthlyRolloverMinor: 0, monthlyRolloverCycleStart: null,
    themeMode: 'system', pacingMode: 'adaptive', onboarded: true,
  };
  const initial = JSON.parse(generateBackupJSON(preferences, [
    { id: 1, amountMinor: 100, title: 'Keep', category: 'Food', occurredAt: '2026-12-01T00:00:00.000Z', reflection: null, note: null },
  ], [], {}, [], [], []));
  restoreIntoIsolatedDatabase(db, initial);
  const before = exportIsolatedDatabase(db);
  const failedImport = JSON.parse(generateBackupJSON(preferences, [
    { id: 2, amountMinor: 200, title: 'Partial', category: 'Food', occurredAt: '2026-12-02T00:00:00.000Z', reflection: null, note: null },
    { id: 3, amountMinor: 300, title: 'Abort', category: 'Food', occurredAt: '2026-12-03T00:00:00.000Z', reflection: null, note: null },
  ], [], {}, [], [], []));
  db.exec(`CREATE TRIGGER fail_restore_insert BEFORE INSERT ON expenses
    WHEN NEW.id=3 BEGIN SELECT RAISE(ABORT, 'intentional restore interruption'); END;`);
  assert.throws(() => restoreIntoIsolatedDatabase(db, failedImport), /intentional restore interruption/);
  db.exec('DROP TRIGGER fail_restore_insert');
  assert.deepEqual(exportIsolatedDatabase(db).expenses, before.expenses);
  assert.deepEqual(exportIsolatedDatabase(db).preferences, before.preferences);
  db.close();
});

test('production restore validates before enabling its bypass and applies data transactionally', () => {
  const storeSource = fs.readFileSync(path.join(process.cwd(), 'src', 'store.tsx'), 'utf8');
  const restoreStart = storeSource.indexOf('const restoreBackup = useCallback');
  const validationIndex = storeSource.indexOf('parseRestoreBackupJSON(backup)', restoreStart);
  const parsedObjectValidationIndex = storeSource.indexOf('validateRestoreBackupData(backup)', restoreStart);
  const bypassIndex = storeSource.indexOf('restoreInProgressRef.current = true;', restoreStart);
  const applyStart = storeSource.indexOf('const applyPayload = async', restoreStart);
  const transactionIndex = storeSource.indexOf('await db.withTransactionAsync(async () => {', applyStart);
  const importIndex = storeSource.indexOf('await applyPayload(payload)', applyStart);

  assert.ok(restoreStart >= 0);
  assert.ok(validationIndex > restoreStart);
  assert.ok(parsedObjectValidationIndex > restoreStart);
  assert.ok(bypassIndex > validationIndex);
  assert.ok(bypassIndex > parsedObjectValidationIndex);
  assert.ok(transactionIndex > applyStart && transactionIndex < importIndex);
});

test('presentation backup covers the requested dates and round-trips through isolated SQLite', () => {
  assert.ok(fs.existsSync(demoPath), 'presentation backup must exist');
  const backupText = fs.readFileSync(demoPath, 'utf8');
  const backup = JSON.parse(backupText);
  assert.equal(
    fs.readFileSync(path.join(process.cwd(), 'demo-backups', 'DEMO.json'), 'utf8'),
    backupText,
    'DEMO.json should not lag behind the presentation fixture'
  );
  assert.doesNotThrow(() => validateBackupPayload(backup));
  const parsedBackup = parseRestoreBackupJSON(backupText);
  assert.equal(parsedBackup.info.version, 2);
  assert.equal(parsedBackup.info.zeroSpendCount, 4);

  const financialTransactions = [...backup.expenses, ...backup.incomes];
  const dateKeys = financialTransactions
    .map(({ occurredAt }) => {
      const timestamp = Date.parse(occurredAt);
      assert.ok(Number.isFinite(timestamp), `${occurredAt} must be a valid transaction date`);
      assert.equal(new Date(timestamp).toISOString(), occurredAt, `${occurredAt} must use a valid canonical timestamp`);
      return occurredAt.slice(0, 10);
    })
    .sort();
  for (const records of [backup.expenses, backup.incomes, backup.goalTransactions]) {
    const timestamps = records.map(({ occurredAt }) => Date.parse(occurredAt));
    assert.deepEqual(timestamps, [...timestamps].sort((a, b) => a - b), 'each transaction ledger must be chronologically ordered');
    assert.ok(records.every(({ occurredAt }) => occurredAt >= '2026-11-12T00:00:00.000Z' && occurredAt < '2027-01-03T00:00:00.000Z'));
  }
  assert.ok(backup.goals.every(({ createdAt }) => createdAt >= '2026-11-12T00:00:00.000Z' && createdAt < '2027-01-03T00:00:00.000Z'));
  const start = new Date('2026-11-12T00:00:00.000Z');
  const end = new Date('2027-01-02T00:00:00.000Z');
  const calendarDays = Math.round((end - start) / 86400000) + 1;
  assert.equal(calendarDays, 52, 'coverage must run from November 12 through January 2, 2027');
  assert.equal(new Set(dateKeys).size, calendarDays - backup.zeroSpendDays.length);
  assert.equal(dateKeys[0], '2026-11-12');
  assert.equal(dateKeys.at(-1), '2027-01-02');

  const countByDate = new Map();
  for (const dateKey of dateKeys) countByDate.set(dateKey, (countByDate.get(dateKey) ?? 0) + 1);
  const zeroSpendSet = new Set(backup.zeroSpendDays);
  assert.equal(zeroSpendSet.size, 4, 'include 3–5 zero-spend days');
  for (const dateKey of zeroSpendSet) {
    const weekday = new Date(`${dateKey}T00:00:00.000Z`).getUTCDay();
    assert.ok(weekday !== 0 && weekday !== 6, `${dateKey} must be a weekday zero-spend day`);
    assert.ok(!backup.expenses.some((expense) => expense.occurredAt.slice(0, 10) === dateKey), `${dateKey} must have no expenses`);
    assert.ok(dateKey >= '2026-11-12' && dateKey <= '2027-01-02');
  }
  for (let day = 0; day < calendarDays; day += 1) {
    const date = new Date(start);
    date.setUTCDate(date.getUTCDate() + day);
    const dateKey = date.toISOString().slice(0, 10);
    if (zeroSpendSet.has(dateKey)) {
      assert.equal(countByDate.get(dateKey) ?? 0, 0, `${dateKey} must have no transactions`);
    } else {
      assert.ok(countByDate.has(dateKey), `${dateKey} must be represented`);
      assert.ok(countByDate.get(dateKey) >= 2, `${dateKey} must have at least two income/expense transactions`);
    }
  }
  assert.ok(financialTransactions.length >= (calendarDays - zeroSpendSet.size) * 2);

  const allIds = [...financialTransactions, ...backup.goalTransactions].map(({ id }) => id);
  assert.equal(new Set(allIds).size, allIds.length, 'all income, expense, and savings transaction IDs must be unique');
  const distinctRecords = financialTransactions.map((transaction) => [
    backup.expenses.includes(transaction) ? 'expense' : 'income',
    transaction.occurredAt,
    transaction.amountMinor,
    transaction.title,
    transaction.category ?? transaction.source,
  ].join('|'));
  assert.equal(new Set(distinctRecords).size, distinctRecords.length, 'financial activity must not contain duplicate transactions');
  for (const source of ['Allowance', 'Scholarship', 'Part-time work', 'Freelance', 'Other']) {
    assert.ok(backup.incomes.some((income) => income.source === source), `dataset must include ${source} income`);
  }
  for (const category of ['Food', 'Transport', 'Study', 'Social', 'Shopping', 'Other']) {
    assert.ok(backup.expenses.some((expense) => expense.category === category), `dataset must include ${category} expenses`);
  }
  const spendByDayType = {
    weekday: { amountMinor: 0, days: 0 },
    weekend: { amountMinor: 0, days: 0 },
  };
  for (let day = 0; day < calendarDays; day += 1) {
    const date = new Date(start);
    date.setUTCDate(date.getUTCDate() + day);
    const dateKey = date.toISOString().slice(0, 10);
    const weekday = new Date(`${dateKey}T00:00:00.000Z`).getUTCDay();
    const totals = spendByDayType[weekday === 0 || weekday === 6 ? 'weekend' : 'weekday'];
    totals.days += 1;
    totals.amountMinor += backup.expenses
      .filter((expense) => expense.occurredAt.slice(0, 10) === dateKey)
      .reduce((sum, expense) => sum + expense.amountMinor, 0);
  }
  assert.ok(
    spendByDayType.weekend.amountMinor / spendByDayType.weekend.days >
      spendByDayType.weekday.amountMinor / spendByDayType.weekday.days,
    'average weekend spending should be higher than weekday spending in this demo'
  );

  const originalSummary = financialSummary(backup);
  assert.equal(backup.preferences.monthlyRolloverCycleStart, '2027-01-01');
  assert.deepEqual(backup.preferences.profilePicture, { mode: 'builtin', avatarId: 'fern' });
  assert.equal(backup.expenses.length, 112);
  assert.equal(backup.incomes.length, 12);
  assert.equal(backup.goalTransactions.length, 12);
  assert.ok(!JSON.stringify(backup).includes('file:///'), 'portable presentation backup must not contain a device-local photo URI');
  assert.equal(
    originalSummary.budget.availableMinor,
    backup.preferences.allowanceMinor + backup.preferences.monthlyRolloverMinor + originalSummary.totals.incomeMinor -
      originalSummary.totals.expenseMinor - originalSummary.totals.savingsActivityMinor
  );
  assert.ok(originalSummary.budget.availableMinor > 0);
  assert.ok(originalSummary.savings.depositsMinor > originalSummary.savings.withdrawalsMinor);
  const spendingProfile = calculateSpendingProfile({
    expenses: backup.expenses,
    from: start,
    to: new Date('2027-01-02T23:59:59.999Z'),
    allowanceMinor: backup.preferences.allowanceMinor,
    savingsTransactions: backup.goalTransactions,
    trend: weeklySpendTrend(backup.expenses, start, new Date('2027-01-02T23:59:59.999Z')),
    currency: backup.preferences.currency,
  });
  assert.equal(spendingProfile.status, 'ready');
  assert.notEqual(spendingProfile.persona.id, 'inconsistent');
  const wholeDatasetTotals = calculateCycleLedgerTotals({
    cycleStartDate: start,
    cycleEndDate: new Date(end.getTime() + 86400000),
    expenses: backup.expenses,
    incomes: backup.incomes,
    goalTransactions: backup.goalTransactions,
  });
  const cycleOpeningFunds = backup.preferences.allowanceMinor +
    backup.preferences.monthlyRolloverMinor +
    originalSummary.budget.incomeTopUpMinor;
  assert.equal(originalSummary.budget.adjustedCycleBudgetMinor, cycleOpeningFunds);
  const novemberRollover = advanceMonthlyRollover({
    rolloverMinor: 0,
    cycleStartDate: '2026-11-01',
    targetCycleStartDate: '2026-12-01',
    cycleStartDay: backup.preferences.cycleStartDay,
    allowanceMinor: backup.preferences.allowanceMinor,
    expenses: backup.expenses,
    incomes: backup.incomes,
    goalTransactions: backup.goalTransactions,
  });
  const expectedRollover = advanceMonthlyRollover({
    rolloverMinor: novemberRollover.rolloverMinor,
    cycleStartDate: novemberRollover.cycleStartDate,
    targetCycleStartDate: '2027-01-01',
    cycleStartDay: backup.preferences.cycleStartDay,
    allowanceMinor: backup.preferences.allowanceMinor,
    expenses: backup.expenses,
    incomes: backup.incomes,
    goalTransactions: backup.goalTransactions,
  });
  assert.equal(novemberRollover.cycleStartDate, '2026-12-01');
  assert.equal(backup.preferences.monthlyRolloverMinor, expectedRollover.rolloverMinor);
  assert.equal(backup.preferences.monthlyRolloverCycleStart, expectedRollover.cycleStartDate);

  const db = createIsolatedDatabase();
  try {
    restoreIntoIsolatedDatabase(db, backup);
    const restored = exportIsolatedDatabase(db);
    assert.deepEqual(restored.preferences, backup.preferences);
    assert.deepEqual(restored.expenses, backup.expenses);
    assert.deepEqual(restored.incomes, backup.incomes);
    assert.deepEqual(restored.goals, backup.goals);
    assert.deepEqual(restored.goalTransactions, [...backup.goalTransactions].sort((a, b) => a.id - b.id));
    assert.deepEqual(restored.budgets, backup.budgets);
    assert.deepEqual(restored.zeroSpendDays, backup.zeroSpendDays);
    assert.deepEqual(financialSummary(restored), originalSummary);
    const originalStreak = calculateLoggingStreak(backup.expenses, new Date(2027, 0, 2, 12), backup.zeroSpendDays);
    const restoredStreak = calculateLoggingStreak(restored.expenses, new Date(2027, 0, 2, 12), restored.zeroSpendDays);
    assert.deepEqual(originalStreak, { currentStreak: 52, longestStreak: 52, loggedToday: true });
    assert.deepEqual(restoredStreak, originalStreak, 'restoring source records must preserve current and historical streaks');
    assert.deepEqual(reconcileGoalBalances(restored.goals, restored.goalTransactions),
      Object.fromEntries(restored.goals.map(({ id, savedMinor }) => [id, savedMinor])),
      'restored goal balances must match the complete savings ledger');

    const dbExpenseMinor = db.prepare('SELECT COALESCE(SUM(amount_minor), 0) AS n FROM expenses').get().n;
    const dbIncomeMinor = db.prepare('SELECT COALESCE(SUM(amount_minor), 0) AS n FROM incomes').get().n;
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM expenses').get().n, backup.expenses.length);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM incomes').get().n, backup.incomes.length);
    assert.equal(dbExpenseMinor, wholeDatasetTotals.expenseMinor);
    assert.equal(dbIncomeMinor, wholeDatasetTotals.incomeMinor);
    assert.equal(wholeDatasetTotals.savingsAllocatedMinor, originalSummary.savings.depositsMinor);
    assert.equal(wholeDatasetTotals.savingsWithdrawnMinor, originalSummary.savings.withdrawalsMinor);

    const reexported = exportIsolatedDatabase(db);
    assert.deepEqual(reexported.expenses, backup.expenses);
    assert.deepEqual(reexported.incomes, backup.incomes);
    assert.deepEqual(reexported.goalTransactions, [...backup.goalTransactions].sort((a, b) => a.id - b.id));
    assert.deepEqual(financialSummary(reexported), originalSummary);
  } finally {
    db.close();
  }
});
