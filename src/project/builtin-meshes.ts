import type { BuiltinPrimitiveMeshKind } from './types.js';

export interface BuiltinMeshDescriptor {
  kind: BuiltinPrimitiveMeshKind;
  name: string;
  description: string;
}

export const BUILTIN_MESH_DESCRIPTORS: Readonly<
  Record<BuiltinPrimitiveMeshKind, BuiltinMeshDescriptor>
> = {
  cube: {
    kind: 'cube',
    name: 'Cube',
    description: 'A two-unit box with one material slot.',
  },
  sphere: {
    kind: 'sphere',
    name: 'Sphere',
    description: 'A smooth two-unit sphere with one material slot.',
  },
  cylinder: {
    kind: 'cylinder',
    name: 'Cylinder',
    description: 'A two-unit cylinder with one material slot.',
  },
};

