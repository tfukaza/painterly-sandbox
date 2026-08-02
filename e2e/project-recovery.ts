import type { Page } from '@playwright/test';

export const PROJECT_RECOVERY_STORAGE_KEY =
  'painterly-sandbox:project-recovery:v1';

interface RecoveryEnvelope {
  savedAt: string;
  project: {
    scatter: {
      activeAssetId: string;
      assets: Record<string, { graph: unknown }>;
    };
  };
}

export async function replaceRecoveryGraph(
  page: Page,
  graph: unknown,
): Promise<void> {
  const seedFlag = `project-recovery-seed:${Date.now()}:${Math.random()}`;
  await page.addInitScript(
    ({ key, replacement, flag }) => {
      if (sessionStorage.getItem(flag) === 'done') return;
      const raw = localStorage.getItem(key);
      if (!raw) throw new Error('Project recovery is missing.');
      const envelope = JSON.parse(raw) as RecoveryEnvelope;
      const activeAsset =
        envelope.project.scatter.assets[
          envelope.project.scatter.activeAssetId
        ];
      if (!activeAsset) throw new Error('Active scatter asset is missing.');
      activeAsset.graph = replacement;
      envelope.savedAt = new Date().toISOString();
      localStorage.setItem(key, JSON.stringify(envelope));
      sessionStorage.setItem(flag, 'done');
    },
    {
      key: PROJECT_RECOVERY_STORAGE_KEY,
      replacement: graph,
      flag: seedFlag,
    },
  );
}

export async function readRecoveryGraph<T>(page: Page): Promise<T | null> {
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const envelope = JSON.parse(raw) as RecoveryEnvelope;
    return (
      envelope.project.scatter.assets[
        envelope.project.scatter.activeAssetId
      ]?.graph ?? null
    ) as T | null;
  }, PROJECT_RECOVERY_STORAGE_KEY);
}
