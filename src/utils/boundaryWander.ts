import type { ComplexPoint, ViewportState } from '@/types/fractal';

export const DEFAULT_WANDER_SPEED = 1.0;
export const MIN_WANDER_SPEED = 0.25;
export const MAX_WANDER_SPEED = 2.5;

const TAU = Math.PI * 2;
const NUM_RING_SAMPLES = 8;
const MAX_ESCAPE_RADIUS = 2.6;

type DetourKind = 'none' | 'reverse' | 'drift-out' | 'drift-in';

interface ViewportFieldProfile {
  centerRe: number;
  centerIm: number;
  scale: number;
  aspect: number;
  maxIter: number;
  minOutside: number;
  contourIter: number;
  baseFloor: number;
  hasBoundary: boolean;
  boundarySeeds: ComplexPoint[];
}

export interface BoundaryWanderState {
  heading: number;
  phase: number;
  mode: 'seeking' | 'cruising';
  seekTarget: ComplexPoint | null;
  baseHandedness: 1 | -1;
  detourKind: DetourKind;
  detourRemaining: number;
  nextDetourCooldown: number;
  stuckSeconds: number;
  anchorPoint: ComplexPoint | null;
  fieldProfile: ViewportFieldProfile | null;
  rawC: ComplexPoint | null;
  midC: ComplexPoint | null;
}

interface MandelbrotSample {
  inside: boolean;
  smoothIter: number;
}

interface BoundsRect {
  minRe: number;
  maxRe: number;
  minIm: number;
  maxIm: number;
}

export function createBoundaryWanderState(initialPoint?: ComplexPoint): BoundaryWanderState {
  return {
    heading: 0.4,
    phase: 0,
    mode: 'cruising',
    seekTarget: null,
    baseHandedness: 1,
    detourKind: 'none',
    detourRemaining: 0,
    nextDetourCooldown: 9 + Math.random() * 5,
    stuckSeconds: 0,
    anchorPoint: initialPoint ? { ...initialPoint } : null,
    fieldProfile: null,
    rawC: initialPoint ? { ...initialPoint } : null,
    midC: initialPoint ? { ...initialPoint } : null,
  };
}

function normalizeAngle(angle: number): number {
  let a = angle % TAU;
  if (a > Math.PI) {
    a -= TAU;
  } else if (a < -Math.PI) {
    a += TAU;
  }
  return a;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function sampleMandelbrot(re: number, im: number, maxIter: number): MandelbrotSample {
  // Fast interior skip: main cardioid & period-2 bulb with conservative margin
  const xm = re - 0.25;
  const im2 = im * im;
  const q = xm * xm + im2;
  if (q * (q + xm) < 0.25 * im2 - 1e-6 || (re + 1.0) * (re + 1.0) + im2 < 0.0625 - 1e-6) {
    return { inside: true, smoothIter: maxIter };
  }

  let zx = 0;
  let zy = 0;
  let zx2 = 0;
  let zy2 = 0;
  let iter = 0;

  while (zx2 + zy2 <= 256.0 && iter < maxIter) {
    zy = 2.0 * zx * zy + im;
    zx = zx2 - zy2 + re;
    zx2 = zx * zx;
    zy2 = zy * zy;
    iter += 1;
  }

  if (iter >= maxIter) {
    return { inside: true, smoothIter: maxIter };
  }

  const mag2 = zx2 + zy2;
  const logZn = Math.log(mag2) * 0.5;
  const nu = Math.log(Math.max(logZn / Math.LN2, 1e-6)) / Math.LN2;
  const smoothIter = Math.max(0, iter + 1 - nu);
  return { inside: false, smoothIter };
}

function getViewportBounds(viewport: ViewportState, aspect: number, marginFactor = 1.0): BoundsRect {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const halfW = safeAspect * viewport.scale * marginFactor;
  const halfH = viewport.scale * marginFactor;
  return {
    minRe: viewport.centerRe - halfW,
    maxRe: viewport.centerRe + halfW,
    minIm: viewport.centerIm - halfH,
    maxIm: viewport.centerIm + halfH,
  };
}

function isInsideBounds(point: ComplexPoint, bounds: BoundsRect): boolean {
  return (
    point.re >= bounds.minRe &&
    point.re <= bounds.maxRe &&
    point.im >= bounds.minIm &&
    point.im <= bounds.maxIm
  );
}

function clampToBounds(point: ComplexPoint, bounds: BoundsRect): ComplexPoint {
  return {
    re: clamp(point.re, bounds.minRe, bounds.maxRe),
    im: clamp(point.im, bounds.minIm, bounds.maxIm),
  };
}

function isSameFieldProfile(
  profile: ViewportFieldProfile | null,
  viewport: ViewportState,
  aspect: number,
  maxIter: number,
): boolean {
  if (!profile) {
    return false;
  }
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  return (
    Math.abs(viewport.centerRe - profile.centerRe) <= profile.scale * 0.02 &&
    Math.abs(viewport.centerIm - profile.centerIm) <= profile.scale * 0.02 &&
    Math.abs(viewport.scale - profile.scale) / profile.scale <= 0.03 &&
    Math.abs(safeAspect - profile.aspect) <= 0.03 &&
    Math.abs(maxIter - profile.maxIter) <= 20
  );
}

function extractBoundaryCrossings(
  grid: { point: ComplexPoint; sample: MandelbrotSample }[][],
  maxIter: number,
  contourIter: number,
  limit = 24,
): ComplexPoint[] {
  const rows = grid.length;
  const cols = rows > 0 ? grid[0].length : 0;
  const isHigh = (s: MandelbrotSample) => s.inside || s.smoothIter >= contourIter;
  const seeds: ComplexPoint[] = [];

  const refineCrossing = (
    a: { point: ComplexPoint; sample: MandelbrotSample },
    b: { point: ComplexPoint; sample: MandelbrotSample },
  ) => {
    const aHigh = isHigh(a.sample);
    const bHigh = isHigh(b.sample);
    if (aHigh === bHigh) {
      return;
    }

    let highPt = aHigh ? a.point : b.point;
    let lowPt = aHigh ? b.point : a.point;

    for (let i = 0; i < 6; i += 1) {
      const mid: ComplexPoint = {
        re: (highPt.re + lowPt.re) * 0.5,
        im: (highPt.im + lowPt.im) * 0.5,
      };
      if (isHigh(sampleMandelbrot(mid.re, mid.im, maxIter))) {
        highPt = mid;
      } else {
        lowPt = mid;
      }
    }

    seeds.push({
      re: (highPt.re + lowPt.re) * 0.5,
      im: (highPt.im + lowPt.im) * 0.5,
    });
  };

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (c + 1 < cols) {
        refineCrossing(grid[r][c], grid[r][c + 1]);
      }
      if (r + 1 < rows) {
        refineCrossing(grid[r][c], grid[r + 1][c]);
      }
    }
  }

  if (seeds.length > limit) {
    const stride = seeds.length / limit;
    const reduced: ComplexPoint[] = [];
    for (let i = 0; i < limit; i += 1) {
      reduced.push(seeds[Math.floor(i * stride)]);
    }
    return reduced;
  }

  return seeds;
}

function analyzeViewportField(
  viewport: ViewportState,
  aspect: number,
  maxIter: number,
): ViewportFieldProfile {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const gridSize = 9;
  const grid: { point: ComplexPoint; sample: MandelbrotSample }[][] = [];
  const outsideIters: number[] = [];
  let hasInside = false;

  for (let row = 0; row < gridSize; row += 1) {
    const line: { point: ComplexPoint; sample: MandelbrotSample }[] = [];
    const fracY = 0.08 + (row / (gridSize - 1)) * 0.84;
    const ny = (1 - fracY) * 2 - 1;
    const im = viewport.centerIm + ny * viewport.scale;

    for (let col = 0; col < gridSize; col += 1) {
      const fracX = 0.08 + (col / (gridSize - 1)) * 0.84;
      const nx = fracX * 2 - 1;
      const re = viewport.centerRe + nx * safeAspect * viewport.scale;
      const sample = sampleMandelbrot(re, im, maxIter);
      if (sample.inside) {
        hasInside = true;
      } else {
        outsideIters.push(sample.smoothIter);
      }
      line.push({ point: { re, im }, sample });
    }
    grid.push(line);
  }

  outsideIters.sort((a, b) => a - b);
  const hasOutside = outsideIters.length > 0;
  const minOutside = hasOutside ? outsideIters[0] : maxIter;
  const percentile = (p: number) => {
    if (!hasOutside) {
      return maxIter;
    }
    const idx = Math.min(outsideIters.length - 1, Math.floor((outsideIters.length - 1) * p));
    return outsideIters[idx];
  };

  const p75Outside = percentile(0.75);
  const p90Outside = percentile(0.9);

  let hasBoundary = false;
  let contourIter = maxIter * 0.5;

  if (hasInside && hasOutside) {
    hasBoundary = true;
    contourIter = Math.min(
      maxIter * 0.85,
      Math.max(p75Outside, minOutside + (maxIter - minOutside) * 0.14),
    );
  } else if (!hasInside && hasOutside) {
    const span = p90Outside - minOutside;
    if (span > Math.max(3, minOutside * 0.08)) {
      hasBoundary = true;
      contourIter = p75Outside;
    }
  }

  const boundarySeeds = hasBoundary
    ? extractBoundaryCrossings(grid, maxIter, contourIter, 24)
    : [];

  return {
    centerRe: viewport.centerRe,
    centerIm: viewport.centerIm,
    scale: viewport.scale,
    aspect: safeAspect,
    maxIter,
    minOutside,
    contourIter,
    baseFloor: Math.max(0, minOutside * 0.9),
    hasBoundary,
    boundarySeeds,
  };
}

function findLocalBoundarySeed(
  center: ComplexPoint,
  radius: number,
  profile: ViewportFieldProfile,
  minDistance = 0,
): ComplexPoint | null {
  const gridSize = 7;
  const grid: { point: ComplexPoint; sample: MandelbrotSample }[][] = [];

  for (let row = 0; row < gridSize; row += 1) {
    const line: { point: ComplexPoint; sample: MandelbrotSample }[] = [];
    const fy = (row / (gridSize - 1)) * 2 - 1;
    const im = center.im + fy * radius;

    for (let col = 0; col < gridSize; col += 1) {
      const fx = (col / (gridSize - 1)) * 2 - 1;
      const re = center.re + fx * radius;
      line.push({
        point: { re, im },
        sample: sampleMandelbrot(re, im, profile.maxIter),
      });
    }
    grid.push(line);
  }

  const localSeeds = extractBoundaryCrossings(grid, profile.maxIter, profile.contourIter, 20);
  if (localSeeds.length > 0) {
    return pickNearestSeed(localSeeds, center, minDistance);
  }
  return pickNearestSeed(profile.boundarySeeds, center, minDistance);
}

function getFieldPotential(sample: MandelbrotSample, profile: ViewportFieldProfile): number {
  const val = sample.inside ? profile.maxIter : sample.smoothIter;
  return Math.log1p(Math.max(0, val - profile.baseFloor));
}

function pickNearestSeed(
  seeds: ComplexPoint[],
  reference: ComplexPoint,
  minDistance = 0,
): ComplexPoint | null {
  if (seeds.length === 0) {
    return null;
  }

  let bestFar: ComplexPoint | null = null;
  let bestFarDist = Infinity;
  let farthest: ComplexPoint = seeds[0];
  let farthestDist = -1;

  for (const seed of seeds) {
    const dist = Math.hypot(seed.re - reference.re, seed.im - reference.im);
    if (dist > farthestDist) {
      farthestDist = dist;
      farthest = seed;
    }
    if (dist >= minDistance && dist < bestFarDist) {
      bestFarDist = dist;
      bestFar = seed;
    }
  }

  return bestFar ?? farthest;
}

function measureRingGradient(
  center: ComplexPoint,
  radius: number,
  profile: ViewportFieldProfile,
): { gx: number; gy: number; gradMag: number; centerPotential: number; centerInside: boolean } {
  const centerSample = sampleMandelbrot(center.re, center.im, profile.maxIter);
  const centerPotential = getFieldPotential(centerSample, profile);

  let sumX = 0;
  let sumY = 0;
  for (let k = 0; k < NUM_RING_SAMPLES; k += 1) {
    const theta = (k / NUM_RING_SAMPLES) * TAU;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const s = sampleMandelbrot(center.re + cosT * radius, center.im + sinT * radius, profile.maxIter);
    const f = getFieldPotential(s, profile);
    sumX += f * cosT;
    sumY += f * sinT;
  }

  const scaleFactor = 1 / (4 * radius);
  const gx = sumX * scaleFactor;
  const gy = sumY * scaleFactor;
  return {
    gx,
    gy,
    gradMag: Math.hypot(gx, gy),
    centerPotential,
    centerInside: centerSample.inside,
  };
}

function measureCrossGradient(
  center: ComplexPoint,
  radius: number,
  profile: ViewportFieldProfile,
): { gx: number; gy: number; gradMag: number } {
  const right = getFieldPotential(
    sampleMandelbrot(center.re + radius, center.im, profile.maxIter),
    profile,
  );
  const left = getFieldPotential(
    sampleMandelbrot(center.re - radius, center.im, profile.maxIter),
    profile,
  );
  const up = getFieldPotential(
    sampleMandelbrot(center.re, center.im + radius, profile.maxIter),
    profile,
  );
  const down = getFieldPotential(
    sampleMandelbrot(center.re, center.im - radius, profile.maxIter),
    profile,
  );

  const gx = (right - left) / (2 * radius);
  const gy = (up - down) / (2 * radius);
  return { gx, gy, gradMag: Math.hypot(gx, gy) };
}

function triggerDetourEvent(state: BoundaryWanderState): void {
  const roll = Math.random();
  if (roll < 0.44) {
    state.detourKind = 'reverse';
    state.detourRemaining = 1.6 + Math.random() * 1.0;
  } else if (roll < 0.74) {
    state.detourKind = 'drift-out';
    state.detourRemaining = 1.0 + Math.random() * 0.8;
  } else {
    state.detourKind = 'drift-in';
    state.detourRemaining = 1.0 + Math.random() * 0.6;
  }
  state.nextDetourCooldown = 10 + Math.random() * 8;
}

export function stepBoundaryWander(
  state: BoundaryWanderState,
  currentC: ComplexPoint,
  viewport: ViewportState,
  aspect: number,
  effectiveMaxIter: number,
  dtSeconds: number,
  speed: number,
): ComplexPoint {
  const dt = Math.min(Math.max(dtSeconds, 0), 0.05);
  if (dt <= 0) {
    return currentC;
  }

  const clampedSpeed = clamp(speed, MIN_WANDER_SPEED, MAX_WANDER_SPEED);
  const maxIter = Math.min(2500, Math.max(120, Math.round(effectiveMaxIter)));

  const viewportChanged = !isSameFieldProfile(state.fieldProfile, viewport, aspect, maxIter);
  if (viewportChanged) {
    state.fieldProfile = analyzeViewportField(viewport, aspect, maxIter);
  }
  const profile = state.fieldProfile!;
  const scale = viewport.scale;
  const viewportBounds = getViewportBounds(viewport, aspect, 1.0);
  const safeViewportBounds = getViewportBounds(viewport, aspect, 0.84);
  const moveSpeed = scale * 0.0275 * clampedSpeed;
  const probeRadius = scale * 0.018;

  state.phase = (state.phase + dt * 0.25 * clampedSpeed) % TAU;

  if (
    !state.rawC ||
    !state.midC ||
    Math.hypot(state.rawC.re - currentC.re, state.rawC.im - currentC.im) > scale * 0.18
  ) {
    state.rawC = { ...currentC };
    state.midC = { ...currentC };
  }

  if (!profile.hasBoundary || profile.boundarySeeds.length === 0) {
    // Viewport has no contour contrast (all deep black or uniform outside): gentle orbit near center
    const orbitRe = viewport.centerRe + Math.cos(state.phase) * scale * 0.22;
    const orbitIm = viewport.centerIm + Math.sin(state.phase * 0.8) * scale * 0.18;
    const dx = orbitRe - currentC.re;
    const dy = orbitIm - currentC.im;
    const dist = Math.hypot(dx, dy);
    const step = moveSpeed * dt;
    const next =
      dist <= step || dist === 0
        ? { re: orbitRe, im: orbitIm }
        : { re: currentC.re + (dx / dist) * step, im: currentC.im + (dy / dist) * step };
    state.rawC = { ...next };
    state.midC = { ...next };
    return next;
  }

  let activeC = state.rawC;
  let midC = state.midC;
  let outC = currentC;

  // When viewport changes (pan, zoom, or preset jump), pull off-screen pins back into the new view
  if (viewportChanged && !isInsideBounds(activeC, viewportBounds)) {
    activeC = clampToBounds(activeC, safeViewportBounds);
    midC = { ...activeC };
    outC = { ...activeC };
    state.rawC = activeC;
    state.midC = midC;
    state.detourKind = 'none';
    state.detourRemaining = 0;
    state.mode = 'seeking';
    state.seekTarget = pickNearestSeed(profile.boundarySeeds, activeC);
    state.stuckSeconds = 0;
  }

  // Safety net if pin ever wanders far outside the Mandelbrot disk (|c| > 2.6)
  if (Math.hypot(activeC.re, activeC.im) > MAX_ESCAPE_RADIUS) {
    state.detourKind = 'none';
    state.detourRemaining = 0;
    state.mode = 'seeking';
    state.seekTarget = pickNearestSeed(profile.boundarySeeds, activeC);
    state.stuckSeconds = 0;
  }

  // Handle seeking mode: fly smoothly toward target boundary seed (unconstrained by screen edges)
  if (state.mode === 'seeking') {
    if (!state.seekTarget) {
      state.seekTarget = findLocalBoundarySeed(activeC, scale * 0.45, profile);
    }

    if (!state.seekTarget) {
      state.mode = 'cruising';
      state.rawC = activeC;
      return activeC;
    }

    const dx = state.seekTarget.re - activeC.re;
    const dy = state.seekTarget.im - activeC.im;
    const dist = Math.hypot(dx, dy);
    const seekSpeed = scale * 0.22 * clampedSpeed;

    if (dist <= Math.max(seekSpeed * dt * 1.5, probeRadius * 1.2)) {
      const arrived = { ...state.seekTarget };
      state.mode = 'cruising';
      state.seekTarget = null;
      state.stuckSeconds = 0;
      state.anchorPoint = arrived;

      const g = measureRingGradient(arrived, probeRadius, profile);
      if (g.gradMag * probeRadius >= 0.015) {
        const nx = g.gx / g.gradMag;
        const ny = g.gy / g.gradMag;
        state.heading = Math.atan2(nx * state.baseHandedness, -ny * state.baseHandedness);
      } else {
        state.heading = Math.atan2(dy, dx);
      }
      state.rawC = arrived;
      activeC = arrived;
    } else {
      state.heading = Math.atan2(dy, dx);
      const nextSeek: ComplexPoint = {
        re: activeC.re + (dx / dist) * seekSpeed * dt,
        im: activeC.im + (dy / dist) * seekSpeed * dt,
      };
      state.rawC = nextSeek;
      const filterAlpha = 1 - Math.exp(-dt * 18.0);
      const nextMid = {
        re: midC.re + (nextSeek.re - midC.re) * filterAlpha,
        im: midC.im + (nextSeek.im - midC.im) * filterAlpha,
      };
      state.midC = nextMid;
      return {
        re: outC.re + (nextMid.re - outC.re) * filterAlpha,
        im: outC.im + (nextMid.im - outC.im) * filterAlpha,
      };
    }
  }

  // Manage whimsical detour timer (reverse / drift-out / drift-in)
  if (state.detourRemaining > 0) {
    state.detourRemaining -= dt;
    if (state.detourRemaining <= 0) {
      state.detourRemaining = 0;
      state.detourKind = 'none';
    }
  } else {
    state.nextDetourCooldown -= dt;
    if (state.nextDetourCooldown <= 0) {
      triggerDetourEvent(state);
    }
  }

  // Tight local gradient at rSmall = scale * 0.018 (works identically off-screen)
  const ring = measureRingGradient(activeC, probeRadius, profile);
  let gx = ring.gx;
  let gy = ring.gy;
  let gradMag = ring.gradMag;
  let gradValid = gradMag * probeRadius >= 0.015;

  if (!gradValid) {
    const wideRadius = probeRadius * 3.0;
    const cross = measureCrossGradient(activeC, wideRadius, profile);
    if (cross.gradMag * wideRadius >= 0.015) {
      gx = cross.gx;
      gy = cross.gy;
      gradMag = cross.gradMag;
      gradValid = true;
    }
  }

  if (!gradValid) {
    // Lost gradient (flat interior or outer plain): find nearest local boundary first, else viewport seed
    state.detourKind = 'none';
    state.detourRemaining = 0;
    state.mode = 'seeking';
    state.seekTarget = findLocalBoundarySeed(activeC, scale * 0.45, profile);
    state.stuckSeconds = 0;
    return outC;
  }

  let nx = gx / gradMag;
  let ny = gy / gradMag;

  const activeHandedness =
    state.detourKind === 'reverse' && state.detourRemaining > 0
      ? -state.baseHandedness
      : state.baseHandedness;

  let tx = -ny * activeHandedness;
  let ty = nx * activeHandedness;

  // Pinpoint fallback ONLY when small-radius tangent abruptly reverses >= ~115° at narrow protrusions
  let bypassProtrusion = false;
  if (state.detourKind === 'none') {
    const curDirX = Math.cos(state.heading);
    const curDirY = Math.sin(state.heading);
    const dot = tx * curDirX + ty * curDirY;
    if (dot < -0.42) {
      const rFallback = scale * 0.045;
      const fb = measureCrossGradient(activeC, rFallback, profile);
      if (fb.gradMag * rFallback >= 0.015) {
        const fbNx = fb.gx / fb.gradMag;
        const fbNy = fb.gy / fb.gradMag;
        const fbTx = -fbNy * activeHandedness;
        const fbTy = fbNx * activeHandedness;
        if (fbTx * curDirX + fbTy * curDirY >= -0.25) {
          nx = fbNx;
          ny = fbNy;
          tx = fbTx;
          ty = fbTy;
        } else {
          bypassProtrusion = true;
        }
      } else {
        bypassProtrusion = true;
      }
    }
  }

  // Evaluate contour error directly at center point for tight boundary hugging
  const targetIter = clamp(
    profile.contourIter * (0.97 + 0.05 * Math.sin(state.phase)),
    profile.minOutside + 1,
    profile.maxIter * 0.9,
  );
  const fTarget = Math.log1p(Math.max(1, targetIter - profile.baseFloor));
  const err = fTarget - ring.centerPotential;

  let normalWeight: number;
  if (bypassProtrusion) {
    normalWeight = -0.3;
  } else if (state.detourKind === 'drift-out' && state.detourRemaining > 0) {
    normalWeight = err > 1.35 ? -0.1 : -0.9;
  } else if (state.detourKind === 'drift-in' && state.detourRemaining > 0) {
    normalWeight = ring.centerInside ? 0.1 : 0.8;
  } else {
    normalWeight = clamp(err * 2.8, -3.2, 3.2);
  }

  const steerX = bypassProtrusion
    ? Math.cos(state.heading) + normalWeight * nx * 0.35
    : tx + normalWeight * nx;
  const steerY = bypassProtrusion
    ? Math.sin(state.heading) + normalWeight * ny * 0.35
    : ty + normalWeight * ny;

  const desiredAngle = Math.atan2(steerY, steerX);
  const turn = 1 - Math.exp(-dt * 11.0);
  state.heading = normalizeAngle(state.heading + normalizeAngle(desiredAngle - state.heading) * turn);

  const step = moveSpeed * dt;
  const normalPull =
    state.detourKind === 'none' && !bypassProtrusion
      ? clamp(err * 0.25, -0.4, 0.4) * step
      : 0;

  const nextRaw: ComplexPoint = {
    re: activeC.re + Math.cos(state.heading) * step + nx * normalPull,
    im: activeC.im + Math.sin(state.heading) * step + ny * normalPull,
  };
  state.rawC = nextRaw;

  // Lightweight 2-stage filter (rawC -> midC -> outC) gives C1-smooth output while hugging rawC closely
  const filterAlpha = 1 - Math.exp(-dt * 6.2);
  const nextMid = {
    re: midC.re + (nextRaw.re - midC.re) * filterAlpha,
    im: midC.im + (nextRaw.im - midC.im) * filterAlpha,
  };
  state.midC = nextMid;
  const nextOut: ComplexPoint = {
    re: outC.re + (nextMid.re - outC.re) * filterAlpha,
    im: outC.im + (nextMid.im - outC.im) * filterAlpha,
  };

  // Stuck detection on output position (searches locally first, even off-screen)
  if (!state.anchorPoint) {
    state.anchorPoint = nextOut;
    state.stuckSeconds = 0;
  } else if (
    Math.hypot(nextOut.re - state.anchorPoint.re, nextOut.im - state.anchorPoint.im) >=
    scale * 0.015
  ) {
    state.anchorPoint = nextOut;
    state.stuckSeconds = 0;
  } else {
    state.stuckSeconds += dt;
    if (state.stuckSeconds >= 4.5 / Math.max(0.25, clampedSpeed)) {
      state.detourKind = 'none';
      state.detourRemaining = 0;
      state.stuckSeconds = 0;
      state.anchorPoint = nextOut;
      const escapeTarget = findLocalBoundarySeed(
        nextOut,
        scale * 0.45,
        profile,
        scale * 0.18,
      );
      if (escapeTarget) {
        state.mode = 'seeking';
        state.seekTarget = escapeTarget;
      } else {
        state.baseHandedness = state.baseHandedness === 1 ? -1 : 1;
        state.heading = normalizeAngle(state.heading + Math.PI * 0.75);
      }
    }
  }

  return nextOut;
}
