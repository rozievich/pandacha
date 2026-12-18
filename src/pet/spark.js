// "Uchqun": a tiny living flame with big dark eyes. Same jelly body language as Bulutcha, but it
// flickers, its tip sways, it throws sparks — flares up red when angry, dims to an ember when sad
// or asleep.
import * as THREE from 'three';
import { unitSphere, shadowDisc } from './kit.js';

const RX = 30, RY = 27, RZ = 26, CY = 21;
const TALL = 0.95;          // how far the tip is pulled up (in radii)

const bodyVertex = /* glsl */ `
uniform float time, jig, tall, sway, flick;
varying vec3 vN;
varying float vH;
void main() {
  vec3 p = position;
  if (p.y < -0.6) p.y = -0.6 + (p.y + 0.6) * 0.2;             // sits flat on the desk
  float up = max(p.y, 0.0);
  p.xz *= 1.0 - 0.62 * up * up;                               // narrows into a tip
  p.y += up * up * tall;
  float tip = up * up;
  p.x += tip * (sway + sin(time * 3.3 + p.y * 2.0) * 0.14 * flick + sin(time * 7.1) * 0.05 * flick);
  p.z += tip * sin(time * 2.7) * 0.08 * flick;
  float w = sin(p.y * 6.0 - time * 9.0) * 0.5 + sin(p.x * 5.0 + time * 6.0) * 0.5;
  p += normal * w * jig * (0.6 + up);                          // licking, flickering edge
  vN = normalize(normalMatrix * normal);
  vH = clamp((p.y + 0.6) / (1.6 + tall), 0.0, 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const bodyFragment = /* glsl */ `
uniform float time, glow, heat, cool;
varying vec3 vN;
varying float vH;
void main() {
  float rim = 1.0 - max(normalize(vN).z, 0.0);
  vec3 base = vec3(1.00, 0.76, 0.16);     // hot yellow heart
  vec3 mid  = vec3(1.00, 0.45, 0.04);     // orange
  vec3 top  = vec3(0.93, 0.18, 0.05);     // red tip
  vec3 c = mix(base, mid, smoothstep(0.10, 0.55, vH));
  c = mix(c, top, smoothstep(0.55, 0.98, vH));
  c = mix(c, vec3(1.0, 0.86, 0.42), smoothstep(0.62, 0.98, rim) * 0.5);    // glowing edge
  c = mix(c, vec3(1.0, 0.16, 0.06), heat * 0.55 * smoothstep(0.15, 0.9, vH)); // angry: red
  c = mix(c, c * vec3(0.62, 0.55, 0.85), cool * 0.55);                       // sad: dull
  float fl = 1.0 + 0.045 * sin(time * 17.0) + 0.03 * sin(time * 29.0);
  c = pow(c, vec3(1.9));                  // the colours above are display colours; go linear
  gl_FragColor = vec4(c * glow * fl, 1.0);
  #include <colorspace_fragment>
}`;

/** Where a point of the undeformed unit sphere ends up (no wobble), scaled to the body. */
function surface(ax, ay, b, sway) {
  let x = Math.sin(ax) * Math.cos(ay), y = Math.sin(ay), z = Math.cos(ax) * Math.cos(ay);
  const up = Math.max(y, 0);
  x *= 1 - 0.62 * up * up; z *= 1 - 0.62 * up * up;
  y += up * up * TALL;
  x += up * up * sway;
  return new THREE.Vector3(x * RX * b.sx, CY * b.sy + y * RY * b.sy, z * RZ * b.sx);
}

export function createSpark() {
  const root = new THREE.Group();
  const bodyMat = new THREE.ShaderMaterial({
    vertexShader: bodyVertex,
    fragmentShader: bodyFragment,
    uniforms: {
      time: { value: 0 }, jig: { value: 0 }, tall: { value: TALL }, sway: { value: 0 }, flick: { value: 1 },
      glow: { value: 1 }, heat: { value: 0 }, cool: { value: 0 },
    },
  });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 80, 60), bodyMat);
  root.add(body);

  // big dark eyes with a white glint, and a small mouth for "o!" and smiles
  // drawn on top of the flickering body so the wobble never swallows them
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x2b1206, depthTest: false });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false });
  const eyes = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.rotation.order = 'YXZ';
    const oval = new THREE.Mesh(unitSphere(24), eyeMat);
    const glint = new THREE.Mesh(unitSphere(12), glintMat);
    glint.scale.set(1.5, 1.5, 0.5);
    eye.add(oval, glint);
    oval.renderOrder = 2; glint.renderOrder = 3;
    root.add(eye);
    eyes.push({ eye, oval, glint, side });
  }
  const mouth = new THREE.Mesh(unitSphere(16), eyeMat);
  mouth.renderOrder = 2;
  root.add(mouth);

  // sparks: little embers drifting up from the tip
  const N = 18;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 4);
  const life = Array.from({ length: N }, () => ({ t: Math.random(), vx: 0, vy: 0, x: 0, y: 0 }));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  // a soft round dot, so embers glow instead of showing as squares
  const dot = document.createElement('canvas');
  dot.width = dot.height = 32;
  const g = dot.getContext('2d');
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.85)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  const sparks = new THREE.Points(geo, new THREE.PointsMaterial({
    size: 4, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false,
    map: new THREE.CanvasTexture(dot), premultipliedAlpha: true,
  }));
  root.add(sparks);

  const shadow = shadowDisc(70);
  shadow.position.set(0, 2, -60);

  let time = 0, sway = 0, flare = 0, dim = 0;
  function update(b, clip, dt) {
    time += dt;
    const angry = b.angryK, sad = Math.max(b.sadK, b.sulkK * 0.6);
    const asleep = clip === 'sleep';
    // a hit blows the flame sideways; walking leans the tip back; anger makes it tall and wild
    const swayTarget = b.knock * 1.6 - b.lean * 2.0 + (clip === 'walk' ? -0.25 * Math.sign(b.lean || 1) : 0);
    sway += (swayTarget - sway) * Math.min(1, dt * 8);
    flare += ((angry + (b.ouch > 0.5 ? 0.6 : 0)) - flare) * Math.min(1, dt * 6);
    dim += (((asleep ? 1 : 0) + sad * 0.6) - dim) * Math.min(1, dt * 3);

    const u = bodyMat.uniforms;
    u.time.value = time;
    u.jig.value = b.jiggle * 1.4 + 0.012 + 0.03 * flare;
    u.tall.value = TALL * (1 + 0.45 * flare + 0.25 * b.happy - 0.5 * dim) + 0.06 * Math.sin(time * 9);
    u.sway.value = sway;
    u.flick.value = 1 + 1.6 * flare - 0.6 * dim;
    u.glow.value = b.glow * (1 + 0.15 * flare) * (1 - 0.3 * dim);
    u.heat.value = angry;
    u.cool.value = Math.min(1, sad + (asleep ? 0.4 : 0));
    body.scale.set(RX * b.sx, RY * b.sy, RZ * b.sx);
    body.position.y = CY * b.sy;

    // eyes: low on the round part of the flame, following the gaze
    for (const { eye, oval, glint, side } of eyes) {
      const ax = side * 0.3 + b.gaze.x * 0.42 * (1 - b.sulkK) - 0.36 * b.sulkK;
      const ay = 0.02 + b.gaze.y * 0.3 + b.happy * 0.04 - 0.06 * b.sadK;
      const p = surface(ax, ay, b, 0);
      eye.position.copy(p).multiplyScalar(1.01);
      eye.rotation.set(-ay, ax, 0);
      let open = Math.max(0.07, b.eyeOpen) * (1 - 0.5 * b.happy) * (1 - 0.7 * b.sulkK) * (1 - 0.4 * b.sadK);
      if (side > 0) open = Math.max(0.07, open * (1 - b.wink));
      open *= 1 - 0.4 * angry;
      const s = b.eyeSize;
      oval.scale.set(5.6 * s, 7.8 * s * open, 1.6);
      oval.rotation.z = -side * 0.45 * b.sadK + side * 0.15 * b.sulkK + side * 0.5 * angry;
      if (b.ouch > 0.01) {
        oval.scale.set(5.6 * (1 + 0.3 * b.ouch), Math.max(oval.scale.y, 1.6 * b.ouch), 1.6);
        oval.rotation.z += side * 0.6 * b.ouch;
      }
      glint.visible = open > 0.35 && b.ouch < 0.3;
      glint.position.set(-1.6 * s, 2.2 * s * Math.min(1, open), 1.2);
    }

    // mouth: "o" when hit or surprised, a small open smile when happy, a tiny line otherwise
    const mp = surface(b.gaze.x * 0.3, -0.3 + b.gaze.y * 0.2, b, 0);
    mouth.position.copy(mp).multiplyScalar(1.01);
    mouth.rotation.set(0.3, b.gaze.x * 0.3, 0);
    const o = Math.max(b.ouch, b.surprise * 0.8);
    const smile = b.happy * (1 - o);
    mouth.scale.set(2.2 + 1.6 * smile + 0.6 * o, 0.45 + 2.6 * o + 1.2 * smile + 0.6 * angry, 1);
    mouth.visible = !asleep;

    // embers
    const rate = asleep ? 0 : 1 + 2.5 * flare - 0.7 * dim;
    const tipY = CY * b.sy + RY * b.sy * (1 + u.tall.value) * 0.92;
    for (let i = 0; i < N; i++) {
      const e = life[i];
      e.t += dt * (0.7 + 0.5 * flare);
      if (e.t >= 1) {
        if (Math.random() > rate * dt * 1.5) { e.t = 1; col[i * 4 + 3] = 0; continue; }
        e.t = 0;
        e.x = sway * RX * 0.8 + (Math.random() - 0.5) * 12;
        e.y = tipY - 10 - Math.random() * 10;
        e.vx = (Math.random() - 0.5) * 18 + sway * 30;
        e.vy = 22 + Math.random() * 26 + 30 * flare;
      }
      const t = e.t;
      pos[i * 3] = e.x + e.vx * t + Math.sin((t + i) * 9) * 2;
      pos[i * 3 + 1] = e.y + e.vy * t;
      pos[i * 3 + 2] = 10;
      const a = Math.sin(Math.PI * Math.min(1, t * 1.2)) * (1 - t);
      col[i * 4] = 1.0; col[i * 4 + 1] = 0.78 - 0.4 * angry; col[i * 4 + 2] = 0.3; col[i * 4 + 3] = a;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;

    shadow.material.opacity = Math.max(0.3, 1 - b.hover / 30);
  }

  return { root, shadow, update, eyeHeight: 22, yawK: 0.2, box: { w: 66, h: 84 } };
}
