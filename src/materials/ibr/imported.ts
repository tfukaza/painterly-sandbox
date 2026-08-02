import type { IbrSurfaceKind } from './types.js';

export interface ImportedMaterialTransparency {
  alpha?: number;
  hasOpacityTexture?: boolean;
  refractionEnabled?: boolean;
  alphaBlending?: boolean;
}

/** Chooses the IBR surface before an imported mesh is made visible. */
export function importedMaterialIbrSurface(
  appearance: ImportedMaterialTransparency,
): Extract<IbrSurfaceKind, 'ibr-diffuse' | 'ibr-glass'> {
  const alpha = Math.max(0, Math.min(1, appearance.alpha ?? 1));
  return alpha < 0.999 ||
    appearance.hasOpacityTexture === true ||
    appearance.refractionEnabled === true ||
    appearance.alphaBlending === true
    ? 'ibr-glass'
    : 'ibr-diffuse';
}
