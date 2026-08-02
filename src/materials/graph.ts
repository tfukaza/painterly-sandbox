import type {
  ShowcaseMaterialDefinition,
} from '../generator/showcase-material.js';
import type { PainterlyParams } from '../reflection/painterly-material.js';
import type { TextureAssetId } from '../project/ids.js';

export const MATERIAL_GRAPH_VERSION = 1 as const;

export type MaterialSurfaceKind = 'painterly-reflection' | 'pbr';
export type MaterialSocketType = 'color' | 'scalar' | 'uv';
export type MaterialNodeKind =
  | 'surface-output'
  | 'color'
  | 'scalar'
  | 'texture-sample'
  | 'uv-coordinates'
  | 'uv-transform'
  | 'mix-color';

export interface MaterialGraphPosition {
  x: number;
  y: number;
}

interface MaterialNodeBase {
  id: string;
  kind: MaterialNodeKind;
  position: MaterialGraphPosition;
}

export interface MaterialSurfaceOutputNode extends MaterialNodeBase {
  kind: 'surface-output';
  surface: MaterialSurfaceKind;
  /** Values remain available when a socket is not connected. */
  params: ShowcaseMaterialDefinition['params'];
}

export interface MaterialColorNode extends MaterialNodeBase {
  kind: 'color';
  value: string;
}

export interface MaterialScalarNode extends MaterialNodeBase {
  kind: 'scalar';
  value: number;
  minimum: number;
  maximum: number;
}

export interface MaterialTextureSampleNode extends MaterialNodeBase {
  kind: 'texture-sample';
  textureId: TextureAssetId | null;
  colorSpace: 'srgb' | 'linear';
}

export interface MaterialUvCoordinatesNode extends MaterialNodeBase {
  kind: 'uv-coordinates';
  channel: 0 | 1;
}

export interface MaterialUvTransformNode extends MaterialNodeBase {
  kind: 'uv-transform';
  scale: [number, number];
  offset: [number, number];
  rotation: number;
}

export interface MaterialMixColorNode extends MaterialNodeBase {
  kind: 'mix-color';
  factor: number;
}

export type MaterialGraphNode =
  | MaterialSurfaceOutputNode
  | MaterialColorNode
  | MaterialScalarNode
  | MaterialTextureSampleNode
  | MaterialUvCoordinatesNode
  | MaterialUvTransformNode
  | MaterialMixColorNode;

export interface MaterialGraphEdge {
  id: string;
  from: { nodeId: string; port: string };
  to: { nodeId: string; port: string };
}

export interface MaterialGraphDoc {
  version: typeof MATERIAL_GRAPH_VERSION;
  nextId: number;
  nodes: MaterialGraphNode[];
  edges: MaterialGraphEdge[];
}

export interface CompiledMaterialGraph {
  definition: ShowcaseMaterialDefinition;
  baseColorTextureId: TextureAssetId | null;
  uv: {
    channel: 0 | 1;
    scale: [number, number];
    offset: [number, number];
    rotation: number;
  };
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export function createMaterialGraph(
  definition: ShowcaseMaterialDefinition,
): MaterialGraphDoc {
  const output: MaterialSurfaceOutputNode = {
    id: 'node:output',
    kind: 'surface-output',
    position: { x: 620, y: 180 },
    surface: definition.kind,
    params: structuredClone(definition.params),
  };
  const color: MaterialColorNode = {
    id: 'node:base-color',
    kind: 'color',
    position: { x: 80, y: 80 },
    value: definition.params.baseColor,
  };
  return {
    version: MATERIAL_GRAPH_VERSION,
    nextId: 1,
    nodes: [color, output],
    edges: [{
      id: 'edge:base-color',
      from: { nodeId: color.id, port: 'color' },
      to: { nodeId: output.id, port: 'baseColor' },
    }],
  };
}

export function materialGraphOutput(
  graph: MaterialGraphDoc,
): MaterialSurfaceOutputNode | null {
  return graph.nodes.find(
    (node): node is MaterialSurfaceOutputNode => node.kind === 'surface-output',
  ) ?? null;
}

function edgeInto(graph: MaterialGraphDoc, nodeId: string, port: string): MaterialGraphEdge | undefined {
  return graph.edges.find((edge) => edge.to.nodeId === nodeId && edge.to.port === port);
}

function sourceNode(graph: MaterialGraphDoc, nodeId: string, port: string): MaterialGraphNode | null {
  const edge = edgeInto(graph, nodeId, port);
  return edge ? graph.nodes.find((node) => node.id === edge.from.nodeId) ?? null : null;
}

function resolveColor(graph: MaterialGraphDoc, nodeId: string, port: string): string | null {
  const source = sourceNode(graph, nodeId, port);
  if (!source) return null;
  if (source.kind === 'color') return HEX_COLOR.test(source.value) ? source.value : null;
  if (source.kind === 'texture-sample') return null;
  if (source.kind === 'mix-color') {
    const left = resolveColor(graph, source.id, 'a');
    const right = resolveColor(graph, source.id, 'b');
    return source.factor >= 0.5 ? right ?? left : left ?? right;
  }
  return null;
}

function resolveScalar(graph: MaterialGraphDoc, nodeId: string, port: string): number | null {
  const source = sourceNode(graph, nodeId, port);
  return source?.kind === 'scalar' && Number.isFinite(source.value)
    ? source.value
    : null;
}

function resolveTexture(graph: MaterialGraphDoc, nodeId: string, port: string): MaterialTextureSampleNode | null {
  const source = sourceNode(graph, nodeId, port);
  if (!source) return null;
  if (source.kind === 'texture-sample') return source;
  if (source.kind === 'mix-color') {
    return resolveTexture(graph, source.id, 'a') ?? resolveTexture(graph, source.id, 'b');
  }
  return null;
}

function resolveUv(graph: MaterialGraphDoc, texture: MaterialTextureSampleNode | null): CompiledMaterialGraph['uv'] {
  const fallback: CompiledMaterialGraph['uv'] = {
    channel: 0,
    scale: [1, 1],
    offset: [0, 0],
    rotation: 0,
  };
  if (!texture) return fallback;
  const source = sourceNode(graph, texture.id, 'uv');
  if (source?.kind === 'uv-coordinates') return { ...fallback, channel: source.channel };
  if (source?.kind !== 'uv-transform') return fallback;
  const input = sourceNode(graph, source.id, 'uv');
  return {
    channel: input?.kind === 'uv-coordinates' ? input.channel : 0,
    scale: [...source.scale],
    offset: [...source.offset],
    rotation: source.rotation,
  };
}

export function compileMaterialGraph(
  name: string,
  graph: MaterialGraphDoc,
): CompiledMaterialGraph {
  const output = materialGraphOutput(graph);
  if (!output) throw new Error('Material graph has no surface output node.');
  const params = structuredClone(output.params) as Record<string, unknown>;
  const baseColor = resolveColor(graph, output.id, 'baseColor');
  if (baseColor) params.baseColor = baseColor;
  for (const key of ['metallic', 'roughness', 'reflectionIntensity', 'specularStrength']) {
    const value = resolveScalar(graph, output.id, key);
    if (value !== null) params[key] = value;
  }
  const texture = resolveTexture(graph, output.id, 'baseColor');
  const definition = output.surface === 'pbr'
    ? { kind: 'pbr' as const, name, params: params as unknown as { baseColor: string; metallic: number; roughness: number; bevel: number } }
    : { kind: 'painterly-reflection' as const, name, params: params as unknown as PainterlyParams & { bevel: number } };
  return {
    definition,
    baseColorTextureId: texture?.textureId ?? null,
    uv: resolveUv(graph, texture),
  };
}

export function materialNodeTitle(node: MaterialGraphNode): string {
  switch (node.kind) {
    case 'surface-output': return node.surface === 'pbr' ? 'PBR Surface' : 'Painterly Surface';
    case 'color': return 'Color';
    case 'scalar': return 'Value';
    case 'texture-sample': return 'Image Texture';
    case 'uv-coordinates': return 'UV Coordinates';
    case 'uv-transform': return 'UV Transform';
    case 'mix-color': return 'Mix Color';
  }
}
