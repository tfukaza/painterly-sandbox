export const AUTHORING_SUPPORT = {
  full: { minWidth: 1180, minHeight: 700 },
  compact: { minWidth: 720, minHeight: 480 },
  loadingTimeoutMs: 15_000,
} as const;

export type AuthoringSupportLevel = 'full' | 'compact' | 'below-floor';

export function authoringSupportLevel(
  width: number,
  height: number,
): AuthoringSupportLevel {
  if (
    width >= AUTHORING_SUPPORT.full.minWidth &&
    height >= AUTHORING_SUPPORT.full.minHeight
  ) return 'full';
  if (
    width >= AUTHORING_SUPPORT.compact.minWidth &&
    height >= AUTHORING_SUPPORT.compact.minHeight
  ) return 'compact';
  return 'below-floor';
}
