import * as THREE from './vendor/three/three.module.js';
import { OrbitControls } from './vendor/three/OrbitControls.js';

// Authored geometry; optional measurements drive proportional visualization,
// not garment pattern reconstruction, fabric physics, or a fit guarantee.
const DEFAULT_MODEL = { skinTone: '#c58f6c', hairColor: '#2b211c', hairStyle: 'short', bodyShape: 'regular', height: 178 };
const DEFAULT_OUTFIT = {
  top: { style: 'tshirt', color: '#f5f3ed' },
  bottom: { style: 'trousers', color: '#252525' },
  outerwear: null,
  shoes: { style: 'sneakers', color: '#f5f3ed' },
};
const SHAPES = {
  slim: { shoulders: .94, waist: .84, hips: .91, limb: .87 },
  regular: { shoulders: 1, waist: 1, hips: 1, limb: 1 },
  broad: { shoulders: 1.19, waist: 1.16, hips: 1.1, limb: 1.13 },
  curvy: { shoulders: .98, waist: .92, hips: 1.23, limb: 1.05 },
};
const color = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value || '') ? value : fallback;
const tint = (value, amount) => new THREE.Color(value).lerp(new THREE.Color(amount < 0 ? '#161512' : '#ffffff'), Math.abs(amount));
const vector = (point) => new THREE.Vector3(...point);

const cm = value => typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 300 ? value : null;
const mix = (a, b, amount) => a + (b - a) * amount;
function interpolate(nodes, y) {
  if (y <= nodes[0][0]) return nodes[0][1];
  for (let i = 1; i < nodes.length; i++) if (y <= nodes[i][0]) {
    const [a, b] = [nodes[i - 1], nodes[i]];
    return mix(a[1], b[1], (y - a[0]) / (b[0] - a[0]));
  }
  return nodes.at(-1)[1];
}
// Ramanujan's second approximation; scaling both radii by Ctarget/Cbase
// preserves the template's width/depth ratio and calibrates circumference.
function ellipseCircumference(rx, rz) {
  const h = ((rx - rz) / (rx + rz)) ** 2;
  return Math.PI * (rx + rz) * (1 + 3 * h / (10 + Math.sqrt(4 - 3 * h)));
}
function measurementCalibration(model, shape) {
  const measurements = model.measurements || {};
  const heightScale = Math.max(140, Math.min(210, Number(model.height) || 178)) / 186;
  const base = {
    chestCm: ellipseCircumference(.177 * shape.shoulders, .106) * 100,
    waistCm: ellipseCircumference(.151 * shape.waist, .090) * 100,
    hipsCm: ellipseCircumference(.192 * shape.hips, .109) * 100,
    shoulderCm: .416 * shape.shoulders * 100,
    inseamCm: .85 * heightScale * 100,
  };
  const info = {
    mode: 'proportional', displayClamped: false, clampedFields: [], clamps: [], body: {}, garments: {}, unsupportedFields: [],
    limitations: ['Proportional mannequin preview, not a fit prediction or fabric simulation.', 'Sleeve measurements control approximate vertical extent; sleeve patterns and drape are not reconstructed.'],
  };
  const bound = (value, min, max, field, reason) => {
    const displayed = Math.max(min, Math.min(max, value));
    if (Math.abs(displayed - value) > .0001) {
      info.displayClamped = true;
      if (!info.clampedFields.includes(field)) info.clampedFields.push(field);
      info.clamps.push({ field, requestedCm: value, displayedCm: displayed, reason });
    }
    return displayed;
  };
  const factors = {};
  for (const key of ['chestCm', 'waistCm', 'hipsCm', 'shoulderCm']) {
    const requested = cm(measurements[key]);
    const displayed = requested === null ? base[key] : bound(requested, base[key] * .45, base[key] * 2.5, `model.${key}`, 'Outside the mannequin proportion display range.');
    factors[key] = displayed / base[key];
    info.body[key] = displayed;
  }
  const requestedInseam = cm(measurements.inseamCm);
  const crotch = requestedInseam === null ? .85 : bound(requestedInseam, .48 * heightScale * 100, 1.17 * heightScale * 100, 'model.inseamCm', 'Inseam would leave an implausible torso proportion.') / (heightScale * 100);
  info.body.inseamCm = crotch * heightScale * 100;
  const horizontal = [
    [0, factors.hipsCm], [.93, factors.hipsCm], [1.16, factors.waistCm],
    [1.28, factors.chestCm], [1.38, factors.chestCm],
    [1.433, factors.shoulderCm], [1.50, 1], [1.86, 1],
  ];
  // Only Y is globally height-scaled. Horizontal radii already use metres;
  // vertical measurements must be divided by heightScale before deformation.
  const y = value => interpolate([[0, 0], [.85, crotch], [1.474, 1.474], [1.86, 1.86]], value);
  return { base, factors, heightScale, horizontal, y, crotch, info, bound };
}
function deformPart(group, transform) {
  group.updateMatrixWorld(true);
  group.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.geometry.applyMatrix4(mesh.matrixWorld);
    mesh.position.set(0, 0, 0); mesh.rotation.set(0, 0, 0); mesh.scale.set(1, 1, 1);
    const positions = mesh.geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const point = transform(positions.getX(i), positions.getY(i), positions.getZ(i));
      positions.setXYZ(i, ...point);
    }
    positions.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingSphere();
  });
}
function bodyTransform(calibration) {
  return (x, y, z) => {
    const scale = interpolate(calibration.horizontal, y);
    return [x * scale, calibration.y(y), z * scale];
  };
}

function applyGarmentMeasurements(group, slot, item, shape, calibration) {
  const sizing = item.sizing || {};
  const known = Object.keys(sizing).filter(key => key !== 'size' && cm(sizing[key]) !== null);
  if (!known.length) { deformPart(group, bodyTransform(calibration)); return; }
  const { heightScale, info, bound } = calibration;
  info.garments[slot] = {};
  const result = info.garments[slot];
  const minSurface = (value, minimum, key) => bound(value, minimum, 300, `${slot}.${key}`, 'Garment is smaller than the preview body. Its displayed surface is limited to avoid severe intersection; this is not a fit prediction.');
  if (slot === 'top') {
    const ease = item.style === 'hoodie' ? .013 : item.style === 'sweater' ? .009 : .004;
    const baseChest = ellipseCircumference(.177 * shape.shoulders + ease, .106 + ease) * 100;
    const requestedChest = cm(sizing.chestCm);
    const chestScale = requestedChest === null ? calibration.factors.chestCm : minSurface(requestedChest, info.body.chestCm + .3, 'chestCm') / baseChest;
    if (requestedChest !== null) result.chestCm = chestScale * baseChest;
    const requestedShoulder = cm(sizing.shoulderCm);
    const shoulderScale = requestedShoulder === null ? calibration.factors.shoulderCm : minSurface(requestedShoulder, info.body.shoulderCm, 'shoulderCm') / calibration.base.shoulderCm;
    if (requestedShoulder !== null) result.shoulderCm = shoulderScale * calibration.base.shoulderCm;
    const hipScale = requestedChest === null ? calibration.factors.hipsCm : chestScale;
    const waistScale = requestedChest === null ? calibration.factors.waistCm : chestScale;
    const horizontal = [[0, hipScale], [.998, hipScale], [1.16, waistScale], [1.28, chestScale], [1.38, chestScale], [1.433, shoulderScale], [1.474, 1]];
    const shoulderY = calibration.y(1.474);
    const requestedLength = cm(sizing.lengthCm);
    const defaultHem = calibration.y(.998);
    const chestY = calibration.y(1.28);
    const minimumLength = (shoulderY - chestY + .04) * heightScale * 100;
    const hem = requestedLength === null ? defaultHem : shoulderY - bound(requestedLength, minimumLength, (shoulderY - .08) * heightScale * 100, `${slot}.lengthCm`, 'Garment length exceeds the display range.') / (heightScale * 100);
    if (requestedLength !== null) result.lengthCm = (shoulderY - hem) * heightScale * 100;
    for (const child of group.children) {
      const sleeve = child.userData.sleeve;
      const sleeveEnd = item.style === 'tshirt' ? 1.265 : .93;
      const requestedSleeve = cm(sizing.sleeveCm);
      const sleeveLength = requestedSleeve === null ? null : bound(requestedSleeve, 4, 100, `${slot}.sleeveCm`, 'Sleeve length exceeds the display range.');
      if (sleeveLength !== null) result.sleeveCm = sleeveLength;
      deformPart(child, (x, y, z) => {
        const scale = interpolate(horizontal, y);
        let outputY = calibration.y(y);
        if (sleeve && sleeveLength !== null) {
          const anchor = calibration.y(1.44);
          // Sleeve length is a vertical proportion, not a reconstructed sleeve
          // pattern/curved centreline; the UI must retain that limitation.
          const extent = sleeveLength / (heightScale * 100);
          outputY = anchor - (anchor - outputY) / (anchor - calibration.y(sleeveEnd)) * extent;
        } else if (!sleeve && y <= 1.28) {
          outputY = chestY - (chestY - outputY) / (chestY - defaultHem) * (chestY - hem);
        }
        return [x * scale, outputY, z * scale];
      });
    }
    for (const key of known) if (!['chestCm', 'lengthCm', 'shoulderCm', 'sleeveCm'].includes(key)) info.unsupportedFields.push(`${slot}.${key}`);
    return;
  }
  if (slot === 'bottom') {
    const isSkirt = item.style === 'skirt';
    const baseWaist = ellipseCircumference((isSkirt ? .164 : .165) * shape.waist, isSkirt ? .098 : .102) * 100;
    const baseHips = ellipseCircumference((isSkirt ? .193 : .192) * shape.hips, isSkirt ? .114 : .109) * 100;
    const requestedWaist = cm(sizing.waistCm), requestedHips = cm(sizing.hipsCm);
    const waistScale = requestedWaist === null ? calibration.factors.waistCm : minSurface(requestedWaist, info.body.waistCm + .3, 'waistCm') / baseWaist;
    const hipScale = requestedHips === null ? calibration.factors.hipsCm : minSurface(requestedHips, info.body.hipsCm + .3, 'hipsCm') / baseHips;
    if (requestedWaist !== null) result.waistCm = waistScale * baseWaist;
    if (requestedHips !== null) result.hipsCm = hipScale * baseHips;
    const requestedInseam = cm(sizing.inseamCm);
    const originalHem = item.style === 'shorts' ? .55 : .092;
    const hem = requestedInseam === null || isSkirt ? calibration.y(originalHem) : calibration.crotch - bound(requestedInseam, 5, (calibration.crotch + .015) * heightScale * 100, `${slot}.inseamCm`, 'Inseam would extend below the studio floor.') / (heightScale * 100);
    if (requestedInseam !== null && !isSkirt) result.inseamCm = (calibration.crotch - hem) * heightScale * 100;
    deformPart(group, (x, y, z) => {
      const scale = interpolate([[0, hipScale], [isSkirt ? .95 : .93, hipScale], [isSkirt ? 1.035 : 1.036, waistScale]], y);
      let outputY = calibration.y(y);
      if (!isSkirt && requestedInseam !== null && y < .85) outputY = calibration.crotch - (.85 - y) / (.85 - originalHem) * (calibration.crotch - hem);
      return [x * scale, outputY, z * scale];
    });
    for (const key of known) if (!['waistCm', 'hipsCm', ...(isSkirt ? [] : ['inseamCm'])].includes(key)) info.unsupportedFields.push(`${slot}.${key}`);
    return;
  }
  deformPart(group, bodyTransform(calibration));
  for (const key of known) info.unsupportedFields.push(`${slot}.${key}`);
}

function clearLengthenedTop(group, item, calibration) {
  // Lengthening a template must not move its narrow waist over a wider pelvis.
  // Only the unmeasured lower silhouette can change; chest and length stay fixed.
  if (cm(item?.sizing?.lengthCm) === null) return;
  const top = group.getObjectByName('top'), bottom = group.getObjectByName('bottom');
  const torso = top?.children.find(child => !child.userData.sleeve);
  const surface = torso?.children[0];
  if (!surface?.geometry || !bottom) return;
  const positions = surface.geometry.attributes.position;
  const rows = Array.from({ length: 4 }, (_, row) => {
    let rx = 0, rz = 0;
    for (let j = 0; j <= 40; j++) {
      rx = Math.max(rx, Math.abs(positions.getX(row * 41 + j)));
      rz = Math.max(rz, Math.abs(positions.getZ(row * 41 + j)));
    }
    return { y: positions.getY(row * 41), rx, rz };
  });
  const hem = rows[0].y, chest = rows[3].y;
  if (hem >= calibration.y(.998) - .001) return;
  const samples = [];
  const collect = mesh => {
    if (!mesh.geometry) return;
    const points = mesh.geometry.attributes.position;
    const append = (x, y, z) => { if (y >= hem && y < chest - .001) samples.push([x, y, z]); };
    for (let i = 0; i < points.count; i++) append(points.getX(i), points.getY(i), points.getZ(i));
    // Include triangle centres so pockets, waistband tubes and sloping faces
    // are checked between their vertices, not just at the trouser ring heights.
    const indices = mesh.geometry.index;
    if (indices) for (let i = 0; i < indices.count; i += 3) {
      const a = indices.getX(i), b = indices.getX(i + 1), c = indices.getX(i + 2);
      append((points.getX(a) + points.getX(b) + points.getX(c)) / 3,
        (points.getY(a) + points.getY(b) + points.getY(c)) / 3,
        (points.getZ(a) + points.getZ(b) + points.getZ(c)) / 3);
    }
  };
  bottom.traverse(collect);
  const bodySurface = group.getObjectByName('measurement-body');
  if (bodySurface) collect(bodySurface);
  const envelope = factor => ({
    x: rows.map((row, i) => [row.y, row.rx * (i < 3 ? factor : 1)]),
    z: rows.map((row, i) => [row.y, row.rz * (i < 3 ? factor : 1)]),
  });
  const clears = factor => {
    const radii = envelope(factor);
    return samples.every(([x, y, z]) => {
      const rx = interpolate(radii.x, y) - .006, rz = interpolate(radii.z, y) - .006;
      return rx > 0 && rz > 0 && (x / rx) ** 2 + (z / rz) ** 2 <= .985;
    });
  };
  if (clears(1)) return;
  let lower = 1, upper = 3;
  for (let i = 0; i < 17; i++) {
    const candidate = (lower + upper) / 2;
    if (clears(candidate)) upper = candidate; else lower = candidate;
  }
  const scale = rows.map((row, i) => [row.y, i < 3 ? upper : 1]);
  torso.traverse(mesh => {
    if (!mesh.geometry) return;
    const points = mesh.geometry.attributes.position;
    for (let i = 0; i < points.count; i++) {
      const y = points.getY(i);
      if (y >= chest) continue;
      const factor = interpolate(scale, y);
      points.setX(i, points.getX(i) * factor); points.setZ(i, points.getZ(i) * factor);
    }
    points.needsUpdate = true;
    mesh.geometry.computeVertexNormals(); mesh.geometry.computeBoundingSphere();
  });
  const { info } = calibration;
  info.garments.top.genericLowerShapeAdjusted = true;
  info.limitations.push('The unmeasured lower top silhouette is widened to clear the body and trousers; it does not reconstruct the garment cut.');
  if (!clears(upper) || upper > 1.6 || cm(item.sizing.waistCm) !== null || cm(item.sizing.hipsCm) !== null) {
    info.displayClamped = true;
    info.clampedFields.push('top.layering');
    info.clamps.push({ field: 'top.layering', reason: 'The supplied dimensions do not define a clean layered silhouette. A neutral mannequin preview is shown instead of implying fit.' });
  }
}

function clothMaterial(value, roughness = .87) {
  return new THREE.MeshStandardMaterial({ color: value, roughness, metalness: 0 });
}
function addMesh(parent, geometry, material) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
function ellipsoid(parent, material, position, scale, segments = 24) {
  const mesh = addMesh(parent, new THREE.SphereGeometry(1, segments, Math.max(10, Math.round(segments * .7))), material);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  return mesh;
}

// Elliptical cross-sections produce smooth, continuous body and garment surfaces.
function loft(parent, rings, material, { segments = 40, opening = 0, caps = true } = {}) {
  const positions = [], indices = [];
  for (const ring of rings) {
    for (let j = 0; j <= segments; j++) {
      const angle = opening + j / segments * (Math.PI * 2 - opening * 2);
      positions.push((ring.x || 0) + Math.sin(angle) * ring.rx, ring.y, (ring.z || 0) + Math.cos(angle) * ring.rz);
    }
  }
  for (let row = 0; row < rings.length - 1; row++) {
    for (let j = 0; j < segments; j++) {
      const a = row * (segments + 1) + j, b = a + segments + 1;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  if (!opening && caps) {
    for (const end of [0, rings.length - 1]) {
      const ring = rings[end], center = positions.length / 3;
      positions.push(ring.x || 0, ring.y, ring.z || 0);
      for (let j = 0; j < segments; j++) {
        const a = end * (segments + 1) + j;
        if (end === 0) indices.push(center, a + 1, a);
        else indices.push(center, a, a + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return addMesh(parent, geometry, material);
}
function seam(parent, material, points, radius = .0025, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points.map(vector), closed, 'centripetal');
  return addMesh(parent, new THREE.TubeGeometry(curve, Math.max(12, points.length * 5), radius, 6, closed), material);
}
function rim(parent, material, center, rx, rz, radius = .003) {
  const points = Array.from({ length: 24 }, (_, i) => {
    const angle = i / 24 * Math.PI * 2;
    return [center[0] + Math.sin(angle) * rx, center[1], center[2] + Math.cos(angle) * rz];
  });
  return seam(parent, material, points, radius, true);
}
function panel(parent, material, points) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  const indices = [];
  for (let i = 1; i < points.length - 1; i++) indices.push(0, i, i + 1);
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return addMesh(parent, geometry, material);
}
function disposeTree(object) {
  const geometries = new Set(), materials = new Set();
  object.traverse(child => {
    if (child.geometry) geometries.add(child.geometry);
    if (child.material) for (const material of [].concat(child.material)) materials.add(material);
    if (child.shadow) child.shadow.dispose();
  });
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(material => material.dispose());
}

function addHead(parent, skin, skinShade, hairColor, hairStyle) {
  const headGeometry = new THREE.SphereGeometry(1, 40, 32);
  const positions = headGeometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i);
    const jaw = y < -.2 ? 1 - Math.min(.17, (-y - .2) * .22) : 1;
    positions.setXYZ(i, positions.getX(i) * .126 * jaw, y * .169, positions.getZ(i) * .111);
  }
  headGeometry.computeVertexNormals();
  const head = addMesh(parent, headGeometry, skin);
  head.position.set(0, 1.659, 0);
  loft(parent, [{ y: 1.415, rx: .064, rz: .058 }, { y: 1.50, rx: .052, rz: .052 }, { y: 1.56, rx: .057, rz: .056 }], skin);
  for (const side of [-1, 1]) {
    ellipsoid(parent, skin, [side * .124, 1.665, -.005], [.023, .037, .017]);
    ellipsoid(parent, skinShade, [side * .137, 1.665, .005], [.009, .020, .008], 16);
  }
  const eyeWhite = clothMaterial('#eee8de', .7);
  const iris = clothMaterial('#352c24', .6);
  const hair = clothMaterial(hairColor, .88);
  const lip = clothMaterial(tint(skin.color, -.23), .8);
  for (const side of [-1, 1]) {
    const x = side * .047;
    ellipsoid(parent, eyeWhite, [x, 1.682, .102], [.022, .0077, .009], 20);
    ellipsoid(parent, iris, [x, 1.682, .111], [.0064, .0066, .003], 16);
    seam(parent, skinShade, [[x - .020, 1.683, .106], [x, 1.690, .112], [x + .020, 1.683, .106]], .0022);
    seam(parent, hair, [[x - .021, 1.709, .100], [x, 1.715, .105], [x + .020, 1.711, .100]], .0033);
  }
  ellipsoid(parent, skin, [0, 1.662, .106], [.009, .033, .015], 20);
  ellipsoid(parent, skin, [0, 1.641, .124], [.015, .018, .018], 20);
  for (const side of [-1, 1]) ellipsoid(parent, skinShade, [side * .010, 1.630, .128], [.003, .002, .003], 12);
  seam(parent, lip, [[-.021, 1.598, .101], [-.009, 1.598, .108], [0, 1.597, .110], [.009, 1.598, .108], [.021, 1.598, .101]], .0023);
  ellipsoid(parent, skin, [0, 1.590, .103], [.018, .0035, .005], 20);
  if (hairStyle === 'bald') return;

  // A continuous fitted hair cap follows the skull, with an open face.
  const vertices = [], indices = [], horizontal = 48, vertical = 18;
  for (let row = 0; row <= vertical; row++) {
    for (let j = 0; j <= horizontal; j++) {
      const azimuth = j / horizontal * Math.PI * 2;
      const front = Math.max(0, Math.cos(azimuth));
      const end = 1.80 - front * .68;
      const polar = row / vertical * end;
      const volume = hairStyle === 'curly' ? 1.08 : 1;
      vertices.push(Math.sin(azimuth) * Math.sin(polar) * .133 * volume,
        1.661 + Math.cos(polar) * .177 * volume,
        Math.cos(azimuth) * Math.sin(polar) * .119 * volume - .004);
    }
  }
  for (let row = 0; row < vertical; row++) for (let j = 0; j < horizontal; j++) {
    const a = row * (horizontal + 1) + j, b = a + horizontal + 1;
    indices.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const cap = new THREE.BufferGeometry();
  cap.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  cap.setIndex(indices); cap.computeVertexNormals(); addMesh(parent, cap, hair);
  const highlight = ['curly', 'long', 'bob'].includes(hairStyle) ? clothMaterial(tint(hairColor, .045), .95) : hair;
  if (hairStyle === 'curly') {
    for (let row = 0; row < 4; row++) {
      const polar = .26 + row * .34, count = 7 + row * 5;
      for (let j = 0; j < count; j++) {
        const azimuth = j / count * Math.PI * 2 + row * .25;
        if (row === 3 && Math.cos(azimuth) > .68) continue;
        const x = Math.sin(azimuth) * Math.sin(polar) * .142;
        const z = Math.cos(azimuth) * Math.sin(polar) * .126 - .006;
        const y = 1.665 + Math.cos(polar) * .181;
        ellipsoid(parent, j % 3 ? hair : highlight, [x, y, z], [.023, .023, .023], 10);
      }
    }
  } else if (hairStyle === 'long' || hairStyle === 'bob') {
    const bottom = hairStyle === 'long' ? 1.28 : 1.49;
    loft(parent, [
      { y: bottom, rx: .143, rz: .084, z: -.033 },
      { y: bottom + .045, rx: .154, rz: .105, z: -.026 },
      { y: 1.62, rx: .143, rz: .120, z: -.007 },
      { y: 1.75, rx: .114, rz: .106, z: -.006 },
    ], hair, { opening: .70, caps: false });
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
      seam(parent, i === 1 ? highlight : hair,
        [[side * (.098 + i * .007), 1.77, .041], [side * (.139 + i * .004), 1.61, .061], [side * (.126 + i * .009), bottom + .025, .045]], .006);
    }
  }
}

function armRings(side, shape, extra = 0, sleeveEnd = .90) {
  const shoulder = .208 * shape.shoulders;
  const wrist = .337 + (shape.shoulders - 1) * .15;
  const samples = [
    { y: .88, x: wrist, rx: .030 * shape.limb },
    { y: .95, x: wrist - .006, rx: .036 * shape.limb },
    { y: 1.07, x: wrist - .018, rx: .046 * shape.limb },
    { y: 1.17, x: shoulder + .076, rx: .049 * shape.limb },
    { y: 1.29, x: shoulder + .047, rx: .057 * shape.limb },
    { y: 1.39, x: shoulder + .012, rx: .066 * shape.limb },
    { y: 1.44, x: shoulder, rx: .052 * shape.limb },
  ];
  const rings = samples.filter(p => p.y >= sleeveEnd);
  if (rings[0].y !== sleeveEnd) {
    const index = samples.findIndex(p => p.y > sleeveEnd);
    const lower = samples[Math.max(0, index - 1)], upper = samples[Math.max(0, index)];
    const ratio = (sleeveEnd - lower.y) / (upper.y - lower.y || 1);
    rings.unshift({ y: sleeveEnd, x: lower.x + (upper.x - lower.x) * ratio, rx: lower.rx + (upper.rx - lower.rx) * ratio });
  }
  return rings.map(p => ({ x: side * p.x, y: p.y, z: -.005, rx: p.rx + extra, rz: p.rx * .88 + extra }));
}
function addBody(parent, shape, skin, skinShade) {
  const legX = .098 * shape.hips;
  for (const side of [-1, 1]) {
    loft(parent, [
      { x: side * legX, y: .065, rx: .034, rz: .037 },
      { x: side * legX, y: .20, rx: .042 * shape.limb, rz: .046 },
      { x: side * legX, y: .35, rx: .057 * shape.limb, rz: .059 },
      { x: side * legX, y: .49, rx: .045 * shape.limb, rz: .052 },
      { x: side * legX, y: .67, rx: .066 * shape.hips, rz: .072 },
      { x: side * legX, y: .86, rx: .081 * shape.hips, rz: .087 },
      { x: side * legX, y: .94, rx: .081 * shape.hips, rz: .083 },
    ], skin);
    loft(parent, armRings(side, shape, 0, .88), skin);
    const handX = side * (.337 + (shape.shoulders - 1) * .15);
    const palm = ellipsoid(parent, skin, [handX, .837, .001], [.035 * shape.limb, .056, .020]);
    palm.rotation.z = side * -.08;
    for (let finger = 0; finger < 4; finger++) {
      const x = handX + side * (-.021 + finger * .012);
      const length = [.037, .046, .044, .033][finger];
      const digit = ellipsoid(parent, skin, [x, .793 - length * .15, .003 + Math.sin(finger) * .002], [.008, length * .55, .009], 12);
      digit.rotation.z = side * -.05;
    }
    const thumb = ellipsoid(parent, skin, [handX - side * .035, .835, .014], [.011, .031, .012], 14);
    thumb.rotation.z = side * -.39;
    seam(parent, skinShade, [[handX - .022, .836, .020], [handX, .832, .022], [handX + .020, .835, .020]], .0009);
  }
}
function torsoRings(shape, hem = .998, extra = 0) {
  return [
    { y: hem, rx: .173 * shape.hips + extra, rz: .101 + extra },
    { y: 1.065, rx: .162 * shape.waist + extra, rz: .092 + extra },
    { y: 1.16, rx: .151 * shape.waist + extra, rz: .090 + extra },
    { y: 1.28, rx: .177 * shape.shoulders + extra, rz: .106 + extra },
    { y: 1.38, rx: .196 * shape.shoulders + extra, rz: .105 + extra },
    { y: 1.433, rx: .208 * shape.shoulders + extra, rz: .079 + extra },
    { y: 1.474, rx: .066 + extra * .4, rz: .061 + extra * .4 },
  ];
}
function addTop(parent, shape, item) {
  const garment = parent;
  parent = new THREE.Group();
  garment.add(parent);
  const material = clothMaterial(item.color), stitch = clothMaterial(tint(item.color, -.16));
  const isTee = item.style === 'tshirt', isHoodie = item.style === 'hoodie';
  const ease = isHoodie ? .013 : item.style === 'sweater' ? .009 : .004;
  const rings = torsoRings(shape, .998, ease);
  loft(parent, rings, material);
  rim(parent, stitch, [0, 1.474, 0], rings.at(-1).rx, rings.at(-1).rz, isTee ? .004 : .006);
  rim(parent, stitch, [0, 1.005, 0], rings[0].rx, rings[0].rz, .0024);
  for (const side of [-1, 1]) {
    const sleevePart = new THREE.Group();
    sleevePart.userData.sleeve = true;
    garment.add(sleevePart);
    const sleeve = armRings(side, shape, .011 + ease, isTee ? 1.265 : .93);
    // The sleeve crown overlaps the shoulder instead of sharing a coplanar cap
    // with the arm; this closes the small exposed-skin seam at the shoulder.
    const crown = sleeve.at(-1);
    sleeve.push({ ...crown, y: 1.451, x: crown.x - side * .009, rx: crown.rx * .86, rz: crown.rz * .94 });
    loft(sleevePart, sleeve, material);
    const cuff = sleeve[0];
    rim(sleevePart, stitch, [cuff.x, cuff.y + .003, cuff.z], cuff.rx, cuff.rz, isTee ? .0024 : .004);
  }
  if (item.style === 'shirt') {
    // Mirrored collar panels need both faces visible as the model turns.
    material.side = THREE.DoubleSide;
    seam(parent, stitch, [[0, 1.433, .083], [0, 1.31, .113], [0, 1.17, .097], [0, 1.01, .110]], .003);
    for (const side of [-1, 1]) panel(parent, material, [[side * .015, 1.464, .063], [side * .079, 1.447, .077], [side * .066, 1.376, .115], [side * .028, 1.422, .100]]);
    for (let i = 0; i < 5; i++) ellipsoid(parent, stitch, [0, 1.39 - i * .072, i < 2 ? .116 : .103], [.005, .005, .003], 12);
  }
  if (isHoodie) {
    ellipsoid(parent, material, [0, 1.485, -.073], [.123, .101, .072]);
    for (const side of [-1, 1]) seam(parent, stitch, [[side * .042, 1.466, .069], [side * .042, 1.36, .121], [side * .046, 1.31, .123]], .0025);
    seam(parent, stitch, [[-.107, 1.16, .098], [-.092, 1.09, .108], [0, 1.078, .113], [.092, 1.09, .108], [.107, 1.16, .098]], .0026);
  }
  if (item.style === 'sweater') {
    for (let i = 0; i < 3; i++) rim(parent, stitch, [0, 1.003 + i * .006, 0], rings[0].rx, rings[0].rz, .0015);
  }
}
function addBottom(parent, shape, item) {
  const material = clothMaterial(item.color, item.style === 'jeans' ? .98 : .83);
  const stitch = clothMaterial(tint(item.color, item.style === 'jeans' ? .17 : -.14));
  const legX = .098 * shape.hips;
  if (item.style === 'skirt') {
    loft(parent, [
      { y: .625, rx: .239 * shape.hips, rz: .136 },
      { y: .68, rx: .235 * shape.hips, rz: .133 },
      { y: .83, rx: .214 * shape.hips, rz: .124 },
      { y: .95, rx: .193 * shape.hips, rz: .114 },
      { y: 1.035, rx: .164 * shape.waist, rz: .098 },
    ], material);
    rim(parent, stitch, [0, .633, 0], .238 * shape.hips, .136, .002);
    seam(parent, stitch, [[.13 * shape.hips, .64, .114], [.12 * shape.hips, .83, .104], [.105 * shape.waist, 1.03, .080]], .0017);
    return;
  }
  const shorts = item.style === 'shorts';
  for (const side of [-1, 1]) {
    const rings = shorts ? [
      { y: .55, rx: .087 * shape.hips, rz: .083 },
      { y: .67, rx: .094 * shape.hips, rz: .087 },
      { y: .85, rx: .096 * shape.hips, rz: .100 },
      { y: .89, rx: .096 * shape.hips, rz: .103 },
      { y: .93, rx: .096 * shape.hips, rz: .109 },
      { y: 1.036, rx: .096 * shape.hips, rz: .102 },
    ] : [
      { y: .092, rx: .057 * shape.limb, rz: .062 },
      { y: .24, rx: .063 * shape.limb, rz: .065 },
      { y: .47, rx: .065 * shape.limb, rz: .072 },
      { y: .65, rx: .081 * shape.hips, rz: .083 },
      { y: .85, rx: .095 * shape.hips, rz: .102 },
      { y: .89, rx: .096 * shape.hips, rz: .103 },
      { y: .93, rx: .096 * shape.hips, rz: .109 },
      { y: 1.036, rx: .096 * shape.hips, rz: .102 },
    ];
    for (const ring of rings) ring.x = side * legX;
    const leg = loft(parent, rings, material, { caps: false });
    const positions = leg.geometry.attributes.position;
    // Each leg becomes half of the shared hip/waist surface. This makes a
    // continuous trouser front without a separate pelvis block sitting on it.
    for (let row = 0; row < rings.length; row++) {
      const ring = rings[row];
      const blend = Math.max(0, Math.min(1, (ring.y - .85) / .08));
      const waistBlend = Math.max(0, (ring.y - .93) / .106);
      const hipRadius = .192 * shape.hips * (1 - waistBlend) + .165 * shape.waist * waistBlend;
      for (let j = 0; j <= 40; j++) {
        const angle = j / 40 * Math.PI * 2;
        const x = side > 0 ? Math.max(0, Math.sin(angle)) : Math.min(0, Math.sin(angle));
        const index = row * 41 + j;
        positions.setX(index, positions.getX(index) * (1 - blend) + x * hipRadius * blend);
      }
    }
    positions.needsUpdate = true;
    leg.geometry.computeVertexNormals();
    const bottom = rings[0];
    rim(parent, stitch, [side * legX, bottom.y + .005, 0], bottom.rx, bottom.rz, .0023);
    if (!shorts) seam(parent, stitch, [[side * legX, .12, .063], [side * legX, .47, .074], [side * legX, .70, .090], [side * legX, .86, .105]], .0013);
    seam(parent, stitch, [[side * .065 * shape.hips, 1.018, .096], [side * .111 * shape.hips, .954, .099], [side * .166 * shape.hips, .935, .081]], .0022);
  }
  rim(parent, stitch, [0, 1.027, 0], .166 * shape.waist, .103, .004);
}
function addOuterwear(parent, shape, item) {
  if (!item) return;
  const coat = item.style === 'coat';
  const material = clothMaterial(item.color, .88);
  material.side = THREE.DoubleSide;
  const trim = clothMaterial(tint(item.color, -.18));
  const hem = coat ? .64 : .965;
  const rings = [
    { y: hem, rx: .215 * shape.hips, rz: .140 },
    ...(coat ? [{ y: .93, rx: .210 * shape.hips, rz: .138 }] : []),
    { y: 1.07, rx: .188 * shape.waist, rz: .121 },
    { y: 1.27, rx: .202 * shape.shoulders, rz: .137 },
    { y: 1.39, rx: .219 * shape.shoulders, rz: .125 },
    { y: 1.45, rx: .219 * shape.shoulders, rz: .097 },
    { y: 1.49, rx: .085, rz: .075 },
  ];
  loft(parent, rings, material, { opening: .37, caps: false });
  for (const side of [-1, 1]) {
    const sleeves = armRings(side, shape, .033, .91);
    loft(parent, sleeves, material);
    const cuff = sleeves[0]; rim(parent, trim, [cuff.x, .918, cuff.z], cuff.rx, cuff.rz, .0032);
    panel(parent, material, [[side * .030, 1.48, .075], [side * .129, 1.432, .111], [side * .149, 1.34, .135], [side * .078, 1.255, .145], [side * .055, 1.40, .134]]);
    seam(parent, trim, [[side * .031, 1.477, .078], [side * .115, 1.427, .127], [side * .085, 1.35, .146]], .0024);
    const pocketY = coat ? .95 : 1.10;
    seam(parent, trim, [[side * .110 * shape.hips, pocketY + .035, .126], [side * .165 * shape.hips, pocketY - .015, .105]], .0032);
    for (let i = 0; i < (coat ? 3 : 2); i++) ellipsoid(parent, trim, [side * .081 * shape.waist, 1.18 - i * .14, .135], [.006, .006, .003], 12);
  }
}
function addShoes(parent, shape, item) {
  const material = clothMaterial(item.color, item.style === 'sneakers' ? .75 : .53);
  const sole = clothMaterial(item.style === 'sneakers' ? '#e5e2db' : '#332d28', .95);
  const detail = clothMaterial(tint(item.color, -.26), .95);
  for (const side of [-1, 1]) {
    const x = side * .098 * shape.hips;
    ellipsoid(parent, sole, [x, .023, .038], [.062, .023, .151]);
    ellipsoid(parent, material, [x, .063, .037], [.058, .048, .143]);
    if (item.style === 'boots') {
      loft(parent, [{ x, y: .065, z: -.031, rx: .052, rz: .072 }, { x, y: .15, z: -.022, rx: .047, rz: .055 }, { x, y: .235, z: -.013, rx: .047, rz: .048 }], material);
      rim(parent, detail, [x, .234, -.013], .047, .048, .003);
    } else if (item.style === 'sneakers') {
      ellipsoid(parent, material, [x, .096, -.010], [.030, .018, .066], 20);
      for (let i = 0; i < 4; i++) seam(parent, sole, [[x - .023, .107 - i * .003, .008 + i * .017], [x, .115 - i * .003, .010 + i * .017], [x + .023, .107 - i * .003, .008 + i * .017]], .0021);
    } else {
      seam(parent, detail, [[x - .047, .084, .046], [x, .110, .052], [x + .047, .084, .046]], .006);
    }
  }
}
function buildModel(configuration) {
  const model = { ...DEFAULT_MODEL, ...configuration?.model };
  const outfit = { ...DEFAULT_OUTFIT, ...configuration?.outfit };
  model.skinTone = color(model.skinTone, DEFAULT_MODEL.skinTone);
  model.hairColor = color(model.hairColor, DEFAULT_MODEL.hairColor);
  const shape = SHAPES[model.bodyShape] || SHAPES.regular;
  const calibration = measurementCalibration(model, shape);
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.name = 'body'; group.add(body);
  const skin = clothMaterial(model.skinTone, .82), skinShade = clothMaterial(tint(model.skinTone, -.13), .9);
  addBody(body, shape, skin, skinShade);
  const hasMeasurements = Object.values(model.measurements || {}).some(value => cm(value) !== null)
    || Object.values(outfit).some(item => Object.entries(item?.sizing || {}).some(([key, value]) => key !== 'size' && cm(value) !== null));
  if (hasMeasurements) {
    const baseTorso = torsoRings(shape);
    baseTorso.unshift({ y: .93, rx: .192 * shape.hips, rz: .109 });
    const undershirt = loft(body, baseTorso, clothMaterial('#f5f3ed'));
    undershirt.name = 'measurement-body';
  }
  addHead(body, skin, skinShade, model.hairColor, model.hairStyle);
  deformPart(body, bodyTransform(calibration));
  for (const [slot, render] of [['bottom', addBottom], ['top', addTop], ['outerwear', addOuterwear], ['shoes', addShoes]]) {
    const item = outfit[slot] || DEFAULT_OUTFIT[slot];
    if (item) {
      const garment = new THREE.Group();
      garment.name = slot;
      render(garment, shape, { style: item.style, color: color(item.color, DEFAULT_OUTFIT[slot]?.color || '#6d7561') });
      applyGarmentMeasurements(garment, slot, item, shape, calibration);
      group.add(garment);
    }
  }
  clearLengthenedTop(group, outfit.top, calibration);
  // A constrained preview must not visually advertise the selected garment as
  // fitting. Show that part in neutral mannequin colours as well as returning
  // the explicit clamp reason for the interface's measurement warning.
  for (const garment of group.children) {
    if (garment.name === 'body') continue;
    if (!calibration.info.clampedFields.some(field => field.startsWith(`${garment.name}.`) || field.startsWith('model.'))) continue;
    garment.traverse(mesh => {
      if (!mesh.material) return;
      for (const material of [].concat(mesh.material)) material.color.set(garment.name === 'bottom' ? '#7d8078' : '#e2dfd6');
    });
  }
  group.scale.y = calibration.heightScale;
  group.userData.measurementInfo = calibration.info;
  return group;
}

export function createModelViewer(container, initialConfig) {
  if (!(container instanceof HTMLElement)) throw new Error('The 3D preview container is missing.');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
  } catch {
    throw new Error('This browser cannot display the 3D model. Enable hardware acceleration or try a browser with WebGL 2 support. You can still save clothes and outfits.');
  }
  const canvas = renderer.domElement;
  canvas.className = 'model-canvas';
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Interactive 3D outfit model. Drag to rotate, scroll or pinch to zoom. Use left and right arrow keys to rotate.');
  container.append(canvas);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e7ece1');
  scene.fog = new THREE.Fog('#e7ece1', 7, 15);
  const camera = new THREE.PerspectiveCamera(35, 1, .1, 30);
  camera.position.set(.13, 1.10, 3.85);
  const controls = new OrbitControls(camera, canvas);
  // Touch and size rules are supplied by the page's CSP-compatible stylesheet.
  canvas.removeAttribute('style');
  controls.target.set(0, .98, 0);
  controls.enablePan = false;
  controls.minDistance = 2.15;
  controls.maxDistance = 5.7;
  controls.minPolarAngle = .75;
  controls.maxPolarAngle = 1.78;
  controls.rotateSpeed = .65;
  controls.zoomSpeed = .75;
  controls.enableDamping = true;
  controls.dampingFactor = .12;
  controls.update();
  scene.add(new THREE.HemisphereLight('#fff7ed', '#89967b', 1.9));
  const key = new THREE.DirectionalLight('#fff7eb', 2.7);
  key.position.set(-3, 5, 4); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -1.5; key.shadow.camera.right = 1.5;
  key.shadow.camera.top = 2.8; key.shadow.camera.bottom = -1;
  key.shadow.camera.near = .5; key.shadow.camera.far = 10;
  key.shadow.bias = -.00025; key.shadow.normalBias = .018;
  scene.add(key);
  const fill = new THREE.DirectionalLight('#e6eef8', .9); fill.position.set(3, 2, 2); scene.add(fill);
  const rimLight = new THREE.DirectionalLight('#ffffff', 1.6); rimLight.position.set(1, 3, -3); scene.add(rimLight);
  const floor = addMesh(scene, new THREE.CircleGeometry(6, 80), clothMaterial('#e7ece1', 1));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -.008; floor.castShadow = false;
  const platform = addMesh(scene, new THREE.CylinderGeometry(.54, .57, .015, 80), clothMaterial('#dce3d4', 1));
  platform.position.y = -.004; platform.castShadow = false;
  let model = buildModel(initialConfig); scene.add(model);
  let disposed = false, frame = 0, framesLeft = 0, inView = true, lost = false;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  controls.enableDamping = !reducedMotion.matches;
  function renderFrame() {
    frame = 0;
    if (disposed || document.hidden || !inView || lost) return;
    controls.update();
    renderer.render(scene, camera);
    if (--framesLeft > 0 && !frame) frame = requestAnimationFrame(renderFrame);
  }
  function schedule(count = 1) {
    framesLeft = Math.max(framesLeft, count);
    if (!disposed && !document.hidden && inView && !lost && !frame) frame = requestAnimationFrame(renderFrame);
  }
  function resize() {
    if (disposed) return;
    const width = Math.max(1, container.clientWidth), height = Math.max(1, container.clientHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    schedule();
  }
  const changed = () => schedule();
  const interacting = () => schedule(reducedMotion.matches ? 1 : 30);
  controls.addEventListener('change', changed);
  controls.addEventListener('start', interacting);
  controls.addEventListener('end', interacting);
  const onVisibility = () => {
    if (document.hidden) { cancelAnimationFrame(frame); frame = 0; }
    else schedule();
  };
  const onMotion = () => { controls.enableDamping = !reducedMotion.matches; schedule(); };
  document.addEventListener('visibilitychange', onVisibility);
  reducedMotion.addEventListener('change', onMotion);
  const observer = new ResizeObserver(resize); observer.observe(container);
  const intersection = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    if (inView) resize(); else { cancelAnimationFrame(frame); frame = 0; }
  }, { threshold: .01 });
  intersection.observe(container);
  function rotate(direction) {
    if (disposed) return;
    const amount = direction === 'left' || Number(direction) < 0 ? -.28 : .28;
    const offset = camera.position.clone().sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), amount);
    camera.position.copy(controls.target).add(offset); controls.update(); schedule();
  }
  const onKey = event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault(); rotate(event.key === 'ArrowLeft' ? 'left' : 'right');
    }
  };
  canvas.addEventListener('keydown', onKey);
  let lostMessage;
  const onLost = event => {
    event.preventDefault(); lost = true; cancelAnimationFrame(frame); frame = 0;
    lostMessage?.remove();
    lostMessage = document.createElement('p'); lostMessage.className = 'model-error';
    lostMessage.setAttribute('role', 'status'); lostMessage.textContent = 'The 3D preview was paused by your browser. Reload the page if it does not return.';
    container.append(lostMessage);
  };
  const onRestored = () => { lost = false; lostMessage?.remove(); lostMessage = null; resize(); };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  resize();
  return {
    update(configuration) {
      if (disposed) return;
      const replacement = buildModel(configuration);
      scene.remove(model); disposeTree(model); model = replacement; scene.add(model); schedule();
      return structuredClone(model.userData.measurementInfo);
    },
    getMeasurementInfo() { return structuredClone(model.userData.measurementInfo); },
    resetView() {
      if (disposed) return;
      camera.position.set(.13, 1.10, 3.85); controls.target.set(0, .98, 0); controls.update(); schedule();
    },
    rotate,
    dispose() {
      if (disposed) return;
      disposed = true; cancelAnimationFrame(frame);
      observer.disconnect(); intersection.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      reducedMotion.removeEventListener('change', onMotion);
      canvas.removeEventListener('keydown', onKey);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      controls.removeEventListener('change', changed); controls.removeEventListener('start', interacting); controls.removeEventListener('end', interacting);
      controls.dispose(); disposeTree(scene); renderer.dispose(); lostMessage?.remove(); canvas.remove();
    },
  };
}
