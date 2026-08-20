import { noiseGLSL } from './noise'

export const shellVertex = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  varying float vField;
  varying float vRidge;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;
  ${noiseGLSL}

  void main() {
    vec3 p = position;
    vec3 flow = vec3(uTime * 0.10, -uTime * 0.075, uTime * 0.057) + uPhase;
    float broad = fbm(p * 1.65 + flow);
    float ridge = fbm(p * 4.4 - flow.yzx * 1.7 + broad * 0.7);
    float directional = sin(p.y * 3.4 + uTime * 0.38) * 0.010 + sin(p.x * 5.2 - uTime * 0.27) * 0.006;
    float displacement = broad * 0.055 + ridge * 0.022 + directional;
    vec3 transformed = p + normal * displacement;

    vec4 worldPosition = modelMatrix * vec4(transformed, 1.0);
    vWorldPosition = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vField = broad;
    vRidge = ridge;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`

export const shellFragment = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uColor;
  varying float vField;
  varying float vRidge;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;
  ${noiseGLSL}

  void main() {
    vec3 viewDirection = normalize(cameraPosition - vWorldPosition);
    float rim = pow(1.0 - abs(dot(normalize(vWorldNormal), viewDirection)), 2.35);
    float flow = fbm(vWorldPosition * 3.0 + vec3(-uTime * 0.09, uTime * 0.12, uTime * 0.075));
    float membrane = smoothstep(0.15, 0.62, vField + flow * 0.7);
    float threads = pow(1.0 - abs(sin((vRidge + flow) * 11.0)), 11.0);
    float breakup = smoothstep(-0.16, 0.35, flow + vField * 0.65);

    float alpha = uOpacity * (rim * (0.34 + breakup * 0.72) + membrane * 0.16 + threads * 0.36);
    if (alpha < 0.012) discard;
    vec3 color = uColor * (0.45 + membrane * 0.65 + rim * 1.35);
    color += vec3(0.32, 0.76, 1.0) * threads * 1.6;
    gl_FragColor = vec4(color, alpha);
  }
`

export const haloVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

export const middlePlasmaVertex = /* glsl */ `
  varying vec3 vWorldPosition;
  varying vec3 vVolumeCenter;

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPosition.xyz;
    vVolumeCenter = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`

export const middlePlasmaFragment = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPosition;
  varying vec3 vVolumeCenter;
  ${noiseGLSL}

  float plasmaFbm(vec3 p) {
    float value = noise3(p) * 0.58;
    value += noise3(p * 2.03 + vec3(7.1, -3.7, 2.9)) * 0.28;
    value += noise3(p * 4.11 + vec3(-1.8, 5.3, 9.2)) * 0.14;
    return value;
  }

  mat2 rotate2d(float angle) {
    float sine = sin(angle);
    float cosine = cos(angle);
    return mat2(cosine, -sine, sine, cosine);
  }

  float magneticGuide(
    vec3 p,
    vec3 radial,
    float span,
    float height,
    float width,
    float seed,
    float turbulenceNoise
  ) {
    vec3 tangent = normalize(vec3(-radial.y, radial.x, 0.0));
    tangent *= seed > 0.5 ? -1.0 : 1.0;
    vec3 depthAxis = normalize(cross(radial, tangent));
    float x = dot(p, tangent);
    float y = dot(p, radial) - 0.72;
    float z = dot(p, depthAxis);
    float progress = x / span;
    float clampedProgress = clamp(progress, 0.0, 1.0);
    float pathMask = smoothstep(-0.08, 0.025, progress) * (1.0 - smoothstep(0.84, 1.06, progress));
    float arcAngle = 1.62 + seed * 0.72;
    float rise = max(0.0, sin(clampedProgress * arcAngle));
    float arch = height * rise * (0.90 + seed * 0.18);

    float localFlow = turbulenceNoise + sin(dot(p, vec3(8.7, 11.3, 6.9)) + seed * 19.0 - uTime * 0.42) * 0.18;
    float turbulence = localFlow * (0.030 + clampedProgress * 0.030);
    float curl = rise * (
      sin(clampedProgress * (3.0 + seed * 1.8) + seed * 8.0 + uTime * 0.11) * height * 0.18 +
      clampedProgress * height * (seed - 0.44) * 0.22
    );
    float rootZone = 1.0 - smoothstep(0.0, 0.18, clampedProgress);
    float taper = mix(1.0, 0.42, pow(clampedProgress, 0.82));
    float effectiveWidth = width * taper * (1.0 + rootZone * 0.14);
    float distanceToField = length(vec2(y - arch + turbulence, (z - curl) * 0.78 + turbulence * 0.48));
    float softVolume = exp(-distanceToField * distanceToField / (effectiveWidth * effectiveWidth));

    float sectionPattern = 0.5 + 0.5 * sin(
      clampedProgress * (8.0 + seed * 4.0) + seed * 17.0 + localFlow * 3.6 - uTime * 0.13
    );
    float brokenSections = smoothstep(0.30, 0.76, sectionPattern + localFlow * 0.26);
    float continuity = mix(0.50 + brokenSections * 0.50, 1.0, rootZone * 0.68);
    float brokenEdge = smoothstep(-0.24, 0.32, localFlow);
    float tipFade = 1.0 - smoothstep(0.62, 1.0, clampedProgress);
    return softVolume * pathMask * tipFade * continuity * (0.50 + brokenEdge * 0.66);
  }

  float tongueLifecycle(float phase, float speed) {
    float cycle = fract(uTime * speed + phase);
    float emerge = smoothstep(0.0, 0.16, cycle);
    float decay = 1.0 - smoothstep(0.54, 0.88, cycle);
    return 0.14 + emerge * decay * 0.86;
  }

  float plasmaTongue(
    vec3 p,
    vec3 radial,
    float height,
    float width,
    float seed,
    float turbulenceNoise
  ) {
    vec3 tangent = normalize(vec3(-radial.y, radial.x, 0.0));
    vec3 depthAxis = normalize(cross(radial, tangent));
    float outward = dot(p, radial) - 0.72;
    float progress = outward / height;
    float clampedProgress = clamp(progress, 0.0, 1.0);
    float pathMask = smoothstep(-0.10, 0.035, progress) * (1.0 - smoothstep(0.58, 1.02, progress));
    float side = dot(p, tangent);
    float depth = dot(p, depthAxis);
    float flow = turbulenceNoise + sin(dot(p, vec3(9.7, 12.3, 7.1)) + seed * 37.0 - uTime * 0.48) * 0.18;
    float curlSide = sin(clampedProgress * (2.5 + seed * 1.8) + seed * 9.0) * height * 0.18 * clampedProgress;
    float curlDepth = cos(clampedProgress * (3.1 + seed) + seed * 13.0) * height * 0.12 * clampedProgress;
    float taper = mix(0.92, 0.22, pow(clampedProgress, 0.72));
    float widthNoise = 0.72 + 0.28 * sin(clampedProgress * 13.0 + seed * 23.0 + flow * 4.0);
    float effectiveWidth = width * taper * widthNoise;
    vec2 fieldOffset = vec2(
      side - curlSide + flow * 0.020,
      depth - curlDepth + flow * 0.015
    );
    float split = effectiveWidth * 0.38 * smoothstep(0.18, 0.72, clampedProgress);
    vec2 splitDirection = normalize(vec2(
      sin(seed * 17.0 + clampedProgress * 4.0),
      cos(seed * 13.0 - clampedProgress * 3.0)
    ));
    float coreDistance = length(vec2(fieldOffset.x * 1.28, fieldOffset.y * 0.82));
    float firstWispDistance = length(fieldOffset - splitDirection * split);
    float secondWispDistance = length(fieldOffset + splitDirection * split * 0.72);
    float core = exp(-coreDistance * coreDistance / max(0.0001, effectiveWidth * effectiveWidth * 0.66));
    float firstWisp = exp(-firstWispDistance * firstWispDistance / max(0.0001, effectiveWidth * effectiveWidth * 0.34));
    float secondWisp = exp(-secondWispDistance * secondWispDistance / max(0.0001, effectiveWidth * effectiveWidth * 0.26));
    float haze = exp(-coreDistance * coreDistance / max(0.0001, effectiveWidth * effectiveWidth * 2.4));
    float erosion = 0.22 + smoothstep(-0.08, 0.34, flow + sin(clampedProgress * 18.0 + seed * 29.0) * 0.20) * 0.78;
    float body = (core * 0.34 + firstWisp * 0.46 + secondWisp * 0.30 + haze * 0.12) * erosion;
    return body * pathMask;
  }

  vec3 plasmaField(vec3 p) {
    // Rotate the density field itself, not the proxy sphere or the locked
    // Inner Core. Layered non-uniform axes keep the motion organic.
    float yaw = uTime * 0.105 + sin(uTime * 0.17) * 0.16;
    float pitch = sin(uTime * 0.115 + 0.7) * 0.20;
    float roll = sin(uTime * 0.083 - 1.1) * 0.11;
    p.xz = rotate2d(yaw) * p.xz;
    p.yz = rotate2d(pitch) * p.yz;
    p.xy = rotate2d(roll) * p.xy;

    float radius = length(p);
    vec3 direction = p / max(radius, 0.001);
    float outside = max(radius - 0.72, 0.0);
    float volumeMask = smoothstep(0.65, 0.72, radius) * (1.0 - smoothstep(1.04, 1.12, radius));

    vec3 drift = vec3(uTime * 0.055, -uTime * 0.041, uTime * 0.033);
    float broadNoise = plasmaFbm(direction * 3.2 + p * 1.35 + drift);
    vec3 warp = vec3(
      noise3(p * 2.9 + drift + 13.1),
      noise3(p * 3.1 - drift.yzx + 37.4),
      noise3(p * 2.7 + drift.zxy + 71.8)
    );
    float fineNoise = plasmaFbm((p + warp * 0.12) * 6.4 - drift * 2.2);

    float surface = exp(-abs(radius - (0.725 + broadNoise * 0.035)) * 25.0);
    surface *= smoothstep(0.04, 0.36, fineNoise + broadNoise * 0.65);

    float coronaCells = smoothstep(0.08, 0.43, broadNoise * 0.82 + fineNoise * 0.55);
    float corona = coronaCells * exp(-outside * 6.2) * (0.45 + 0.55 * smoothstep(-0.35, 0.35, fineNoise));

    float loops = 0.0;
    loops += magneticGuide(p, normalize(vec3( 0.96,  0.26,  0.03)), 0.20, 0.16, 0.048, 0.13, fineNoise);
    loops += magneticGuide(p, normalize(vec3(-0.72,  0.69, -0.06)), 0.17, 0.105, 0.041, 0.37, fineNoise);
    loops += magneticGuide(p, normalize(vec3(-0.22, -0.97,  0.08)), 0.24, 0.22, 0.052, 0.61, fineNoise);
    loops += magneticGuide(p, normalize(vec3( 0.58, -0.80, -0.13)), 0.145, 0.082, 0.037, 0.82, fineNoise);
    loops += magneticGuide(p, normalize(vec3( 0.10,  0.98,  0.16)), 0.19, 0.135, 0.044, 0.94, fineNoise);

    float tongues = 0.0;
    tongues += plasmaTongue(p, normalize(vec3( 0.57,  0.80,  0.12)), 0.175, 0.047, 0.11, fineNoise) * tongueLifecycle(0.05, 0.074) * 1.12;
    tongues += plasmaTongue(p, normalize(vec3(-0.36,  0.92, -0.09)), 0.112, 0.037, 0.29, fineNoise) * tongueLifecycle(0.18, 0.119) * 0.82;
    tongues += plasmaTongue(p, normalize(vec3(-0.96, -0.08,  0.15)), 0.142, 0.043, 0.44, fineNoise) * tongueLifecycle(0.31, 0.088) * 1.00;
    tongues += plasmaTongue(p, normalize(vec3(-0.54, -0.82, -0.12)), 0.078, 0.031, 0.63, fineNoise) * tongueLifecycle(0.43, 0.142) * 0.68;
    tongues += plasmaTongue(p, normalize(vec3( 0.32, -0.93,  0.10)), 0.128, 0.040, 0.78, fineNoise) * tongueLifecycle(0.55, 0.099) * 0.94;
    tongues += plasmaTongue(p, normalize(vec3( 0.94, -0.24, -0.16)), 0.092, 0.034, 0.91, fineNoise) * tongueLifecycle(0.66, 0.128) * 0.76;
    tongues += plasmaTongue(p, normalize(vec3( 0.82,  0.34, -0.22)), 0.058, 0.028, 0.18, fineNoise) * tongueLifecycle(0.76, 0.151) * 0.58;
    tongues += plasmaTongue(p, normalize(vec3(-0.76,  0.39,  0.27)), 0.155, 0.045, 0.52, fineNoise) * tongueLifecycle(0.84, 0.081) * 1.06;
    tongues += plasmaTongue(p, normalize(vec3(-0.17, -0.67,  0.72)), 0.105, 0.036, 0.70, fineNoise) * tongueLifecycle(0.92, 0.111) * 0.86;
    tongues += plasmaTongue(p, normalize(vec3( 0.12,  0.48,  0.86)), 0.070, 0.030, 0.97, fineNoise) * tongueLifecycle(0.99, 0.137) * 0.64;

    float pulse = 0.82 + 0.18 * sin(uTime * 0.78 + broadNoise * 8.0 + radius * 13.0);
    float tongueDensity = volumeMask * tongues;
    float density = volumeMask * pulse * (surface * 0.30 + corona * 0.36 + loops * 1.16) + tongueDensity * 0.82;
    float heatBreakup = 0.38 + smoothstep(-0.02, 0.34, fineNoise + broadNoise * 0.22) * 0.62;
    float heat = volumeMask * (surface * 0.16 + loops * exp(-outside * 10.5) * 0.58 * heatBreakup);
    return vec3(density, heat, tongueDensity);
  }

  void main() {
    vec3 rayOrigin = cameraPosition - vVolumeCenter;
    vec3 rayDirection = normalize(vWorldPosition - cameraPosition);
    float boundRadius = length(vWorldPosition - vVolumeCenter);
    float projection = dot(rayOrigin, rayDirection);
    float discriminant = projection * projection - (dot(rayOrigin, rayOrigin) - boundRadius * boundRadius);
    if (discriminant <= 0.0) discard;

    float root = sqrt(discriminant);
    float nearDistance = max(0.0, -projection - root);
    float farDistance = -projection + root;
    float stepSize = (farDistance - nearDistance) / 40.0;
    float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    float travel = nearDistance + stepSize * jitter;

    vec3 accumulated = vec3(0.0);
    float transmittance = 1.0;
    for (int stepIndex = 0; stepIndex < 40; stepIndex++) {
      vec3 samplePosition = rayOrigin + rayDirection * travel;
      vec3 field = plasmaField(samplePosition);
      float absorption = clamp(field.x * stepSize * 5.4, 0.0, 0.24);

      vec3 deepEmber = vec3(0.12, 0.014, 0.001);
      vec3 amber = vec3(0.92, 0.23, 0.012);
      vec3 gold = vec3(1.0, 0.61, 0.085);
      vec3 whiteHot = vec3(1.0, 0.95, 0.80);
      vec3 cyan = vec3(0.025, 0.58, 0.88);
      vec3 plasmaColor = mix(deepEmber, amber, smoothstep(0.015, 0.25, field.x));
      plasmaColor = mix(plasmaColor, gold, smoothstep(0.08, 0.48, field.x) * 0.72);
      plasmaColor = mix(plasmaColor, whiteHot, smoothstep(0.68, 1.26, field.y));
      plasmaColor = mix(plasmaColor, cyan, clamp(field.z * 1.42, 0.0, 0.88));

      accumulated += transmittance * plasmaColor * absorption * (1.22 + field.x * 1.35 + field.y * 0.82 + field.z * 1.25);
      transmittance *= 1.0 - absorption;
      travel += stepSize;
      if (travel > farDistance || transmittance < 0.05) break;
    }

    float alpha = clamp(1.0 - transmittance, 0.0, 0.86);
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(accumulated, alpha);
  }
`

export const haloFragment = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform vec3 uColor;
  varying vec2 vUv;
  ${noiseGLSL}

  void main() {
    vec2 centered = vUv - 0.5;
    float distanceFromCenter = length(centered);
    float cloud = fbm(vec3(centered * 5.2, uTime * 0.12));
    float breath = 0.94 + sin(uTime * 1.7 + cloud * 2.0) * 0.06;
    float radial = smoothstep(0.5 * breath, 0.0, distanceFromCenter);
    radial = pow(radial, 2.2) * (0.72 + cloud * 0.32);
    gl_FragColor = vec4(uColor * radial * uIntensity, radial * 0.56);
  }
`
