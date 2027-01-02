// Shared Three.js PBR material tint + rotating base & crown aura helper
// used on both the World Map Citadel and the Kingdom Royal Castle.
import * as THREE from 'three';
import { CastleSkinDef, MAX_CASTLE_ENCHANT_LEVEL } from './castleSkins';

const AURA_NAME = '__emfrw2_castle_aura_group__';
const _tintColor = new THREE.Color();
const _emissiveColor = new THREE.Color();

export function ensureCastleAuraGroup(root: THREE.Group, radius: number, crownY: number): THREE.Group {
  let aura = root.getObjectByName(AURA_NAME) as THREE.Group | undefined;
  if (aura) return aura;

  aura = new THREE.Group();
  aura.name = AURA_NAME;

  // Base glowing torus ring
  const baseRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius, Math.max(0.08, radius * 0.032), 10, 48),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  baseRing.name = 'base_ring';
  baseRing.rotation.x = -Math.PI / 2;
  baseRing.position.y = 0.14;
  aura.add(baseRing);

  // Soft outer radiant ground halo
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.65, radius * 1.24, 48),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  halo.name = 'ground_halo';
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.1;
  aura.add(halo);

  // Rotating dashed rune/crown halo above castle spire (shown when enchantLv >= 1)
  const crown = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.36, Math.max(0.04, radius * 0.018), 8, 28),
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  crown.name = 'crown_ring';
  crown.position.y = crownY;
  crown.rotation.x = Math.PI / 2.2;
  crown.visible = false;
  aura.add(crown);

  aura.userData.crownBaseY = crownY;
  root.add(aura);
  return aura;
}

export function applyCastleSkinToGroup(
  root: THREE.Group,
  skin: CastleSkinDef,
  enchantLevel: number,
  radius: number,
  crownY: number,
): void {
  const lv = Math.max(0, Math.min(MAX_CASTLE_ENCHANT_LEVEL, Math.floor(enchantLevel)));
  const intensity = 0.03 + lv * 0.032; // Lv.0 subtle warmth -> Lv.10 radiant glow
  _tintColor.setHex(skin.tintHex);
  _emissiveColor.setHex(skin.emissiveHex);

  const isDefaultClean = skin.id === 'classic_durbar' && lv === 0;

  root.traverse((obj) => {
    if (obj.name === AURA_NAME || obj.parent?.name === AURA_NAME || isBarrierChild(obj)) return;
    if (!(obj instanceof THREE.Mesh)) return;
    const rawMat = obj.material;
    if (Array.isArray(rawMat)) return;
    if (!(rawMat instanceof THREE.MeshStandardMaterial || rawMat instanceof THREE.MeshPhysicalMaterial)) return;

    // Clone once per castle mesh so shared model materials elsewhere stay untouched.
    let mat = rawMat;
    if (!obj.userData.__emfrw2ClonedMat) {
      mat = rawMat.clone();
      obj.material = mat;
      obj.userData.__emfrw2ClonedMat = true;
      obj.userData.__baseColorHex = mat.color.getHex();
      obj.userData.__baseEmissiveHex = mat.emissive.getHex();
      obj.userData.__baseEmissiveInt = mat.emissiveIntensity;
    }

    const baseColHex = typeof obj.userData.__baseColorHex === 'number' ? obj.userData.__baseColorHex : 0xffffff;
    const baseEmHex = typeof obj.userData.__baseEmissiveHex === 'number' ? obj.userData.__baseEmissiveHex : 0x000000;
    const baseEmInt = typeof obj.userData.__baseEmissiveInt === 'number' ? obj.userData.__baseEmissiveInt : 0;

    if (isDefaultClean) {
      mat.color.setHex(baseColHex);
      mat.emissive.setHex(baseEmHex);
      mat.emissiveIntensity = baseEmInt;
    } else {
      mat.color.setHex(baseColHex).multiply(_tintColor);
      mat.emissive.setHex(baseEmHex).lerp(_emissiveColor, Math.min(0.85, 0.35 + lv * 0.05));
      mat.emissiveIntensity = Math.max(baseEmInt, intensity);
    }
  });

  const aura = ensureCastleAuraGroup(root, radius, crownY);
  const baseRing = aura.getObjectByName('base_ring') as THREE.Mesh | undefined;
  const halo = aura.getObjectByName('ground_halo') as THREE.Mesh | undefined;
  const crown = aura.getObjectByName('crown_ring') as THREE.Mesh | undefined;

  if (baseRing) {
    const m = baseRing.material as THREE.MeshBasicMaterial;
    m.color.setHex(skin.auraHex);
    m.opacity = isDefaultClean ? 0.16 : Math.min(0.9, 0.36 + lv * 0.055);
    baseRing.scale.setScalar(1 + lv * 0.018);
  }
  if (halo) {
    const m = halo.material as THREE.MeshBasicMaterial;
    m.color.setHex(skin.auraHex);
    m.opacity = isDefaultClean ? 0.08 : Math.min(0.42, 0.14 + lv * 0.028);
    halo.scale.setScalar(1 + lv * 0.024);
  }
  if (crown) {
    crown.visible = lv >= 1;
    const m = crown.material as THREE.MeshBasicMaterial;
    m.color.setHex(skin.emissiveHex);
    m.opacity = Math.min(0.92, 0.35 + lv * 0.055);
    crown.scale.setScalar(0.85 + lv * 0.06);
  }
  aura.userData.enchantLevel = lv;
}

export function updateCastleAuraGroup(root: THREE.Group, time: number): void {
  const aura = root.getObjectByName(AURA_NAME) as THREE.Group | undefined;
  if (!aura) return;
  const lv = Number(aura.userData.enchantLevel || 0);
  const speed = 0.55 + lv * 0.12;
  const baseRing = aura.getObjectByName('base_ring') as THREE.Mesh | undefined;
  const crown = aura.getObjectByName('crown_ring') as THREE.Mesh | undefined;
  if (baseRing) {
    baseRing.rotation.z = time * speed * 0.5;
  }
  if (crown && crown.visible) {
    const baseY = Number(aura.userData.crownBaseY || 5);
    crown.position.y = baseY + Math.sin(time * 2.1) * 0.18;
    crown.rotation.z = -time * speed;
  }
}

const BARRIER_NAME = '__emfrw2_protective_barrier__';

export function isBarrierChild(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (cur.name === BARRIER_NAME) return true;
    cur = cur.parent;
  }
  return false;
}

export function ensureBarrierDome(
  root: THREE.Group,
  radius: number,
  colorHex: number,
  heightScale = 1.0,
): THREE.Group {
  let barrier = root.getObjectByName(BARRIER_NAME) as THREE.Group | undefined;
  if (barrier) return barrier;

  barrier = new THREE.Group();
  barrier.name = BARRIER_NAME;
  barrier.visible = false;

  // Inner translucent glowing dome shell
  const shellGeo = new THREE.SphereGeometry(radius, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const shellMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const shell = new THREE.Mesh(shellGeo, shellMat);
  shell.name = 'barrier_shell';
  shell.scale.y = heightScale;
  shell.renderOrder = 4;
  barrier.add(shell);

  // Subtle rotating energy lattice wireframe dome
  const gridGeo = new THREE.SphereGeometry(radius * 1.008, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const gridMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    wireframe: true,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const grid = new THREE.Mesh(gridGeo, gridMat);
  grid.name = 'barrier_grid';
  grid.scale.y = heightScale;
  grid.renderOrder = 5;
  barrier.add(grid);

  // Ground pulsing rim ring
  const rimGeo = new THREE.TorusGeometry(radius * 0.99, Math.max(0.06, radius * 0.025), 8, 42);
  const rimMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.name = 'barrier_rim';
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = 0.16;
  rim.renderOrder = 5;
  barrier.add(rim);

  root.add(barrier);
  return barrier;
}

const _barrierWhite = new THREE.Color(0xffffff);
const _barrierTempColor = new THREE.Color();
const BARRIER_DISSOLVE_DURATION = 1.25;

export function updateBarrierDome(
  root: THREE.Group,
  time: number,
  active: boolean,
  colorHex?: number,
  dt = 0.016,
): void {
  const barrier = root.getObjectByName(BARRIER_NAME) as THREE.Group | undefined;
  if (!barrier) return;

  const shell = barrier.getObjectByName('barrier_shell') as THREE.Mesh | undefined;
  const grid = barrier.getObjectByName('barrier_grid') as THREE.Mesh | undefined;
  const rim = barrier.getObjectByName('barrier_rim') as THREE.Mesh | undefined;

  const wasActive = Boolean(barrier.userData.wasActive);
  let dissolveT = Number(barrier.userData.dissolveT || 0);

  if (active) {
    barrier.userData.wasActive = true;
    barrier.userData.dissolveT = 0;
    barrier.scale.setScalar(1);
    barrier.visible = true;

    const pulse = Math.sin(time * 2.2);
    if (shell) {
      const m = shell.material as THREE.MeshBasicMaterial;
      if (typeof colorHex === 'number') m.color.setHex(colorHex);
      m.opacity = 0.11 + (pulse * 0.5 + 0.5) * 0.065;
    }
    if (grid) {
      const m = grid.material as THREE.MeshBasicMaterial;
      if (typeof colorHex === 'number') m.color.setHex(colorHex);
      m.opacity = 0.18 + (pulse * 0.5 + 0.5) * 0.1;
      grid.rotation.y = time * 0.16;
    }
    if (rim) {
      const m = rim.material as THREE.MeshBasicMaterial;
      if (typeof colorHex === 'number') m.color.setHex(colorHex);
      m.opacity = 0.45 + (pulse * 0.5 + 0.5) * 0.3;
      rim.position.y = 0.14 + Math.sin(time * 1.8) * 0.04;
    }
    return;
  }

  // Trigger dissolve animation when transitioning from active -> inactive
  if (wasActive) {
    barrier.userData.wasActive = false;
    dissolveT = 0.001;
  }

  if (dissolveT > 0) {
    const safeDt = Math.max(0.001, Math.min(0.1, dt));
    dissolveT = Math.min(1, dissolveT + safeDt / BARRIER_DISSOLVE_DURATION);
    barrier.userData.dissolveT = dissolveT;

    if (dissolveT >= 1) {
      barrier.userData.dissolveT = 0;
      barrier.visible = false;
      barrier.scale.setScalar(1);
      return;
    }

    const fade = 1 - dissolveT;
    const smoothFade = fade * fade;
    const flash = Math.sin(dissolveT * Math.PI);
    barrier.visible = true;
    barrier.scale.setScalar(1 + dissolveT * 0.34);

    if (shell) {
      const m = shell.material as THREE.MeshBasicMaterial;
      if (typeof colorHex === 'number') {
        _barrierTempColor.setHex(colorHex).lerp(_barrierWhite, flash * 0.45);
        m.color.copy(_barrierTempColor);
      }
      m.opacity = (0.16 + flash * 0.18) * smoothFade;
    }
    if (grid) {
      const m = grid.material as THREE.MeshBasicMaterial;
      if (typeof colorHex === 'number') {
        _barrierTempColor.setHex(colorHex).lerp(_barrierWhite, flash * 0.72);
        m.color.copy(_barrierTempColor);
      }
      m.opacity = (0.3 + flash * 0.4) * smoothFade;
      grid.rotation.y += safeDt * (1.2 + dissolveT * 2.4);
    }
    if (rim) {
      const m = rim.material as THREE.MeshBasicMaterial;
      if (typeof colorHex === 'number') {
        _barrierTempColor.setHex(colorHex).lerp(_barrierWhite, flash * 0.65);
        m.color.copy(_barrierTempColor);
      }
      m.opacity = 0.75 * smoothFade;
      rim.position.y = 0.16 + dissolveT * 0.45;
    }
    return;
  }

  barrier.visible = false;
}
