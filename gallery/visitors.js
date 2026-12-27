// The people in the gallery: four clay figures (our own models) that stroll, stop in front of a piece, look, and move on.
// They are walked by foot placement: a foot that is down stays exactly where it landed. the first people slid over
// the floor with stiff legs, and that is what made them look wrong.
import * as THREE from 'three';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), ramp = (y, a, b) => ease((y - a) / (b - a));
const HIP = 0.93, KNEE = 0.49, ANK = 0.09;

// per figure: neck band, how far the head may turn, walking speed, steps per second (both feet), each leg's own stance in the model
export const FIGURES = {
  coat:    { col: 0x9a8f7f, neck: [1.54, 1.60], head: 0.38, v: 0.66, f: 0.72, hem: 0.46, cloth: 0.74, R: { x: -.055, z: -.018, yaw: -4 }, L: { x: .057, z: -.018, yaw: 0 } },
  sweater: { col: 0x5d6852, neck: [1.55, 1.63], head: 0.30, v: 0.62, f: 0.66, R: { x: -.10, z: -.205, yaw: -65, wx: -.085 }, L: { x: .232, z: .01, yaw: 7, wx: .135 } },
  skirt:   { col: 0x84462f, neck: [1.45, 1.51], head: 0.10, v: 0.52, f: 0.72, hem: 0.115, cloth: 0.86, R: { x: -.11, z: .03, yaw: -68, wx: -.06 }, L: { x: .075, z: -.02, yaw: -10, wx: .07 } },
  cap:     { col: 0x29344a, neck: [1.51, 1.57], head: 0.32, v: 0.68, f: 0.70, R: { x: -.127, z: -.07, yaw: -33, wx: -.095 }, L: { x: .138, z: 0, yaw: 13, wx: .10 } },
};

function clay(col) {
  const m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.78, vertexColors: true, envMapIntensity: 0.62, side: THREE.DoubleSide });
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
    { vec3 nW = inverseTransformDirection(normal, viewMatrix); float k = dot(nW, normalize(vec3(0.42, 0.80, 0.43)));   // the room light is so even that shape disappears: this gives every figure a lit side and a shaded side
      gl_FragColor.rgb *= mix(0.66, 1.30, smoothstep(-0.55, 0.95, k)); }`); };
  return m;
}

export async function loadFigure(name, base = '') {
  const F = FIGURES[name], b = await (await fetch(`${base}visitor-${name}.bin`)).arrayBuffer(), d = new DataView(b), n = d.getUint32(0, true), m = d.getUint32(4, true), k = d.getFloat32(8, true);
  let o = 12; const P = new Int16Array(b, o, n * 3); o += n * 6; o += (4 - (n * 6) % 4) % 4; const I = new Uint16Array(b, o, m); o += m * 2; const N = new Int8Array(b, o, n * 3); o += n * 3; const A = new Uint8Array(b, o, n); o += n; const S = new Uint8Array(b, o, n);
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  // bones: 0 hips 1 pelvis 2 chest 3 head | 4 thigh 5 shin 6 foot (right) | 7 8 9 (left)
  for (let i = 0; i < n; i++) {
    const x = P[i * 3] / 32767 * k, y = P[i * 3 + 1] / 32767 * k, z = P[i * 3 + 2] / 32767 * k, a = Math.pow(A[i] / 255, 1.25), s = S[i] / 255; pos.set([x, y, z], i * 3); col.set([a, a, a], i * 3);
    let w;
    if (y > 1.0) { const h = ramp(y, ...F.neck), c = ramp(y, 1.0, 1.22); w = h > 0 ? [[3, h], [2, 1 - h]] : [[2, c], [1, 1 - c]]; }
    else {
      const cloth = F.hem && y > F.hem ? F.cloth : 1, leg = (1 - ramp(y, 0.76, 1.0)) * cloth, sh = F.hem && y > F.hem && F.hem > 0.3 ? 0 : 1 - ramp(y, KNEE - 0.11, KNEE + 0.11), ft = 1 - ramp(y, 0.06, 0.125);
      w = []; for (const [q, B] of [[1 - s, 4], [s, 7]]) { if (ft > 0) w.push([B + 1, q * leg * (1 - ft)], [B + 2, q * leg * ft]); else w.push([B, q * leg * (1 - sh)], [B + 1, q * leg * sh]); }
      if (leg < 1) w.push([1, 1 - leg]);
    }
    w.sort((p, q) => q[1] - p[1]); w = w.slice(0, 4); const t = w.reduce((p, q) => p + q[1], 0) || 1; w.forEach(([B, q], j) => { si[i * 4 + j] = B; sw[i * 4 + j] = q / t; });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setIndex(new THREE.BufferAttribute(I, 1));
  const B = Array.from({ length: 10 }, () => new THREE.Bone()), at = (i, p, x, y, z) => { B[i].userData.w = [x, y, z]; const q = p === null ? [0, 0, 0] : B[p].userData.w; B[i].position.set(x - q[0], y - q[1], z - q[2]); if (p !== null) B[p].add(B[i]); };
  at(0, null, 0, HIP, 0); at(1, 0, 0, HIP, 0); at(2, 1, 0, 1.08, 0); at(3, 2, 0, F.neck[0], 0);
  [['R', 4], ['L', 7]].forEach(([q, i]) => { const L = F[q], hz = L.z * 0.35, kx = mix(L.x, L.x * 0.8, 0.5); at(i, 0, L.x * 0.8, HIP, hz); at(i + 1, i, kx, KNEE, mix(hz, L.z, 0.5) + 0.012); at(i + 2, i + 1, L.x, ANK, L.z); });
  const mesh = new THREE.SkinnedMesh(g, clay(F.col)); mesh.castShadow = true; mesh.frustumCulled = false; mesh.add(B[0]); mesh.bind(new THREE.Skeleton(B));
  const G = new THREE.Group(); G.add(mesh);
  return { name, F, G, mesh, B, v: 0, phase: Math.random(), amp: 0, look: 0, nod: 0, t: Math.random() * 60, drop: 0 };
}

// one leg, side view. rest bone directions are taken off, so a figure standing still is exactly the sculpture
function legIK(B, i, hy, hz, ay, az) {
  const w = q => B[q].userData.w, [, H, Hz] = w(i), [, K, Kz] = w(i + 1), [, A, Az] = w(i + 2), l1 = Math.hypot(H - K, Kz - Hz), l2 = Math.hypot(K - A, Az - Kz), r1 = Math.atan2(Kz - Hz, H - K), r2 = Math.atan2(Az - Kz, K - A);
  const dy = hy - ay, dz = az - hz, D = clamp(Math.hypot(dy, dz), 0.2, l1 + l2 - 1e-4), dir = Math.atan2(dz, dy), a = Math.acos(clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1)), t1 = dir + a, t2 = Math.atan2(D * Math.sin(dir) - l1 * Math.sin(t1), D * Math.cos(dir) - l1 * Math.cos(t1));
  return [-(t1 - r1), -(t2 - r2), l1 + l2];
}
const DUTY = 0.61, BALL = 0.115, HEEL = -0.055;
export function poseFigure(P, dt) {   // P.v speed, P.turn how fast it is turning
  const { F, B } = P; P.t += dt; const want = Math.max(clamp(P.v / 0.35, 0, 1), clamp(Math.abs(P.turn || 0) / 0.7, 0, 0.75)); P.amp += (want - P.amp) * (1 - Math.exp(-dt * 6)); if (P.amp < 0.004) P.amp = 0;
  if (P.amp > 0 || want > 0) P.phase = (P.phase + dt * F.f) % 1;
  const a = ease(P.amp), travel = P.v * DUTY / F.f, big = clamp(travel / 0.5, 0, 1), feet = [];
  [['R', 4, 0], ['L', 7, 0.5]].forEach(([q, i, off]) => {
    const u = (P.phase + off) % 1, L = F[q]; let z, y = ANK, pitch = 0, bx = 0;
    if (u < DUTY) { const s = u / DUTY; z = travel * (0.5 - s); const strike = 1 - ease(s / 0.16), push = ease((s - 0.62) / 0.38); pitch = (-0.26 * strike + 0.62 * push) * big;
    } else { const s = (u - DUTY) / (1 - DUTY), rate = (1 - DUTY) / DUTY, h = s * s * (3 - 2 * s); z = travel * (-0.5 + h) - travel * rate * (s * (1 - s) * (1 - 2 * s)); pitch = mix(0.62, -0.26, ease(s / 0.75)) * big; y += 0.028 * Math.sin(Math.PI * s) * (0.6 + 0.4 * big) + 0.02 * Math.sin(Math.PI * s) * (1 - big); }
    // roll over the ball or the heel: the part of the shoe that is down does not move
    const piv = pitch > 0 ? BALL : HEEL, c = Math.cos(pitch), n = Math.sin(pitch), ry = ANK, rz = -piv; y += ry * c - rz * n - ry; z += (ry * n + rz * c) - rz;
    feet.push({ i, L, y: mix(ANK, y, a), z: mix(L.z, z, a), pitch: pitch * a });
  });
  const ph = P.phase * Math.PI * 2, still = 1 - a, sway = 0.013 * Math.sin(P.t * 0.42) * still, side = -0.016 * Math.sin(ph + 0.35) * a; let hy = HIP - 0.012 * a + 0.010 * Math.cos(ph * 2 - 0.5) * a * big;
  for (const f of feet) { const [, , l] = legIK(B, f.i, hy, B[f.i].userData.w[2], f.y, f.z), hz = B[f.i].userData.w[2] * still; hy = Math.min(hy, f.y + Math.sqrt(Math.max(0.01, l * l * 0.9985 - (f.z - hz) ** 2))); }
  P.drop += (hy - HIP - P.drop) * (1 - Math.exp(-dt * 30)); const y0 = Math.min(HIP + P.drop, hy); const sx = sway + side;
  B[0].position.set(sx, y0, 0);
  for (const f of feet) { const T = B[f.i], w = T.userData.w, hz = mix(w[2], 0, a); T.position.set(w[0], 0, hz); const [t1, t2] = legIK(B, f.i, y0, hz, f.y, f.z), lean = (((f.L.wx ?? f.L.x) - f.L.x) * a - sx) / (y0 - ANK);
    T.rotation.set(t1, 0, lean, 'ZXY'); B[f.i + 1].rotation.x = t2 - t1; B[f.i + 2].rotation.set(f.pitch - t2, -f.L.yaw * 0.85 * Math.PI / 180 * a, -lean); }   // a foot that stood turned out comes round to walk
  const tw = Math.sin(ph) * a * big; B[1].rotation.set(0.02 * a, -0.075 * tw, 0.02 * Math.sin(ph + 0.35) * a);
  B[2].rotation.set(0.012 * Math.sin(P.t * 1.45) * still * 0.6 + 0.015 * a, 0.135 * tw + P.look * 0.18, -0.6 * sway - 0.026 * Math.sin(ph + 0.35) * a);
  B[3].rotation.set(P.nod, P.look * 0.82 - 0.06 * tw, 0);
}

// ---------------------------------------------------------------- where they go
export function crowd(THREEscene, o) {   // o: { spots, blocks, limit:{x,z0,z1}, shadow(G), base, start:[...] }
  const C = 0.3, W = Math.ceil(o.limit.x * 2 / C), Hh = Math.ceil((o.limit.z1 - o.limit.z0) / C), wx = i => -o.limit.x + (i + 0.5) * C, wz = j => o.limit.z0 + (j + 0.5) * C, cx = x => clamp(Math.floor((x + o.limit.x) / C), 0, W - 1), cz = z => clamp(Math.floor((z - o.limit.z0) / C), 0, Hh - 1);
  const solid = new Uint8Array(W * Hh); for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) if (o.blocks.some(b => Math.abs(wx(i) - b[0]) < b[2] && Math.abs(wz(j) - b[1]) < b[3])) solid[j * W + i] = 1;
  const people = [];
  const hit = (x, z, me) => solid[cz(z) * W + cx(x)] || people.some(p => p !== me && !p.path && Math.hypot(p.G.position.x - x, p.G.position.z - z) < 0.75);
  const clear = (a, b, me) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / 0.12); for (let i = 1; i < n; i++) if (hit(mix(a[0], b[0], i / n), mix(a[1], b[1], i / n), me)) return false; return true; };
  function route(me, from, to) {
    const s = cz(from[1]) * W + cx(from[0]), e = cz(to[1]) * W + cx(to[0]), cost = new Float32Array(W * Hh).fill(1e9), prev = new Int32Array(W * Hh).fill(-1), open = [[0, s]]; cost[s] = 0;
    while (open.length) { let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i; const [, c] = open.splice(bi, 1)[0]; if (c === e) break; const ci = c % W, cj = (c / W) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const i = ci + di, j = cj + dj, q = j * W + i; if ((!di && !dj) || i < 0 || j < 0 || i >= W || j >= Hh || (q !== e && hit(wx(i), wz(j), me))) continue; const k = cost[c] + Math.hypot(di, dj); if (k < cost[q] - 1e-6) { cost[q] = k; prev[q] = c; open.push([k + Math.hypot(i - e % W, j - ((e / W) | 0)), q]); } } }
    if (prev[e] < 0) return null; let p = [to], c = prev[e]; while (c !== s && c >= 0) { p.unshift([wx(c % W), wz((c / W) | 0)]); c = prev[c]; }
    const out = []; let a = from, i = 0; while (i < p.length) { let j = p.length - 1; while (j > i && !clear(a, p[j], me)) j--; out.push(p[j]); a = p[j]; i = j + 1; } return out;
  }
  const api = { people, step, route };
  o.start.forEach(([name, spot, wait], n) => loadFigure(name, o.base).then(p => { const s = o.spots[spot]; p.n = n; p.spot = spot; p.wait = wait; p.seen = [spot]; p.G.position.set(s[0], 0, s[1]); p.face = p.G.rotation.y = Math.atan2(s[2] - s[0], s[3] - s[1]); o.shadow && o.shadow(p.G); poseFigure(p, 0); THREEscene.add(p.G); people.push(p); }).catch(e => console.warn('visitor', name, e)));
  function next(p) {   // somewhere free it has not been lately, not on top of the person visiting
    const taken = new Set(people.map(q => q.spot)), c = o.spots.map((s, i) => i).filter(i => !taken.has(i) && !p.seen.includes(i) && !(o.eye && Math.hypot(o.eye().x - o.spots[i][0], o.eye().z - o.spots[i][1]) < 2.2) && !people.some(q => q !== p && Math.hypot(o.spots[q.spot][0] - o.spots[i][0], o.spots[q.spot][1] - o.spots[i][1]) < 1.8));
    if (!c.length) { p.seen = []; return false; } const near = i => Math.hypot(o.spots[i][0] - p.G.position.x, o.spots[i][1] - p.G.position.z); c.sort((a, b) => near(a) - near(b)); const i = c[Math.floor(Math.random() * Math.min(4, c.length))], r = route(p, [p.G.position.x, p.G.position.z], o.spots[i]); if (!r) return false;
    p.path = r; p.spot = i; p.seen = [...p.seen.slice(-5), i]; return true;
  }
  function one(p, dt) {
    const x = p.G.position.x, z = p.G.position.z, s = o.spots[p.spot]; let v = 0, aim = p.face, turn = 0;
    if (p.path) {
      let t = p.path[0], L = Math.hypot(t[0] - x, t[1] - z); if (p.path.length > 1 && L < 0.45) { p.path.shift(); t = p.path[0]; L = Math.hypot(t[0] - x, t[1] - z); }
      const last = p.path.length === 1; if (last && L < 0.10) { p.path = null; p.wait = 24 + Math.random() * 26; p.glance = 3; }
      else { aim = Math.atan2(t[0] - x, t[1] - z); const off = Math.abs(wrap(aim - p.face)); v = p.F.v * clamp(1.25 - off * 1.1, 0, 1) * (last ? clamp(L / 0.5, 0.25, 1) : 1);
        const ahead = (qx, qz, r) => { const dx = qx - x, dz = qz - z, f = dx * Math.sin(p.face) + dz * Math.cos(p.face), l = Math.abs(dx * Math.cos(p.face) - dz * Math.sin(p.face)); return f > -0.1 && f < r && l < 0.55; };
        let stop = o.eye && ahead(o.eye().x, o.eye().z, 1.3); for (const q of people) if (q !== p && ahead(q.G.position.x, q.G.position.z, 1.15) && (!q.path || q.n < p.n)) stop = true;   // they wait for you, and for each other
        if (stop) { v = 0; p.stuck = (p.stuck || 0) + dt; if (p.stuck > 3) { p.stuck = 0; const r = route(p, [x, z], s); if (r) p.path = r; if (p.eyeTry = !p.eyeTry) next(p); } } else p.stuck = 0; }
    } else { aim = Math.atan2(s[2] - x, s[3] - z); p.wait -= dt; if (p.wait <= 0 && people.filter(q => q.path).length < 2 && !next(p)) p.wait = 4; }
    p.v += clamp(v - p.v, -1.5 * dt, 0.9 * dt); const off = wrap(aim - p.face), top = p.v > 0.1 ? 1.5 : 1.15; p.w = (p.w || 0) + clamp((Math.abs(off) < 0.02 && p.v < 0.05 ? 0 : clamp(off * 2.6, -top, top)) - (p.w || 0), -4 * dt, 4 * dt); turn = p.w; p.face = wrap(p.face + p.w * dt); p.turn = p.v > 0.2 ? 0 : turn;
    p.G.position.x += Math.sin(p.face) * p.v * dt; p.G.position.z += Math.cos(p.face) * p.v * dt; p.G.rotation.y = p.face;
    p.glance = (p.glance ?? 4) - dt; if (p.glance < 0) { p.glance = 2.5 + Math.random() * 5; p.lookTo = (Math.random() * 2 - 1) * p.F.head; p.nodTo = (Math.random() - 0.5) * 0.12; }   // the eyes travel over a piece
    const k = 1 - Math.exp(-dt * 2.2), lt = p.path ? clamp(off * 0.6, -p.F.head, p.F.head) : (p.lookTo || 0); p.look += (lt - p.look) * k; p.nod += ((p.path ? 0 : p.nodTo || 0) - p.nod) * k; poseFigure(p, dt);
  }
  function step(dt) { for (const p of people) one(p, dt); }
  return api;
}
