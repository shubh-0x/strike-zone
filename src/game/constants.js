/**
 * STRIKE ZONE — Game Constants, Weapons & Operators
 */

export const ARENA_HALF_X = 41;
export const ARENA_HALF_Z = 46;
export const PLAYER_RADIUS = 0.42;
export const PLAYER_HEIGHT = 1.76;
export const EYE_STAND = 1.56;
export const EYE_CROUCH = 1.02;
export const MOVE_SPEED = 7.2;
export const CROUCH_SPEED = 4.2;
export const ADS_SPEED = 4.6;
export const JUMP_VEL = 7.6;
export const GRAVITY = 20.5;
export const MAX_PER_TEAM = 4;

export const TEAM_COLORS = {
  blue: 0x2584ff,
  red: 0xff3b3b,
};

export const OPERATORS = [
  {
    id: 'vanguard',
    name: 'VANGUARD',
    role: 'ASSAULT',
    model: 'op_vanguard.glb',
    desc: 'FAST helmet, tactical plate carrier & radio pack',
  },
  {
    id: 'breacher',
    name: 'BREACHER',
    role: 'HEAVY',
    model: 'op_breacher.glb',
    desc: 'EOD blast visor, shell bandolier & heavy armor',
  },
  {
    id: 'phantom',
    name: 'PHANTOM',
    role: 'RECON',
    model: 'op_phantom.glb',
    desc: 'Triple-lens NVG, shemagh wrap & sleek chest rig',
  },
  {
    id: 'ghost',
    name: 'GHOST',
    role: 'SPEC-OPS',
    model: 'op_ghost.glb',
    desc: 'Carbon mask, comms headset & stealth mantle',
  },
];

export const WEAPONS = {
  m416: {
    id: 'm416',
    name: 'M416',
    category: 'AR · MG',
    slot: 'primary',
    model: 'gun_m416.glb',
    damage: 24,
    headMult: 2.0,
    fireRate: 0.095, // ~630 RPM
    magSize: 30,
    reserve: 180,
    reloadTime: 1.75,
    spread: 0.014,
    adsSpread: 0.004,
    recoil: 0.018,
    pellets: 1,
    range: 110,
    auto: true,
    adsFov: 52,
    muzzleOffset: { x: 0, y: 0.062, z: 0.66 },
    vmPos: { x: 0.22, y: -0.22, z: -0.44 },
    vmAdsPos: { x: 0.0, y: -0.152, z: -0.34 },
    vmScale: 0.96,
    sound: 'ar',
  },
  akm: {
    id: 'akm',
    name: 'AKM',
    category: 'HEAVY MG',
    slot: 'primary',
    model: 'gun_akm.glb',
    damage: 34,
    headMult: 2.0,
    fireRate: 0.118, // ~508 RPM
    magSize: 30,
    reserve: 150,
    reloadTime: 2.0,
    spread: 0.020,
    adsSpread: 0.006,
    recoil: 0.030,
    pellets: 1,
    range: 110,
    auto: true,
    adsFov: 54,
    muzzleOffset: { x: 0, y: 0.052, z: 0.72 },
    vmPos: { x: 0.22, y: -0.21, z: -0.44 },
    vmAdsPos: { x: 0.0, y: -0.132, z: -0.33 },
    vmScale: 0.95,
    sound: 'akm',
  },
  mp5: {
    id: 'mp5',
    name: 'UMP-45',
    category: 'SMG · MG',
    slot: 'primary',
    model: 'gun_mp5.glb',
    damage: 19,
    headMult: 1.85,
    fireRate: 0.072, // ~830 RPM
    magSize: 35,
    reserve: 210,
    reloadTime: 1.45,
    spread: 0.022,
    adsSpread: 0.008,
    recoil: 0.012,
    pellets: 1,
    range: 85,
    auto: true,
    adsFov: 56,
    muzzleOffset: { x: 0, y: 0.058, z: 0.46 },
    vmPos: { x: 0.21, y: -0.22, z: -0.40 },
    vmAdsPos: { x: 0.0, y: -0.155, z: -0.31 },
    vmScale: 0.98,
    sound: 'smg',
  },
  s12k: {
    id: 's12k',
    name: 'S12K',
    category: 'SHOTGUN',
    slot: 'primary',
    model: 'gun_s12k.glb',
    damage: 16, // x8 pellets = 128 point-blank!
    headMult: 1.5,
    fireRate: 0.56,
    magSize: 8,
    reserve: 48,
    reloadTime: 2.1,
    spread: 0.088,
    adsSpread: 0.058,
    recoil: 0.068,
    pellets: 8,
    range: 42,
    auto: false,
    adsFov: 60,
    muzzleOffset: { x: 0, y: 0.072, z: 0.69 },
    vmPos: { x: 0.23, y: -0.23, z: -0.46 },
    vmAdsPos: { x: 0.0, y: -0.118, z: -0.34 },
    vmScale: 0.95,
    sound: 'shotgun',
  },
  deagle: {
    id: 'deagle',
    name: 'D-EAGLE',
    category: 'PISTOL',
    slot: 'secondary',
    model: 'gun_deagle.glb',
    damage: 42,
    headMult: 2.1,
    fireRate: 0.26,
    magSize: 9,
    reserve: 54,
    reloadTime: 1.25,
    spread: 0.018,
    adsSpread: 0.006,
    recoil: 0.044,
    pellets: 1,
    range: 80,
    auto: false,
    adsFov: 60,
    muzzleOffset: { x: 0, y: 0.078, z: 0.23 },
    vmPos: { x: 0.20, y: -0.19, z: -0.34 },
    vmAdsPos: { x: 0.0, y: -0.118, z: -0.26 },
    vmScale: 1.0,
    sound: 'pistol',
  },
};

export const PRIMARY_WEAPON_IDS = ['m416', 'akm', 'mp5', 's12k'];
export const BOT_NAMES_BLUE = ['ALPHA-REX', 'ALPHA-HAWK', 'ALPHA-KAI', 'ALPHA-NOVA'];
export const BOT_NAMES_RED = ['BRAVO-WOLF', 'BRAVO-VIPER', 'BRAVO-ZED', 'BRAVO-JAX'];
