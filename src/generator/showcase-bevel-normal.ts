import { CUBE_SIZE } from '../reflection/test-objects.js';

export type ShowcaseObjectId =
  | 'specular-sphere'
  | 'specular-cube'
  | 'specular-cylinder-vertical'
  | 'specular-cylinder-horizontal'
  | 'specular-train';

export const SHOWCASE_BEVEL_SHAPE = {
  none: 0,
  box: 1,
  cylinder: 2,
} as const;

export interface ShowcaseBevelNormalProfile {
  shape: number;
  halfExtents: readonly [number, number, number];
}

const SPHERE_PROFILE: ShowcaseBevelNormalProfile = {
  shape: SHOWCASE_BEVEL_SHAPE.none,
  halfExtents: [1, 1, 1],
};
const BOX_PROFILE: ShowcaseBevelNormalProfile = {
  shape: SHOWCASE_BEVEL_SHAPE.box,
  halfExtents: [CUBE_SIZE / 2, CUBE_SIZE / 2, CUBE_SIZE / 2],
};
const CYLINDER_PROFILE: ShowcaseBevelNormalProfile = {
  shape: SHOWCASE_BEVEL_SHAPE.cylinder,
  // Babylon cylinders are authored along local Y.
  halfExtents: [4, 6, 4],
};

export function showcaseBevelNormalProfile(
  objectId: ShowcaseObjectId,
): ShowcaseBevelNormalProfile {
  if (objectId === 'specular-cube') return BOX_PROFILE;
  if (objectId.startsWith('specular-cylinder-')) return CYLINDER_PROFILE;
  return SPHERE_PROFILE;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  if (edge0 === edge1) return value < edge0 ? 0 : 1;
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function normalize(vector: readonly [number, number, number]): [number, number, number] {
  const length = Math.hypot(...vector);
  if (length <= 1e-8) return [0, 1, 0];
  return [vector[0] / length, vector[1] / length, vector[2] / length];
}

export function proceduralShowcaseEdgeMask(
  objectId: ShowcaseObjectId,
  position: readonly [number, number, number],
  normal: readonly [number, number, number],
  amount: number,
): number {
  const profile = showcaseBevelNormalProfile(objectId);
  if (profile.shape === SHOWCASE_BEVEL_SHAPE.none || amount <= 0) return 0;
  const width = Math.max(amount, 1e-4);
  if (profile.shape === SHOWCASE_BEVEL_SHAPE.box) {
    let mask = 0;
    for (let axis = 0; axis < 3; axis++) {
      if (Math.abs(normal[axis]!) >= 0.5) continue;
      const distance = profile.halfExtents[axis]! - Math.abs(position[axis]!);
      mask = Math.max(mask, 1 - smoothstep(0, width, distance));
    }
    return mask;
  }
  const distance =
    Math.abs(normal[1]) > 0.5
      ? profile.halfExtents[0] - Math.hypot(position[0], position[2])
      : profile.halfExtents[1] - Math.abs(position[1]);
  return 1 - smoothstep(0, width, distance);
}

export function steerShowcaseSpecularNormal(
  normal: readonly [number, number, number],
  sunDirection: readonly [number, number, number],
  viewDirection: readonly [number, number, number],
  amount: number,
  edgeMask: number,
): [number, number, number] {
  const base = normalize(normal);
  const halfVector = normalize([
    sunDirection[0] + viewDirection[0],
    sunDirection[1] + viewDirection[1],
    sunDirection[2] + viewDirection[2],
  ]);
  const weight = Math.max(0, Math.min(1, amount * edgeMask));
  return normalize([
    base[0] + (halfVector[0] - base[0]) * weight,
    base[1] + (halfVector[1] - base[1]) * weight,
    base[2] + (halfVector[2] - base[2]) * weight,
  ]);
}

/**
 * CPU twin of the shader's procedural normal field. This is intentionally
 * exported for deterministic tests and editor-side previews; render geometry
 * itself is never rebuilt.
 */
export function proceduralShowcaseNormal(
  objectId: ShowcaseObjectId,
  position: readonly [number, number, number],
  normal: readonly [number, number, number],
  amount: number,
): [number, number, number] {
  const profile = showcaseBevelNormalProfile(objectId);
  if (profile.shape === SHOWCASE_BEVEL_SHAPE.none || amount <= 0) {
    return normalize(normal);
  }
  const width = Math.max(amount, 1e-4);
  if (profile.shape === SHOWCASE_BEVEL_SHAPE.box) {
    const result: [number, number, number] = [...normal];
    for (let axis = 0; axis < 3; axis++) {
      if (Math.abs(normal[axis]!) >= 0.5) continue;
      const distance = profile.halfExtents[axis]! - Math.abs(position[axis]!);
      const weight = 1 - smoothstep(0, width, distance);
      result[axis] = result[axis]! + Math.sign(position[axis]!) * weight;
    }
    return normalize(result);
  }

  const radialLength = Math.hypot(position[0], position[2]);
  const radialX = radialLength > 1e-5 ? position[0] / radialLength : 0;
  const radialZ = radialLength > 1e-5 ? position[2] / radialLength : 0;
  if (Math.abs(normal[1]) > 0.5) {
    const rimDistance = profile.halfExtents[0] - radialLength;
    const weight = 1 - smoothstep(0, width, rimDistance);
    return normalize([
      normal[0] + radialX * weight,
      normal[1],
      normal[2] + radialZ * weight,
    ]);
  }
  const capDistance = profile.halfExtents[1] - Math.abs(position[1]);
  const weight = 1 - smoothstep(0, width, capDistance);
  return normalize([
    normal[0],
    normal[1] + Math.sign(position[1]) * weight,
    normal[2],
  ]);
}

export const SHOWCASE_BEVEL_NORMAL_GLSL = /* glsl */ `
float showcaseProceduralEdgeMask(vec3 localPosition,vec3 localNormal,float amount,float shape,vec3 halfExtents){
  vec3 baseNormal=normalize(localNormal);
  if(shape<0.5||amount<=0.0001)return 0.0;
  float width=max(amount,0.0001);
  if(shape<1.5){
    vec3 edgeDistance=halfExtents-abs(localPosition);
    vec3 edgeWeight=vec3(1.0)-smoothstep(vec3(0.0),vec3(width),edgeDistance);
    vec3 primaryAxis=step(vec3(0.5),abs(baseNormal));
    vec3 adjacentWeight=edgeWeight*(vec3(1.0)-primaryAxis);
    return max(adjacentWeight.x,max(adjacentWeight.y,adjacentWeight.z));
  }
  float edgeDistance=abs(baseNormal.y)>0.5
    ?halfExtents.x-length(localPosition.xz)
    :halfExtents.y-abs(localPosition.y);
  return 1.0-smoothstep(0.0,width,edgeDistance);
}

vec3 showcaseProceduralNormal(vec3 localPosition,vec3 localNormal,float amount,float shape,vec3 halfExtents){
  vec3 baseNormal=normalize(localNormal);
  if(shape<0.5||amount<=0.0001)return baseNormal;
  float width=max(amount,0.0001);
  if(shape<1.5){
    vec3 edgeDistance=halfExtents-abs(localPosition);
    vec3 edgeWeight=vec3(1.0)-smoothstep(vec3(0.0),vec3(width),edgeDistance);
    vec3 primaryAxis=step(vec3(0.5),abs(baseNormal));
    vec3 adjacentNormal=sign(localPosition)*edgeWeight*(vec3(1.0)-primaryAxis);
    return normalize(baseNormal+adjacentNormal);
  }
  float radialLength=length(localPosition.xz);
  vec2 radialDirection=radialLength>0.0001?localPosition.xz/radialLength:vec2(0.0);
  if(abs(baseNormal.y)>0.5){
    float rimDistance=halfExtents.x-radialLength;
    float edgeWeight=1.0-smoothstep(0.0,width,rimDistance);
    return normalize(baseNormal+vec3(radialDirection.x*edgeWeight,0.0,radialDirection.y*edgeWeight));
  }
  float capDistance=halfExtents.y-abs(localPosition.y);
  float edgeWeight=1.0-smoothstep(0.0,width,capDistance);
  return normalize(baseNormal+vec3(0.0,sign(localPosition.y)*edgeWeight,0.0));
}
`;
