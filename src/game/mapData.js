/**
 * STRIKE ZONE — 3D Compound Map Layout & Exact Collision Geometry
 *
 * Coordinate note (Blender Z-up facing -Y -> Three.js Y-up facing +Z):
 *   Three.js (x, y, z) = Blender (x, z, -y)
 *   All walls, doorways, windows, stairs, and roofs match blender/generate_assets.py
 *   so players & bots walk cleanly inside houses, climb exterior stairs to rooftops,
 *   and shoot through real doorways and windows.
 */

export const BLUE_SPAWNS = [
  { x: -7, z: 36, yaw: 0 },
  { x: -2.5, z: 37, yaw: 0 },
  { x: 2.5, z: 37, yaw: 0 },
  { x: 7, z: 36, yaw: 0 },
];

export const RED_SPAWNS = [
  { x: -7, z: -36, yaw: Math.PI },
  { x: -2.5, z: -37, yaw: Math.PI },
  { x: 2.5, z: -37, yaw: Math.PI },
  { x: 7, z: -36, yaw: Math.PI },
];

// Tactical bot patrol/cover waypoints around the compound
export const WAYPOINTS = [
  // Center warehouse interior & doors
  { x: 0, z: 0 },
  { x: -4.5, z: 0 },
  { x: 4.5, z: 0 },
  { x: 0, z: 8 },
  { x: 0, z: -8 },
  // West lane (past compound house & containers)
  { x: -16, z: 0 },
  { x: -16, z: 14 },
  { x: -16, z: -14 },
  { x: -27, z: 8 },
  { x: -27, z: -8 },
  // East lane (past villa & containers)
  { x: 16, z: 0 },
  { x: 16, z: 14 },
  { x: 16, z: -14 },
  { x: 27, z: 8 },
  { x: 27, z: -8 },
  // Blue courtyard & house approaches
  { x: -10, z: 25 },
  { x: 10, z: 25 },
  { x: 0, z: 22 },
  { x: -22, z: 22 }, // inside blue-side compound house entrance
  { x: 22, z: 22 },
  // Red courtyard & house approaches
  { x: -10, z: -25 },
  { x: 10, z: -25 },
  { x: 0, z: -22 },
  { x: 22, z: -22 },
  { x: -22, z: -22 },
  // Flank corners
  { x: -34, z: 26 },
  { x: 34, z: 26 },
  { x: -34, z: -26 },
  { x: 34, z: -26 },
];

export const PICKUPS = [
  { id: 'med_w', type: 'medkit', x: -13.5, y: 0.2, z: 0 },
  { id: 'med_e', type: 'medkit', x: 13.5, y: 0.2, z: 0 },
  { id: 'med_c', type: 'medkit', x: 0, y: 0.2, z: 0 },
  { id: 'ammo_b', type: 'ammo', x: 0, y: 0.2, z: 28 },
  { id: 'ammo_r', type: 'ammo', x: 0, y: 0.2, z: -28 },
  { id: 'ammo_w', type: 'ammo', x: -22, y: 0.2, z: 0 },
  { id: 'ammo_e', type: 'ammo', x: 22, y: 0.2, z: 0 },
];

/**
 * Helper to create axis-aligned bounding box collider (world space).
 * `blocksBullet`: true if bullets stop on it; `walkable`: true if players can stand on top.
 */
function box(minX, maxX, minY, maxY, minZ, maxZ, opts = {}) {
  return {
    minX, maxX, minY, maxY, minZ, maxZ,
    blocksBullet: opts.blocksBullet !== false,
    walkable: !!opts.walkable,
  };
}

function addLocalBox(out, px, py, pz, rotY, lx, ly, lz, sx, sy, sz, opts = {}) {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  const wx = px + lx * c + lz * s;
  const wz = pz - lx * s + lz * c;
  // Support 0, 90, 180, 270 deg cleanly
  const isSwap = Math.abs(Math.sin(rotY)) > 0.7;
  const hx = (isSwap ? sz : sx) * 0.5;
  const hz = (isSwap ? sx : sz) * 0.5;
  out.push(box(wx - hx, wx + hx, py + ly - sy * 0.5, py + ly + sy * 0.5, wz - hz, wz + hz, opts));
}

function addWallOpeningColliders(out, px, py, pz, rotY, wallAxis, cx, cy, cz, length, height, thick, openW, openH, sillH) {
  const hl = length * 0.5;
  const ho = openW * 0.5;
  const sideLen = hl - ho;
  const isX = wallAxis === 'X';
  if (sideLen > 0.05) {
    for (const sign of [-1, 1]) {
      const off = sign * (ho + sideLen * 0.5);
      if (isX) {
        addLocalBox(out, px, py, pz, rotY, cx + off, cy + height * 0.5, cz, sideLen, height, thick);
      } else {
        addLocalBox(out, px, py, pz, rotY, cx, cy + height * 0.5, cz + off, thick, height, sideLen);
      }
    }
  }
  const lintelH = height - (sillH + openH);
  if (lintelH > 0.05) {
    if (isX) addLocalBox(out, px, py, pz, rotY, cx, cy + sillH + openH + lintelH * 0.5, cz, openW, lintelH, thick);
    else addLocalBox(out, px, py, pz, rotY, cx, cy + sillH + openH + lintelH * 0.5, cz, thick, lintelH, openW);
  }
  if (sillH > 0.05) {
    if (isX) addLocalBox(out, px, py, pz, rotY, cx, cy + sillH * 0.5, cz, openW, sillH, thick);
    else addLocalBox(out, px, py, pz, rotY, cx, cy + sillH * 0.5, cz, thick, sillH, openW);
  }
}

export function buildMapLayout() {
  const props = [];
  const colliders = [];
  const floors = []; // {minX, maxX, minZ, maxZ, y}
  const ramps = [];  // {minX, maxX, minZ, maxZ, yStart, yEnd, axis:'z'|'x', dir:1|-1}

  const place = (model, x, z, rotY = 0, y = 0, scale = 1) => {
    props.push({ model, x, y, z, rotY, scale });
  };

  // --- 1. CENTER BGMI-STYLE OPEN-BAY WAREHOUSE (at 0,0) ---
  place('warehouse.glb', 0, 0, 0);
  {
    const W = 16.0, D = 11.4, H = 5.4, T = 0.34;
    floors.push({ minX: -W * 0.5, maxX: W * 0.5, minZ: -D * 0.5, maxZ: D * 0.5, y: 0.16 });
    // Side walls (x = +/- W/2) with 3.4m wide center doorways
    addWallOpeningColliders(colliders, 0, 0.16, 0, 0, 'Z', -W * 0.5 + T * 0.5, 0, 0, D, H, T, 3.4, 3.0, 0);
    addWallOpeningColliders(colliders, 0, 0.16, 0, 0, 'Z', W * 0.5 - T * 0.5, 0, 0, D, H, T, 3.4, 3.0, 0);
    // End walls (z = +/- D/2) with huge 6.2m truck bay openings!
    addWallOpeningColliders(colliders, 0, 0.16, 0, 0, 'X', 0, 0, D * 0.5 - T * 0.5, W, H, T, 6.2, 3.8, 0);
    addWallOpeningColliders(colliders, 0, 0.16, 0, 0, 'X', 0, 0, -D * 0.5 + T * 0.5, W, H, T, 6.2, 3.8, 0);
    // Interior cover crates inside warehouse
    place('crate_wood.glb', -4.2, -1.6, 0.2, 0.16);
    addLocalBox(colliders, -4.2, 0.16, -1.6, 0, 0, 0.66, 0, 1.32, 1.32, 1.32, { walkable: true });
    place('crate_wood.glb', 4.2, 1.6, -0.2, 0.16);
    addLocalBox(colliders, 4.2, 0.16, 1.6, 0, 0, 0.66, 0, 1.32, 1.32, 1.32, { walkable: true });
    place('crate_military.glb', 0, 0, Math.PI * 0.5, 0.16);
    addLocalBox(colliders, 0, 0.16, 0, Math.PI * 0.5, 0, 0.36, 0, 1.48, 0.72, 0.90, { walkable: true });
    place('oil_drum_blue.glb', -5.6, 2.8, 0, 0.16);
    addLocalBox(colliders, -5.6, 0.16, 2.8, 0, 0, 0.48, 0, 0.64, 0.96, 0.64);
    place('oil_drum_red.glb', 5.6, -2.8, 0, 0.16);
    addLocalBox(colliders, 5.6, 0.16, -2.8, 0, 0, 0.48, 0, 0.64, 0.96, 0.64);
  }

  // --- 2. TWO-STORY ENTERABLE COMPOUND HOUSES (Symmetric West & East!) ---
  const placeCompoundHouse = (hx, hz, rotY) => {
    place('house_compound_2f.glb', hx, hz, rotY);
    const W = 10.0, D = 8.0, H = 3.3, T = 0.36;
    const roofY = 0.18 + H + 0.28; // 3.76m
    // Ground floor interior slab
    addLocalBox(colliders, hx, 0, hz, rotY, 0, 0.09, 0, W, 0.18, D, { blocksBullet: false, walkable: true });
    const swap = Math.abs(Math.sin(rotY)) > 0.7;
    if (!swap) {
      floors.push({ minX: hx - W * 0.5, maxX: hx + W * 0.5, minZ: hz - D * 0.5, maxZ: hz + D * 0.5, y: 0.18 });
    } else {
      floors.push({ minX: hx - D * 0.5, maxX: hx + D * 0.5, minZ: hz - W * 0.5, maxZ: hz + W * 0.5, y: 0.18 });
    }
    // Front (+Z in local Three) & Back (-Z) doorways
    addWallOpeningColliders(colliders, hx, 0.18, hz, rotY, 'X', 0, 0, D * 0.5 - T * 0.5, W, H, T, 2.2, 2.35, 0);
    addWallOpeningColliders(colliders, hx, 0.18, hz, rotY, 'X', 0, 0, -D * 0.5 + T * 0.5, W, H, T, 2.2, 2.35, 0);
    // Side windows (X = +/- W/2)
    addWallOpeningColliders(colliders, hx, 0.18, hz, rotY, 'Z', -W * 0.5 + T * 0.5, 0, 0, D - T * 2, H, T, 2.0, 1.35, 0.95);
    addWallOpeningColliders(colliders, hx, 0.18, hz, rotY, 'Z', W * 0.5 - T * 0.5, 0, 0, D - T * 2, H, T, 2.0, 1.35, 0.95);
    // Roof terrace deck + parapet cover + rooftop shed
    addLocalBox(colliders, hx, 0, hz, rotY, 0, roofY - 0.14, 0, W + 0.4, 0.28, D + 0.4, { walkable: true });
    addLocalBox(colliders, hx, roofY, hz, rotY, 0, 0.525, D * 0.5 - 0.12, W + 0.2, 1.05, 0.30);
    addLocalBox(colliders, hx, roofY, hz, rotY, 0, 0.525, -D * 0.5 + 0.12, W + 0.2, 1.05, 0.30);
    addLocalBox(colliders, hx, roofY, hz, rotY, -W * 0.5 + 0.12, 0.525, 0, 0.30, 1.05, D - 0.2);
    addLocalBox(colliders, hx, roofY, hz, rotY, W * 0.5 - 0.12, 0.525, 2.0, 0.30, 1.05, 3.6);
    addLocalBox(colliders, hx, roofY, hz, rotY, -2.6, 1.175, -1.8, 3.2, 2.35, 2.8, { walkable: true });
    // Exterior stairs along local +X (from local z=+3.4 low to z=-1.8 high)
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    const sx = hx + 5.95 * c + 0.8 * s;
    const sz = hz - 5.95 * s + 0.8 * c;
    if (Math.abs(rotY) < 0.1) {
      ramps.push({ minX: hx + 5.1, maxX: hx + 6.8, minZ: hz - 1.9, maxZ: hz + 3.6, yStart: 0.0, yEnd: roofY, axis: 'z', dir: -1 });
      floors.push({ minX: hx + 5.1, maxX: hx + 6.8, minZ: hz - 4.0, maxZ: hz - 1.6, y: roofY });
    } else if (Math.abs(rotY - Math.PI) < 0.1) {
      ramps.push({ minX: hx - 6.8, maxX: hx - 5.1, minZ: hz - 3.6, maxZ: hz + 1.9, yStart: 0.0, yEnd: roofY, axis: 'z', dir: 1 });
      floors.push({ minX: hx - 6.8, maxX: hx - 5.1, minZ: hz + 1.6, maxZ: hz + 4.0, y: roofY });
    }
    void sx; void sz;
  };
  // Blue-side 2F house (West-South) & Red-side 2F house (East-North)
  placeCompoundHouse(-23, 20, 0);
  placeCompoundHouse(23, -20, Math.PI);

  // --- 3. SINGLE-STORY ENTERABLE VILLAS (Symmetric Opposite Corners) ---
  const placeVilla = (vx, vz, rotY) => {
    place('house_villa_1f.glb', vx, vz, rotY);
    const W = 8.4, D = 7.0, H = 3.2, T = 0.34;
    floors.push({ minX: vx - W * 0.5, maxX: vx + W * 0.5, minZ: vz - D * 0.5, maxZ: vz + D * 0.5, y: 0.18 });
    addWallOpeningColliders(colliders, vx, 0.18, vz, rotY, 'X', 0, 0, D * 0.5 - T * 0.5, W, H, T, 2.1, 2.3, 0);
    addWallOpeningColliders(colliders, vx, 0.18, vz, rotY, 'X', 0, 0, -D * 0.5 + T * 0.5, W, H, T, 2.1, 2.3, 0);
    addWallOpeningColliders(colliders, vx, 0.18, vz, rotY, 'Z', -W * 0.5 + T * 0.5, 0, 0, D - T * 2, H, T, 1.9, 1.3, 0.95);
    addWallOpeningColliders(colliders, vx, 0.18, vz, rotY, 'Z', W * 0.5 - T * 0.5, 0, 0, D - T * 2, H, T, 1.9, 1.3, 0.95);
    // Solid flat ceiling so bullets don't drop straight through roof
    addLocalBox(colliders, vx, 0.18 + H, vz, rotY, 0, 0.12, 0, W + 0.6, 0.24, D + 0.6);
  };
  placeVilla(23, 21, 0);
  placeVilla(-23, -21, Math.PI);

  // --- 4. WATCHTOWERS (Scenic Flank Vantage Points) ---
  place('watchtower.glb', -32, 0, 0);
  addLocalBox(colliders, -32, 0, 0, 0, 0, 2.8, 0, 3.0, 5.6, 3.0);
  place('watchtower.glb', 32, 0, Math.PI);
  addLocalBox(colliders, 32, 0, 0, 0, 0, 2.8, 0, 3.0, 5.6, 3.0);

  // --- 5. SHIPPING CONTAINERS (Iconic TDM Peek Lanes!) ---
  const placeContainer = (model, x, z, rotY) => {
    place(model, x, z, rotY);
    addLocalBox(colliders, x, 0, z, rotY, 0, 1.275, 0, 2.45, 2.55, 5.85, { walkable: true });
  };
  placeContainer('container_blue.glb', -15.5, 9.5, 0);
  placeContainer('container_red.glb', 15.5, -9.5, 0);
  placeContainer('container_yellow.glb', 15.5, 9.5, 0);
  placeContainer('container_yellow.glb', -15.5, -9.5, 0);
  placeContainer('container_blue.glb', -10.5, 28.5, Math.PI * 0.5);
  placeContainer('container_red.glb', 10.5, -28.5, Math.PI * 0.5);

  // --- 6. ARMORED JEEPS (Courtyard Cover) ---
  const placeJeep = (x, z, rotY) => {
    place('jeep_wreck.glb', x, z, rotY);
    addLocalBox(colliders, x, 0, z, rotY, 0, 0.95, 0, 2.0, 1.9, 4.2, { walkable: true });
  };
  placeJeep(-9.5, 16.5, Math.PI * 0.36);
  placeJeep(9.5, -16.5, -Math.PI * 0.64);
  placeJeep(27, 4, 0.15);
  placeJeep(-27, -4, -0.15);

  // --- 7. SANDBAG WALLS & CONCRETE BARRIERS (Crouch Peeking!) ---
  const placeSandbags = (x, z, rotY) => {
    place('sandbag_wall.glb', x, z, rotY);
    addLocalBox(colliders, x, 0, z, rotY, 0, 0.56, 0, 3.1, 1.12, 0.58, { walkable: true });
  };
  placeSandbags(0, 16.5, 0);
  placeSandbags(0, -16.5, 0);
  placeSandbags(-10.5, 0, Math.PI * 0.5);
  placeSandbags(10.5, 0, Math.PI * 0.5);
  placeSandbags(7.5, 24, 0);
  placeSandbags(-7.5, -24, 0);

  const placeBarrier = (x, z, rotY) => {
    place('concrete_barrier.glb', x, z, rotY);
    addLocalBox(colliders, x, 0, z, rotY, 0, 0.52, 0, 3.2, 1.04, 0.72, { walkable: true });
  };
  placeBarrier(-4.2, 11.8, 0);
  placeBarrier(4.2, 11.8, 0);
  placeBarrier(-4.2, -11.8, 0);
  placeBarrier(4.2, -11.8, 0);
  placeBarrier(0, 31.5, 0);
  placeBarrier(0, -31.5, 0);
  placeBarrier(-21, 9, Math.PI * 0.5);
  placeBarrier(21, -9, Math.PI * 0.5);

  // --- 8. CRATES & OIL DRUMS ---
  const crates = [
    [-11.5, 6.5, 0.1], [11.5, -6.5, -0.1], [-11.5, -6.5, 0.25], [11.5, 6.5, -0.2],
    [-4.5, 24, 0.3], [4.5, -24, -0.3], [16, 26, 0.2], [-16, -26, -0.2],
    [25, 11, 0], [-25, -11, 0], [-30, 14, 0.4], [30, -14, -0.4],
  ];
  for (const [cx, cz, cr] of crates) {
    place('crate_wood.glb', cx, cz, cr);
    addLocalBox(colliders, cx, 0, cz, 0, 0, 0.66, 0, 1.32, 1.32, 1.32, { walkable: true });
  }
  const drums = [
    ['oil_drum_blue.glb', -6.8, 29.2], ['oil_drum_blue.glb', -6.0, 29.8],
    ['oil_drum_red.glb', 6.8, -29.2], ['oil_drum_red.glb', 6.0, -29.8],
    ['oil_drum_red.glb', -14.2, -2.6], ['oil_drum_blue.glb', 14.2, 2.6],
    ['oil_drum_red.glb', 19.5, 14], ['oil_drum_blue.glb', -19.5, -14],
  ];
  for (const [model, dx, dz] of drums) {
    place(model, dx, dz, 0);
    addLocalBox(colliders, dx, 0, dz, 0, 0, 0.48, 0, 0.66, 0.96, 0.66);
  }
  // Stacked military crates
  for (const [mx, mz, mr] of [[-12, 20, 0.2], [12, -20, -0.2], [13, 22, 0], [-13, -22, 0]]) {
    place('crate_military.glb', mx, mz, mr);
    addLocalBox(colliders, mx, 0, mz, mr, 0, 0.36, 0, 1.5, 0.72, 0.9, { walkable: true });
  }

  // --- 9. PERIMETER COMPOUND WALLS (42m x 47m bounds) ---
  for (let x = -39; x <= 39; x += 6) {
    place('perimeter_wall.glb', x, 46.5, 0);
    place('perimeter_wall.glb', x, -46.5, Math.PI);
  }
  for (let z = -43.5; z <= 43.5; z += 6) {
    place('perimeter_wall.glb', -42, z, Math.PI * 0.5);
    place('perimeter_wall.glb', 42, z, -Math.PI * 0.5);
  }
  colliders.push(box(-43, 43, 0, 4, 46, 47.2));
  colliders.push(box(-43, 43, 0, 4, -47.2, -46));
  colliders.push(box(-42.8, -41.2, 0, 4, -47, 47));
  colliders.push(box(41.2, 42.8, 0, 4, -47, 47));

  // --- 10. TREES & SCENIC DESERT ROCKS ---
  const palms = [
    [-36, 38, 0.2, 1.15], [36, 38, 1.4, 1.05], [-36, -38, 2.3, 1.1], [36, -38, 0.8, 1.2],
    [-46, 18, 0.5, 1.3], [46, -18, 1.8, 1.3], [-48, -22, 2.1, 1.4], [48, 22, 0.4, 1.25],
    [-19, 41, 1.1, 0.95], [19, -41, 2.7, 0.95],
  ];
  for (const [px, pz, pr, ps] of palms) {
    place('tree_palm.glb', px, pz, pr, 0, ps);
    if (Math.abs(px) < 41) addLocalBox(colliders, px, 0, pz, 0, 0, 2.5, 0, 0.55, 5, 0.55);
  }
  const cypress = [
    [35, 29, 0, 1.0], [-35, -29, 1.0, 1.05], [36, -10, 0.5, 0.9], [-36, 10, 1.7, 0.9],
    [-52, 0, 0.2, 1.5], [52, 0, 1.1, 1.5], [0, 54, 0.8, 1.4], [0, -54, 2.2, 1.4],
  ];
  for (const [cx, cz, cr, cs] of cypress) {
    place('tree_cypress.glb', cx, cz, cr, 0, cs);
  }
  const rocks = [
    [-52, 34, 0.3, 2.2], [53, -32, 1.2, 2.5], [-55, -10, 2.0, 2.0], [54, 15, 0.9, 2.2],
    [-25, 54, 0.4, 2.4], [28, -54, 1.6, 2.4], [12, 56, 2.4, 2.0], [-14, -56, 0.7, 2.1],
  ];
  for (const [rx, rz, rr, rs] of rocks) {
    place('rock_cluster.glb', rx, rz, rr, 0, rs);
  }

  return { props, colliders, floors, ramps, pickups: PICKUPS };
}
