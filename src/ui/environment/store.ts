import { readable, type Readable } from 'svelte/store';
import type { MeadowSoundConfigV2 } from '../../generator/meadow-soundscape.js';
import { projectChange, projectChangeTouches } from '../../project/change.js';
import {
  currentProject,
  mutateProjectSlice,
  onProjectChange,
} from '../../project/store.js';
import {
  replaceProjectEnvironment,
  selectProjectEnvironment,
} from '../../project/selectors.js';
import { createDefaultEnvironment, loadEnvironmentPreset } from './presets.js';
import type { MeadowEnvironmentConfig } from './types.js';

type EnvironmentListener = () => void;

export const environment: Readable<MeadowEnvironmentConfig> = readable(
  selectProjectEnvironment(currentProject()),
  (set) =>
    onProjectChange((change, project) => {
      if (projectChangeTouches(change, 'environment'))
        set(selectProjectEnvironment(project));
    }),
);

export function currentEnvironment(): MeadowEnvironmentConfig {
  return selectProjectEnvironment(currentProject());
}

export function onEnvironmentChange(listener: EnvironmentListener): () => void {
  return onProjectChange((change) => {
    if (projectChangeTouches(change, 'environment')) listener();
  });
}

function replace(
  config: MeadowEnvironmentConfig,
  label: string,
  coalesceKey?: string,
): void {
  mutateProjectSlice({
    label,
    change: projectChange('environment'),
    select: selectProjectEnvironment,
    replace: replaceProjectEnvironment,
    mutate: (environment) => {
      const snapshot = structuredClone(config);
      environment.version = snapshot.version;
      environment.lighting = snapshot.lighting;
      environment.postProcessing = snapshot.postProcessing;
      environment.wind = snapshot.wind;
      environment.interaction = snapshot.interaction;
      environment.sound = snapshot.sound;
    },
    ...(coalesceKey === undefined ? {} : { coalesceKey }),
  });
}

export function setEnvironmentParam(
  section: 'wind' | 'interaction' | 'lighting' | 'postProcessing',
  key: string,
  value: number | string | boolean,
): void {
  const next = structuredClone(currentEnvironment());
  const target = next[section] as unknown as Record<string, number | string | boolean>;
  if (key in target) target[key] = value;
  replace(next, `Set ${key}`, `environment:${section}:${key}`);
}

export function setEnvironmentSound(sound: MeadowSoundConfigV2): void {
  replace(
    { ...currentEnvironment(), sound: structuredClone(sound) },
    'Edit soundscape',
    'environment:sound',
  );
}

export async function applyEnvironmentPreset(id: string): Promise<boolean> {
  const preset = await loadEnvironmentPreset(id);
  if (!preset) return false;
  replace(preset.environmentConfig, `Apply ${id} environment preset`);
  return true;
}

export function resetEnvironment(): void {
  replace(createDefaultEnvironment(), 'Reset environment');
}
