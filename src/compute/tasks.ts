import type { CompiledGrassLayer, ColorExpr, FieldExpr, CompiledGroundNormal } from '../generator/config.js';
import { generateBladeDebugTextureData, type BladeDebugField } from '../generator/blade-debug-texture.js';
import {
  generateFieldTextureData,
  generateGroundTextureData,
} from '../generator/ground-color.js';
import {
  createGroundNormalField,
  generateGroundNormalTextureData,
} from '../generator/terrain-normal.js';
import {
  buildBladeInstanceData,
  type BladeInstanceBuildInput,
  type BladeInstanceData,
} from '../generator/blade-instance-data.js';
import {
  buildTerrainChunkGeometry,
  type TerrainChunkGeometry,
  type TerrainChunkGeometryInput,
} from '../terrain/chunk-geometry.js';
import {
  decodeProjectBundle,
  encodeProjectBundle,
  type DecodedProjectBundle,
} from '../project/bundle.js';
import type { ProjectDocument } from '../project/types.js';
import type { ProjectModelAssetV1, ProjectTextureAssetV1 } from '../project/types.js';
import { createModelAssetFromBytes } from '../project/model-assets.js';
import { createTextureAssetFromBytes } from '../project/texture-assets.js';
import {
  buildTerrainSurfaceTexture,
  type TerrainSurfaceTextureInput,
} from '../terrain/surface-texture.js';

export interface ComputeTaskMap {
  'texture:ground-color': {
    input: { resolution: number; worldSize: number; expression: ColorExpr };
    output: Uint8Array;
  };
  'texture:field': {
    input: { resolution: number; worldSize: number; expression: FieldExpr };
    output: Uint8Array;
  };
  'texture:ground-normal': {
    input: { resolution: number; worldSize: number; normal: CompiledGroundNormal | null };
    output: Uint8Array;
  };
  'texture:blade-debug': {
    input: {
      field: BladeDebugField;
      resolution: number;
      worldSize: number;
      layer: CompiledGrassLayer | null;
      fieldSize: number;
    };
    output: Uint8Array;
  };
  'scatter:blades': {
    input: BladeInstanceBuildInput;
    output: BladeInstanceData;
  };
  'terrain:chunks': {
    input: TerrainChunkGeometryInput;
    output: TerrainChunkGeometry[];
  };
  'terrain:surface-texture': {
    input: TerrainSurfaceTextureInput;
    output: Uint8Array;
  };
  'project:encode-bundle': {
    input: ProjectDocument;
    output: Uint8Array;
  };
  'project:decode-bundle': {
    input: Uint8Array;
    output: DecodedProjectBundle;
  };
  'asset:import-model': {
    input: { fileName: string; bytes: Uint8Array; existingNames: string[] };
    output: ProjectModelAssetV1;
  };
  'asset:import-texture': {
    input: {
      fileName: string;
      mimeType: ProjectTextureAssetV1['mimeType'];
      bytes: Uint8Array;
      width: number;
      height: number;
      existingNames: string[];
    };
    output: ProjectTextureAssetV1;
  };
}

export type ComputeTaskKind = keyof ComputeTaskMap;

export type ComputeRequest = {
  [Kind in ComputeTaskKind]: {
    id: number;
    kind: Kind;
    input: ComputeTaskMap[Kind]['input'];
  };
}[ComputeTaskKind];

export type ComputeSuccess = {
  [Kind in ComputeTaskKind]: {
    id: number;
    kind: Kind;
    ok: true;
    output: ComputeTaskMap[Kind]['output'];
  };
}[ComputeTaskKind];

export interface ComputeFailure {
  id: number;
  kind: ComputeTaskKind;
  ok: false;
  error: string;
}

export type ComputeResponse = ComputeSuccess | ComputeFailure;

export function executeComputeTask<Kind extends ComputeTaskKind>(
  kind: Kind,
  input: ComputeTaskMap[Kind]['input'],
): ComputeTaskMap[Kind]['output'] {
  switch (kind) {
    case 'texture:ground-color': {
      const request = input as ComputeTaskMap['texture:ground-color']['input'];
      return generateGroundTextureData(
        request.resolution,
        request.worldSize,
        request.expression,
      ) as ComputeTaskMap[Kind]['output'];
    }
    case 'texture:field': {
      const request = input as ComputeTaskMap['texture:field']['input'];
      return generateFieldTextureData(
        request.resolution,
        request.worldSize,
        request.expression,
      ) as ComputeTaskMap[Kind]['output'];
    }
    case 'texture:ground-normal': {
      const request = input as ComputeTaskMap['texture:ground-normal']['input'];
      return generateGroundNormalTextureData(
        createGroundNormalField(request.normal),
        request.resolution,
        request.worldSize,
      ) as ComputeTaskMap[Kind]['output'];
    }
    case 'texture:blade-debug': {
      const request = input as ComputeTaskMap['texture:blade-debug']['input'];
      return generateBladeDebugTextureData(
        request.field,
        request.resolution,
        request.worldSize,
        request.layer,
        request.fieldSize,
      ) as ComputeTaskMap[Kind]['output'];
    }
    case 'scatter:blades':
      return buildBladeInstanceData(
        input as ComputeTaskMap['scatter:blades']['input'],
      ) as ComputeTaskMap[Kind]['output'];
    case 'terrain:chunks':
      return buildTerrainChunkGeometry(
        input as ComputeTaskMap['terrain:chunks']['input'],
      ) as ComputeTaskMap[Kind]['output'];
    case 'terrain:surface-texture':
      return buildTerrainSurfaceTexture(
        input as ComputeTaskMap['terrain:surface-texture']['input'],
      ) as ComputeTaskMap[Kind]['output'];
    case 'project:encode-bundle':
      return encodeProjectBundle(
        input as ComputeTaskMap['project:encode-bundle']['input'],
      ) as ComputeTaskMap[Kind]['output'];
    case 'project:decode-bundle':
      return decodeProjectBundle(
        input as ComputeTaskMap['project:decode-bundle']['input'],
      ) as ComputeTaskMap[Kind]['output'];
    case 'asset:import-model': {
      const request = input as ComputeTaskMap['asset:import-model']['input'];
      return createModelAssetFromBytes(request.fileName, request.bytes, {
        existingNames: request.existingNames,
      }) as ComputeTaskMap[Kind]['output'];
    }
    case 'asset:import-texture': {
      const request = input as ComputeTaskMap['asset:import-texture']['input'];
      return createTextureAssetFromBytes(
        request.fileName,
        request.mimeType,
        request.bytes,
        request.width,
        request.height,
        { existingNames: request.existingNames },
      ) as ComputeTaskMap[Kind]['output'];
    }
  }
}

export function computeOutputTransferables(output: unknown): Transferable[] {
  const buffers = new Set<ArrayBuffer>();
  const visit = (value: unknown): void => {
    if (ArrayBuffer.isView(value)) {
      buffers.add(value.buffer as ArrayBuffer);
      return;
    }
    if (value instanceof ArrayBuffer) {
      buffers.add(value);
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }
    if (value && typeof value === 'object') {
      for (const item of Object.values(value)) visit(item);
    }
  };
  visit(output);
  return [...buffers];
}
