export const graphLineVertex = /* glsl */ `
  attribute float aProgress;
  attribute float aEdgeSeed;
  attribute float aPulsePosition;
  attribute float aPulseStrength;
  attribute float aVisibility;
  varying float vProgress;
  varying float vEdgeSeed;
  varying float vPulsePosition;
  varying float vPulseStrength;
  varying float vVisibility;
  varying float vDepth;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    vProgress = aProgress;
    vEdgeSeed = aEdgeSeed;
    vPulsePosition = aPulsePosition;
    vPulseStrength = aPulseStrength;
    vVisibility = aVisibility;
    float innerMask = 1.0 - smoothstep(0.18, 0.24, length(position));
    float globalDepth = smoothstep(-0.52, 0.52, position.z);
    float innerDepth = smoothstep(-0.13, 0.13, position.z);
    vDepth = mix(globalDepth, innerDepth, innerMask);
  }
`

export const graphLineFragment = /* glsl */ `
  uniform float uTime;
  uniform float uLayerOpacity;
  varying float vProgress;
  varying float vEdgeSeed;
  varying float vPulsePosition;
  varying float vPulseStrength;
  varying float vVisibility;
  varying float vDepth;

  void main() {
    if (vVisibility < 0.5) discard;
    vec3 amber = vec3(1.0, 0.31, 0.035);
    vec3 gold = vec3(1.0, 0.58, 0.12);
    vec3 warmWhite = vec3(1.0, 0.94, 0.78);
    vec3 cyan = vec3(0.045, 0.82, 1.15);

    float goldOnly = 1.0 - step(-0.5, vEdgeSeed);
    float edgeSeed = max(vEdgeSeed, 0.0);
    float shifted = clamp(vProgress + (edgeSeed - 0.5) * 0.20, 0.0, 1.0);
    vec3 warm = mix(amber, gold, smoothstep(0.0, 0.18, shifted));
    vec3 color = mix(warm, warmWhite, smoothstep(0.30, 0.58, shifted));
    color = mix(color, cyan, smoothstep(0.68, 0.92, shifted));
    color = mix(color, gold, goldOnly);

    float independentPulse = 0.72 + 0.28 * sin(uTime * (0.32 + edgeSeed * 0.31) + edgeSeed * 51.0);
    float pulseDistance = abs(vProgress - vPulsePosition);
    float travellingPulse = exp(-pow(pulseDistance * 31.0, 2.0)) * vPulseStrength;
    vec3 pulseHighlight = mix(vec3(1.0, 0.98, 0.90), vec3(1.0, 0.68, 0.16), goldOnly);
    color = mix(color, pulseHighlight, travellingPulse * 0.88);

    float depthLight = mix(0.50, 1.0, vDepth);
    float alpha = (0.22 + 0.25 * independentPulse) * depthLight + travellingPulse * 0.70;
    gl_FragColor = vec4(
      color * (0.82 + independentPulse * 0.48 + travellingPulse * 2.0) * mix(0.82, 1.0, uLayerOpacity),
      alpha * uLayerOpacity
    );
  }
`

export const graphNodeGlowVertex = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uLayerOpacity;
  attribute float aSize;
  attribute float aImportance;
  attribute float aActivity;
  attribute float aColorMix;
  varying float vImportance;
  varying float vActivity;
  varying float vColorMix;
  varying float vDepth;
  varying float vCenterPulse;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    float breathe = 0.91 + 0.09 * sin(uTime * (0.42 + aImportance * 0.28) + aColorMix * 37.0);
    float innerMask = 1.0 - smoothstep(0.18, 0.24, length(position));
    float globalDepth = smoothstep(-0.52, 0.52, position.z);
    float innerDepth = smoothstep(-0.13, 0.13, position.z);
    float nodeDepth = mix(globalDepth, innerDepth, innerMask);
    float depthScale = mix(0.76, 1.18, nodeDepth);
    float centerMask = smoothstep(1.0, 1.12, aImportance);
    float heartbeat = pow(max(0.0, sin(uTime * 1.12)), 7.0);
    float centerPulse = 1.0 + centerMask * (0.06 + heartbeat * 0.20);
    float pointLimit = mix(21.0, 34.0, centerMask);
    gl_PointSize = min(
      pointLimit,
      aSize * uPixelRatio * (12.0 / -mvPosition.z) * breathe * depthScale * (1.0 + aActivity * 0.85) * centerPulse
    );
    vImportance = aImportance;
    vActivity = aActivity;
    vColorMix = aColorMix;
    vDepth = nodeDepth;
    vCenterPulse = centerMask * (0.35 + heartbeat * 0.55);
  }
`

export const graphNodeGlowFragment = /* glsl */ `
  uniform float uLayerOpacity;
  varying float vImportance;
  varying float vActivity;
  varying float vColorMix;
  varying float vDepth;
  varying float vCenterPulse;

  void main() {
    float radius = length(gl_PointCoord - 0.5);
    if (radius > 0.5) discard;
    float halo = pow(smoothstep(0.5, 0.0, radius), 1.42);
    float core = smoothstep(0.145, 0.0, radius);
    vec3 gold = vec3(1.0, 0.48, 0.055);
    vec3 cyan = vec3(0.045, 0.84, 1.16);
    vec3 color = mix(gold, cyan, smoothstep(0.72, 0.94, vColorMix));
    color = mix(color, vec3(1.0, 0.97, 0.84), core * (0.72 + vActivity * 0.28));
    float energy = 1.10 + vImportance * 0.72 + vActivity * 1.65 + vCenterPulse * 1.85;
    float depth = mix(0.64, 1.0, vDepth);
    gl_FragColor = vec4(
      color * energy * mix(0.82, 1.0, uLayerOpacity),
      halo * depth * (0.82 + vImportance * 0.18 + vActivity * 0.24 + vCenterPulse * 0.42) * uLayerOpacity
    );
  }
`

export const graphPulseVertex = /* glsl */ `
  uniform float uPixelRatio;
  attribute float aSize;
  attribute float aStrength;
  attribute float aColorMix;
  varying float vStrength;
  varying float vColorMix;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = min(15.0, aSize * uPixelRatio * (8.0 / -mvPosition.z) * aStrength);
    vStrength = aStrength;
    vColorMix = aColorMix;
  }
`

export const graphPulseFragment = /* glsl */ `
  varying float vStrength;
  varying float vColorMix;

  void main() {
    float radius = length(gl_PointCoord - 0.5);
    if (radius > 0.5) discard;
    float glow = pow(smoothstep(0.5, 0.0, radius), 1.75);
    vec3 gold = vec3(1.0, 0.62, 0.12);
    vec3 cyan = vec3(0.10, 0.80, 1.0);
    vec3 color = mix(gold, cyan, smoothstep(0.45, 0.90, vColorMix));
    color = mix(color, vec3(1.0, 0.98, 0.90), smoothstep(0.20, 0.0, radius));
    gl_FragColor = vec4(color * (1.4 + vStrength * 1.8), glow * vStrength);
  }
`

export const outerSparkVertex = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute float aSeed;
  attribute float aSize;
  attribute float aReach;
  attribute vec3 aDirection;
  varying float vStrength;
  varying float vHeat;
  varying float vDepth;
  varying float vFlight;
  varying vec2 vScreenDirection;

  void main() {
    float azimuth = atan(position.y, position.x);
    float regionPhase = floor(((azimuth + 3.14159265) / 6.2831853) * 6.0) / 6.0;
    float cycle = fract(uTime * (0.145 + aSeed * 0.022) + regionPhase + aSeed * 0.085);
    float ignition = smoothstep(0.0, 0.035, cycle);
    float decay = 1.0 - smoothstep(0.24, 0.58, cycle);
    float strength = ignition * decay;
    float flight = clamp(cycle / 0.58, 0.0, 1.0);
    float acceleration = flight * flight;

    vec3 p = position + aDirection * aReach * acceleration;
    p += normalize(position) * sin(uTime * 2.1 + aSeed * 61.0) * 0.0055 * strength;
    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    vec4 directionPosition = modelViewMatrix * vec4(p + aDirection * 0.055, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    vec4 clipPosition = projectionMatrix * mvPosition;
    vec4 clipDirection = projectionMatrix * directionPosition;
    vec2 screenDirection = clipDirection.xy / clipDirection.w - clipPosition.xy / clipPosition.w;
    vScreenDirection = length(screenDirection) > 0.00001
      ? normalize(screenDirection)
      : vec2(1.0, 0.0);

    float depthScale = mix(0.38, 1.0, smoothstep(-0.58, 0.58, p.z));
    gl_PointSize = min(
      aSize * (0.62 + strength * 3.15) * uPixelRatio * (2.2 / max(0.12, -mvPosition.z)),
      15.0 * uPixelRatio
    );
    vStrength = strength;
    vHeat = 1.0 - smoothstep(0.035, 0.30, cycle);
    vDepth = depthScale;
    vFlight = flight;
  }
`

export const outerSparkFragment = /* glsl */ `
  varying float vStrength;
  varying float vHeat;
  varying float vDepth;
  varying float vFlight;
  varying vec2 vScreenDirection;

  void main() {
    vec2 centered = gl_PointCoord - 0.5;
    vec2 direction = normalize(vScreenDirection);
    vec2 perpendicular = vec2(-direction.y, direction.x);
    vec2 local = vec2(dot(centered, direction), dot(centered, perpendicular));

    float headDistance = length(vec2((local.x - 0.17) * 1.20, local.y * 3.8));
    float headGlow = smoothstep(0.42, 0.0, headDistance);
    float hotCore = smoothstep(0.15, 0.0, headDistance);
    float tailWindow = smoothstep(-0.50, -0.32, local.x) * (1.0 - smoothstep(0.06, 0.24, local.x));
    float tail = exp(-abs(local.y) * (15.0 - vFlight * 4.0)) * tailWindow;
    float sideGlow = exp(-abs(local.y) * 7.5) * tailWindow * 0.25;
    float alpha = (headGlow * 0.58 + hotCore + tail * 0.78 + sideGlow) * vStrength * vDepth;
    if (alpha < 0.012) discard;

    vec3 amber = vec3(1.0, 0.22, 0.012);
    vec3 gold = vec3(1.0, 0.60, 0.10);
    vec3 whiteHot = vec3(1.0, 0.96, 0.78);
    vec3 color = mix(amber, gold, max(headGlow, tail * 0.70));
    color = mix(color, whiteHot, max(hotCore, vHeat * 0.72));
    gl_FragColor = vec4(color * (0.92 + hotCore * 1.85 + vHeat * 0.88 + tail * 0.35), alpha);
  }
`
