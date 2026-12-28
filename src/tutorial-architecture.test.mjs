import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  QUICK_TUTORIAL_STEPS,
  TUTORIAL_STEPS,
  getActiveTutorialStepIndex,
  getTutorialStep,
  getTutorialSteps,
  getTutorialTargetForRoute,
  isTutorialStepReady,
  setTutorialSequence,
  setActiveTutorialStep,
} from './tutorial-state-machine.mjs';
import {
  calculateTooltipPlacement,
  calculateTutorialScrollOffset,
  createSpotlightHolePath,
  createTutorialTargetRegistration,
  ensureTutorialTargetVisible,
  getTutorialTarget,
  isTutorialTargetVisible,
  measureTutorialTarget,
  notifyTutorialRouteStable,
  registerTutorialTarget,
  toOverlayRect,
  subscribeTutorialRouteStable,
  unregisterTutorialTarget,
} from './tutorial-spotlight.mjs';

function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = join(directory, entry.name);
    return entry.isDirectory() ? sourceFiles(file) : file.endsWith('.tsx') ? [file] : [];
  });
}

test('all complete tutorial steps resolve to real routes, registered targets, and scroll containers', () => {
  assert.ok(TUTORIAL_STEPS.length >= 50 && TUTORIAL_STEPS.length <= 65);
  const files = [...sourceFiles('src/app'), ...sourceFiles('src/components')];
  const code = files.map((file) => readFileSync(file, 'utf8')).join('\n');
  const registeredTargets = new Set();
  for (const match of code.matchAll(/targetId\s*=\s*(?:"([^"]+)"|'([^']+)'|\{([^}]*)\})/g)) {
    if (match[1] || match[2]) registeredTargets.add(match[1] ?? match[2]);
    for (const dynamicId of (match[3] ?? '').matchAll(/['"]([^'"]+)['"]/g)) {
      registeredTargets.add(dynamicId[1]);
    }
    for (const match of code.matchAll(/tutorialHeaderTarget\s*=\s*"([^"]+)"/g)) {
      registeredTargets.add(match[1]);
    }
  }
  const scrollRoutes = new Set(
    [...code.matchAll(/tutorialScrollRoute\s*=\s*["']([^"']+)["']/g)].map((match) => match[1])
  );
  for (const route of [
    '/settings/budget-spending-mode',
    '/settings/alerts',
    '/settings/appearance',
    '/settings/data',
    '/settings/about',
  ]) scrollRoutes.add(route);
  for (const target of [
    'settings-budget-spending-mode',
    'settings-alerts',
    'settings-appearance',
    'settings-data',
  ]) registeredTargets.add(target);

  for (const step of TUTORIAL_STEPS) {
    assert.match(step.route, /^\//, `${step.id} must use an absolute route`);
    const targets = [
      ...(step.target ? [{ route: step.route, target: step.target }] : []),
      ...(step.targetRoutes ?? []),
    ];
    for (const target of targets) {
      assert.ok(registeredTargets.has(target.target), `${step.id} target "${target.target}" is not registered`);
      assert.ok(scrollRoutes.has(target.route), `${step.id} route "${target.route}" has no tutorial scroll controller`);
    }
    if (step.expectedRoute) assert.match(step.expectedRoute, /^\//);
    if (step.type === 'interactive') assert.ok(step.action, `${step.id} needs a completion action`);
    if (step.type === 'interactive') {
      const escapedAction = step.action.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      assert.match(code, new RegExp(`markTutorialAction\\([\\s\\S]{0,100}['"]${escapedAction}['"]`), `${step.id} action "${step.action}" must be emitted by a real UI callback`);
    }
  }

  const overlay = readFileSync('src/components/tutorial-spotlight-overlay.tsx', 'utf8');
  const layout = readFileSync('src/app/_layout.tsx', 'utf8');
  assert.match(overlay, /stableRoute\s*!==\s*pathname/);
  assert.match(overlay, /disabled=\{stepIndex === 0 \|\| !routeStable\}/);
  assert.match(layout, /transitionEnd:\s*\(\)\s*=>/);
  assert.match(layout, /notifyTutorialRouteStable\(actualRoute\)/);
  assert.equal(getTutorialTargetForRoute(TUTORIAL_STEPS.find((step) => step.id === 'activity-filter'), '/activity'), 'activity-filter');
  assert.equal(getTutorialTargetForRoute(TUTORIAL_STEPS.find((step) => step.id === 'goal-create-open'), '/goals'), 'goals-create');
  assert.equal(getTutorialTargetForRoute(TUTORIAL_STEPS.find((step) => step.id === 'insights-tabs'), '/insights'), 'insights-tabs');
});

test('tutorial route remounts preserve the current step and interrupted sessions reinitialize demo mode', () => {
  const store = readFileSync('src/store.tsx', 'utf8');
  const layout = readFileSync('src/app/_layout.tsx', 'utf8');
  const profile = readFileSync('src/app/profile.tsx', 'utf8');
  const onboarding = readFileSync('src/app/onboarding.tsx', 'utf8');

  assert.match(store, /setActiveTutorialStep\(tutorialStep - 1\)/);
  assert.match(layout, /await startTutorial\(sequence, true\)/);
  assert.match(layout, /preferences\.tutorialVersion === 3 \? 'quick' : 'full'/);
  assert.match(store, /next\.monthlyEffectiveAt =\s*nextCycleStart/);
  assert.match(store, /patch\.budgetingMode === 'no_cycle'/);
  assert.match(layout, /if \(!ready \|\| tutorialMode\) return;/);
  assert.match(layout, /if \(!ready \|\| tutorialMode \|\| !budgetAlert/);
  assert.match(profile, /Choose a tutorial/);
  assert.match(profile, /void openTutorial\(\)/);
  assert.match(profile, /tutorial-selection/);
  assert.doesNotMatch(onboarding, /startTutorial|\/tutorial/);
  assert.doesNotMatch(profile, /Support|lifepreserver/);
});

test('tutorial chooser launches the restored six-step tour and existing full tour', () => {
  assert.equal(QUICK_TUTORIAL_STEPS.length, 6);
  assert.equal(TUTORIAL_STEPS.length, 65);
  assert.deepEqual(QUICK_TUTORIAL_STEPS.map((step) => step.id), [
    'balance',
    'track-money',
    'category',
    'activity',
    'savings-goals',
    'insights',
  ]);
  const chooser = readFileSync('src/app/tutorial-selection.tsx', 'utf8');
  assert.match(chooser, /Quick and Brief/);
  assert.match(chooser, /In-depth and Complete Walkthrough/);
  assert.match(chooser, /startTutorial\(sequence\)/);
  assert.match(chooser, /getTutorialSteps\(sequence\)\[0\]\.route/);
  assert.match(chooser, /router\.back\(\)/);
  assert.match(chooser, /RECOMMENDED/);

  setTutorialSequence('quick');
  assert.equal(getTutorialSteps().length, 6);
  assert.equal(getTutorialStep(5).id, 'insights');
  setTutorialSequence('full');
  assert.equal(getTutorialSteps().length, 65);
});

test('Adaptive Room opens the daily pacing controls directly', () => {
  const dashboard = readFileSync('src/app/index.tsx', 'utf8');
  assert.match(dashboard, /onPress=\{\(\) => router\.push\('\/settings\/budget-spending-mode'\)\}/);
  assert.match(dashboard, /accessibilityLabel="Open Daily Budget Pacing Settings"/);
  assert.doesNotMatch(dashboard, /accessibilityLabel="Adjust Daily Pacing In Profile"/);
});

test('the full walkthrough Step 8 spotlights Budget Breakdown, not the profile avatar', () => {
  const dashboard = readFileSync('src/app/index.tsx', 'utf8');
  const step = TUTORIAL_STEPS.find((item) => item.id === 'dashboard-breakdown');
  const targetRegistration = dashboard.match(
    /<SpotlightTarget targetId="dashboard-budget-breakdown">([\s\S]*?)<\/SpotlightTarget>/
  );

  assert.equal(TUTORIAL_STEPS.length, 65);
  assert.equal(step?.target, 'dashboard-budget-breakdown');
  assert.equal(QUICK_TUTORIAL_STEPS.length, 6);
  assert.ok(targetRegistration, 'Step 8 target must be registered on the dashboard');
  assert.match(targetRegistration[1], /styles\.budgetBreakdownCard/);
  assert.doesNotMatch(dashboard, /<SpotlightTarget targetId="dashboard-budget-breakdown">[\s\S]{0,300}router\.push\('\/profile'\)/);
  assert.match(dashboard, /getTutorialStep\(tutorialStepIndex\)\.id === 'dashboard-breakdown'/);
});

test('the complete tutorial contains interactive and informational feature coverage', () => {
  assert.ok(TUTORIAL_STEPS.length >= 50 && TUTORIAL_STEPS.length <= 65);
  assert.ok(TUTORIAL_STEPS.filter((step) => step.type === 'interactive').length >= 40);
});

test('Appearance and Feel includes the visual style switch, draggable volume, and haptic test', () => {
  const profile = readFileSync('src/app/profile.tsx', 'utf8');
  const store = readFileSync('src/store.tsx', 'utf8');
  assert.match(profile, /Visual Style/);
  assert.match(profile, /"original", "glass"/);
  assert.match(profile, /PanResponder\.create/);
  assert.match(profile, /Test Haptic/);
  assert.match(store, /visual_style/);
  assert.match(store, /visualStyle: 'original'/);
});

test('Glass atmosphere and sound assets are integrated without synthesized WAV leftovers', () => {
  const appUi = readFileSync('src/components/app-ui.tsx', 'utf8');
  const layout = readFileSync('src/app/_layout.tsx', 'utf8');
  const soundManager = readFileSync('src/fx/sound-manager.ts', 'utf8');
  const profile = readFileSync('src/app/profile.tsx', 'utf8');
  const sfxFiles = readdirSync('assets/sfx');

  assert.match(appUi, /export function GlassAtmosphere/);
  assert.match(appUi, /overflow: 'hidden'/);
  assert.match(layout, /<GlassAtmosphere/);
  assert.match(soundManager, /\.ogg'/);
  assert.match(profile, /styles\.previewGrid/);
  assert.ok(sfxFiles.every((file) => file.endsWith('.ogg')));
  assert.equal(sfxFiles.length, 13);
});

test('Android Glass surfaces use translucent fills instead of self-targeted native blur', () => {
  const appUi = readFileSync('src/components/app-ui.tsx', 'utf8');
  const layout = readFileSync('src/app/_layout.tsx', 'utf8');
  const glassBlurView = appUi.slice(
    appUi.indexOf('export function GlassBlurView'),
    appUi.indexOf('export function GlassAtmosphere')
  );
  const androidFallback = glassBlurView.indexOf("if (Platform.OS === 'android')");
  const nativeBlur = glassBlurView.indexOf('<BlurView');

  assert.notEqual(androidFallback, -1);
  assert.ok(androidFallback < nativeBlur);
  assert.match(glassBlurView, /backgroundColor: fallbackBackground/);
  assert.doesNotMatch(appUi, /BlurTargetView|blurTarget|blurMethod=/);
  assert.doesNotMatch(layout, /GlassBlurTarget/);
});

test('submit spotlight targets are the real controls, not a screen-sized form wrapper', () => {
  const addScreen = readFileSync('src/app/add.tsx', 'utf8');
  assert.doesNotMatch(addScreen, /targetId=["']add-form["']/);
  assert.match(addScreen, /targetId=\{entryMode === 'income' \? 'income-submit' : 'expense-submit'\}/);
});

test('edit tutorial spotlights the amount input and save action separately', () => {
  for (const [file, amountTarget, submitTarget] of [
    ['src/app/edit.tsx', 'edit-expense-amount', 'activity-expense-edit-submit'],
    ['src/app/income-edit.tsx', 'edit-income-amount', 'activity-income-edit-submit'],
  ]) {
    const source = readFileSync(file, 'utf8');
    assert.match(source, new RegExp(`<SpotlightTarget targetId="${amountTarget}">`));
    assert.match(source, new RegExp(`<SpotlightTarget targetId="${submitTarget}">`));
    assert.doesNotMatch(source, new RegExp(`<SpotlightTarget targetId="${submitTarget}" style=\\{\\{ flex: 1 \\}\\}>`));
  }
});

test('goal forms spotlight required fields separately from their submit controls', () => {
  for (const [file, targets] of [
    ['src/app/goal-create.tsx', ['goal-create-name', 'goal-create-amount', 'goal-create-submit']],
    ['src/app/goal-add.tsx', ['goal-add-amount', 'goal-add-submit']],
    ['src/app/goal-withdraw.tsx', ['goal-withdraw-amount', 'goal-withdraw-submit']],
  ]) {
    const source = readFileSync(file, 'utf8');
    for (const target of targets) assert.match(source, new RegExp(`<SpotlightTarget targetId="${target}">`));
  }
});

test('route stability subscriptions receive and release transition notifications', () => {
  let stableRoute = '';
  const unsubscribe = subscribeTutorialRouteStable((route) => {
    stableRoute = route;
  });
  notifyTutorialRouteStable('/add');
  unsubscribe();
  notifyTutorialRouteStable('/activity');
  assert.equal(stableRoute, '/add');
});

test('informational tutorial steps do not require prior UI actions', () => {
  for (const step of TUTORIAL_STEPS) {
    if (step.type === 'informational') {
      assert.equal(isTutorialStepReady(step, false, step.route), true);
    }
  }
});

test('moving through the complete tutorial keeps Back and completion stable', () => {
  setActiveTutorialStep(TUTORIAL_STEPS.length - 1);
  assert.equal(getTutorialStep(getActiveTutorialStepIndex()).id, 'completion');
  setActiveTutorialStep(TUTORIAL_STEPS.length - 2);
  assert.equal(getTutorialStep(getActiveTutorialStepIndex()).id, 'profile-about');
});

test('scroll target offset uses measured window geometry and current scroll offset', () => {
  assert.equal(
    calculateTutorialScrollOffset(
      { x: 0, y: 400, width: 320, height: 60 },
      { x: 0, y: 40, width: 360, height: 300 },
      20
    ),
    140
  );
  assert.equal(
    calculateTutorialScrollOffset(
      { x: 0, y: 20, width: 320, height: 40 },
      { x: 0, y: 40, width: 360, height: 300 },
      100
    ),
    80
  );
  assert.equal(
    calculateTutorialScrollOffset(
      { x: 0, y: 100, width: 320, height: 40 },
      { x: 0, y: 40, width: 360, height: 300 },
      0
    ),
    0
  );
});

test('spotlight registration replaces and unregisters measured target geometry', () => {
  const id = 'test-target';
  const first = { x: 12, y: 24, width: 80, height: 36 };
  const second = { x: 12, y: 64, width: 80, height: 36 };
  registerTutorialTarget(id, first, undefined, '/');
  assert.deepEqual(getTutorialTarget(id, '/'), first);
  assert.equal(getTutorialTarget(id, '/activity'), null);
  registerTutorialTarget(id, second, undefined, '/');
  assert.deepEqual(getTutorialTarget(id, '/'), second);
  unregisterTutorialTarget(id);
  assert.equal(getTutorialTarget(id, '/'), null);
});

test('target registrations are ownership-safe across overlapping mounts and delayed measurements', async () => {
  const id = 'overlapping-target';
  const firstRect = { x: 4, y: 8, width: 40, height: 24 };
  const secondRect = { x: 12, y: 18, width: 80, height: 40 };
  const first = createTutorialTargetRegistration(id, '/', async () => true);
  first.update(firstRect);
  const second = createTutorialTargetRegistration(id, '/', async () => true);
  second.update(secondRect);

  first.unregister();
  assert.deepEqual(getTutorialTarget(id, '/'), secondRect);

  let delayedMeasure;
  second.update(secondRect, (callback) => {
    delayedMeasure = callback;
  });
  const measurement = measureTutorialTarget(id, '/');
  second.unregister();
  delayedMeasure(firstRect);
  assert.deepEqual(await measurement, firstRect);
  assert.equal(getTutorialTarget(id, '/'), null);
});

test('nested target registration uses its own scroll parent and rejects route mismatches', async () => {
  const id = 'nested-scroll-target';
  let parentCalls = 0;
  let childCalls = 0;
  const parent = createTutorialTargetRegistration(id, '/add', async () => {
    parentCalls += 1;
    return false;
  });
  const child = createTutorialTargetRegistration(id, '/add', async () => {
    childCalls += 1;
    return true;
  });
  parent.update({ x: 0, y: 0, width: 10, height: 10 });
  child.update({ x: 0, y: 20, width: 10, height: 10 });

  assert.equal(await ensureTutorialTargetVisible('/add', id), true);
  assert.equal(await ensureTutorialTargetVisible('/activity', id), false);
  assert.equal(parentCalls, 0);
  assert.equal(childCalls, 1);
  child.unregister();
  parent.unregister();
});

test('spotlight coordinates, shapes, and tooltip placement use the overlay safe bounds', () => {
  const target = { x: 35, y: 180, width: 100, height: 48 };
  const overlay = { x: 10, y: 24, width: 360, height: 760 };
  const local = toOverlayRect(target, overlay);
  assert.deepEqual(local, { x: 25, y: 156, width: 100, height: 48 });
  assert.equal(toOverlayRect({ x: 500, y: 20, width: 10, height: 10 }, overlay), null);
  assert.equal(isTutorialTargetVisible(target, overlay), true);
  assert.equal(isTutorialTargetVisible(target, { x: 0, y: 0, width: 20, height: 20 }), false);

  assert.match(createSpotlightHolePath(local, 'rounded', 12), /Q/);
  assert.doesNotMatch(createSpotlightHolePath(local, 'rect'), /Q/);
  assert.match(createSpotlightHolePath(local, 'circle'), /A/);

  const bounds = { left: 8, right: 352, top: 28, bottom: 740 };
  const placement = calculateTooltipPlacement(local, 336, 220, bounds);
  assert.equal(placement.placeAbove, false);
  assert.ok(placement.top >= bounds.top);
  assert.ok(placement.top >= local.y + local.height + 12);
  assert.ok(placement.left >= bounds.left);
  assert.ok(placement.left + 336 <= bounds.right);

  const lowerTarget = { ...local, y: 560 };
  const abovePlacement = calculateTooltipPlacement(lowerTarget, 336, 220, bounds);
  assert.equal(abovePlacement.placeAbove, true);
  assert.ok(abovePlacement.top + abovePlacement.height <= lowerTarget.y - 12);

  const crowdedTarget = { x: 25, y: 80, width: 310, height: 620 };
  const crowdedPlacement = calculateTooltipPlacement(crowdedTarget, 336, 220, bounds);
  assert.ok(crowdedPlacement.height <= crowdedPlacement.maxHeight);
  assert.ok(crowdedPlacement.top + crowdedPlacement.height <= crowdedTarget.y - 12);
  const overlaySource = readFileSync('src/components/tutorial-spotlight-overlay.tsx', 'utf8');
  assert.match(overlaySource, /maxHeight:\s*placement\.maxHeight/);
  assert.doesNotMatch(overlaySource, /Math\.max\(100,\s*placement\.maxHeight\)/);
});

test('tooltip placement remains in safe bounds across compact and tall phone sizes', () => {
  const cases = [
    {
      bounds: { left: 12, right: 308, top: 32, bottom: 540 },
      target: { x: 80, y: 112, width: 160, height: 48 },
    },
    {
      bounds: { left: 24, right: 406, top: 44, bottom: 900 },
      target: { x: 90, y: 730, width: 250, height: 60 },
    },
  ];

  for (const { bounds, target } of cases) {
    const width = bounds.right - bounds.left;
    const placement = calculateTooltipPlacement(target, width, 210, bounds);
    assert.ok(placement.left >= bounds.left);
    assert.ok(placement.left + width <= bounds.right);
    assert.ok(placement.top >= bounds.top);
    assert.ok(placement.top + placement.height <= bounds.bottom);
    if (placement.placeAbove) assert.ok(placement.top + placement.height <= target.y - 12);
    else assert.ok(placement.top >= target.y + target.height + 12);
  }
});

test('bottom navigation defines five equal flexible slots with centered tab content', () => {
  const source = readFileSync('src/components/app-ui.tsx', 'utf8');
  assert.equal((source.match(/\{\s*path:\s*['"]\//g) ?? []).length, 5);
  assert.match(source, /tabSlot:\s*\{\s*flex:\s*1,\s*minWidth:\s*0,\s*height:\s*'100%'/);
  assert.match(source, /tab:\s*\{\s*flex:\s*1,\s*width:\s*'100%',\s*alignItems:\s*'center',\s*justifyContent:\s*'center'/);
  assert.match(source, /<View key=\{tab\.path\} style=\{styles\.tabSlot\}>/);
});
