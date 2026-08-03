import { ComputeWorkerPool } from '../compute/pool.js';
import type { DecodedProjectBundle } from './bundle.js';
import type { ProjectDocument } from './types.js';

let bundlePool: ComputeWorkerPool | null = null;

function pool(): ComputeWorkerPool {
  // Bundle commands are infrequent and can involve hundreds of megabytes.
  // A single lazy worker avoids multiplying their peak memory use.
  return bundlePool ??= new ComputeWorkerPool(1);
}

export function encodeProjectBundleInWorker(project: ProjectDocument): Promise<Uint8Array> {
  return pool().run('project:encode-bundle', project);
}

export async function decodeProjectBundleFileInWorker(file: File): Promise<DecodedProjectBundle> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return pool().run('project:decode-bundle', bytes, [bytes.buffer]);
}
