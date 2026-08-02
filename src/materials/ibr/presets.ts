import { DEFAULT_PAINTERLY_PARAMS } from '../../reflection/painterly-material.js';
import type {
  IbrMaterialDefinition,
  IbrMaterialParams,
  IbrSurfaceDescriptor,
  IbrSurfaceKind,
} from './types.js';

export const IBR_SURFACE_DESCRIPTORS: Record<IbrSurfaceKind, IbrSurfaceDescriptor> = {
  'ibr-diffuse': {
    kind: 'ibr-diffuse',
    label: 'IBR Diffuse',
    shortLabel: 'Diffuse',
    description: 'Illustrated diffuse color bands without reflections or highlights.',
    diffuse: true,
    specular: false,
    transparent: false,
  },
  'ibr-specular': {
    kind: 'ibr-specular',
    label: 'IBR Specular',
    shortLabel: 'Specular',
    description: 'Illustrated reflections and highlights without diffuse lighting.',
    diffuse: false,
    specular: true,
    transparent: false,
  },
  'ibr-glossy': {
    kind: 'ibr-glossy',
    label: 'IBR Glossy',
    shortLabel: 'Glossy',
    description: 'Convenient illustrated composite of diffuse, reflection, and specular.',
    diffuse: true,
    specular: true,
    transparent: false,
  },
  'ibr-glass': {
    kind: 'ibr-glass',
    label: 'IBR Glass',
    shortLabel: 'Glass',
    description: 'Transparent illustrated tint with reflection and specular highlights.',
    diffuse: false,
    specular: true,
    transparent: true,
  },
};

function params(overrides: Partial<IbrMaterialParams> = {}): IbrMaterialParams {
  return {
    ...structuredClone(DEFAULT_PAINTERLY_PARAMS),
    bevel: 0.3,
    opacity: 1,
    ...overrides,
  };
}

export const IBR_SURFACE_PRESETS: Record<IbrSurfaceKind, IbrMaterialDefinition> = {
  'ibr-diffuse': {
    kind: 'ibr-diffuse',
    name: 'IBR Diffuse',
    params: params({
      reflectionIntensity: 0,
      glossiness: 0,
      specularStrength: 0,
      exaggeratedSpecularAmount: 0,
      regularSpecularBloom: 0,
      exaggeratedSpecularBloom: 0,
    }),
  },
  'ibr-specular': {
    kind: 'ibr-specular',
    name: 'IBR Specular',
    params: params({
      baseColor: '#080b0e',
      ambientColor: '#000000',
      diffuseStrength: 0,
    }),
  },
  'ibr-glossy': {
    kind: 'ibr-glossy',
    name: 'IBR Glossy',
    params: params(),
  },
  'ibr-glass': {
    kind: 'ibr-glass',
    name: 'IBR Glass',
    params: params({
      baseColor: '#b9dce8',
      ambientColor: '#000000',
      diffuseStrength: 0,
      flatReflectivity: 0.62,
      reflectionIntensity: 1.45,
      glossiness: 0.18,
      specularStrength: 2.8,
      opacity: 0.22,
    }),
  },
};

export function createIbrMaterialDefinition(kind: IbrSurfaceKind): IbrMaterialDefinition {
  return structuredClone(IBR_SURFACE_PRESETS[kind]);
}

