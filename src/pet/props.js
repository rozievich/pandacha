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
  chute: [120, 70, (g) => {
    const cols = ['#ff6b6b', '#ffd93d', '#6bcbff', '#ff6b6b', '#ffd93d', '#6bcbff'];
    const n = cols.length;
    for (let i = 0; i < n; i++) {                                                        // striped canopy
      g.beginPath(); g.moveTo(60, 40);
      g.arc(60, 40, 56, Math.PI + (i / n) * Math.PI, Math.PI + ((i + 1) / n) * Math.PI);
      g.closePath(); g.fillStyle = cols[i]; g.fill();
    }
    g.strokeStyle = 'rgba(70,70,80,.7)'; g.lineWidth = 1;                                // strings
    for (const x of [6, 32, 60, 88, 114]) { g.beginPath(); g.moveTo(x, 40); g.lineTo(60, 69); g.stroke(); }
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
  m.visible = false;
  return m;
}

/**
 * Props live in the pet's own group (they scale and lean with it).
 * update() each frame with what the pet is doing.
 */
export function createProps(root, box, eyeHeight) {
  const g = new THREE.Group();
  root.add(g);
  const P = {};
  for (const n of ['mug', 'phone', 'paper', 'laptop', 'chute', 'rocket', 'flame']) { P[n] = quad(n); g.add(P[n]); }
  // particles: steam / thought dots / notes / dust
  const parts = [];
  function spawn(kind, x, y, vx, vy, life, size) {
    const m = quad(kind === 'steam' || kind === 'dust' ? 'puff' : kind);
    m.visible = true;
    g.add(m);
    parts.push({ m, kind, x, y, vx, vy, t: 0, life, size });
  }
  let t = 0, emit = 0;
  const W = box.w, H = box.h;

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
    // ---- trips
    if (extra.chute > 0) {
      P.chute.visible = true;
      P.chute.position.set(Math.sin(t * 1.6) * 2, H + 26 + 20 * (1 - extra.chute), -5);
      P.chute.rotation.z = Math.sin(t * 1.6) * 0.12;
      P.chute.scale.setScalar(Math.max(0.05, extra.chute) * Math.max(0.7, W / 100));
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
      p.m.position.set(p.x + p.vx * p.t + (p.kind === 'steam' ? Math.sin(p.t * 4 + i) * 2 : 0), p.y + p.vy * p.t, 62);
      p.m.scale.setScalar(p.size * (p.kind === 'steam' || p.kind === 'dust' ? 0.6 + k * 1.4 : 1));
      p.m.material.opacity = p.kind === 'dust' ? 0.8 * (1 - k) : Math.sin(Math.PI * Math.min(1, k * 1.3)) * (p.kind === 'steam' ? 0.55 : 1);
    }
  }
  function dispose() { root.remove(g); }
  return { update, dispose, parts };
}
