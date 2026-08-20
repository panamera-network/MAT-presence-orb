import { noiseGLSL } from './noise'

export const filamentVertex = /* glsl */ `
  uniform float uTime;
  attribute float aProgress;
  attribute float aSeed;
  varying float vProgress;
  varying float vSeed;
  ${noiseGLSL}

  void main() {
    vec3 p = position;
    float age = uTime * (0.28 + fract(aSeed * 13.7) * 0.19);
    float influence = sin(aProgress * 3.14159);
    vec3 drift = vec3(
      noise3(p * 2.1 + vec3(age, aSeed, 0.0)),
      noise3(p * 2.2 + vec3(0.0, -age * 0.8, aSeed)),
      noise3(p * 2.0 + vec3(aSeed, 0.0, age * 0.7))
    );
    p += drift * (0.012 + 0.025 * aProgress) * influence;
    vProgress = aProgress;
    vSeed = aSeed;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`

export const filamentFragment = /* glsl */ `
  uniform float uTime;
  varying float vProgress;
  varying float vSeed;

  void main() {
    float pulsePosition = fract(uTime * (0.13 + fract(vSeed * 9.1) * 0.17) + vSeed);
    float pulse = exp(-pow((vProgress - pulsePosition) * 10.0, 2.0));
    float flicker = 0.58 + 0.42 * sin(uTime * (2.2 + vSeed * 2.6) + vProgress * 19.0 + vSeed * 40.0);
    float taperBase = max(0.0, sin(clamp(vProgress, 0.0, 1.0) * 3.14159));
    float taper = 0.48 + 0.52 * pow(taperBase, 0.32);
    float alpha = taper * (0.25 + pulse * 0.88) * (0.58 + flicker * 0.42);
    vec3 color = mix(vec3(0.08, 0.34, 1.0), vec3(0.58, 0.95, 1.0), pulse + flicker * 0.22);
    gl_FragColor = vec4(color * (1.28 + pulse * 2.85), alpha);
  }
`

export const particleVertex = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute float aSize;
  attribute float aSeed;
  attribute float aSpeed;
  attribute vec3 aAxis;
  varying float vEnergy;
  varying float vSeed;

  vec3 rotateAroundAxis(vec3 p, vec3 axis, float angle) {
    return p * cos(angle) + cross(axis, p) * sin(angle) + axis * dot(axis, p) * (1.0 - cos(angle));
  }

  void main() {
    float unevenClock = uTime * aSpeed + sin(uTime * (0.31 + aSeed * 0.17) + aSeed * 17.0) * 0.42;
    float burst = pow(max(0.0, sin(uTime * 0.37 + aSeed * 29.0)), 12.0);
    float angle = unevenClock + burst * 0.58;
    vec3 p = rotateAroundAxis(position, normalize(aAxis), angle);
    p += normalize(p) * sin(uTime * (0.6 + aSeed) + aSeed * 40.0) * (0.04 + aSeed * 0.06);
    p += vec3(
      sin(uTime * 0.23 + aSeed * 91.0),
      cos(uTime * 0.19 + aSeed * 67.0),
      sin(uTime * 0.27 + aSeed * 53.0)
    ) * 0.035;

    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = min(8.0, aSize * uPixelRatio * (7.5 / -mvPosition.z));
    vEnergy = 0.38 + burst * 1.2 + 0.32 * sin(uTime * 1.7 + aSeed * 60.0);
    vSeed = aSeed;
  }
`

export const particleFragment = /* glsl */ `
  varying float vEnergy;
  varying float vSeed;

  void main() {
    vec2 point = gl_PointCoord - 0.5;
    float distanceToCenter = length(point);
    if (distanceToCenter > 0.5) discard;
    float core = smoothstep(0.5, 0.0, distanceToCenter);
    float alpha = pow(core, 2.2) * (0.26 + max(0.0, vEnergy));
    vec3 color = mix(vec3(0.12, 0.38, 1.0), vec3(0.70, 0.96, 1.0), fract(vSeed * 19.0));
    gl_FragColor = vec4(color * (0.8 + vEnergy), alpha);
  }
`
