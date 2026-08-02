import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AUTHORING_SUPPORT,
  authoringSupportLevel,
} from '../src/ui/platform-support.js';

describe('authoring platform support', () => {
  it('distinguishes the full, compact, and below-floor layouts', () => {
    assert.equal(authoringSupportLevel(1440, 900), 'full');
    assert.equal(authoringSupportLevel(1024, 768), 'compact');
    assert.equal(authoringSupportLevel(375, 812), 'below-floor');
    assert.equal(authoringSupportLevel(900, 420), 'below-floor');
  });

  it('keeps startup recovery bounded', () => {
    assert.ok(AUTHORING_SUPPORT.loadingTimeoutMs <= 15_000);
  });
});
