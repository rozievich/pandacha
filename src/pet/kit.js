// Small building blocks shared by the characters.
// The characters were designed in Blender (metres, Z up, -Y towards the viewer);
// these helpers convert those numbers to the scene (pixels, Y up, +Z towards the viewer).
import * as THREE from 'three';

export const D2R = Math.PI / 180;

export const pos = (x, y, z, u) => new THREE.Vector3(x * u, z * u, -y * u);
export const radii = (x, y, z, u) => new THREE.Vector3(x * u, z * u, y * u);

/** Blender XYZ Euler rotation (degrees) → quaternion. */
export function rot(x, y, z) {
  const qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), x * D2R);
  const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, -1), y * D2R);
  const qz = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), z * D2R);
  return qz.multiply(qy).multiply(qx);
}

/** Turns local +Z towards `n`. */
export const face = (n) =>
  new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n.clone().normalize());

const sphereCache = new Map();
export function unitSphere(seg = 48) {
  if (!sphereCache.has(seg)) sphereCache.set(seg, new THREE.SphereGeometry(1, seg, Math.max(8, seg >> 1)));
  return sphereCache.get(seg);
}

export function ellipsoid(r, material, seg = 40) {
  const m = new THREE.Mesh(unitSphere(seg), material);
  m.scale.copy(r);
  return m;
}

export const pbr = (hex, rough, opts = {}) =>
  new THREE.MeshPhysicalMaterial({
    color: new THREE.Color().setRGB(...hex, THREE.SRGBColorSpace),
    roughness: rough,
    metalness: 0,
    clearcoat: opts.clearcoat ?? 0,
    clearcoatRoughness: 0.06,
    side: opts.side ?? THREE.FrontSide,
  });

export const flat = (hex) =>
  new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...hex, THREE.SRGBColorSpace) });

/**
 * A rounded stroke through 3 or 5 points (x, y) in the node's XY plane:
 * mouths, brows and closed eyes. One tube per arc, with round caps.
 */
export function stroke(pts, width, material) {
  const g = new THREE.Group();
  const capGeo = unitSphere(12);
  for (let i = 0; i + 2 < pts.length; i += 2) {
    const a = new THREE.Vector3(pts[i][0], pts[i][1], 0);
    const m = new THREE.Vector3(pts[i + 1][0], pts[i + 1][1], 0);
    const b = new THREE.Vector3(pts[i + 2][0], pts[i + 2][1], 0);
    // control point so the curve passes through m
    const c = m.clone().multiplyScalar(2).sub(a.clone().add(b).multiplyScalar(0.5));
    const curve = new THREE.QuadraticBezierCurve3(a, c, b);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, width / 2, 8, false), material);
    tube.scale.z = 0.6;
    g.add(tube);
    for (const p of [a, b]) {
      const cap = new THREE.Mesh(capGeo, material);
      cap.position.copy(p);
      cap.scale.set(width / 2, width / 2, width * 0.3);
      g.add(cap);
    }
  }
  return g;
}

/** Soft round shadow under the character (it faces the camera, so it is a squashed disc). */
export function shadowDisc(width) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(0,0,0,0.34)');
  gr.addColorStop(0.55, 'rgba(0,0,0,0.16)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = gr;
  x.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  m.scale.set(width, width * 0.16, 1);
  m.renderOrder = -1;
  return m;
}

/** Exponential ease of an object field towards a target. */
export const ease = (o, k, to, speed, dt) => {
  o[k] += (to - o[k]) * Math.min(1, dt * speed);
};
