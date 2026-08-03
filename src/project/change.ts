export type GraphChangeClass = 'live' | 'rebuild' | 'layout';

export type ProjectChangeDomain =
  | 'scatter'
  | 'environment'
  | 'scene'
  | 'models'
  | 'materials'
  | 'textures'
  | 'cameras'
  | 'terrain'
  | 'assetLibrary';

export interface ProjectChange {
  domains: ProjectChangeDomain[];
  graphChangeClass?: GraphChangeClass;
}

const GRAPH_CHANGE_RANK: Record<GraphChangeClass, number> = {
  layout: 0,
  live: 1,
  rebuild: 2,
};

export function projectChange(
  domains: ProjectChangeDomain | readonly ProjectChangeDomain[],
  graphChangeClass?: GraphChangeClass,
): ProjectChange {
  const unique = [...new Set(Array.isArray(domains) ? domains : [domains])];
  return {
    domains: unique,
    ...(graphChangeClass === undefined ? {} : { graphChangeClass }),
  };
}

export function wholeProjectChange(): ProjectChange {
  return projectChange(
    ['scatter', 'environment', 'scene', 'models', 'materials', 'textures', 'cameras', 'terrain', 'assetLibrary'],
    'rebuild',
  );
}

export function projectChangeTouches(
  change: ProjectChange,
  domain: ProjectChangeDomain,
): boolean {
  return change.domains.includes(domain);
}

export function mergeProjectChanges(
  left: ProjectChange,
  right: ProjectChange,
): ProjectChange {
  const graphChangeClass = [
    left.graphChangeClass,
    right.graphChangeClass,
  ]
    .filter((value): value is GraphChangeClass => value !== undefined)
    .sort((a, b) => GRAPH_CHANGE_RANK[b] - GRAPH_CHANGE_RANK[a])[0];
  return projectChange(
    [...left.domains, ...right.domains],
    graphChangeClass,
  );
}
