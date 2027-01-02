/**
 * STRIKE ZONE — Core 3D FPS / 4v4 TDM Engine
 * Renders the Blender-built compound map, articulated operators, 1st-person gun viewmodels,
 * hitscan + pellet gunfire with wall raycasting, smart 4v4 AI bots, pickups, tracers,
 * particles, mobile touch controls, desktop PointerLock controls, and multiplayer syncing.
 */

import * as THREE from 'three';
import {
  ARENA_HALF_X,
  ARENA_HALF_Z,
  PLAYER_RADIUS,
  EYE_STAND,
  EYE_CROUCH,
  MOVE_SPEED,
  CROUCH_SPEED,
  ADS_SPEED,
  JUMP_VEL,
  GRAVITY,
  WEAPONS,
  OPERATORS,
  BOT_NAMES_BLUE,
  BOT_NAMES_RED,
} from './constants.js';
import { buildMapLayout, BLUE_SPAWNS, RED_SPAWNS, WAYPOINTS } from './mapData.js';
import { createArenaFloorTexture, createDesertTexture, createNameTagSprite } from './textures.js';
import { SoundEngine } from './audio.js';

function rayIntersectAABB(ox, oy, oz, dx, dy, dz, b, maxDist) {
  let tmin = 0;
  let tmax = maxDist;
  const invX = Math.abs(dx) > 1e-7 ? 1 / dx : (dx >= 0 ? 1e9 : -1e9);
  let t1 = (b.minX - ox) * invX;
  let t2 = (b.maxX - ox) * invX;
  if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
  tmin = Math.max(tmin, t1);
  tmax = Math.min(tmax, t2);
  if (tmin > tmax) return null;

  const invY = Math.abs(dy) > 1e-7 ? 1 / dy : (dy >= 0 ? 1e9 : -1e9);
  t1 = (b.minY - oy) * invY;
  t2 = (b.maxY - oy) * invY;
  if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
  tmin = Math.max(tmin, t1);
  tmax = Math.min(tmax, t2);
  if (tmin > tmax) return null;

  const invZ = Math.abs(dz) > 1e-7 ? 1 / dz : (dz >= 0 ? 1e9 : -1e9);
  t1 = (b.minZ - oz) * invZ;
  t2 = (b.maxZ - oz) * invZ;
  if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
  tmin = Math.max(tmin, t1);
  tmax = Math.min(tmax, t2);
  if (tmin > tmax) return null;

  return tmin >= 0 ? tmin : null;
}

export class GameEngine {
  constructor(canvas, assets, network, uiCallbacks) {
    this.canvas = canvas;
    this.assets = assets;
    this.network = network;
    this.ui = uiCallbacks;
    this.sound = new SoundEngine();

    // Renderer
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    // Scene & Camera
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x98c9f0);
    this.scene.fog = new THREE.FogExp2(0xcfdce6, 0.0046);

    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.12, 260);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    // First-person viewmodel mount
    this.vmMount = new THREE.Group();
    this.camera.add(this.vmMount);
    this.vmWeaponMesh = null;
    this.muzzleFlash = null;
    this.muzzleLight = null;
    this.muzzleTimer = 0;

    // World data
    this.mapData = buildMapLayout();
    this.pickupMeshes = [];
    this.tracers = [];
    this.sparks = [];
    this.actors = new Map(); // id -> actor object (both remote players & bots)

    // Mode & match state
    this.mode = 'menu'; // 'menu' | 'playing' | 'ended'
    this.gameMode = 'tdm'; // 'tdm' | 'cs'
    this.roundLimit = 3; // 3 | 5 | 7
    this.round = 1;
    this.roundPhase = 'playing'; // 'playing' | 'buy'
    this.buyTimer = 0;
    this.online = false;
    this.isHost = true;
    this.roomCode = null;
    this.killLimit = 40;
    this.scores = { blue: 0, red: 0 };
    this.timeLeft = 300;
    this.matchEndTimer = 0;

    // Self player state
    this.self = {
      id: 'local_player',
      name: 'PLAYER',
      team: 'blue',
      operator: 'vanguard',
      primaryId: 'm416',
      secondaryId: 'deagle',
      activeSlot: 'primary', // 'primary' | 'secondary'
      hp: 100,
      alive: true,
      kills: 0,
      deaths: 0,
      respawnTimer: 0,
      x: 0, y: 0, z: 36,
      vx: 0, vy: 0, vz: 0,
      yaw: 0,
      pitch: 0,
      grounded: true,
      crouch: false,
      ads: false,
      reloading: false,
      reloadTimer: 0,
      fireCooldown: 0,
      recoilKick: 0,
      bobPhase: 0,
      ammo: {},
    };

    // Input state
    this.keys = {};
    this.moveInput = { x: 0, y: 0 };
    this.firing = false;
    this.pointerLocked = false;
    this.sensitivity = 0.0024;
    this.touchSens = 0.0046;
    this.flyAngle = 0;
    this.netSyncAccum = 0;
    this.botSyncAccum = 0;
    this.hudAccum = 0;

    // BGMI-style 3D Lobby Hero Stage (open courtyard overlooking warehouse & houses)
    this.lobbyStage = new THREE.Group();
    this.lobbyStage.position.set(0, 0, 23);
    this.scene.add(this.lobbyStage);

    const pedBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.32, 0.14, 36),
      new THREE.MeshStandardMaterial({ color: 0x1a222c, roughness: 0.42, metalness: 0.72 })
    );
    pedBase.position.y = 0.07;
    pedBase.receiveShadow = true;
    this.lobbyStage.add(pedBase);

    const pedRing = new THREE.Mesh(
      new THREE.RingGeometry(1.12, 1.24, 48),
      new THREE.MeshBasicMaterial({ color: 0xf5b82e, side: THREE.DoubleSide })
    );
    pedRing.rotation.x = -Math.PI / 2;
    pedRing.position.y = 0.15;
    this.lobbyStage.add(pedRing);

    const pedInner = new THREE.Mesh(
      new THREE.RingGeometry(0.76, 0.80, 40),
      new THREE.MeshBasicMaterial({ color: 0x2d8eff, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
    );
    pedInner.rotation.x = -Math.PI / 2;
    pedInner.position.y = 0.158;
    this.lobbyStage.add(pedInner);

    this.lobbyLight = new THREE.PointLight(0xffe7b8, 2.2, 8);
    this.lobbyLight.position.set(1.6, 2.4, 2.2);
    this.lobbyStage.add(this.lobbyLight);

    this.lobbyRimLight = new THREE.PointLight(0x52a3ff, 1.8, 7);
    this.lobbyRimLight.position.set(-1.8, 1.9, -1.6);
    this.lobbyStage.add(this.lobbyRimLight);

    this.lobbyHero = null;
    this.lobbyYaw = 0.28;
    this.lobbyYawTarget = 0.28;
    this.lobbyTime = 0;
    this.lobbyOpId = 'vanguard';
    this.lobbyWeaponId = 'm416';
    this.autoFire = false;
    this.spectateId = null;
    this.spectateMode = 'tps'; // 'tps' | 'fps'
    this.spectateCamPos = new THREE.Vector3();
    this.spectateLookPos = new THREE.Vector3();
    this.spectateSnapped = false;

    this.buildLighting();
    this.buildWorld();
    this.initMuzzleFlash();
    this.setLobbyPreview('vanguard', 'm416');
    this.bindEvents();

    this.clock = new THREE.Clock();
    this.rafId = null;
    this.loop = this.loop.bind(this);
    this.rafId = requestAnimationFrame(this.loop);
  }

  // -------------------------------------------------------------------------
  // Lighting & World
  // -------------------------------------------------------------------------

  buildLighting() {
    const hemi = new THREE.HemisphereLight(0xd9ecff, 0x9b8262, 0.92);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d6, 2.05);
    sun.position.set(42, 68, 34);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 190;
    const d = 58;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.045;
    this.scene.add(sun);

    const fill = new THREE.DirectionalLight(0x9bc4ef, 0.42);
    fill.position.set(-40, 26, -32);
    this.scene.add(fill);
  }

  buildWorld() {
    // Outer sun-baked desert ground
    const desert = new THREE.Mesh(
      new THREE.PlaneGeometry(360, 360),
      new THREE.MeshStandardMaterial({ map: createDesertTexture(), roughness: 0.96, metalness: 0.0 })
    );
    desert.rotation.x = -Math.PI / 2;
    desert.position.y = -0.05;
    desert.receiveShadow = true;
    this.scene.add(desert);

    // Arena concrete compound floor with base decals
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(ARENA_HALF_X * 2 + 4, ARENA_HALF_Z * 2 + 2),
      new THREE.MeshStandardMaterial({ map: createArenaFloorTexture(), roughness: 0.9, metalness: 0.04 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.0;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Instantiate all Blender .glb map props!
    for (const p of this.mapData.props) {
      const m = this.assets.clone(p.model);
      m.position.set(p.x, p.y || 0, p.z);
      m.rotation.y = p.rotY || 0;
      if (p.scale && p.scale !== 1) m.scale.setScalar(p.scale);
      this.scene.add(m);
    }

    // Floating tactical pickups (Medkits & Ammo boxes)
    for (const pk of this.mapData.pickups) {
      const file = pk.type === 'medkit' ? 'medkit_crate.glb' : 'ammo_box.glb';
      const mesh = this.assets.clone(file);
      mesh.position.set(pk.x, pk.y + 0.35, pk.z);
      this.scene.add(mesh);
      this.pickupMeshes.push({
        ...pk,
        mesh,
        available: true,
        respawnTimer: 0,
      });
    }
  }

  initMuzzleFlash() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
    g.addColorStop(0, 'rgba(255,255,230,1)');
    g.addColorStop(0.3, 'rgba(255,198,66,0.95)');
    g.addColorStop(0.7, 'rgba(255,105,20,0.35)');
    g.addColorStop(1, 'rgba(255,80,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    this.muzzleFlash = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    this.muzzleFlash.scale.set(0.36, 0.36, 1);
    this.muzzleFlash.visible = false;
    this.vmMount.add(this.muzzleFlash);

    this.muzzleLight = new THREE.PointLight(0xffb444, 0, 8);
    this.vmMount.add(this.muzzleLight);
  }

  // -------------------------------------------------------------------------
  // Events & Resize
  // -------------------------------------------------------------------------

  bindEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener('keydown', (e) => {
      if (this.mode !== 'playing') return;
      this.keys[e.code] = true;
      if (this.gameMode === 'cs' && !this.self.alive && this.roundPhase === 'playing') {
        if (e.code === 'KeyQ' || e.code === 'ArrowLeft') this.cycleSpectate(-1);
        if (e.code === 'KeyE' || e.code === 'ArrowRight') this.cycleSpectate(1);
        if (e.code === 'KeyV') this.toggleSpectateMode();
        return;
      }
      if (e.code === 'KeyR') this.reload();
      if (e.code === 'Digit1') this.switchSlot('primary');
      if (e.code === 'Digit2') this.switchSlot('secondary');
      if (e.code === 'KeyC' || e.code === 'ControlLeft') this.self.crouch = !this.self.crouch;
      if (e.code === 'Space') this.jump();
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      if (!this.pointerLocked) this.firing = false;
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (this.mode !== 'playing' || e.target !== this.canvas) return;
      if (this.gameMode === 'cs' && (!this.self.alive || this.roundPhase === 'buy')) return;
      this.sound.unlock();
      if (!this.pointerLocked && window.matchMedia('(pointer: fine)').matches) {
        this.canvas.requestPointerLock?.();
      }
      if (e.button === 0) this.firing = true;
      if (e.button === 2) this.self.ads = !this.self.ads;
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.firing = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('mousemove', (e) => {
      if (this.mode !== 'playing' || !this.pointerLocked) return;
      const mult = this.self.ads ? Math.max(0.22, (this.camera.fov / 72) * 0.78) : 1.0;
      this.self.yaw -= e.movementX * this.sensitivity * mult;
      this.self.pitch = Math.max(-1.25, Math.min(1.25, this.self.pitch - e.movementY * this.sensitivity * mult));
    });

    window.addEventListener('wheel', (e) => {
      if (this.mode !== 'playing') return;
      if (Math.abs(e.deltaY) > 4) {
        this.switchSlot(this.self.activeSlot === 'primary' ? 'secondary' : 'primary');
      }
    });
  }

  // Mobile external controls API
  setTouchMove(x, y) {
    this.moveInput.x = x;
    this.moveInput.y = y;
  }

  addTouchLook(dx, dy) {
    if (this.mode !== 'playing') return;
    const mult = this.self.ads ? Math.max(0.22, (this.camera.fov / 72) * 0.78) : 1.0;
    this.self.yaw -= dx * this.touchSens * mult;
    this.self.pitch = Math.max(-1.25, Math.min(1.25, this.self.pitch - dy * this.touchSens * mult));
  }

  setFiring(on) {
    this.sound.unlock();
    this.firing = on;
  }

  setAutoFire(on) {
    this.autoFire = !!on;
  }

  computeWeaponDamage(w, dist, hitHead) {
    const eff = w.effectiveRange ?? w.range;
    const minMult = w.minDmgMult ?? 0.65;
    let mult = 1.0;
    if (dist > eff && w.range > eff) {
      const t = Math.min(1, (dist - eff) / (w.range - eff));
      mult = 1.0 - t * (1.0 - minMult);
    }
    return Math.max(1, Math.round(w.damage * mult * (hitHead ? w.headMult : 1.0)));
  }

  getActorHitboxes(a, ox, oy, oz) {
    const d = Math.hypot(a.x - ox, a.y - oy, a.z - oz);
    // Align hitbox with Blender operator shoulder/helmet width + gentle long-range forgiveness
    const pad = Math.min(0.10, d * 0.0015);
    const hBody = a.crouch ? 0.96 : 1.38;
    const bodyHalf = 0.42 + pad;
    const headHalf = 0.27 + pad * 0.85;
    return {
      bodyBox: {
        minX: a.x - bodyHalf, maxX: a.x + bodyHalf,
        minY: a.y, maxY: a.y + hBody,
        minZ: a.z - bodyHalf, maxZ: a.z + bodyHalf,
      },
      headBox: {
        minX: a.x - headHalf, maxX: a.x + headHalf,
        minY: a.y + hBody, maxY: a.y + hBody + 0.40 + pad * 0.5,
        minZ: a.z - headHalf, maxZ: a.z + headHalf,
      },
    };
  }

  getAimInfo() {
    const w = this.getActiveWeapon();
    if (!this.self.alive || this.mode !== 'playing' || (this.gameMode === 'cs' && this.roundPhase !== 'playing')) {
      return { dist: null, maxRange: w.range, enemyInSight: false, inRange: false, lockedEnemy: false };
    }
    const scanMax = Math.max(220, w.range);
    const eyeY = this.self.y + (this.self.crouch ? EYE_CROUCH : EYE_STAND);
    const ox = this.self.x;
    const oy = eyeY;
    const oz = this.self.z;
    const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.self.pitch, this.self.yaw, 0, 'YXZ'));
    const wallDist = this.raycastWorld(ox, oy, oz, dir.x, dir.y, dir.z, scanMax);
    let bestEnemyDist = wallDist;
    let hitEnemy = false;
    for (const a of this.actors.values()) {
      if (!a.alive || a.team === this.self.team) continue;
      const { bodyBox, headBox } = this.getActorHitboxes(a, ox, oy, oz);
      const th = rayIntersectAABB(ox, oy, oz, dir.x, dir.y, dir.z, headBox, bestEnemyDist);
      if (th !== null && th < bestEnemyDist) {
        bestEnemyDist = th;
        hitEnemy = true;
        continue;
      }
      const tb = rayIntersectAABB(ox, oy, oz, dir.x, dir.y, dir.z, bodyBox, bestEnemyDist);
      if (tb !== null && tb < bestEnemyDist) {
        bestEnemyDist = tb;
        hitEnemy = true;
      }
    }
    const dist = hitEnemy ? bestEnemyDist : (wallDist < scanMax ? wallDist : null);
    const inRange = hitEnemy && bestEnemyDist <= w.range;
    return {
      dist: dist !== null ? Math.round(dist) : null,
      maxRange: w.range,
      enemyInSight: hitEnemy,
      inRange,
      lockedEnemy: inRange,
    };
  }

  isAimingAtEnemy() {
    return this.getAimInfo().lockedEnemy;
  }

  toggleAds() {
    this.self.ads = !this.self.ads;
  }

  toggleCrouch() {
    this.self.crouch = !this.self.crouch;
  }

  jump() {
    if (this.self.grounded && this.self.alive) {
      this.self.vy = JUMP_VEL;
      this.self.grounded = false;
      this.self.crouch = false;
    }
  }

  // -------------------------------------------------------------------------
  // Match Setup (Offline Instant Play OR Online Multiplayer Room)
  // -------------------------------------------------------------------------

  getSpectateCandidates() {
    return [...this.actors.values()].filter((a) => a.team === this.self.team && a.alive);
  }

  getSpectateTarget() {
    const list = this.getSpectateCandidates();
    if (!list.length) {
      this.spectateId = null;
      this.spectateSnapped = false;
      return { target: null, index: -1, count: 0 };
    }
    let idx = list.findIndex((a) => a.id === this.spectateId);
    if (idx === -1) {
      idx = 0;
      this.spectateId = list[0].id;
      this.spectateSnapped = false;
    }
    return { target: list[idx], index: idx, count: list.length };
  }

  cycleSpectate(dir = 1) {
    const list = this.getSpectateCandidates();
    if (list.length <= 1) return;
    let idx = list.findIndex((a) => a.id === this.spectateId);
    if (idx === -1) idx = 0;
    else idx = (idx + dir + list.length) % list.length;
    this.spectateId = list[idx].id;
    this.spectateSnapped = false;
  }

  toggleSpectateMode() {
    this.spectateMode = this.spectateMode === 'tps' ? 'fps' : 'tps';
    this.spectateSnapped = false;
  }

  updateSpectateCamera(dt) {
    // Always restore actor visibility first so previous FPS target reappears
    for (const a of this.actors.values()) {
      if (a.alive) a.root.visible = true;
    }
    const { target } = this.getSpectateTarget();
    if (!target) {
      this.flyAngle += dt * 0.22;
      this.camera.position.set(Math.cos(this.flyAngle) * 26, 15, Math.sin(this.flyAngle) * 26);
      this.camera.lookAt(0, 1.5, 0);
      return null;
    }

    const eyeY = target.y + (target.crouch ? EYE_CROUCH : EYE_STAND);
    const pitch = Math.max(-0.85, Math.min(0.85, target.pitch || 0));
    const yaw = target.yaw || 0;

    if (this.spectateMode === 'fps') {
      target.root.visible = false;
      this.camera.position.set(target.x, eyeY, target.z);
      this.camera.rotation.set(pitch, yaw, 0, 'YXZ');
      if (Math.abs(this.camera.fov - 72) > 0.2) {
        this.camera.fov += (72 - this.camera.fov) * Math.min(1, dt * 10);
        this.camera.updateProjectionMatrix();
      }
      return target;
    }

    // Free Fire-style over-the-shoulder 3rd-person follow camera (wall-collision safe)
    const camPitch = Math.max(-0.55, Math.min(0.55, pitch * 0.65));
    const fwd = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(camPitch, yaw, 0, 'YXZ'));
    const right = new THREE.Vector3(1, 0, 0).applyEuler(new THREE.Euler(0, yaw, 0, 'YXZ'));
    const pivot = new THREE.Vector3(target.x, eyeY + 0.14, target.z);

    const desiredOffset = new THREE.Vector3()
      .addScaledVector(fwd, -3.5)
      .addScaledVector(right, 0.58)
      .add(new THREE.Vector3(0, 0.52, 0));
    const desiredLen = desiredOffset.length();
    const dir = desiredOffset.clone().divideScalar(desiredLen);
    const hitDist = this.raycastWorld(pivot.x, pivot.y, pivot.z, dir.x, dir.y, dir.z, desiredLen);
    const safeDist = Math.max(0.65, Math.min(desiredLen, hitDist - 0.34));
    const desiredPos = pivot.clone().addScaledVector(dir, safeDist);
    if (desiredPos.y < 0.45) desiredPos.y = 0.45;
    const desiredLook = pivot.clone().addScaledVector(fwd, 14);

    if (!this.spectateSnapped) {
      this.spectateCamPos.copy(desiredPos);
      this.spectateLookPos.copy(desiredLook);
      this.spectateSnapped = true;
    } else {
      const k = Math.min(1, dt * 11);
      this.spectateCamPos.lerp(desiredPos, k);
      this.spectateLookPos.lerp(desiredLook, k);
    }

    this.camera.position.copy(this.spectateCamPos);
    this.camera.lookAt(this.spectateLookPos);
    if (Math.abs(this.camera.fov - 68) > 0.2) {
      this.camera.fov += (68 - this.camera.fov) * Math.min(1, dt * 10);
      this.camera.updateProjectionMatrix();
    }
    return target;
  }

  startOfflineMatch({ name, operator, weapon, secondary = 'deagle', gameMode = 'tdm', roundLimit = 3, killLimit = 40, teamSize = 4 }) {
    this.sound.unlock();
    this.online = false;
    this.isHost = true;
    this.roomCode = null;
    this.gameMode = gameMode === 'cs' ? 'cs' : 'tdm';
    this.roundLimit = [3, 5, 7].includes(roundLimit) ? roundLimit : 3;
    this.round = 1;
    this.roundPhase = 'playing';
    this.buyTimer = 0;
    this.spectateId = null;
    this.spectateSnapped = false;
    this.killLimit = killLimit;
    this.scores = { blue: 0, red: 0 };
    this.timeLeft = this.gameMode === 'cs' ? 1200 : 300;
    this.clearActors();

    this.self.id = 'local_player';
    this.self.name = name || 'OPERATOR';
    this.self.team = 'blue';
    this.self.operator = operator || 'vanguard';
    this.self.primaryId = weapon || 'm416';
    this.self.secondaryId = secondary || 'deagle';
    this.self.kills = 0;
    this.self.deaths = 0;
    this.resetPlayerAmmo();
    this.equipViewmodel();
    this.spawnSelf(0);

    // Spawn Blue bots (teamSize - 1) and Red bots (teamSize)
    const botGuns = ['m416', 'akm', 'mp5', 's12k', 'awm'];
    for (let i = 0; i < teamSize - 1; i++) {
      this.createActor({
        id: `bot_b_${i}`,
        name: BOT_NAMES_BLUE[i],
        team: 'blue',
        isBot: true,
        operator: OPERATORS[(i + 1) % OPERATORS.length].id,
        weapon: botGuns[i % botGuns.length],
      }, i + 1);
    }
    for (let i = 0; i < teamSize; i++) {
      this.createActor({
        id: `bot_r_${i}`,
        name: BOT_NAMES_RED[i],
        team: 'red',
        isBot: true,
        operator: OPERATORS[i % OPERATORS.length].id,
        weapon: botGuns[(i + 1) % botGuns.length],
      }, i);
    }

    this.mode = 'playing';
    this.ui.onMatchStateChange?.('playing');
  }

  startOnlineMatch(room, selfId) {
    this.sound.unlock();
    this.online = true;
    this.roomCode = room.code;
    this.isHost = room.hostId === selfId;
    this.gameMode = room.gameMode === 'cs' ? 'cs' : 'tdm';
    this.roundLimit = room.roundLimit || 3;
    this.round = room.round || 1;
    this.roundPhase = room.roundPhase || 'playing';
    this.buyTimer = 0;
    this.spectateId = null;
    this.spectateSnapped = false;
    this.killLimit = room.killLimit || 40;
    this.scores = { ...(room.scores || { blue: 0, red: 0 }) };
    this.timeLeft = room.timeLeft || 300;
    this.clearActors();

    const me = room.players.find((p) => p.id === selfId);
    this.self.id = selfId;
    this.self.name = me?.name || 'PLAYER';
    this.self.team = me?.team || 'blue';
    this.self.operator = me?.operator || 'vanguard';
    this.self.primaryId = me?.weapon || 'm416';
    this.self.secondaryId = me?.secondary || 'deagle';
    this.self.kills = 0;
    this.self.deaths = 0;
    this.resetPlayerAmmo();
    this.equipViewmodel();
    this.spawnSelf(Math.floor(Math.random() * 4));

    room.players.forEach((p, idx) => {
      if (p.id === selfId) return;
      this.createActor({ ...p, isBot: false }, idx % 4);
    });
    room.bots.forEach((b, idx) => {
      this.createActor({ ...b, isBot: true }, idx % 4);
    });

    this.mode = 'playing';
    this.ui.onMatchStateChange?.('playing');
  }

  setLoadoutMidMatch(primaryId, secondaryId) {
    if (primaryId && WEAPONS[primaryId]) this.self.primaryId = primaryId;
    if (secondaryId && WEAPONS[secondaryId]) this.self.secondaryId = secondaryId;
    this.resetPlayerAmmo();
    this.equipViewmodel();
    if (this.online) {
      this.network.selectLoadout({ weapon: this.self.primaryId, secondary: this.self.secondaryId });
    }
  }

  skipBuyPhase() {
    if (this.gameMode !== 'cs' || this.roundPhase !== 'buy') return;
    if (this.online) {
      if (this.isHost) this.network.skipBuy();
    } else {
      this.startNextCsRound();
    }
  }

  startNextCsRound(nextRoundNum = null) {
    this.round = nextRoundNum || this.round + 1;
    this.roundPhase = 'playing';
    this.buyTimer = 0;
    this.spectateId = null;
    this.spectateSnapped = false;
    this.firing = false;
    this.self.ads = false;
    this.resetPlayerAmmo();
    this.equipViewmodel();
    this.spawnSelf(Math.floor(Math.random() * 4));

    let bi = 0;
    let ri = 0;
    for (const a of this.actors.values()) {
      const idx = a.team === 'blue' ? bi++ : ri++;
      const sp = (a.team === 'blue' ? BLUE_SPAWNS : RED_SPAWNS)[idx % 4];
      a.alive = true;
      a.hp = 100;
      a.x = sp.x; a.y = 0; a.z = sp.z;
      a.targetX = sp.x; a.targetY = 0; a.targetZ = sp.z;
      a.yaw = sp.yaw; a.targetYaw = sp.yaw;
      a.root.position.set(sp.x, 0, sp.z);
      a.root.visible = true;
      a.tag?.userData?.updateHp?.(100);
    }
    this.ui.onRoundStart?.(this.round, this.scores);
  }

  returnToMenu() {
    this.mode = 'menu';
    this.firing = false;
    this.self.ads = false;
    this.spectateId = null;
    this.spectateSnapped = false;
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
    this.clearActors();
    this.ui.onMatchStateChange?.('menu');
  }

  clearActors() {
    for (const a of this.actors.values()) {
      this.scene.remove(a.root);
    }
    this.actors.clear();
  }

  createActor(info, spawnIdx = 0) {
    const op = this.assets.cloneOperator(info.operator || 'vanguard', info.team);
    const wId = info.weapon || 'm416';
    const gunMesh = this.assets.cloneWeapon(wId);
    // Attach gun to right arm near glove (Three coords)
    if (op.parts.ArmR) {
      gunMesh.position.set(0.0, -0.31, 0.25);
      gunMesh.scale.setScalar(0.86);
      op.parts.ArmR.add(gunMesh);
    } else {
      gunMesh.position.set(0.24, 1.05, 0.34);
      gunMesh.scale.setScalar(0.86);
      op.root.add(gunMesh);
    }

    // Overhead name/HP sprite
    const tag = createNameTagSprite(info.name, info.team, 100);
    tag.position.set(0, 2.22, 0);
    op.root.add(tag);

    const spawns = info.team === 'blue' ? BLUE_SPAWNS : RED_SPAWNS;
    const sp = spawns[spawnIdx % spawns.length];
    op.root.position.set(sp.x, 0, sp.z);
    this.scene.add(op.root);

    const actor = {
      ...info,
      hp: 100,
      alive: true,
      kills: info.kills || 0,
      deaths: info.deaths || 0,
      x: sp.x, y: 0, z: sp.z,
      yaw: sp.yaw,
      pitch: 0,
      crouch: false,
      moving: false,
      animPhase: Math.random() * 6,
      root: op.root,
      parts: op.parts,
      gunMesh,
      tag,
      // Bot AI state
      wp: WAYPOINTS[Math.floor(Math.random() * WAYPOINTS.length)],
      strafeDir: Math.random() > 0.5 ? 1 : -1,
      strafeTimer: 1.5,
      fireTimer: 0.5 + Math.random() * 0.5,
      thinkTimer: 0,
      respawnTimer: 0,
      targetX: sp.x, targetY: 0, targetZ: sp.z, targetYaw: sp.yaw,
    };
    this.actors.set(info.id, actor);
    return actor;
  }

  resetPlayerAmmo() {
    this.self.ammo = {};
    for (const id of Object.keys(WEAPONS)) {
      this.self.ammo[id] = { mag: WEAPONS[id].magSize, res: WEAPONS[id].reserve };
    }
    this.self.activeSlot = 'primary';
    this.self.reloading = false;
    this.self.reloadTimer = 0;
  }

  getActiveWeapon() {
    const id = this.self.activeSlot === 'primary' ? this.self.primaryId : this.self.secondaryId;
    return WEAPONS[id];
  }

  equipViewmodel() {
    if (this.vmWeaponMesh) {
      this.vmMount.remove(this.vmWeaponMesh);
      this.vmWeaponMesh = null;
    }
    const w = this.getActiveWeapon();
    const mesh = this.assets.cloneWeapon(w.id);
    // Flip barrel from +Z to -Z (straight forward from camera!)
    mesh.rotation.y = Math.PI;
    mesh.scale.setScalar(w.vmScale);
    this.vmMount.add(mesh);
    this.vmWeaponMesh = mesh;
  }

  switchSlot(slot) {
    if (this.self.activeSlot === slot || !this.self.alive) return;
    this.self.activeSlot = slot;
    this.self.reloading = false;
    this.self.reloadTimer = 0;
    this.self.ads = false;
    this.equipViewmodel();
    this.sound.playReload();
  }

  spawnSelf(idx = 0) {
    const spawns = this.self.team === 'blue' ? BLUE_SPAWNS : RED_SPAWNS;
    const sp = spawns[idx % spawns.length];
    this.self.x = sp.x;
    this.self.y = 0;
    this.self.z = sp.z;
    this.self.vx = 0;
    this.self.vy = 0;
    this.self.vz = 0;
    this.self.yaw = sp.yaw;
    this.self.pitch = 0;
    this.self.hp = 100;
    this.self.alive = true;
    this.self.crouch = false;
    this.self.ads = false;
    this.self.reloading = false;
    this.self.grounded = true;
    this.self.ammo[this.self.primaryId].mag = WEAPONS[this.self.primaryId].magSize;
    this.self.ammo[this.self.secondaryId].mag = WEAPONS[this.self.secondaryId].magSize;
  }

  // -------------------------------------------------------------------------
  // Physics & Collision Resolution (Walks inside houses & climbs stairs!)
  // -------------------------------------------------------------------------

  getGroundHeight(x, z, curY) {
    let h = 0;
    for (const f of this.mapData.floors) {
      if (x >= f.minX && x <= f.maxX && z >= f.minZ && z <= f.maxZ) {
        if (f.y <= curY + 0.72 && f.y > h) h = f.y;
      }
    }
    for (const r of this.mapData.ramps) {
      if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
        const t = r.axis === 'z'
          ? (r.dir === 1 ? (z - r.minZ) / (r.maxZ - r.minZ) : (r.maxZ - z) / (r.maxZ - r.minZ))
          : (r.dir === 1 ? (x - r.minX) / (r.maxX - r.minX) : (r.maxX - x) / (r.maxX - r.minX));
        const ry = r.yStart + Math.max(0, Math.min(1, t)) * (r.yEnd - r.yStart);
        if (ry <= curY + 0.9 && ry > h) h = ry;
      }
    }
    for (const b of this.mapData.colliders) {
      if (b.walkable && x >= b.minX - 0.1 && x <= b.maxX + 0.1 && z >= b.minZ - 0.1 && z <= b.maxZ + 0.1) {
        if (b.maxY <= curY + 0.65 && b.maxY > h) h = b.maxY;
      }
    }
    return h;
  }

  resolveHorizontal(pos, radius = PLAYER_RADIUS, height = 1.65) {
    pos.x = Math.max(-ARENA_HALF_X, Math.min(ARENA_HALF_X, pos.x));
    pos.z = Math.max(-ARENA_HALF_Z, Math.min(ARENA_HALF_Z, pos.z));
    for (const b of this.mapData.colliders) {
      if (pos.y + 0.55 >= b.maxY || pos.y + height <= b.minY) continue;
      const cx = Math.max(b.minX, Math.min(pos.x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        if (distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          // Inside box edge fallback
          const dl = Math.abs(pos.x - b.minX);
          const dr = Math.abs(b.maxX - pos.x);
          const df = Math.abs(pos.z - b.minZ);
          const db = Math.abs(b.maxZ - pos.z);
          const m = Math.min(dl, dr, df, db);
          if (m === dl) pos.x = b.minX - radius;
          else if (m === dr) pos.x = b.maxX + radius;
          else if (m === df) pos.z = b.minZ - radius;
          else pos.z = b.maxZ + radius;
        }
      }
    }
  }

  raycastWorld(ox, oy, oz, dx, dy, dz, maxDist) {
    let best = maxDist;
    for (const b of this.mapData.colliders) {
      if (!b.blocksBullet) continue;
      const t = rayIntersectAABB(ox, oy, oz, dx, dy, dz, b, best);
      if (t !== null && t < best) best = t;
    }
    if (dy < -0.0001) {
      const tg = -oy / dy;
      if (tg > 0 && tg < best) best = tg;
    }
    return best;
  }

  hasLineOfSight(ax, ay, az, bx, by, bz) {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.01) return true;
    const wallT = this.raycastWorld(ax, ay, az, dx / dist, dy / dist, dz / dist, dist);
    return wallT >= dist - 0.15;
  }

  // -------------------------------------------------------------------------
  // Shooting, Reloading & Damage
  // -------------------------------------------------------------------------

  reload() {
    const w = this.getActiveWeapon();
    const st = this.self.ammo[w.id];
    if (this.self.reloading || !this.self.alive || st.mag >= w.magSize || st.res <= 0) return;
    this.self.reloading = true;
    this.self.reloadTimer = w.reloadTime;
    this.self.ads = false;
    this.sound.playReload();
  }

  tryFireSelf() {
    if (!this.self.alive || this.self.reloading || this.self.fireCooldown > 0) return;
    const w = this.getActiveWeapon();
    const st = this.self.ammo[w.id];
    if (st.mag <= 0) {
      this.reload();
      return;
    }
    st.mag--;
    this.self.fireCooldown = w.fireRate;
    if (!w.auto) this.firing = false;
    this.self.recoilKick = Math.min(0.14, this.self.recoilKick + w.recoil * 1.4);
    this.self.pitch = Math.min(1.25, this.self.pitch + w.recoil * (this.self.ads ? 0.52 : 0.8));

    // Sound + Muzzle flash
    this.sound.playShot(w.sound, 0);
    this.muzzleFlash.visible = true;
    this.muzzleFlash.position.set(
      this.vmMount.position.x + (this.self.ads ? 0 : w.vmPos.x),
      this.vmMount.position.y + (this.self.ads ? w.vmAdsPos.y + 0.06 : w.vmPos.y + 0.06),
      -0.68
    );
    this.muzzleLight.intensity = 3.5;
    this.muzzleTimer = 0.045;
    this.ui.onShot?.(w.recoil);

    // Fire rays from camera center
    const eyeY = this.self.y + (this.self.crouch ? EYE_CROUCH : EYE_STAND);
    const ox = this.self.x;
    const oy = eyeY;
    const oz = this.self.z;
    const baseDir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.self.pitch, this.self.yaw, 0, 'YXZ'));

    const muzzleLocal = (w.scope && this.self.ads)
      ? new THREE.Vector3(0, -0.11, -0.8)
      : new THREE.Vector3(0, -0.05, -0.6);
    const muzzleWorld = muzzleLocal.applyMatrix4(this.camera.matrixWorld);
    let anyHit = false;
    let anyHead = false;
    let totalDmg = 0;
    let hitDist = 0;

    for (let p = 0; p < w.pellets; p++) {
      const sp = this.self.ads ? w.adsSpread : w.spread;
      const dir = baseDir.clone();
      if (sp > 0) {
        dir.x += (Math.random() - 0.5) * sp * 2;
        dir.y += (Math.random() - 0.5) * sp * 2;
        dir.z += (Math.random() - 0.5) * sp * 2;
        dir.normalize();
      }

      const wallDist = this.raycastWorld(ox, oy, oz, dir.x, dir.y, dir.z, w.range);
      let bestDist = wallDist;
      let hitActor = null;
      let hitHead = false;

      // Test enemy actor hitboxes (unified with Auto Fire & rangefinder!)
      for (const a of this.actors.values()) {
        if (!a.alive || a.team === this.self.team) continue;
        const { bodyBox, headBox } = this.getActorHitboxes(a, ox, oy, oz);
        const th = rayIntersectAABB(ox, oy, oz, dir.x, dir.y, dir.z, headBox, bestDist);
        if (th !== null && th < bestDist) {
          bestDist = th;
          hitActor = a;
          hitHead = true;
          continue;
        }
        const tb = rayIntersectAABB(ox, oy, oz, dir.x, dir.y, dir.z, bodyBox, bestDist);
        if (tb !== null && tb < bestDist) {
          bestDist = tb;
          hitActor = a;
          hitHead = false;
        }
      }

      const ex = ox + dir.x * bestDist;
      const ey = oy + dir.y * bestDist;
      const ez = oz + dir.z * bestDist;
      this.spawnTracer(muzzleWorld.x, muzzleWorld.y, muzzleWorld.z, ex, ey, ez, w.scope ? 0xfff3a8 : 0xffe484);

      if (hitActor) {
        const dmg = this.computeWeaponDamage(w, bestDist, hitHead);
        anyHit = true;
        if (hitHead) anyHead = true;
        totalDmg += dmg;
        if (!hitDist || bestDist < hitDist) hitDist = bestDist;
        this.spawnSpark(ex, ey, ez, hitHead ? 0xff4444 : 0xffaa44);

        if (this.online) {
          this.network.sendShoot({
            sx: muzzleWorld.x, sy: muzzleWorld.y, sz: muzzleWorld.z,
            ex, ey, ez, weapon: w.id,
            hitId: hitActor.id, head: hitHead, dmg,
          });
        } else {
          this.applyOfflineDamage(this.self.id, hitActor.id, dmg, hitHead, w.id);
        }
      } else {
        this.spawnSpark(ex, ey, ez, 0xd8c398);
        if (this.online && p === 0) {
          this.network.sendShoot({
            sx: muzzleWorld.x, sy: muzzleWorld.y, sz: muzzleWorld.z,
            ex, ey, ez, weapon: w.id,
          });
        }
      }
    }

    if (anyHit) {
      this.sound.playHit(anyHead);
      this.ui.onHitMarker?.(anyHead, { dmg: totalDmg, dist: Math.round(hitDist) });
    }

    if (st.mag <= 0 && st.res > 0) this.reload();
  }

  applyOfflineDamage(attackerId, targetId, dmg, head, weaponId) {
    if (this.mode !== 'playing' || (this.gameMode === 'cs' && this.roundPhase !== 'playing')) return;
    if (targetId === this.self.id) {
      if (!this.self.alive) return;
      this.self.hp = Math.max(0, this.self.hp - dmg);
      this.sound.playHurt();
      this.ui.onDamaged?.(this.self.hp);
      if (this.self.hp <= 0) {
        this.self.alive = false;
        this.self.deaths++;
        this.self.respawnTimer = this.gameMode === 'cs' ? 0 : 3.0;
        this.self.ads = false;
        this.firing = false;
        if (this.gameMode === 'cs' && document.pointerLockElement === this.canvas) {
          document.exitPointerLock?.();
        }
        const killer = this.actors.get(attackerId);
        if (killer) killer.kills++;
        const kTeam = killer ? killer.team : 'red';
        if (this.gameMode !== 'cs') this.scores[kTeam]++;
        this.ui.onKillFeed?.({
          killerName: killer?.name || 'ENEMY',
          killerTeam: kTeam,
          victimName: this.self.name,
          victimTeam: this.self.team,
          weapon: weaponId,
          head,
        });
        this.checkOfflineEnd();
      }
      return;
    }

    const target = this.actors.get(targetId);
    if (!target || !target.alive) return;
    target.hp = Math.max(0, target.hp - dmg);
    target.tag?.userData?.updateHp?.(target.hp);

    if (target.hp <= 0) {
      target.alive = false;
      target.deaths++;
      target.respawnTimer = this.gameMode === 'cs' ? 0 : 3.0;
      target.root.visible = false;
      const isSelf = attackerId === this.self.id;
      const killer = isSelf ? this.self : this.actors.get(attackerId);
      if (killer) killer.kills++;
      const kTeam = killer ? killer.team : 'blue';
      if (this.gameMode !== 'cs') this.scores[kTeam]++;
      if (isSelf) this.sound.playKill();
      this.ui.onKillFeed?.({
        killerName: killer?.name || 'TEAM',
        killerTeam: kTeam,
        victimName: target.name,
        victimTeam: target.team,
        weapon: weaponId,
        head,
      });
      this.checkOfflineEnd();
    }
  }

  checkOfflineEnd() {
    if (this.gameMode === 'cs') {
      if (this.roundPhase !== 'playing') return;
      const blueAlive = (this.self.team === 'blue' && this.self.alive ? 1 : 0) +
        [...this.actors.values()].filter((a) => a.team === 'blue' && a.alive).length;
      const redAlive = (this.self.team === 'red' && this.self.alive ? 1 : 0) +
        [...this.actors.values()].filter((a) => a.team === 'red' && a.alive).length;
      let winner = null;
      if (redAlive === 0) winner = 'blue';
      else if (blueAlive === 0) winner = 'red';
      if (!winner) return;

      this.scores[winner]++;
      if (this.scores[winner] >= this.roundLimit) {
        this.finishMatch(winner);
        return;
      }
      this.roundPhase = 'buy';
      this.buyTimer = 9.0;
      this.firing = false;
      this.self.ads = false;
      this.ui.onRoundEnd?.({
        winner,
        round: this.round,
        scores: { ...this.scores },
        buyTime: 9,
        roundLimit: this.roundLimit,
      });
      return;
    }

    if (this.scores.blue >= this.killLimit) {
      this.finishMatch('blue');
    } else if (this.scores.red >= this.killLimit) {
      this.finishMatch('red');
    }
  }

  finishMatch(winner) {
    this.mode = 'ended';
    this.firing = false;
    this.self.ads = false;
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
    this.ui.onMatchEnd?.(winner, this.getScoreboard());
  }

  handleNetworkMessage(msg) {
    switch (msg.type) {
      case 'room_update':
        if (this.online && msg.room) {
          this.isHost = msg.room.hostId === this.self.id;
          this.scores = { ...(msg.room.scores || this.scores) };
          if (msg.room.gameMode) this.gameMode = msg.room.gameMode;
          if (msg.room.roundLimit) this.roundLimit = msg.room.roundLimit;
        }
        break;
      case 'p_state': {
        const a = this.actors.get(msg.id);
        if (a) {
          a.targetX = msg.x;
          a.targetY = msg.y;
          a.targetZ = msg.z;
          a.targetYaw = msg.yaw;
          a.pitch = msg.pitch;
          a.crouch = !!msg.crouch;
          a.moving = !!msg.moving;
          if (msg.w && WEAPONS[msg.w]) a.weapon = msg.w;
          if (typeof msg.hp === 'number') {
            a.hp = Math.max(0, Math.min(100, msg.hp));
            a.tag?.userData?.updateHp?.(a.hp);
          }
        }
        break;
      }
      case 'bot_states': {
        if (this.isHost) return;
        for (const bs of msg.bots || []) {
          const a = this.actors.get(bs.id);
          if (a) {
            a.targetX = bs.x;
            a.targetY = bs.y;
            a.targetZ = bs.z;
            a.targetYaw = bs.yaw;
            a.pitch = bs.pitch;
            a.crouch = !!bs.crouch;
            a.moving = !!bs.moving;
            if (bs.w && WEAPONS[bs.w]) a.weapon = bs.w;
            if (typeof bs.hp === 'number') {
              a.hp = Math.max(0, Math.min(100, bs.hp));
              a.tag?.userData?.updateHp?.(a.hp);
            }
          }
        }
        break;
      }
      case 'tracer': {
        this.spawnTracer(msg.sx, msg.sy, msg.sz, msg.ex, msg.ey, msg.ez, 0xffd066);
        const dist = Math.hypot(msg.sx - this.self.x, msg.sz - this.self.z);
        this.sound.playShot(WEAPONS[msg.weapon]?.sound || 'ar', dist);
        break;
      }
      case 'hit_confirm':
        this.sound.playHit(msg.head);
        this.ui.onHitMarker?.(msg.head);
        if (msg.killed) this.sound.playKill();
        break;
      case 'damaged':
        this.self.hp = msg.hp;
        if (!msg.heal) {
          this.sound.playHurt();
          this.ui.onDamaged?.(this.self.hp);
        }
        break;
      case 'kill': {
        this.scores = { ...msg.scores };
        if (msg.killerId === this.self.id) this.self.kills++;
        if (msg.victimId === this.self.id) {
          this.self.alive = false;
          this.self.deaths++;
          this.self.respawnTimer = this.gameMode === 'cs' ? 0 : 3.0;
          this.self.ads = false;
          this.firing = false;
          if (this.gameMode === 'cs' && document.pointerLockElement === this.canvas) {
            document.exitPointerLock?.();
          }
        } else {
          const v = this.actors.get(msg.victimId);
          if (v) { v.alive = false; v.deaths++; v.root.visible = false; }
          const k = this.actors.get(msg.killerId);
          if (k) k.kills++;
        }
        this.ui.onKillFeed?.(msg);
        break;
      }
      case 'round_end': {
        this.scores = { ...msg.scores };
        this.roundPhase = 'buy';
        this.buyTimer = msg.buyTime || 9;
        this.firing = false;
        this.self.ads = false;
        this.ui.onRoundEnd?.(msg);
        break;
      }
      case 'round_start': {
        this.scores = { ...msg.scores };
        this.startNextCsRound(msg.round);
        break;
      }
      case 'respawn': {
        if (this.gameMode === 'cs') break;
        if (msg.id === this.self.id) {
          this.spawnSelf(Math.floor(Math.random() * 4));
        } else {
          const a = this.actors.get(msg.id);
          if (a) {
            const sp = (a.team === 'blue' ? BLUE_SPAWNS : RED_SPAWNS)[Math.floor(Math.random() * 4)];
            a.alive = true;
            a.hp = 100;
            a.x = sp.x; a.y = 0; a.z = sp.z;
            a.targetX = sp.x; a.targetY = 0; a.targetZ = sp.z;
            a.root.position.set(sp.x, 0, sp.z);
            a.root.visible = true;
            a.tag?.userData?.updateHp?.(100);
          }
        }
        break;
      }
      case 'match_end':
        this.finishMatch(msg.winner);
        break;
    }
  }

  // -------------------------------------------------------------------------
  // VFX: Tracers & Impact Sparks
  // -------------------------------------------------------------------------

  spawnTracer(sx, sy, sz, ex, ey, ez, color = 0xffe484) {
    const geom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(sx, sy, sz),
      new THREE.Vector3(ex, ey, ez),
    ]);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 });
    const line = new THREE.Line(geom, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.08 });
  }

  spawnSpark(x, y, z, color = 0xffbb55) {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 6, 6),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 })
    );
    m.position.set(x, y, z);
    this.scene.add(m);
    this.sparks.push({ mesh: m, life: 0.16 });
  }

  // -------------------------------------------------------------------------
  // Smart Bot AI (Runs locally or on Multiplayer Host!)
  // -------------------------------------------------------------------------

  updateBot(a, dt) {
    if (this.gameMode === 'cs' && this.roundPhase !== 'playing') return;
    if (!a.alive) {
      if (!this.online && this.gameMode !== 'cs') {
        a.respawnTimer -= dt;
        if (a.respawnTimer <= 0) {
          const sp = (a.team === 'blue' ? BLUE_SPAWNS : RED_SPAWNS)[Math.floor(Math.random() * 4)];
          a.alive = true;
          a.hp = 100;
          a.x = sp.x; a.y = 0; a.z = sp.z;
          a.root.position.set(sp.x, 0, sp.z);
          a.root.visible = true;
          a.tag?.userData?.updateHp?.(100);
        }
      }
      return;
    }

    // Build enemy candidate list (self + opposite actors) within weapon range
    const botW = WEAPONS[a.weapon] || WEAPONS.m416;
    let target = null;
    let bestDist = Math.min(botW.range, botW.id === 'awm' ? 84 : 58);
    const eyeY = a.y + 1.48;

    const consider = (cand) => {
      if (!cand.alive || cand.team === a.team) return;
      const d = Math.hypot(cand.x - a.x, cand.z - a.z);
      if (d < bestDist && this.hasLineOfSight(a.x, eyeY, a.z, cand.x, cand.y + 1.32, cand.z)) {
        bestDist = d;
        target = cand;
      }
    };
    consider(this.self);
    for (const o of this.actors.values()) {
      if (o.id !== a.id) consider(o);
    }

    a.strafeTimer -= dt;
    if (a.strafeTimer <= 0) {
      a.strafeTimer = 0.8 + Math.random() * 1.4;
      a.strafeDir = -a.strafeDir;
    }

    let moveX = 0;
    let moveZ = 0;
    const speed = target ? 4.1 : 5.4;

    if (target) {
      // Face target
      const dx = target.x - a.x;
      const dz = target.z - a.z;
      a.yaw = Math.atan2(-dx, -dz);

      // Strafe + keep optimal engagement range
      const sideX = Math.cos(a.yaw) * a.strafeDir;
      const sideZ = -Math.sin(a.yaw) * a.strafeDir;
      moveX = sideX * 0.75;
      moveZ = sideZ * 0.75;
      const desired = a.weapon === 's12k' ? 9 : 18;
      if (bestDist > desired + 4) {
        moveX += (dx / bestDist) * 0.55;
        moveZ += (dz / bestDist) * 0.55;
      } else if (bestDist < desired - 5) {
        moveX -= (dx / bestDist) * 0.45;
        moveZ -= (dz / bestDist) * 0.45;
      }
      a.crouch = a.hp < 45;

      // Burst firing
      a.fireTimer -= dt;
      if (a.fireTimer <= 0) {
        const w = WEAPONS[a.weapon] || WEAPONS.m416;
        a.fireTimer = Math.max(0.24, w.fireRate * (a.weapon === 's12k' ? 1.8 : 2.9)) + Math.random() * 0.18;
        const spread = a.weapon === 's12k' ? 0.10 : 0.068;
        const hitChance = Math.max(0.22, 0.62 - bestDist / 65);
        const dir = new THREE.Vector3(dx, (target.y + 1.25) - eyeY, dz).normalize();
        dir.x += (Math.random() - 0.5) * spread;
        dir.y += (Math.random() - 0.5) * spread * 0.6;
        dir.z += (Math.random() - 0.5) * spread;
        dir.normalize();
        const ex = a.x + dir.x * bestDist;
        const ey = eyeY + dir.y * bestDist;
        const ez = a.z + dir.z * bestDist;
        this.spawnTracer(a.x, eyeY - 0.1, a.z, ex, ey, ez, a.team === 'blue' ? 0x8cc8ff : 0xff946b);
        const distToSelf = Math.hypot(a.x - this.self.x, a.z - this.self.z);
        this.sound.playShot(w.sound, distToSelf);

        if (Math.random() < hitChance) {
          const dmg = Math.round(w.damage * (a.weapon === 's12k' ? 1.6 : 0.62));
          if (this.online && this.isHost) {
            this.network.sendShoot({
              asBot: a.id,
              sx: a.x, sy: eyeY - 0.1, sz: a.z, ex, ey, ez,
              weapon: w.id, hitId: target.id, head: false, dmg,
            });
          } else if (!this.online) {
            this.applyOfflineDamage(a.id, target.id, dmg, false, w.id);
          }
        }
      }
    } else {
      // Navigate tactical waypoints (occasionally grab medkit if low HP)
      a.crouch = false;
      const wpDist = Math.hypot(a.wp.x - a.x, a.wp.z - a.z);
      if (wpDist < 2.4) {
        a.wp = WAYPOINTS[Math.floor(Math.random() * WAYPOINTS.length)];
      }
      const dx = a.wp.x - a.x;
      const dz = a.wp.z - a.z;
      const len = Math.max(0.01, Math.hypot(dx, dz));
      moveX = dx / len;
      moveZ = dz / len;
      a.yaw = Math.atan2(-moveX, -moveZ);
    }

    const oldX = a.x;
    const oldZ = a.z;
    a.x += moveX * speed * dt;
    a.z += moveZ * speed * dt;
    this.resolveHorizontal(a, PLAYER_RADIUS, 1.65);
    // Unstick bot if blocked by wall
    if (Math.hypot(a.x - oldX, a.z - oldZ) < speed * dt * 0.25 && !target) {
      a.wp = WAYPOINTS[Math.floor(Math.random() * WAYPOINTS.length)];
    }
    a.y = this.getGroundHeight(a.x, a.z, a.y);
    a.moving = Math.hypot(a.x - oldX, a.z - oldZ) > 0.005;
  }

  animateActor(a, dt) {
    if (!a.alive) return;
    if (this.online && (!a.isBot || !this.isHost)) {
      // Smoothly interpolate remote players & non-host bots
      a.x += (a.targetX - a.x) * Math.min(1, dt * 12);
      a.y += (a.targetY - a.y) * Math.min(1, dt * 12);
      a.z += (a.targetZ - a.z) * Math.min(1, dt * 12);
      let dYaw = a.targetYaw - a.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      a.yaw += dYaw * Math.min(1, dt * 12);
    }
    a.root.position.set(a.x, a.y - (a.crouch ? 0.34 : 0), a.z);
    // Operators exported facing +Z; camera yaw=0 faces -Z
    a.root.rotation.y = a.yaw + Math.PI;

    if (a.moving) {
      a.animPhase += dt * 10.5;
      const s = Math.sin(a.animPhase) * 0.52;
      if (a.parts.LegL) a.parts.LegL.rotation.x = s;
      if (a.parts.LegR) a.parts.LegR.rotation.x = -s;
      if (a.parts.ArmL) a.parts.ArmL.rotation.x = -s * 0.35;
    } else {
      if (a.parts.LegL) a.parts.LegL.rotation.x *= 0.82;
      if (a.parts.LegR) a.parts.LegR.rotation.x *= 0.82;
      if (a.parts.ArmL) a.parts.ArmL.rotation.x *= 0.82;
    }
    if (a.parts.ArmR) {
      a.parts.ArmR.rotation.x = -0.15 - (a.pitch || 0) * 0.5;
    }
    // Hide enemy name tags slightly beyond distance unless line-of-sight
    if (a.tag) {
      const dist = Math.hypot(a.x - this.self.x, a.z - this.self.z);
      const isAlly = a.team === this.self.team;
      a.tag.visible = isAlly || (dist < 32 && this.hasLineOfSight(this.self.x, this.self.y + 1.5, this.self.z, a.x, a.y + 1.5, a.z));
    }
  }

  // -------------------------------------------------------------------------
  // BGMI-Style Lobby 3D Operator Preview
  // -------------------------------------------------------------------------

  setLobbyPreview(operatorId, weaponId) {
    this.lobbyOpId = operatorId || this.lobbyOpId || 'vanguard';
    this.lobbyWeaponId = weaponId || this.lobbyWeaponId || 'm416';
    if (this.lobbyHero) {
      this.lobbyStage.remove(this.lobbyHero.root);
      this.lobbyHero = null;
    }
    const op = this.assets.cloneOperator(this.lobbyOpId, 'blue');
    const gun = this.assets.cloneWeapon(this.lobbyWeaponId);
    if (op.parts.ArmR) {
      gun.position.set(0.0, -0.31, 0.25);
      gun.scale.setScalar(0.92);
      op.parts.ArmR.add(gun);
      op.parts.ArmR.rotation.x = -0.34;
      op.parts.ArmR.rotation.y = 0.14;
    } else {
      gun.position.set(0.24, 1.05, 0.34);
      gun.scale.setScalar(0.92);
      op.root.add(gun);
    }
    if (op.parts.ArmL) {
      op.parts.ArmL.rotation.x = -0.22;
      op.parts.ArmL.rotation.z = 0.12;
    }
    if (op.parts.LegL) op.parts.LegL.rotation.y = 0.08;
    if (op.parts.LegR) op.parts.LegR.rotation.y = -0.08;
    op.root.position.set(0, 0.14, 0);
    op.root.rotation.y = this.lobbyYaw;
    this.lobbyStage.add(op.root);
    this.lobbyHero = op;
  }

  rotateLobbyHero(deltaX) {
    this.lobbyYawTarget += deltaX * 0.011;
  }

  // -------------------------------------------------------------------------
  // Main Loop
  // -------------------------------------------------------------------------

  loop() {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.clock.getDelta());

    if (this.mode === 'menu') {
      this.lobbyStage.visible = true;
      this.vmMount.visible = false;
      this.lobbyTime += dt;
      this.lobbyYaw += (this.lobbyYawTarget - this.lobbyYaw) * Math.min(1, dt * 10);
      if (this.lobbyHero) {
        this.lobbyHero.root.rotation.y = this.lobbyYaw;
        // Subtle heroic breathing & glance idle
        const breath = Math.sin(this.lobbyTime * 2.1) * 0.018;
        this.lobbyHero.root.position.y = 0.14 + breath * 0.4;
        if (this.lobbyHero.parts.Torso) {
          this.lobbyHero.parts.Torso.rotation.x = Math.sin(this.lobbyTime * 2.1) * 0.025;
        }
        if (this.lobbyHero.parts.Head) {
          this.lobbyHero.parts.Head.rotation.y = Math.sin(this.lobbyTime * 0.9) * 0.12;
        }
      }
      // Frame FULL operator body cleanly above the bottom skin dock!
      const isNarrow = window.innerWidth / Math.max(1, window.innerHeight) < 1.0;
      const dist = isNarrow ? 4.4 : 3.55;
      const targetFov = isNarrow ? 54 : 46;
      if (Math.abs(this.camera.fov - targetFov) > 0.2) {
        this.camera.fov = targetFov;
        this.camera.updateProjectionMatrix();
      }
      const swayX = Math.sin(this.lobbyTime * 0.45) * 0.18;
      this.camera.position.set(swayX, 1.38, 23 + dist);
      // Look slightly low so the full player sits in upper-center clear zone above the skin bar
      this.camera.lookAt(0, 0.72, 23);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.mode === 'ended') {
      this.lobbyStage.visible = false;
      this.flyAngle += dt * 0.14;
      const rad = 40;
      this.camera.position.set(Math.cos(this.flyAngle) * rad, 18.5 + Math.sin(this.flyAngle * 2) * 2.5, Math.sin(this.flyAngle) * rad);
      this.camera.lookAt(0, 2.2, 0);
      this.vmMount.visible = false;
      this.renderer.render(this.scene, this.camera);
      return;
    }

    this.lobbyStage.visible = false;
    const activeW = this.getActiveWeapon();
    const isScoping = !!(this.self.alive && this.self.ads && activeW.scope && this.roundPhase === 'playing');
    this.vmMount.visible = this.self.alive && !isScoping && this.roundPhase === 'playing';

    // Clash Squad buy phase countdown
    if (this.gameMode === 'cs' && this.roundPhase === 'buy') {
      this.buyTimer = Math.max(0, this.buyTimer - dt);
      if (!this.online && this.buyTimer <= 0) {
        this.startNextCsRound();
      }
    }

    // Match timer (offline TDM only)
    if (!this.online && this.gameMode !== 'cs') {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.timeLeft <= 0) {
        const w = this.scores.blue > this.scores.red ? 'blue' : this.scores.red > this.scores.blue ? 'red' : 'draw';
        this.finishMatch(w);
        return;
      }
    }

    // Update self (or Free Fire-style teammate spectate camera in CS when eliminated)
    this.updateSelf(dt);
    let spectateTarget = null;
    if (this.gameMode === 'cs' && !this.self.alive && this.roundPhase === 'playing') {
      spectateTarget = this.updateSpectateCamera(dt);
    } else if (this.gameMode === 'cs' && this.roundPhase === 'buy') {
      for (const a of this.actors.values()) {
        if (a.alive) a.root.visible = true;
      }
      this.flyAngle += dt * 0.22;
      this.camera.position.set(Math.cos(this.flyAngle) * 26, 15, Math.sin(this.flyAngle) * 26);
      this.camera.lookAt(0, 1.5, 0);
    } else if (this.spectateId) {
      for (const a of this.actors.values()) {
        if (a.alive) a.root.visible = true;
      }
      this.spectateId = null;
      this.spectateSnapped = false;
    }

    // Update bots & actors
    const botSnapshot = [];
    for (const a of this.actors.values()) {
      if (a.isBot && (!this.online || this.isHost)) {
        this.updateBot(a, dt);
        if (this.online && this.isHost) {
          botSnapshot.push({
            id: a.id, x: a.x, y: a.y, z: a.z,
            yaw: a.yaw, pitch: a.pitch, crouch: a.crouch, moving: a.moving,
            hp: Math.ceil(a.hp), w: a.weapon || 'm416',
          });
        }
      }
      this.animateActor(a, dt);
    }

    // Pickups bob & collect
    for (const pk of this.pickupMeshes) {
      if (!pk.available) {
        pk.respawnTimer -= dt;
        if (pk.respawnTimer <= 0) {
          pk.available = true;
          pk.mesh.visible = true;
        }
        continue;
      }
      pk.mesh.rotation.y += dt * 1.4;
      pk.mesh.position.y = pk.y + 0.35 + Math.sin(performance.now() * 0.004) * 0.09;
      if (this.self.alive && Math.hypot(this.self.x - pk.x, this.self.z - pk.z) < 1.5 && Math.abs(this.self.y - pk.y) < 1.4) {
        if (pk.type === 'medkit' && this.self.hp < 100) {
          pk.available = false;
          pk.respawnTimer = 14;
          pk.mesh.visible = false;
          this.self.hp = Math.min(100, this.self.hp + 50);
          if (this.online) this.network.sendHeal();
          this.sound.playPickup();
        } else if (pk.type === 'ammo') {
          pk.available = false;
          pk.respawnTimer = 14;
          pk.mesh.visible = false;
          const pW = WEAPONS[this.self.primaryId];
          const sW = WEAPONS[this.self.secondaryId];
          this.self.ammo[pW.id].res = pW.reserve;
          this.self.ammo[sW.id].res = sW.reserve;
          this.sound.playPickup();
        }
      }
    }

    // VFX fade
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) {
        this.muzzleFlash.visible = false;
        this.muzzleLight.intensity = 0;
      }
    }
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      this.tracers[i].life -= dt;
      this.tracers[i].line.material.opacity = Math.max(0, this.tracers[i].life / 0.08);
      if (this.tracers[i].life <= 0) {
        this.scene.remove(this.tracers[i].line);
        this.tracers[i].line.geometry.dispose();
        this.tracers[i].line.material.dispose();
        this.tracers.splice(i, 1);
      }
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      this.sparks[i].life -= dt;
      this.sparks[i].mesh.scale.setScalar(1 + (0.16 - this.sparks[i].life) * 6);
      this.sparks[i].mesh.material.opacity = Math.max(0, this.sparks[i].life / 0.16);
      if (this.sparks[i].life <= 0) {
        this.scene.remove(this.sparks[i].mesh);
        this.sparks[i].mesh.geometry.dispose();
        this.sparks[i].mesh.material.dispose();
        this.sparks.splice(i, 1);
      }
    }

    // Network sync (~18 Hz)
    if (this.online) {
      this.netSyncAccum += dt;
      if (this.netSyncAccum >= 0.055) {
        this.netSyncAccum = 0;
        const moving = Math.hypot(this.self.vx, this.self.vz) > 0.4;
        this.network.sendState({
          x: Number(this.self.x.toFixed(2)),
          y: Number(this.self.y.toFixed(2)),
          z: Number(this.self.z.toFixed(2)),
          yaw: Number(this.self.yaw.toFixed(3)),
          pitch: Number(this.self.pitch.toFixed(3)),
          crouch: this.self.crouch,
          w: this.getActiveWeapon().id,
          hp: Math.ceil(this.self.hp),
          m: moving,
        });
      }
      if (this.isHost && botSnapshot.length) {
        this.botSyncAccum += dt;
        if (this.botSyncAccum >= 0.09) {
          this.botSyncAccum = 0;
          this.network.sendBotStates(botSnapshot);
        }
      }
    }

    // HUD updates (~20 Hz)
    this.hudAccum += dt;
    if (this.hudAccum >= 0.05) {
      this.hudAccum = 0;
      const w = this.getActiveWeapon();
      const st = this.self.ammo[w.id] || { mag: 0, res: 0 };
      const blueAlive = (this.self.team === 'blue' && this.self.alive ? 1 : 0) +
        [...this.actors.values()].filter((a) => a.team === 'blue' && a.alive).length;
      const redAlive = (this.self.team === 'red' && this.self.alive ? 1 : 0) +
        [...this.actors.values()].filter((a) => a.team === 'red' && a.alive).length;
      let spectating = null;
      if (spectateTarget) {
        const list = this.getSpectateCandidates();
        const sIdx = Math.max(0, list.findIndex((a) => a.id === spectateTarget.id));
        spectating = {
          id: spectateTarget.id,
          name: spectateTarget.name,
          team: spectateTarget.team,
          hp: Math.max(0, Math.ceil(spectateTarget.hp ?? 100)),
          kills: spectateTarget.kills || 0,
          deaths: spectateTarget.deaths || 0,
          weaponId: spectateTarget.weapon || 'm416',
          mode: this.spectateMode,
          index: sIdx + 1,
          count: list.length,
        };
      }
      this.ui.onHudUpdate?.({
        hp: Math.ceil(this.self.hp),
        alive: this.self.alive,
        respawnTimer: this.self.respawnTimer,
        scores: this.scores,
        killLimit: this.killLimit,
        gameMode: this.gameMode,
        roundLimit: this.roundLimit,
        round: this.round,
        roundPhase: this.roundPhase,
        buyTimer: this.buyTimer,
        blueAlive,
        redAlive,
        timeLeft: this.timeLeft,
        weapon: w,
        slot: this.self.activeSlot,
        mag: st.mag,
        res: st.res,
        reloading: this.self.reloading,
        reloadPct: this.self.reloading ? 1 - this.self.reloadTimer / w.reloadTime : 0,
        ads: this.self.ads,
        scoping: isScoping,
        lockedEnemy: !!this.lockedEnemy,
        aimInfo: this.aimInfo || { dist: null, maxRange: w.range, enemyInSight: false, inRange: false, lockedEnemy: false },
        crouch: this.self.crouch,
        spectating,
        self: this.self,
        actors: [...this.actors.values()],
        roomCode: this.roomCode,
      });
    }

    this.renderer.render(this.scene, this.camera);
  }

  updateSelf(dt) {
    if (this.gameMode === 'cs' && this.roundPhase !== 'playing') return;
    if (!this.self.alive) {
      if (this.gameMode === 'cs') return;
      if (!this.online) {
        this.self.respawnTimer -= dt;
        if (this.self.respawnTimer <= 0) this.spawnSelf(Math.floor(Math.random() * 4));
      } else {
        this.self.respawnTimer = Math.max(0, this.self.respawnTimer - dt);
      }
      return;
    }

    // Combine keyboard + mobile thumbstick
    let ix = this.moveInput.x;
    let iy = this.moveInput.y;
    if (this.keys.KeyW || this.keys.ArrowUp) iy -= 1;
    if (this.keys.KeyS || this.keys.ArrowDown) iy += 1;
    if (this.keys.KeyA || this.keys.ArrowLeft) ix -= 1;
    if (this.keys.KeyD || this.keys.ArrowRight) ix += 1;
    const len = Math.hypot(ix, iy);
    if (len > 1) { ix /= len; iy /= len; }

    const spd = this.self.crouch ? CROUCH_SPEED : (this.self.ads ? ADS_SPEED : MOVE_SPEED);
    const sin = Math.sin(this.self.yaw);
    const cos = Math.cos(this.self.yaw);
    // Forward is (-sin, -cos); Right is (cos, -sin)
    this.self.vx = (-sin * (-iy) + cos * ix) * spd;
    this.self.vz = (-cos * (-iy) - sin * ix) * spd;

    this.self.x += this.self.vx * dt;
    this.self.z += this.self.vz * dt;
    this.resolveHorizontal(this.self, PLAYER_RADIUS, this.self.crouch ? 1.15 : 1.72);

    // Gravity & ground/stair/roof height
    this.self.vy -= GRAVITY * dt;
    this.self.y += this.self.vy * dt;
    const gh = this.getGroundHeight(this.self.x, this.self.z, this.self.y);
    if (this.self.y <= gh) {
      this.self.y = gh;
      this.self.vy = 0;
      this.self.grounded = true;
    } else {
      this.self.grounded = false;
    }

    // Reload timer
    if (this.self.reloading) {
      this.self.reloadTimer -= dt;
      if (this.self.reloadTimer <= 0) {
        const w = this.getActiveWeapon();
        const st = this.self.ammo[w.id];
        const take = Math.min(w.magSize - st.mag, st.res);
        st.mag += take;
        st.res -= take;
        this.self.reloading = false;
      }
    }

    // Firing cooldown, manual fire, & Auto Fire (all guns incl. sniper & pistols!)
    if (this.self.fireCooldown > 0) this.self.fireCooldown -= dt;
    this.aimInfo = this.getAimInfo();
    this.lockedEnemy = this.aimInfo.lockedEnemy;
    if (this.firing || (this.autoFire && this.lockedEnemy && !this.self.reloading)) {
      this.tryFireSelf();
    }

    // Camera position, ADS FOV zoom & clearer sniper scope visibility
    const w = this.getActiveWeapon();
    const targetFov = this.self.ads ? w.adsFov : 72;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 14);
    this.camera.updateProjectionMatrix();
    if (this.scene.fog) {
      const targetFog = (this.self.ads && w.scope) ? 0.0010 : 0.0046;
      this.scene.fog.density += (targetFog - this.scene.fog.density) * Math.min(1, dt * 10);
    }

    const eyeY = this.self.y + (this.self.crouch ? EYE_CROUCH : EYE_STAND);
    this.camera.position.set(this.self.x, eyeY, this.self.z);
    this.camera.rotation.set(this.self.pitch, this.self.yaw, 0, 'YXZ');

    // Viewmodel bob, ADS lerp, recoil kick, reload tilt
    this.self.recoilKick *= Math.pow(0.001, dt);
    const moveMag = Math.hypot(this.self.vx, this.self.vz);
    if (moveMag > 0.3 && this.self.grounded) this.self.bobPhase += dt * 10;
    const bobX = Math.sin(this.self.bobPhase) * 0.012 * (this.self.ads ? 0.15 : 1);
    const bobY = Math.abs(Math.cos(this.self.bobPhase)) * 0.012 * (this.self.ads ? 0.15 : 1);
    const tp = this.self.ads ? w.vmAdsPos : w.vmPos;
    this.vmMount.position.x += (tp.x + bobX - this.vmMount.position.x) * Math.min(1, dt * 15);
    this.vmMount.position.y += (tp.y + bobY - (this.self.reloading ? 0.12 : 0) - this.vmMount.position.y) * Math.min(1, dt * 15);
    this.vmMount.position.z += (tp.z + this.self.recoilKick - this.vmMount.position.z) * Math.min(1, dt * 18);
    if (this.vmWeaponMesh) {
      this.vmWeaponMesh.rotation.x = this.self.reloading ? -0.52 : -this.self.recoilKick * 1.4;
      this.vmWeaponMesh.rotation.z = this.self.reloading ? 0.35 : 0;
    }
  }

  getScoreboard() {
    const rows = [
      {
        id: this.self.id,
        name: this.self.name,
        team: this.self.team,
        isBot: false,
        operator: this.self.operator,
        kills: this.self.kills,
        deaths: this.self.deaths,
        isSelf: true,
      },
      ...[...this.actors.values()].map((a) => ({
        id: a.id,
        name: a.name,
        team: a.team,
        isBot: !!a.isBot,
        operator: a.operator,
        kills: a.kills,
        deaths: a.deaths,
        isSelf: false,
      })),
    ];
    return rows.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
  }
}
