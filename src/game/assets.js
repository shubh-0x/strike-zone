/**
 * STRIKE ZONE — Blender .glb Asset Loader & Cloner
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { TEAM_COLORS } from './constants.js';

const ALL_MODELS = [
  // Operators
  'op_vanguard.glb', 'op_breacher.glb', 'op_phantom.glb', 'op_ghost.glb',
  // Weapons
  'gun_m416.glb', 'gun_akm.glb', 'gun_mp5.glb', 'gun_s12k.glb', 'gun_awm.glb', 'gun_deagle.glb', 'gun_usp.glb',
  // Architecture & Props
  'house_compound_2f.glb', 'house_villa_1f.glb', 'warehouse.glb', 'watchtower.glb',
  'container_blue.glb', 'container_red.glb', 'container_yellow.glb',
  'crate_wood.glb', 'crate_military.glb', 'sandbag_wall.glb', 'concrete_barrier.glb',
  'oil_drum_red.glb', 'oil_drum_blue.glb', 'jeep_wreck.glb', 'perimeter_wall.glb',
  'tree_palm.glb', 'tree_cypress.glb', 'rock_cluster.glb',
  'medkit_crate.glb', 'ammo_box.glb',
];

export class AssetStore {
  constructor() {
    this.loader = new GLTFLoader();
    this.cache = new Map();
  }

  async loadAll(onProgress) {
    let loaded = 0;
    const total = ALL_MODELS.length;
    await Promise.all(
      ALL_MODELS.map(
        (file) =>
          new Promise((resolve) => {
            this.loader.load(
              `./models/${file}`,
              (gltf) => {
                gltf.scene.traverse((obj) => {
                  if (obj.isMesh) {
                    obj.castShadow = true;
                    obj.receiveShadow = true;
                  }
                });
                this.cache.set(file, gltf.scene);
                loaded++;
                onProgress?.(loaded / total, file);
                resolve();
              },
              undefined,
              (err) => {
                console.warn(`Failed to load ${file}`, err);
                loaded++;
                onProgress?.(loaded / total, file);
                resolve();
              }
            );
          })
      )
    );
  }

  clone(file) {
    const src = this.cache.get(file);
    if (!src) return new THREE.Group();
    return src.clone(true);
  }

  /**
   * Clone an operator .glb with articulated named limbs and team-tinted TeamAccent material.
   */
  cloneOperator(operatorId, team) {
    const file = `op_${operatorId}.glb`;
    const root = new THREE.Group();
    const model = this.clone(file);
    const color = new THREE.Color(TEAM_COLORS[team] || TEAM_COLORS.blue);

    const parts = {};
    model.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        const applyTint = (m) => {
          if (m && m.name && m.name.startsWith('TeamAccent')) {
            const c = m.clone();
            c.color.copy(color);
            if (c.emissive) {
              c.emissive.copy(color);
              c.emissiveIntensity = 0.42;
            }
            return c;
          }
          return m;
        };
        obj.material = Array.isArray(obj.material)
          ? obj.material.map(applyTint)
          : applyTint(obj.material);
        // Check direct limb node names
        if (['Head', 'Torso', 'ArmL', 'ArmR', 'LegL', 'LegR'].includes(obj.name)) {
          parts[obj.name] = obj;
        }
      }
      if (['Head', 'Torso', 'ArmL', 'ArmR', 'LegL', 'LegR'].includes(obj.name)) {
        parts[obj.name] = obj;
      }
    });

    // Fallback: locate top-level limb parents
    for (const child of model.children) {
      for (const key of ['Head', 'Torso', 'ArmL', 'ArmR', 'LegL', 'LegR']) {
        if (child.name === key || child.name.startsWith(key)) {
          parts[key] = child;
        }
      }
    }

    root.add(model);
    return { root, model, parts };
  }

  /**
   * Clone weapon model for 1st-person viewmodel or 3rd-person world mount.
   */
  cloneWeapon(weaponId) {
    const g = this.clone(`gun_${weaponId}.glb`);
    g.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = false;
      }
    });
    return g;
  }
}
