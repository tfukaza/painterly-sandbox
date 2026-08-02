import type { PainterlyParams } from '../../reflection/painterly-material.js';

export const IBR_SURFACE_KINDS = [
  'ibr-diffuse',
  'ibr-specular',
  'ibr-glossy',
  'ibr-glass',
] as const;

export type IbrSurfaceKind = (typeof IBR_SURFACE_KINDS)[number];

export interface IbrMaterialParams extends PainterlyParams {
  /** Geometry-only normal rounding used by the procedural preview fixtures. */
  bevel: number;
}

export interface IbrMaterialDefinition {
  kind: IbrSurfaceKind;
  name: string;
  params: IbrMaterialParams;
}

export interface IbrSurfaceDescriptor {
  kind: IbrSurfaceKind;
  label: string;
  shortLabel: string;
  description: string;
  diffuse: boolean;
  specular: boolean;
  transparent: boolean;
}

export function isIbrSurfaceKind(value: unknown): value is IbrSurfaceKind {
  return typeof value === 'string' && IBR_SURFACE_KINDS.includes(value as IbrSurfaceKind);
}
