// "Bulutcha": a glowing, jelly-soft blue blob with two icy eyes (the NotchIsland character).
// The more tired you are from a long day, the more it drifts to violet.
import * as THREE from 'three';
import { unitSphere, shadowDisc } from './kit.js';

const RX = 40, RY = 39, RZ = 36, CY = 32;

const shellVertex = /* glsl */ `
uniform float jig, time;
varying vec3 vN;
void main() {
  vec3 p = position;
  // flat-ish bottom: it sits on the desk like a mochi
  if (p.y < -0.62) p.y = -0.62 + (p.y + 0.62) * 0.18;
  // jelly wobble
  float w = sin(p.y * 4.0 + time * 7.0) * 0.5 + sin(p.x * 3.0 - time * 5.0) * 0.5;
  p += normal * w * jig;
  vN = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const shellFragment = /* glsl */ `
uniform float glow, tired;
varying vec3 vN;
void main() {
  // saturated blue core, icy-white glowing rim (light inside a soft gel)
  float rim = 1.0 - max(normalize(vN).z, 0.0);
  float k = smoothstep(0.0, 1.0, tired);
  vec3 core = mix(vec3(0.00, 0.50, 1.00), vec3(0.36, 0.16, 0.86), k);
  vec3 mid  = mix(vec3(0.30, 0.78, 1.00), vec3(0.64, 0.48, 1.00), k);
  vec3 edge = mix(vec3(0.94, 0.985, 1.00), vec3(0.97, 0.93, 1.00), k);
  vec3 c = mix(core, mid, smoothstep(0.05, 0.55, rim));
  c = mix(c, edge, smoothstep(0.50, 0.97, rim));
  gl_FragColor = vec4(c * glow, 1.0);
  #include <colorspace_fragment>
}`;

const eyeVertex = /* glsl */ `
varying float vK;
void main() {
  vK = clamp(normal.y * 0.5 + 0.5, 0.0, 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const eyeFragment = /* glsl */ `
varying float vK;
void main() {
  gl_FragColor = vec4(mix(vec3(0.72, 0.90, 0.99), vec3(0.95, 0.99, 1.0), vK), 1.0);
  #include <colorspace_fragment>
}`;

export function createBlob() {
  const root = new THREE.Group();
  const shellMat = new THREE.ShaderMaterial({
    vertexShader: shellVertex,
    fragmentShader: shellFragment,
    uniforms: { jig: { value: 0 }, time: { value: 0 }, glow: { value: 1 }, tired: { value: 0 } },
  });
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), shellMat);
  shell.scale.set(RX, RY, RZ);
  shell.position.y = CY;
  root.add(shell);

  const eyeMat = new THREE.ShaderMaterial({ vertexShader: eyeVertex, fragmentShader: eyeFragment });
  const eyes = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.rotation.order = 'YXZ';
    const oval = new THREE.Mesh(unitSphere(32), eyeMat);
    eye.add(oval);
    root.add(eye);
    eyes.push({ eye, oval, side });
  }

  const shadow = shadowDisc(90);
  shadow.position.set(0, 2, -60);

  function update(b, clip, dt) {
    shellMat.uniforms.time.value += dt;
    shell.scale.set(RX * b.sx, RY * b.sy, RZ * b.sx);
    shell.position.y = CY * b.sy;
    shellMat.uniforms.jig.value = b.jiggle;
    shellMat.uniforms.glow.value = b.glow;
    shellMat.uniforms.tired.value = b.tired;

    // eyes on the surface, steered by the gaze; sad: they droop; sulk: it looks away
    const ax0 = 0.31, ay0 = 0.15;
    for (const { eye, oval, side } of eyes) {
      const ax = side * ax0 + b.gaze.x * 0.5 * (1 - b.sulkK) - 0.38 * b.sulkK;
      const ay = ay0 + b.gaze.y * 0.36 + b.happy * 0.05 - 0.07 * b.sadK - 0.03 * b.sulkK;
      const rX = RX * b.sx, rY = RY * b.sy, rZ = RZ * b.sx;
      eye.position.set(
        rX * Math.sin(ax) * Math.cos(ay),
        CY * b.sy + rY * Math.sin(ay),
        rZ * Math.cos(ax) * Math.cos(ay) * 1.005
      );
      eye.rotation.set(-ay, ax, 0);
      let open = Math.max(0.06, b.eyeOpen) * (1 - 0.55 * b.happy) * (1 - 0.72 * b.sulkK) * (1 - 0.45 * b.sadK);
      if (side > 0) open = Math.max(0.07, open * (1 - b.wink));
      // angry: a flat, fierce squint with the inner corners down
      open *= 1 - 0.35 * b.angryK;
      oval.scale.set(8.6 * b.eyeSize, 12.2 * b.eyeSize * open, 2.0);
      oval.position.y = b.happy * 2.5;
      oval.rotation.z = -side * 0.5 * b.sadK + side * 0.15 * b.sulkK + side * 0.45 * b.angryK;
      // hit: eyes squeezed into "> <"
      if (b.ouch > 0.01) {
        oval.scale.set(8.6 * (1 + 0.25 * b.ouch), Math.max(oval.scale.y, 2.2 * b.ouch), 2.0);
        oval.rotation.z += side * 0.55 * b.ouch;
      }
    }
    // angry: a warmer, hotter glow
    shellMat.uniforms.glow.value = b.glow * (1 + 0.08 * b.angryK);
    shadow.material.opacity = Math.max(0.3, 1 - b.hover / 30);
  }

  return { root, shadow, update, eyeHeight: 38, yawK: 0.22, box: { w: 86, h: 76 } };
}
