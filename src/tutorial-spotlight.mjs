const targets = new Map();
const targetListeners = new Set();
const stableRouteListeners = new Set();

function activeRecord(id) {
  const records = targets.get(id);
  return records?.[records.length - 1] ?? null;
}

function notifyTarget(id) {
  const record = activeRecord(id);
  targetListeners.forEach((listener) => listener(id, record?.rect ?? null));
}

export function createTutorialTargetRegistration(id, route, ensureVisible, shape = 'rounded', radius = 14) {
  const record = { route, ensureVisible, shape, radius, rect: null, measure: null };
  const records = targets.get(id) ?? [];
  records.push(record);
  targets.set(id, records);
  notifyTarget(id);

  let active = true;
  return {
    update(rect, measure) {
      if (!active) return;
      record.rect = rect;
      record.measure = measure ?? null;
      if (activeRecord(id) === record) notifyTarget(id);
    },
    unregister() {
      if (!active) return;
      active = false;
      const current = targets.get(id);
      if (!current) return;
      const wasActive = activeRecord(id) === record;
      const remaining = current.filter((candidate) => candidate !== record);
      if (remaining.length) targets.set(id, remaining);
      else targets.delete(id);
      if (wasActive) notifyTarget(id);
    },
  };
}

export function registerTutorialTarget(id, rect, measure, route) {
  const records = targets.get(id) ?? [];
  let record = records[records.length - 1];
  if (!record) {
    record = { route, ensureVisible: null, shape: 'rounded', radius: 14, rect: null, measure: null };
    records.push(record);
    targets.set(id, records);
  }
  record.route = route;
  record.rect = rect;
  record.measure = measure ?? null;
  notifyTarget(id);
}

export function unregisterTutorialTarget(id) {
  if (!targets.delete(id)) return;
  targetListeners.forEach((listener) => listener(id, null));
}

export function clearTutorialTargets() {
  const ids = [...targets.keys()];
  targets.clear();
  ids.forEach((id) => targetListeners.forEach((listener) => listener(id, null)));
}

export function getTutorialTarget(id, route) {
  const target = activeRecord(id);
  if (route && target?.route && target.route !== route) return null;
  return target?.rect ?? null;
}

export function getTutorialTargetShape(id, route) {
  const target = activeRecord(id);
  if (route && target?.route && target.route !== route) return null;
  return target ? { shape: target.shape, radius: target.radius } : null;
}

export function measureTutorialTarget(id, route) {
  const target = activeRecord(id);
  if (route && target?.route && target.route !== route) return Promise.resolve(null);
  if (!target?.measure) return Promise.resolve(target?.rect ?? null);
  return new Promise((resolve, reject) => {
    try {
      target.measure(resolve);
    } catch (error) {
      reject(error);
    }
  });
}

export function refreshTutorialTargets(route, targetId) {
  const entries = targetId
    ? [[targetId, activeRecord(targetId)]]
    : [...targets.entries()].map(([id, records]) => [id, records[records.length - 1]]);
  for (const [, target] of entries) {
    if ((!route || target?.route === route) && target?.measure) target.measure(() => {});
  }
}

export function subscribeTutorialTargets(listener) {
  targetListeners.add(listener);
  return () => targetListeners.delete(listener);
}

export function notifyTutorialRouteStable(route) {
  stableRouteListeners.forEach((listener) => listener(route));
}

export function subscribeTutorialRouteStable(listener) {
  stableRouteListeners.add(listener);
  return () => stableRouteListeners.delete(listener);
}

export function ensureTutorialTargetVisible(route, targetId) {
  const target = activeRecord(targetId);
  if (route && target?.route && target.route !== route) return Promise.resolve(false);
  return target?.ensureVisible ? target.ensureVisible(targetId) : Promise.resolve(true);
}

export function calculateTutorialScrollOffset(target, viewport, currentOffset) {
  if (!target || !viewport || viewport.height <= 0) return currentOffset;

  const targetTop = target.y;
  const targetBottom = target.y + target.height;
  const viewportTop = viewport.y;
  const viewportBottom = viewport.y + viewport.height;

  if (target.height > viewport.height || targetTop < viewportTop) {
    return Math.max(0, currentOffset + targetTop - viewportTop);
  }
  if (targetBottom > viewportBottom) {
    return Math.max(0, currentOffset + targetBottom - viewportBottom);
  }
  return currentOffset;
}

export function isTutorialTargetVisible(target, viewport) {
  return Boolean(
    target &&
      viewport &&
      target.x < viewport.x + viewport.width &&
      target.x + target.width > viewport.x &&
      target.y < viewport.y + viewport.height &&
      target.y + target.height > viewport.y
  );
}

export function toOverlayRect(target, overlay) {
  if (!target || !overlay || overlay.width <= 0 || overlay.height <= 0) return null;
  const left = target.x - overlay.x;
  const top = target.y - overlay.y;
  const right = left + target.width;
  const bottom = top + target.height;
  if (right <= 0 || bottom <= 0 || left >= overlay.width || top >= overlay.height) return null;
  return { x: left, y: top, width: target.width, height: target.height };
}

function roundedRectPath(rect, radius) {
  const r = Math.max(0, Math.min(radius, rect.width / 2, rect.height / 2));
  if (!r) {
    return `M${rect.x} ${rect.y}H${rect.x + rect.width}V${rect.y + rect.height}H${rect.x}Z`;
  }
  const { x, y, width, height } = rect;
  return `M${x + r} ${y}H${x + width - r}Q${x + width} ${y} ${x + width} ${y + r}` +
    `V${y + height - r}Q${x + width} ${y + height} ${x + width - r} ${y + height}` +
    `H${x + r}Q${x} ${y + height} ${x} ${y + height - r}` +
    `V${y + r}Q${x} ${y} ${x + r} ${y}Z`;
}

export function createSpotlightHolePath(rect, shape = 'rounded', radius = 14) {
  if (!rect || rect.width <= 0 || rect.height <= 0) return '';
  if (shape === 'circle') {
    const r = Math.min(rect.width, rect.height) / 2;
    return `M${rect.x + rect.width / 2} ${rect.y + rect.height / 2 - r}` +
      `A${r} ${r} 0 1 1 ${rect.x + rect.width / 2} ${rect.y + rect.height / 2 + r}` +
      `A${r} ${r} 0 1 1 ${rect.x + rect.width / 2} ${rect.y + rect.height / 2 - r}Z`;
  }
  return roundedRectPath(rect, shape === 'rect' ? 0 : radius);
}

export function createSpotlightMaskPath(rect, width, height, shape, radius) {
  if (width <= 0 || height <= 0) return '';
  const outer = `M0 0H${width}V${height}H0Z`;
  const hole = createSpotlightHolePath(rect, shape, radius);
  return hole ? `${outer} ${hole}` : outer;
}

export function calculateTooltipPlacement(target, panelWidth, panelHeight, bounds, gap = 12) {
  const width = Math.min(panelWidth, Math.max(0, bounds.right - bounds.left));
  const left = Math.min(Math.max(bounds.left, (bounds.right - width) / 2), bounds.right - width);
  const above = Math.max(0, target.y - gap - bounds.top);
  const below = Math.max(0, bounds.bottom - target.y - target.height - gap);
  const fitsBelow = below >= panelHeight;
  const fitsAbove = above >= panelHeight;
  const placeAbove = fitsAbove || (!fitsBelow && above > below);
  const availableHeight = placeAbove ? above : below;
  const height = Math.min(panelHeight, availableHeight);
  const top = placeAbove
    ? Math.max(bounds.top, target.y - gap - height)
    : Math.min(bounds.bottom - height, target.y + target.height + gap);
  return { left, top, maxHeight: availableHeight, height, placeAbove };
}
