import type { ProjectChange } from './change.js';
import type { ProjectDocument } from './types.js';

export interface ProjectCommand {
  label: string;
  change: ProjectChange;
  coalesceKey: string | null;
  coalesceWindowMs: number;
  apply(project: ProjectDocument): ProjectDocument;
  revert(project: ProjectDocument): ProjectDocument;
}

export interface ProjectSliceCommandOptions<Slice> {
  label: string;
  change: ProjectChange;
  select(project: ProjectDocument): Slice;
  replace(project: ProjectDocument, value: Slice): void;
  mutate(value: Slice): void;
  coalesceKey?: string;
  coalesceWindowMs?: number;
  equal?: (left: Slice, right: Slice) => boolean;
}

export interface ReplaceProjectCommandOptions {
  label: string;
  change: ProjectChange;
  coalesceKey?: string;
  coalesceWindowMs?: number;
}

function jsonEqual(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function replaceSlice<Slice>(
  project: ProjectDocument,
  value: Slice,
  replace: (project: ProjectDocument, value: Slice) => void,
): ProjectDocument {
  const next = structuredClone(project);
  replace(next, structuredClone(value));
  return next;
}

export function createProjectSliceCommand<Slice>(
  project: ProjectDocument,
  options: ProjectSliceCommandOptions<Slice>,
): ProjectCommand | null {
  const before = structuredClone(options.select(project));
  const after = structuredClone(before);
  options.mutate(after);
  if ((options.equal ?? jsonEqual)(before, after)) return null;

  return {
    label: options.label,
    change: options.change,
    coalesceKey: options.coalesceKey ?? null,
    coalesceWindowMs: options.coalesceWindowMs ?? 500,
    apply: (current) => replaceSlice(current, after, options.replace),
    revert: (current) => replaceSlice(current, before, options.replace),
  };
}

export function createReplaceProjectCommand(
  current: ProjectDocument,
  replacement: ProjectDocument,
  options: ReplaceProjectCommandOptions,
): ProjectCommand | null {
  const before = structuredClone(current);
  const after = structuredClone(replacement);
  if (jsonEqual(before, after)) return null;
  return {
    label: options.label,
    change: options.change,
    coalesceKey: options.coalesceKey ?? null,
    coalesceWindowMs: options.coalesceWindowMs ?? 0,
    apply: () => structuredClone(after),
    revert: () => structuredClone(before),
  };
}
