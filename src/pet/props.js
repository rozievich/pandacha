// Little things the pet holds or uses (like NotchIsland's companion): a coffee mug with steam,
// a phone, a newspaper, a laptop, a parachute, a rocket, thought dots, music notes, landing dust.
// All drawn here on canvases, so they look the same on every system.
import * as THREE from 'three';

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w * 2; c.height = h * 2;
  const g = c.getContext('2d');
  g.scale(2, 2);
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };

const DRAW = {
  mug: [40, 36, (g) => {
    g.lineWidth = 3.2; g.strokeStyle = '#d9542b';
    g.beginPath(); g.arc(30, 17, 7, -Math.PI / 2, Math.PI / 2); g.stroke();             // handle
    rr(g, 4, 4, 26, 30, 6); g.fillStyle = '#f2683a'; g.fill();                           // cup
    rr(g, 4, 4, 26, 6, 3); g.fillStyle = '#5a3420'; g.fill();                            // coffee
    g.fillStyle = 'rgba(255,255,255,.85)'; g.font = 'bold 12px sans-serif'; g.fillText('♥', 12, 25);
  }],
  phone: [24, 40, (g) => {
    rr(g, 1, 1, 22, 38, 5); g.fillStyle = '#1c2230'; g.fill();
    const grad = g.createLinearGradient(0, 4, 0, 34);
    grad.addColorStop(0, '#7fd0ff'); grad.addColorStop(1, '#9a7bff');
    rr(g, 3.5, 5, 17, 28, 2); g.fillStyle = grad; g.fill();
    g.fillStyle = 'rgba(255,255,255,.8)'; [10, 16, 22].forEach((y) => { rr(g, 6, y, 12, 3, 1.5); g.fill(); });
  }],
  paper: [70, 44, (g) => {
    g.fillStyle = '#f4f1e8'; g.strokeStyle = '#c9c3b2'; g.lineWidth = 1;
    rr(g, 1, 1, 68, 42, 2); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(35, 2); g.lineTo(35, 42); g.stroke();                         // fold
    g.fillStyle = '#2a2a2a'; g.font = 'bold 7px serif'; g.fillText('KUN YANGILIKLARI', 4, 9);
    g.fillStyle = '#9b968a';
    for (let y = 14; y < 40; y += 4) { g.fillRect(4, y, 28, 1.6); g.fillRect(38, y, 28, 1.6); }
    g.fillStyle = '#b9c7d8'; g.fillRect(38, 13, 14, 10);
  }],
  laptop: [76, 46, (g) => {
    rr(g, 6, 1, 64, 40, 4); g.fillStyle = '#c7ccd6'; g.fill();                            // lid (we see its back)
    g.fillStyle = '#e8ebf1'; g.beginPath(); g.arc(38, 21, 5, 0, Math.PI * 2); g.fill();  // logo
    rr(g, 0, 40, 76, 5, 2.5); g.fillStyle = '#9aa1ad'; g.fill();                          // base
  }],
  rocket: [36, 46, (g) => {
    g.fillStyle = '#e8ecf4';
    g.beginPath(); g.moveTo(18, 2); g.quadraticCurveTo(32, 16, 28, 34); g.lineTo(8, 34); g.quadraticCurveTo(4, 16, 18, 2); g.fill();
    g.fillStyle = '#ff5b5b';
    g.beginPath(); g.moveTo(8, 26); g.lineTo(1, 38); g.lineTo(9, 34); g.fill();
    g.beginPath(); g.moveTo(28, 26); g.lineTo(35, 38); g.lineTo(27, 34); g.fill();
    g.fillStyle = '#5aa9ff'; g.beginPath(); g.arc(18, 17, 4.5, 0, Math.PI * 2); g.fill();
  }],
  flame: [20, 26, (g) => {
    const grad = g.createRadialGradient(10, 6, 1, 10, 10, 14);
    grad.addColorStop(0, '#fff6b0'); grad.addColorStop(0.5, '#ffae3d'); grad.addColorStop(1, 'rgba(255,80,30,0)');
    g.fillStyle = grad; g.beginPath(); g.moveTo(3, 2); g.quadraticCurveTo(10, 30, 17, 2); g.fill();
  }],
  dot: [16, 16, (g) => { g.fillStyle = '#ffffff'; g.strokeStyle = '#c9d2e3'; g.lineWidth = 1.2; g.beginPath(); g.arc(8, 8, 6, 0, Math.PI * 2); g.fill(); g.stroke(); }],
  heart: [20, 18, (g) => {
    g.fillStyle = '#ff6f9f';
    g.beginPath(); g.moveTo(10, 17);
    g.bezierCurveTo(-3, 8, 3, -2, 10, 4.5);
    g.bezierCurveTo(17, -2, 23, 8, 10, 17);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(6.2, 6.2, 1.8, 0, Math.PI * 2); g.fill();
  }],
  // ---- things it wears (weather, holidays)
  umbrella: [84, 92, (g) => {
    g.strokeStyle = '#5b4636'; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(42, 30); g.lineTo(42, 80); g.arc(36, 80, 6, 0, Math.PI); g.stroke();   // shaft + hook
    g.fillStyle = '#ff5d6c';
    g.beginPath(); g.moveTo(2, 36); g.quadraticCurveTo(42, -28, 82, 36);
    for (let i = 3; i >= 0; i--) g.quadraticCurveTo(12 + i * 20, 24, 2 + i * 20, 36);              // scalloped rim
    g.fill();
    g.fillStyle = 'rgba(255,255,255,.28)';
    g.beginPath(); g.moveTo(22, 36); g.quadraticCurveTo(30, 6, 42, 4); g.quadraticCurveTo(38, 16, 42, 36); g.quadraticCurveTo(32, 24, 22, 36); g.fill();
    g.fillStyle = '#5b4636'; g.beginPath(); g.arc(42, 4, 2.5, 0, Math.PI * 2); g.fill();
  }],
  scarf: [90, 44, (g) => {
    g.fillStyle = '#e5484d';
    g.beginPath(); g.moveTo(4, 4); g.quadraticCurveTo(45, 22, 86, 4); g.lineTo(86, 15); g.quadraticCurveTo(45, 34, 4, 15); g.fill();
    rr(g, 58, 16, 13, 26, 3); g.fill();                                                           // the hanging end
    g.fillStyle = '#ffd9da';
    for (let i = 0; i < 6; i++) { const x = 12 + i * 13, y = 9 + Math.sin((x / 90) * Math.PI) * 10; g.fillRect(x, y, 4, 9); }
    g.fillRect(58, 30, 13, 3); g.fillRect(58, 36, 13, 3);
  }],
  beanie: [60, 44, (g) => {
    g.fillStyle = '#3f7cf0'; g.beginPath(); g.moveTo(6, 34); g.quadraticCurveTo(30, -8, 54, 34); g.fill();
    rr(g, 3, 30, 54, 12, 6); g.fillStyle = '#eef3ff'; g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(30, 8, 7, 0, Math.PI * 2); g.fill();            // pom-pom
    g.fillStyle = 'rgba(255,255,255,.35)'; for (let x = 16; x < 46; x += 8) g.fillRect(x, 20, 3, 8);
  }],
  santa: [66, 50, (g) => {
    g.fillStyle = '#e03a3a'; g.beginPath(); g.moveTo(8, 40); g.quadraticCurveTo(24, 4, 52, 8); g.quadraticCurveTo(64, 12, 60, 30); g.quadraticCurveTo(52, 18, 46, 40); g.fill();
    rr(g, 3, 36, 50, 12, 6); g.fillStyle = '#ffffff'; g.fill();
    g.beginPath(); g.arc(59, 32, 6.5, 0, Math.PI * 2); g.fill();
  }],
  doppi: [56, 30, (g) => {
    g.fillStyle = '#14181f';
    g.beginPath(); g.moveTo(5, 27); g.lineTo(10, 9); g.quadraticCurveTo(28, 0, 46, 9); g.lineTo(51, 27); g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(6, 23); g.lineTo(50, 23); g.stroke();
    g.fillStyle = '#ffffff';
    for (const x of [17, 28, 39]) { g.beginPath(); g.ellipse(x, 14, 2.2, 4.5, x === 28 ? 0 : (x < 28 ? 0.5 : -0.5), 0, Math.PI * 2); g.fill(); }   // "bodom" pattern
  }],
  glasses: [70, 24, (g) => {
    g.fillStyle = '#12151c';
    rr(g, 3, 4, 27, 17, 7); g.fill(); rr(g, 40, 4, 27, 17, 7); g.fill();
    g.fillRect(28, 8, 14, 3.5);
    g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.ellipse(11, 10, 5, 2.5, -0.5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(48, 10, 5, 2.5, -0.5, 0, Math.PI * 2); g.fill();
  }],
  // ---- food
  cookie: [30, 30, (g) => {
    g.fillStyle = '#d99a4e'; g.beginPath(); g.arc(15, 15, 13, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#5a341c'; for (const [x, y] of [[9, 10], [19, 8], [13, 18], [21, 18], [15, 24], [8, 17]]) { g.beginPath(); g.arc(x, y, 2.3, 0, Math.PI * 2); g.fill(); }
  }],
  pepper: [22, 36, (g) => {
    g.fillStyle = '#e02f2f'; g.beginPath(); g.moveTo(5, 9); g.quadraticCurveTo(22, 8, 17, 22); g.quadraticCurveTo(13, 33, 5, 35); g.quadraticCurveTo(11, 24, 5, 9); g.fill();
    g.strokeStyle = '#3c8f3a'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(10, 9); g.quadraticCurveTo(10, 3, 15, 2); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.ellipse(13, 15, 1.6, 4, 0.2, 0, Math.PI * 2); g.fill();
  }],
  candy: [40, 22, (g) => {
    g.fillStyle = '#b48cff';
    g.beginPath(); g.moveTo(12, 11); g.lineTo(1, 3); g.lineTo(1, 19); g.fill();
    g.beginPath(); g.moveTo(28, 11); g.lineTo(39, 3); g.lineTo(39, 19); g.fill();
    g.beginPath(); g.ellipse(20, 11, 10, 8.5, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(15, 5); g.lineTo(19, 17); g.moveTo(21, 4); g.lineTo(25, 16); g.stroke();
  }],
  crumb: [8, 8, (g) => { g.fillStyle = '#e8b56a'; g.beginPath(); g.arc(4, 4, 3, 0, Math.PI * 2); g.fill(); }],
  note: [18, 22, (g) => { g.fillStyle = '#7b6cff'; g.font = 'bold 20px sans-serif'; g.fillText('♪', 1, 18); }],
  puff: [20, 20, (g) => {
    const grad = g.createRadialGradient(10, 10, 0, 10, 10, 10);
    grad.addColorStop(0, 'rgba(255,255,255,.95)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 20, 20);
  }],
};

const cache = {};
function quad(name) {
  if (!cache[name]) {
    const [w, h, draw] = DRAW[name];
    cache[name] = { w, h, tex: canvasTexture(w, h, draw) };
  }
  const { w, h, tex } = cache[name];
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
  m.renderOrder = 6;
  m.userData.inProps = true;
  m.visible = false;
  return m;
}

// A real 3D parachute (like NotchIsland's): a shaded dome of red and cream panels with a
// scalloped hem, many thin lines gathering into two straps that hold the pet by the head.
function createParachute(W, H) {
  const g = new THREE.Group();
  const R = W * 0.78, DOME = R * 0.78, GORES = 10;
  // stripes go round the dome (sphere u = longitude)
  const tex = canvasTexture(GORES * 16, 8, (c) => {
    for (let i = 0; i < GORES; i++) { c.fillStyle = i % 2 ? '#f1e6d6' : '#d8705c'; c.fillRect(i * 16, 0, 16, 8); }
  });
  const geo = new THREE.SphereGeometry(1, 64, 20, 0, Math.PI * 2, 0, Math.PI * 0.5);
  // scalloped hem: each panel's bottom edge bows up between two lines
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const k = 1 - y;                                                  // 1 at the hem
    const bow = Math.abs(Math.sin((ang * GORES) / 2));
    pos.setY(i, y + k * k * k * bow * 0.16);
    const puff = 1 + 0.035 * bow * (1 - k);                           // panels bulge a little
    pos.setX(i, x * puff); pos.setZ(i, z * puff);
  }
  geo.computeVertexNormals();
  const dome = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, emissive: 0x2a1a16 }));
  dome.scale.set(R, DOME, R * 0.9);
  dome.rotation.y = Math.PI / GORES;                                  // a seam faces us, like the drawing
  const top = H + R * 0.62;                                           // hem height above the feet
  dome.position.y = top;
  g.add(dome);
  // lines from the hem to two gathering points, then two dark straps down into the head
  const gather = [new THREE.Vector3(-5, H + 10, 4), new THREE.Vector3(5, H + 10, 4)];
  const pts = [];
  const N = 14;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + Math.PI / GORES;
    const p = new THREE.Vector3(Math.cos(a) * R, top + 2, Math.sin(a) * R * 0.9);
    pts.push(p, gather[Math.cos(a) < 0 ? 0 : 1]);
  }
  const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: 0xd4d7de, transparent: true, opacity: 0.9 }));
  g.add(lines);
  const strapMat = new THREE.MeshLambertMaterial({ color: 0x33415f });
  for (const s of gather) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(3, 22, 2), strapMat);
    strap.position.set(s.x, s.y - 10, s.z);
    g.add(strap);
  }
  g.visible = false;
  return g;
}

/**
 * Props live in the pet's own group (they scale and lean with it).
 * update() each frame with what the pet is doing.
 */
export function createProps(root, box, eyeHeight) {
  const g = new THREE.Group();
  root.add(g);
  const P = {};
  for (const n of ['mug', 'phone', 'paper', 'laptop', 'rocket', 'flame', 'umbrella', 'scarf', 'beanie', 'santa', 'doppi', 'glasses', 'cookie', 'pepper', 'candy']) { P[n] = quad(n); g.add(P[n]); }
  for (const n of ['scarf', 'beanie', 'santa', 'doppi', 'glasses']) P[n].renderOrder = 5;           // under what it holds
  // particles: steam / thought dots / notes / dust
  const parts = [];
  function spawn(kind, x, y, vx, vy, life, size) {
    const m = quad(kind === 'steam' || kind === 'dust' ? 'puff' : kind);
    m.visible = true;
    g.add(m);
    parts.push({ m, kind, x, y, vx, vy, t: 0, life, size });
  }
  let t = 0, emit = 0, heartT = 0;
  const W = box.w, H = box.h;
  const chute = createParachute(W, H);
  g.add(chute);

  function update(activity, dt, extra = {}) {
    t += dt;
    for (const k in P) P[k].visible = false;
    const a = activity;
    // ---- held things
    if (a === 'coffee') {
      const cyc = t % 4.2, sip = cyc > 2.8 ? Math.sin(((cyc - 2.8) / 1.4) * Math.PI) : 0;
      P.mug.visible = true;
      P.mug.position.set(W * 0.42 - sip * W * 0.2, eyeHeight * 0.45 + sip * eyeHeight * 0.32, 60);
      P.mug.rotation.z = sip * 0.7;
      P.mug.scale.setScalar(0.62);
      emit += dt;
      if (emit > 0.35 && sip < 0.2) { emit = 0; spawn('steam', P.mug.position.x - 2 + Math.random() * 6, P.mug.position.y + 12, (Math.random() - 0.5) * 6, 16, 1.6, 0.5); }
    } else if (a === 'phone') {
      P.phone.visible = true;
      P.phone.position.set(W * 0.12 + Math.sin(t * 1.3) * 1.5, eyeHeight * 0.42, 60);
      P.phone.rotation.z = -0.15;
      P.phone.scale.setScalar(0.55);
    } else if (a === 'paper') {
      P.paper.visible = true;
      P.paper.position.set(0, eyeHeight * 0.38 + Math.sin(t * 0.9) * 0.6, 60);
      P.paper.rotation.z = Math.sin(t * 0.7) * 0.03;
      P.paper.scale.setScalar(Math.min(1, (W * 0.9) / 70));
    } else if (a === 'laptop') {
      P.laptop.visible = true;
      P.laptop.position.set(0, 11 + Math.sin(t * 22) * 0.25, 60);
      P.laptop.scale.setScalar(Math.min(0.85, (W * 0.85) / 76));
    } else if (a === 'think') {
      emit += dt;
      if (emit > 0.9) { emit = 0; spawn('dot', W * 0.3, H * 0.95, 6, 12, 2.4, 0.9 + Math.random() * 0.5); }
    } else if (a === 'dance' || a === 'danceBig') {
      emit += dt;
      if (emit > 0.6) { emit = 0; spawn('note', (Math.random() - 0.5) * W, H * 0.75, (Math.random() - 0.5) * 20, 22, 1.8, 0.7); }
    }
    // ---- eating: three bites, crumbs fly
    if (extra.eat) {
      const { kind, k } = extra.eat;                                   // k: 0 → 1 through the meal
      const f = P[kind] || P.cookie;
      const bite = Math.max(0, Math.sin(k * Math.PI * 6));             // three trips to the mouth
      f.visible = k < 0.97;
      f.position.set(W * 0.4 - bite * W * 0.32, eyeHeight * 0.5 - bite * eyeHeight * 0.28, 60);
      f.rotation.z = bite * 0.5;
      f.scale.setScalar(0.8 * (1 - 0.75 * k));
      emit += dt;
      if (bite > 0.85 && emit > 0.12) { emit = 0; spawn('crumb', (Math.random() - 0.5) * 10, eyeHeight * 0.3, (Math.random() - 0.5) * 50, -20 - Math.random() * 20, 0.6, 0.6 + Math.random() * 0.5); }
    }
    // ---- dressed for the weather / a holiday
    const wear = extra.wear;
    if (wear) {
      const hatK = Math.min(1, (W * 0.62) / 60);
      if (wear.hat && P[wear.hat]) {
        const h = P[wear.hat];
        h.visible = true;
        h.position.set(wear.hat === 'santa' ? 3 : 0, H * (wear.hatY ?? 0.97) + (wear.hat === 'doppi' ? 0 : 4), 58);
        h.rotation.z = wear.hat === 'doppi' ? 0 : -0.1;
        h.scale.setScalar(hatK);
      }
      if (wear.scarf) {
        P.scarf.visible = true;
        P.scarf.position.set(0, Math.max(9, eyeHeight * (wear.scarfY ?? 0.36)), 58);
        P.scarf.scale.setScalar((W * (wear.scarfW ?? 0.9)) / 90);
      }
      if (wear.glasses && !wear.back) {
        P.glasses.visible = true;
        P.glasses.position.set(extra.gazeX || 0, eyeHeight + 1, 59);
        P.glasses.scale.setScalar((W * 0.66) / 70);
      }
      if (wear.umbrella) {
        P.umbrella.visible = true;
        P.umbrella.position.set(W * 0.34, H * 0.62 + 30 + Math.sin(t * 1.4) * 0.8, 57);
        P.umbrella.rotation.z = -0.12 + Math.sin(t * 0.9) * 0.02;
        P.umbrella.scale.setScalar(Math.max(0.8, W / 84));
      }
    }
    // ---- being stroked: little hearts float up
    if (extra.stroking) {
      heartT += dt;
      if (heartT > 0.22) { heartT = 0; spawn('heart', (Math.random() - 0.5) * W * 0.7, H * 0.8, (Math.random() - 0.5) * 18, 34, 1.3, 0.65 + Math.random() * 0.35); }
    }
    // ---- trips
    chute.visible = extra.chute > 0;
    if (chute.visible) {                                              // pops open, then sways gently
      const o = Math.min(1, extra.chute);
      const pop = o < 1 ? o * (1 + 0.25 * Math.sin(o * Math.PI)) : 1;
      chute.scale.set(pop, Math.max(0.05, o), pop);
      chute.rotation.z = Math.sin(t * 1.6) * 0.08;
      chute.rotation.y = Math.sin(t * 0.7) * 0.25;
    }
    if (extra.rocket > 0) {
      P.rocket.visible = true;
      P.rocket.position.set(0, -14, 40);
      P.rocket.scale.setScalar(0.9 * extra.rocket);
      P.flame.visible = extra.flame > 0;
      P.flame.position.set(0, -36 - Math.random() * 3, 39);
      P.flame.scale.set(0.9, 0.9 * (0.7 + 0.6 * Math.random()) * (extra.flame || 0), 1);
    }
    if (extra.dust) for (let i = 0; i < 8; i++) spawn('dust', (Math.random() - 0.5) * W * 0.8, 2, (Math.random() < 0.5 ? -1 : 1) * (20 + Math.random() * 30), 6 + Math.random() * 8, 0.8, 0.7 + Math.random() * 0.5);
    // ---- particles
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.t += dt;
      const k = p.t / p.life;
      if (k >= 1) { g.remove(p.m); p.m.geometry.dispose(); p.m.material.dispose(); parts.splice(i, 1); continue; }
      p.m.position.set(p.x + p.vx * p.t + (p.kind === 'steam' ? Math.sin(p.t * 4 + i) * 2 : 0), p.y + p.vy * p.t - (p.kind === 'crumb' ? 120 * p.t * p.t : 0), 62);
      p.m.scale.setScalar(p.size * (p.kind === 'steam' || p.kind === 'dust' ? 0.6 + k * 1.4 : 1));
      p.m.material.opacity = p.kind === 'dust' ? 0.8 * (1 - k) : Math.sin(Math.PI * Math.min(1, k * 1.3)) * (p.kind === 'steam' ? 0.55 : 1);
    }
  }
  function dispose() { root.remove(g); }
  return { update, dispose, parts };
}
