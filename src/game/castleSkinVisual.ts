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
    if (obj.name === AURA_NAME || obj.parent?.name === AURA_NAME) return;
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
