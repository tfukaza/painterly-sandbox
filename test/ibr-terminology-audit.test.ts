import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ALLOWLIST = new Set([
  'docs/ibr-material-system-plan.md',
  'src/project/legacy-conversion.ts',
  'src/project/legacy-import.ts',
  'src/project/migrations.ts',
]);

function filesUnder(root: string): string[] {
  if (!fs.existsSync(root)) return [];
  const result: string[] = [];
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const file = path.join(root, entry.name);
    if (entry.isDirectory()) result.push(...filesUnder(file));
    else if (/\.(?:ts|svelte|json|md)$/.test(entry.name)) result.push(file);
  }
  return result;
}

describe('IBR product terminology audit', () => {
  it('keeps legacy physical-rendering terminology inside the explicit allowlist', () => {
    const files = ['README.md', ...filesUnder('docs'), ...filesUnder('src'), ...filesUnder('e2e')];
    const violations: string[] = [];
    for (const file of files) {
      if (ALLOWLIST.has(file)) continue;
      const source = fs.readFileSync(file, 'utf8');
      source.split(/\r?\n/).forEach((line, index) => {
        if (/\bpbr\b|\bpainterly-reflection\b|Painterly specular/i.test(line))
          violations.push(`${file}:${index + 1}: ${line.trim()}`);
      });
    }
    assert.deepEqual(violations, []);
  });
});
