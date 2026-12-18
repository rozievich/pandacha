// "Arvohcha": a small, soft, see-through ghost. It never touches the desk: it floats and bobs,
// its wavy hem ripples, its little arms flap. Shy and mischievous ("Boo!"). When sad it fades,
// when angry it glows violet and puts its arms up, asleep it is almost transparent.
import * as THREE from 'three';
import { unitSphere, shadowDisc } from './kit.js';

const RX = 26, RY = 24, DROP = 1.3;     // head radius, how long the body hangs below it (in radii)
const FLOAT = 8;                         // how high it hovers above the desk
const CY = RY * DROP + FLOAT;

const bodyVertex = /* glsl */ `
uniform float time, jig, wave, droop;
varying vec3 vN;
varying float vH;
void main() {
  vec3 p = position;
  float u = max(-p.y, 0.0);                       // 0 at the middle, 1 at the bottom pole
  if (u > 0.0) {
    // the lower half becomes a hanging sheet: nearly straight sides, a flat wavy hem
    vec2 dir = length(p.xz) > 1e-4 ? normalize(p.xz) : vec2(0.0);
    float cap = smoothstep(0.965, 1.0, u);                 // the very bottom folds inwards and up, out of sight
    float r = (1.0 + 0.06 * u - 0.12 * droop * u) * (1.0 - cap);
    p.xz = dir * r;
    p.y = -min(u, 0.965) * ${DROP.toFixed(2)} + cap * 0.45;
    float a = atan(dir.y, dir.x);
    float hem = smoothstep(0.55, 0.965, u) * (1.0 - cap);
    p.y += hem * (sin(a * 5.0 + time * 3.2) * 0.11 + sin(a * 3.0 - time * 2.1) * 0.05) * wave;
    p.x += hem * sin(time * 1.7 + a) * 0.05 * wave;
  }
  float w = sin(p.y * 5.0 - time * 4.0) * 0.5 + sin(p.x * 4.0 + time * 3.0) * 0.5;
  p += normal * w * jig;
  vN = normalize(normalMatrix * normal);
  vH = clamp((p.y + ${DROP.toFixed(2)}) / ${(DROP + 1).toFixed(2)}, 0.0, 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const bodyFragment = /* glsl */ `
uniform float time, glow, alpha, heat, cool;
varying vec3 vN;
varying float vH;
void main() {
  float facing = max(normalize(vN).z, 0.0);
  float rim = 1.0 - facing;
  vec3 c = mix(vec3(0.80, 0.84, 0.97), vec3(1.0), smoothstep(0.0, 0.85, vH));   // a hint of blue below
  c = mix(c, vec3(0.86, 0.80, 1.0), smoothstep(0.5, 1.0, rim) * 0.6);           // lilac glow at the edge
  c = mix(c, vec3(0.70, 0.45, 1.0), heat * 0.6);                                 // angry: violet
  c = mix(c, vec3(0.62, 0.68, 0.82), cool * 0.5);                                // sad: grey-blue
  float a = alpha * (0.82 + 0.18 * rim) * (0.55 + 0.45 * smoothstep(0.0, 0.35, vH));  // hem fades out
  c = pow(c, vec3(1.9)) * glow * (1.0 + 0.03 * sin(time * 2.3));
  gl_FragColor = vec4(c * a, a);
  #include <colorspace_fragment>
}`;

/** Where a point of the undeformed unit sphere ends up (upper half only, no wobble), scaled. */
function surface(ax, ay, b, lift) {
  const x = Math.sin(ax) * Math.cos(ay), y = Math.sin(ay), z = Math.cos(ax) * Math.cos(ay);
  const yy = y >= 0 ? y : -Math.min(1, -y) * DROP;
  return new THREE.Vector3(x * RX * b.sx, CY * b.sy + lift + yy * RY * b.sy, z * RX * b.sx);
}

export function createGhost() {
  const root = new THREE.Group();
  const bodyMat = new THREE.ShaderMaterial({
    vertexShader: bodyVertex,
    fragmentShader: bodyFragment,
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    uniforms: {
      time: { value: 0 }, jig: { value: 0 }, wave: { value: 1 }, droop: { value: 0 },
      glow: { value: 1 }, alpha: { value: 0.93 }, heat: { value: 0 }, cool: { value: 0 },
    },
  });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 80, 60), bodyMat);
  body.renderOrder = 1;
  root.add(body);

  // little arms (soft nubs at the sides)
  const armMat = new THREE.MeshBasicMaterial({ color: 0xeef0ff, transparent: true, opacity: 0.9, depthWrite: false });
  const arms = [-1, 1].map((side) => {
    const m = new THREE.Mesh(unitSphere(16), armMat);
    m.renderOrder = 1;
    root.add(m);
    return { m, side };
  });

  // big dark eyes with a glint, pink cheeks, a small mouth — drawn on top of the see-through body
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1d1830, depthTest: false, transparent: true });   // transparent: drawn after the body
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true });
  const cheekMat = new THREE.MeshBasicMaterial({ color: 0xff9ec4, transparent: true, opacity: 0.55, depthTest: false });
  const eyes = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.rotation.order = 'YXZ';
    const oval = new THREE.Mesh(unitSphere(24), eyeMat);
    const glint = new THREE.Mesh(unitSphere(12), glintMat);
    glint.scale.set(1.3, 1.3, 0.5);
    eye.add(oval, glint);
    oval.renderOrder = 3; glint.renderOrder = 4;
    const cheek = new THREE.Mesh(unitSphere(16), cheekMat);
    cheek.renderOrder = 2;
    root.add(eye, cheek);
    eyes.push({ eye, oval, glint, cheek, side });
  }
  const mouth = new THREE.Mesh(unitSphere(16), eyeMat);
  mouth.renderOrder = 3;
  root.add(mouth);

  const shadow = shadowDisc(60);
  shadow.position.set(0, 2, -60);

  let time = 0, fade = 0, boo = 0, bob = 0;
  function update(b, clip, dt) {
    time += dt;
    const angry = b.angryK, sad = Math.max(b.sadK, b.sulkK);
    const asleep = clip === 'sleep';
    fade += (((asleep ? 0.55 : 0) + sad * 0.35 + b.sulkK * 0.15) - fade) * Math.min(1, dt * 2.5);
    boo += ((Math.max(angry, b.surprise * 0.8, clip === 'fly' ? 0.6 : 0)) - boo) * Math.min(1, dt * 7);

    const u = bodyMat.uniforms;
    u.time.value = time;
    u.jig.value = b.jiggle * 1.2 + 0.006;
    u.wave.value = 1 + 1.2 * boo + (clip === 'walk' ? 0.6 : 0) - 0.5 * fade;
    u.droop.value = sad;
    u.glow.value = b.glow * (1 + 0.12 * angry);
    u.alpha.value = 0.93 * (1 - 0.6 * fade) * (1 - 0.78 * b.vanishK);   // 'vanish': nearly see-through
    u.heat.value = angry;
    u.cool.value = sad;

    // floating: a slow bob, lower and slower when sad or asleep, higher when happy
    const speed = asleep ? 1.1 : 2.2 - 0.8 * sad;
    bob += dt * speed;
    const lift = Math.sin(bob) * (3.2 - 1.6 * fade) + 4 * b.happy - 3 * sad - (asleep ? 3 : 0);
    body.scale.set(RX * b.sx, RY * b.sy, RX * b.sx);
    body.position.y = CY * b.sy + lift;

    // arms: at the sides, flapping; up high for "Boo!", hanging when sad
    for (const { m, side } of arms) {
      const flap = Math.sin(time * (3 + 6 * boo) + side) * (0.25 + 0.5 * b.happy + 0.3 * boo);
      const up = boo * 1.1 + b.happy * 0.35 - sad * 0.4 + (clip === 'wave' && side > 0 ? 1.2 + Math.sin(time * 10) * 0.4 : 0);
      const ang = -0.25 + up + flap;
      m.position.set(side * (RX * b.sx * 0.96 + 4 + 5 * Math.sin(ang)), body.position.y - 6 * b.sy + 9 * Math.sin(ang), 4);
      m.scale.set(5.2, 3.6, 3.6);
      m.rotation.z = side * (0.5 + ang);
    }

    // eyes and cheeks on the round head, following the gaze
    for (const { eye, oval, glint, cheek, side } of eyes) {
      const ax = side * 0.32 + b.gaze.x * 0.42 * (1 - b.sulkK) - 0.36 * b.sulkK;
      const ay = 0.12 + b.gaze.y * 0.28 + b.happy * 0.04 - 0.08 * b.sadK;
      eye.position.copy(surface(ax, ay, b, lift)).multiplyScalar(1.0);
      eye.position.z += 1;
      eye.rotation.set(-ay, ax, 0);
      let open = Math.max(0.07, b.eyeOpen) * (1 - 0.55 * b.happy) * (1 - 0.7 * b.sulkK) * (1 - 0.35 * b.sadK);
      if (side > 0) open = Math.max(0.07, open * (1 - b.wink));
      const s = b.eyeSize * (1 + 0.25 * boo * (1 - angry));
      oval.scale.set(4.6 * s, 6.6 * s * open * (1 - 0.35 * angry), 1.4);
      oval.rotation.z = -side * 0.5 * b.sadK + side * 0.15 * b.sulkK + side * 0.55 * angry;
      if (b.ouch > 0.01) {
        oval.scale.set(4.6 * (1 + 0.3 * b.ouch), Math.max(oval.scale.y, 1.4 * b.ouch), 1.4);
        oval.rotation.z += side * 0.6 * b.ouch;
      }
      glint.visible = open > 0.35 && b.ouch < 0.3;
      glint.position.set(-1.4 * s, 2.0 * s * Math.min(1, open), 1.2);
      cheek.position.copy(surface(side * 0.62 + b.gaze.x * 0.3, -0.06 + b.gaze.y * 0.2, b, lift));
      cheek.position.z += 1;
      const blush = 0.45 + 0.5 * b.happy + 0.4 * b.ouch;
      cheek.scale.set(4.2, 2.4, 1);
      cheekMat.opacity = Math.min(0.85, blush * (1 - 0.6 * fade));
    }

    // mouth: a big "O" for Boo! and hits, a small smile when happy, a tiny dot otherwise
    const mp = surface(b.gaze.x * 0.3, -0.12 + b.gaze.y * 0.2, b, lift);
    mouth.position.copy(mp);
    mouth.position.z += 1;
    const o = Math.max(b.ouch, boo * 0.9);
    const smile = b.happy * (1 - o);
    mouth.scale.set(1.8 + 1.4 * smile + 1.4 * o, 0.5 + 3.4 * o + 1.0 * smile, 1);
    mouth.visible = !asleep || b.eyeOpen > 0.3;
    eyeMat.opacity = 1 - 0.65 * b.vanishK;
    cheekMat.opacity *= 1 - b.vanishK;

    // the shadow is small and soft because it floats
    const h = FLOAT + lift + b.hover;
    const k = Math.max(0.55, 1 - h / 60);
    shadow.scale.set(60 * k, 60 * 0.16 * k, 1);
    shadow.material.opacity = Math.max(0.2, 0.75 - h / 40);
  }

  return { root, shadow, update, eyeHeight: CY + 4, yawK: 0.25, box: { w: 76, h: CY + RY + 14 } };
}
