import { createIbrMaterialDefinition } from '../materials/ibr/presets.js';
import { isIbrSurfaceKind, type IbrMaterialDefinition, type IbrSurfaceKind } from '../materials/ibr/types.js';
import { GRAPH_DOC_VERSION } from '../ui/graph/types.js';

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function migratedSurface(value: unknown): IbrSurfaceKind | null {
  if (value === 'painterly-reflection') return 'ibr-glossy';
  if (value === 'pbr') return 'ibr-diffuse';
  return isIbrSurfaceKind(value) ? value : null;
}

/**
 * Converts the two pre-IBR material definitions to their closest IBR surface.
 * Unknown fields are intentionally omitted so physical-response settings do
 * not leak into the IBR runtime.
 */
export function migrateLegacyMaterialDefinition(
  candidate: unknown,
): IbrMaterialDefinition | null {
  const source = record(candidate);
  const kind = migratedSurface(source?.kind);
  if (!source || !kind) return null;
  const migrated = createIbrMaterialDefinition(kind);
  const sourceParams = record(source.params);
  if (sourceParams) {
    const target = migrated.params as unknown as Record<string, unknown>;
    const pbrSource = source.kind === 'pbr';
    for (const [key, fallback] of Object.entries(target)) {
      if (pbrSource && key !== 'baseColor' && key !== 'bevel') continue;
      const value = sourceParams[key];
      if (typeof value === typeof fallback) target[key] = structuredClone(value);
    }
  }
  if (typeof source.name === 'string' && source.name.trim()) {
    migrated.name = source.name;
  }
  return migrated;
}

/** Migrates a v1 material node graph without disturbing texture or UV nodes. */
export function migrateLegacyMaterialGraph(candidate: unknown): unknown {
  const graph = record(structuredClone(candidate));
  if (!graph || graph.version !== 1 || !Array.isArray(graph.nodes)) return candidate;

  const outputIds = new Set<string>();
  for (const value of graph.nodes) {
    const node = record(value);
    if (!node || node.kind !== 'surface-output' || typeof node.id !== 'string') continue;
    const definition = migrateLegacyMaterialDefinition({
      kind: node.surface,
      params: node.params,
    });
    if (!definition) continue;
    node.surface = definition.kind;
    node.params = definition.params;
    outputIds.add(node.id);
  }

  if (Array.isArray(graph.edges)) {
    graph.edges = graph.edges.filter((value) => {
      const edge = record(value);
      const to = edge ? record(edge.to) : null;
      return !(
        to &&
        outputIds.has(String(to.nodeId)) &&
        (to.port === 'metallic' || to.port === 'roughness')
      );
    });
  }
  return graph;
}

/** Removes the v39 physical-detail controls retired by the IBR terrain path. */
export function migrateMeadowGraphToV40(candidate: unknown): unknown {
  const graph = record(structuredClone(candidate));
  if (!graph || graph.version === GRAPH_DOC_VERSION) return graph ?? candidate;
  if (graph.version !== 39 || !Array.isArray(graph.nodes)) return candidate;

  for (const value of graph.nodes) {
    const node = record(value);
    const params = node ? record(node.params) : null;
    if (!node || !params) continue;
    if (node.kind === 'output') delete params.groundShading;
    if (node.kind === 'blade-material') delete params.shadingMode;
  }
  const globals = record(graph.globals);
  const stages = globals ? record(globals.stages) : null;
  if (stages) delete stages.detailPbr;
  if (globals) {
    delete globals.detail;
    delete globals.pbr;
  }
  graph.version = GRAPH_DOC_VERSION;
  return graph;
}
