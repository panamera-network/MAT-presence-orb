export const jarvisRingVertex = /* glsl */ `
  uniform float uTime;
  attribute float aProgress;
  attribute float aEdge;
  attribute float aSignal;
  attribute float aDetail;
  varying float vProgress;
  varying float vEdge;
  varying float vSignal;
  varying float vDetail;

  void main() {
    vec3 p = position;
    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    vProgress = aProgress;
    vEdge = aEdge;
    vSignal = aSignal;
    vDetail = aDetail;
  }
`

export const jarvisRingFragment = /* glsl */ `
  uniform float uTime;
  uniform float uTrace;
  uniform float uOpacity;
  varying float vProgress;
  varying float vEdge;
  varying float vSignal;
  varying float vDetail;

  float cycleDistance(float a, float b) {
    return abs(fract(a - b + 0.5) - 0.5);
  }

  void main() {
    float edge = pow(max(vEdge, 0.0), 0.32);
    float finePattern = 0.5 + 0.5 * sin(vProgress * 92.0 + vSignal * 31.0);
    float quietPulse = 0.86 + 0.14 * sin(uTime * (0.28 + vSignal * 0.06) + vProgress * 17.0);

    float scanDistance = cycleDistance(vProgress, uTrace);
    float cyanActive = 1.0 - smoothstep(0.055, 0.075, scanDistance);
    float whiteActive = 1.0 - smoothstep(0.016, 0.025, scanDistance);
    float warmGate = smoothstep(0.62, 0.92, sin(uTime * 0.19 + vSignal * 11.0) * 0.5 + 0.5);

    vec3 cyan = vec3(0.055, 0.62, 0.92);
    vec3 paleCyan = vec3(0.52, 0.94, 1.0);
    vec3 whiteHot = vec3(0.92, 0.99, 1.0);
    vec3 activityGold = vec3(1.0, 0.48, 0.10);
    vec3 color = mix(cyan, paleCyan, finePattern * 0.13 + vDetail * 0.14 + cyanActive * 0.48);
    color = mix(color, whiteHot, whiteActive * 0.92);
    color = mix(color, activityGold, cyanActive * warmGate * 0.075);

    float alpha = edge * uOpacity * (
      0.46 + finePattern * 0.15 + vDetail * 0.24 + cyanActive * 0.58 + whiteActive * 0.86
    ) * quietPulse;
    float brightness = 0.68 + finePattern * 0.15 + vDetail * 0.22 + cyanActive * 0.98 + whiteActive * 1.88;
    gl_FragColor = vec4(color * brightness, alpha);
  }
`

export const jarvisNodeVertex = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute float aSize;
  attribute float aPhase;
  attribute float aGold;
  varying float vEnergy;
  varying float vGold;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    float pulse = 0.82 + 0.18 * sin(uTime * (0.56 + aPhase * 0.08) + aPhase * 13.0);
    gl_PointSize = min(7.0, aSize * pulse * uPixelRatio * (8.0 / max(0.1, -mvPosition.z)));
    vEnergy = pulse;
    vGold = aGold;
  }
`

export const jarvisNodeFragment = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  varying float vEnergy;
  varying float vGold;

  void main() {
    vec2 point = gl_PointCoord - 0.5;
    float radius = length(point);
    if (radius > 0.5) discard;

    float core = 1.0 - smoothstep(0.04, 0.17, radius);
    float glow = pow(max(0.0, 1.0 - radius * 2.0), 2.4);
    float warmActivity = vGold * smoothstep(0.74, 0.98, sin(uTime * 0.21 + vGold * 9.0) * 0.5 + 0.5);
    vec3 cyan = vec3(0.18, 0.80, 1.0);
    vec3 gold = vec3(1.0, 0.52, 0.12);
    vec3 color = mix(cyan, gold, warmActivity * 0.34);
    color = mix(color, vec3(1.0), core * 0.84);
    gl_FragColor = vec4(
      color * (0.72 + core * 2.2),
      (glow * 0.72 + core) * vEnergy * uOpacity
    );
  }
`
