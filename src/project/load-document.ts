import { PROJECT_DOCUMENT_VERSION, type ProjectDocument } from './types.js';
import { validateProjectDocument } from './validate.js';

export type ProjectDocumentLoadResult =
  | { ok: true; project: ProjectDocument }
  | {
      ok: false;
      code: 'invalid-root' | 'unsupported-version' | 'invalid-document';
      message: string;
      issues?: string[];
      sourceVersion?: number;
    };

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

/** Accepts only the exact schema emitted by this alpha build. */
export function loadCurrentProjectDocument(source: unknown): ProjectDocumentLoadResult {
  const root = record(source);
  if (!root || !Number.isInteger(root.formatVersion)) {
    return {
      ok: false,
      code: 'invalid-root',
      message: 'Project data has no valid integer formatVersion.',
    };
  }
  const sourceVersion = root.formatVersion as number;
  if (sourceVersion !== PROJECT_DOCUMENT_VERSION) {
    return {
      ok: false,
      code: 'unsupported-version',
      message: `Project format v${sourceVersion} is not supported by this alpha build (expected v${PROJECT_DOCUMENT_VERSION}).`,
      sourceVersion,
    };
  }
  const validation = validateProjectDocument(structuredClone(source));
  if (!validation.ok) {
    return {
      ok: false,
      code: 'invalid-document',
      message: 'Project validation failed.',
      issues: validation.issues,
      sourceVersion,
    };
  }
  return { ok: true, project: validation.project };
}
