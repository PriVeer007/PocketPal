export type SpotlightRect = { x: number; y: number; width: number; height: number };
export type SpotlightShape = 'rounded' | 'rect' | 'circle';
export type TutorialTargetRegistration = {
  update: (rect: SpotlightRect | null, measure?: (callback: (rect: SpotlightRect | null) => void) => void) => void;
  unregister: () => void;
};
export function createTutorialTargetRegistration(
  id: string,
  route?: string,
  ensureVisible?: (targetId: string) => Promise<boolean>,
  shape?: SpotlightShape,
  radius?: number
): TutorialTargetRegistration;
export function registerTutorialTarget(
  id: string,
  rect: SpotlightRect,
  measure?: (callback: (rect: SpotlightRect | null) => void) => void,
  route?: string
): void;
export function unregisterTutorialTarget(id: string): void;
export function clearTutorialTargets(): void;
export function getTutorialTarget(id: string, route?: string): SpotlightRect | null;
export function getTutorialTargetShape(id: string, route?: string): { shape: SpotlightShape; radius: number } | null;
export function measureTutorialTarget(id: string, route?: string): Promise<SpotlightRect | null>;
export function refreshTutorialTargets(route?: string, targetId?: string | null): void;
export function subscribeTutorialTargets(listener: (id: string, rect: SpotlightRect | null) => void): () => void;
export function notifyTutorialRouteStable(route: string): void;
export function subscribeTutorialRouteStable(listener: (route: string) => void): () => void;
export function ensureTutorialTargetVisible(route: string, targetId: string): Promise<boolean>;
export function isTutorialTargetVisible(target: SpotlightRect | null, viewport: SpotlightRect | null): boolean;
export function toOverlayRect(target: SpotlightRect | null, overlay: SpotlightRect | null): SpotlightRect | null;
export function createSpotlightHolePath(rect: SpotlightRect | null, shape?: SpotlightShape, radius?: number): string;
export function createSpotlightMaskPath(
  rect: SpotlightRect | null,
  width: number,
  height: number,
  shape?: SpotlightShape,
  radius?: number
): string;
export function calculateTooltipPlacement(
  target: SpotlightRect,
  panelWidth: number,
  panelHeight: number,
  bounds: { left: number; right: number; top: number; bottom: number },
  gap?: number
): { left: number; top: number; maxHeight: number; height: number; placeAbove: boolean };
export function calculateTutorialScrollOffset(
  target: SpotlightRect | null,
  viewport: SpotlightRect | null,
  currentOffset: number
): number;
