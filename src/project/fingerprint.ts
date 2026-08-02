import type { ProjectDocument } from './types.js';

function payloadSignature(value: string): string {
  if (value.length <= 128) return value;
  const samples: string[] = [];
  const step = Math.max(1, Math.floor(value.length / 64));
  for (let index = 0; index < value.length; index += step) samples.push(value[index]!);
  return `${value.length}:${samples.join('')}:${value.slice(-32)}`;
}

export function fingerprintProject(project: ProjectDocument): string {
  const serialized = JSON.stringify(project, (key, value: unknown) =>
    key === 'contentBase64' && typeof value === 'string'
      ? payloadSignature(value)
      : value,
  );
  let hash = 0x811c9dc5;
  for (let index = 0; index < serialized.length; index++) {
    hash ^= serialized.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${serialized.length.toString(36)}-${(hash >>> 0).toString(36)}`;
}
