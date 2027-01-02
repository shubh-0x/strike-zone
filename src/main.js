/**
 * STRIKE ZONE — App Entry, UI Binding, Minimap & Mobile Touch Controller
 */
import './style.css';
import { AssetStore } from './game/assets.js';
import { NetworkClient } from './game/network.js';
import { GameEngine } from './game/engine.js';
import { OPERATORS, WEAPONS, PRIMARY_WEAPON_IDS, SECONDARY_WEAPON_IDS, ARENA_HALF_X, ARENA_HALF_Z } from './game/constants.js';
import { ACTION_ICONS, WEAPON_ICONS, OPERATOR_ICONS } from './game/icons.js';

const $ = (id) => document.getElementById(id);

let selectedOp = 'vanguard';
let selectedWeapon = 'm416';
let selectedSecondary = 'deagle';
let selectedMode = 'tdm'; // 'tdm' | 'cs'
let selectedKillLimit = 40;
let selectedRoundLimit = 3;
let selectedTeamSize = 4;
let hitMarkerTimer = null;
let hitInfoTimer = null;
let lastPrimaryIconId = null;
let lastSecondaryIconId = null;
let lastSpecWeaponId = null;
let engine = null;
let network = null;

function mountActionIcons() {
  const fk = $('fire-knob');
  if (fk) fk.innerHTML = ACTION_ICONS.fire;
  else $('tb-fire').innerHTML = ACTION_ICONS.fire;
  $('tb-ads').innerHTML = ACTION_ICONS.ads;
  $('tb-reload').innerHTML = ACTION_ICONS.reload;
  $('tb-jump').innerHTML = ACTION_ICONS.jump;
  $('tb-crouch').innerHTML = ACTION_ICONS.crouch;
  $('btn-mute').innerHTML = ACTION_ICONS.soundOn;
  $('btn-score').innerHTML = ACTION_ICONS.scoreboard;
  $('btn-exit').innerHTML = ACTION_ICONS.exit;
  $('slot-secondary-icon').innerHTML = WEAPON_ICONS.deagle;
  $('slot-primary-icon').innerHTML = WEAPON_ICONS[selectedWeapon] || WEAPON_ICONS.m416;
  lastPrimaryIconId = selectedWeapon;
}

// ---------------------------------------------------------------------------
// Loadout Chips
// ---------------------------------------------------------------------------

function updateStartMeta() {
  const el = $('start-meta');
  if (!el) return;
  if (selectedMode === 'cs') {
    el.textContent = `${selectedTeamSize}v${selectedTeamSize} · FIRST TO ${selectedRoundLimit} · BOTS`;
  } else {
    el.textContent = `${selectedTeamSize}v${selectedTeamSize} · ${selectedKillLimit} KILLS · BOTS`;
  }
}

function renderBuyShop() {
  const curP = engine?.self.primaryId || selectedWeapon;
  const curS = engine?.self.secondaryId || selectedSecondary;

  const pEl = $('buy-primary-grid');
  pEl.innerHTML = '';
  for (const wid of PRIMARY_WEAPON_IDS) {
    const w = WEAPONS[wid];
    const btn = document.createElement('button');
    btn.className = `buy-card ${wid === curP ? 'active' : ''}`;
    btn.innerHTML = `
      <span class="gun-icon">${WEAPON_ICONS[wid] || ''}</span>
      <strong>${w.name}</strong>
      <small>${w.range}m · ${w.damage} DMG</small>
    `;
    btn.addEventListener('click', () => {
      selectedWeapon = wid;
      engine?.setLoadoutMidMatch(wid, null);
      renderBuyShop();
    });
    pEl.appendChild(btn);
  }

  const sEl = $('buy-secondary-grid');
  sEl.innerHTML = '';
  for (const sid of SECONDARY_WEAPON_IDS) {
    const w = WEAPONS[sid];
    const btn = document.createElement('button');
    btn.className = `buy-card ${sid === curS ? 'active' : ''}`;
    btn.innerHTML = `
      <span class="gun-icon">${WEAPON_ICONS[sid] || ''}</span>
      <strong>${w.name}</strong>
      <small>${w.range}m · ${w.damage} DMG</small>
    `;
    btn.addEventListener('click', () => {
      selectedSecondary = sid;
      engine?.setLoadoutMidMatch(null, sid);
      renderBuyShop();
    });
    sEl.appendChild(btn);
  }
}

function renderLoadoutSelectors() {
  const activeOp = OPERATORS.find((o) => o.id === selectedOp) || OPERATORS[0];
  const activeW = WEAPONS[selectedWeapon] || WEAPONS.m416;
  const activeS = WEAPONS[selectedSecondary] || WEAPONS.deagle;

  const avatar = $('profile-avatar');
  if (avatar) avatar.innerHTML = OPERATOR_ICONS[activeOp.id] || '';
  const roleEl = $('hero-skin-role');
  if (roleEl) roleEl.textContent = activeOp.role;
  const nameEl = $('hero-skin-name');
  if (nameEl) nameEl.textContent = activeOp.name;
  const wepEl = $('hero-weapon-name');
  if (wepEl) wepEl.textContent = `${activeW.name} (${activeW.range}m) · ${activeS.name} (${activeS.range}m)`;

  const opGrid = $('operator-grid');
  opGrid.innerHTML = '';
  for (const op of OPERATORS) {
    const btn = document.createElement('button');
    btn.className = `skin-card ${op.id === selectedOp ? 'active' : ''}`;
    btn.innerHTML = `<span class="op-icon">${OPERATOR_ICONS[op.id] || ''}</span><strong>${op.name}</strong>`;
    btn.setAttribute('aria-label', `${op.name} (${op.role})`);
    btn.title = `${op.name} — ${op.role}`;
    btn.addEventListener('click', () => {
      selectedOp = op.id;
      renderLoadoutSelectors();
      engine?.setLobbyPreview(selectedOp, selectedWeapon);
      if (network?.room) network.selectLoadout({ operator: selectedOp });
    });
    opGrid.appendChild(btn);
  }

  const wGrid = $('weapon-grid');
  wGrid.innerHTML = '';
  for (const wid of PRIMARY_WEAPON_IDS) {
    const w = WEAPONS[wid];
    const btn = document.createElement('button');
    btn.className = `skin-card ${wid === selectedWeapon ? 'active' : ''}`;
    btn.innerHTML = `<span class="gun-icon">${WEAPON_ICONS[wid] || ''}</span><strong>${w.name}</strong>`;
    btn.setAttribute('aria-label', `${w.name} (${w.category})`);
    btn.title = `${w.name} — ${w.category}`;
    btn.addEventListener('click', () => {
      selectedWeapon = wid;
      renderLoadoutSelectors();
      engine?.setLobbyPreview(selectedOp, selectedWeapon);
      if (network?.room) network.selectLoadout({ weapon: selectedWeapon });
    });
    wGrid.appendChild(btn);
  }

  const pGrid = $('pistol-grid');
  if (pGrid) {
    pGrid.innerHTML = '';
    for (const sid of SECONDARY_WEAPON_IDS) {
      const w = WEAPONS[sid];
      const btn = document.createElement('button');
      btn.className = `skin-card ${sid === selectedSecondary ? 'active' : ''}`;
      btn.innerHTML = `<span class="gun-icon">${WEAPON_ICONS[sid] || ''}</span><strong>${w.name}</strong>`;
      btn.setAttribute('aria-label', `${w.name} (${w.category})`);
      btn.title = `${w.name} — ${w.category}`;
      btn.addEventListener('click', () => {
        selectedSecondary = sid;
        renderLoadoutSelectors();
        engine?.setLobbyPreview(selectedOp, selectedSecondary);
        if (network?.room) network.selectLoadout({ secondary: selectedSecondary });
      });
      pGrid.appendChild(btn);
    }
  }
  updateStartMeta();
}

function bindHeroDragRotate() {
  const zone = $('hero-drag-zone');
  if (!zone) return;
  let dragging = false;
  let lastX = 0;

  zone.addEventListener('mousedown', (e) => {
    dragging = true;
    lastX = e.clientX;
  });
  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    engine?.rotateLobbyHero(e.clientX - lastX);
    lastX = e.clientX;
  });
  window.addEventListener('mouseup', () => {
    dragging = false;
  });

  let touchId = null;
  zone.addEventListener('touchstart', (e) => {
    if (touchId !== null) return;
    const t = e.changedTouches[0];
    touchId = t.identifier;
    lastX = t.clientX;
  }, { passive: true });
  zone.addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier !== touchId) continue;
      engine?.rotateLobbyHero(t.clientX - lastX);
      lastX = t.clientX;
    }
  }, { passive: true });
  const end = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === touchId) touchId = null;
    }
  };
  zone.addEventListener('touchend', end);
  zone.addEventListener('touchcancel', end);
}

// ---------------------------------------------------------------------------
// Minimap Renderer
// ---------------------------------------------------------------------------

const minimapCtx = $('minimap').getContext('2d');
function drawMinimap(state) {
  const c = minimapCtx;
  const W = 128;
  const H = 140;
  c.clearRect(0, 0, W, H);
  c.fillStyle = 'rgba(15, 22, 30, 0.85)';
  c.fillRect(0, 0, W, H);

  const sx = (x) => ((x + ARENA_HALF_X) / (ARENA_HALF_X * 2)) * (W - 12) + 6;
  const sz = (z) => ((z + ARENA_HALF_Z) / (ARENA_HALF_Z * 2)) * (H - 12) + 6;

  // Base tint zones
  c.fillStyle = 'rgba(45, 142, 255, 0.22)';
  c.fillRect(6, H - 22, W - 12, 16);
  c.fillStyle = 'rgba(255, 66, 66, 0.22)';
  c.fillRect(6, 6, W - 12, 16);

  // Key landmarks (warehouse + 4 houses)
  c.fillStyle = 'rgba(210, 200, 180, 0.34)';
  c.fillRect(sx(-8), sz(-5.7), sx(8) - sx(-8), sz(5.7) - sz(-5.7)); // warehouse
  c.fillRect(sx(-28), sz(16), sx(-18) - sx(-28), sz(24) - sz(16)); // blue 2F house
  c.fillRect(sx(18), sz(-24), sx(28) - sx(18), sz(-16) - sz(-24)); // red 2F house
  c.fillRect(sx(19), sz(17.5), sx(27) - sx(19), sz(24.5) - sz(17.5)); // villa
  c.fillRect(sx(-27), sz(-24.5), sx(-19) - sx(-27), sz(-17.5) - sz(-24.5)); // villa

  // Other actors
  const specId = state.spectating?.id || null;
  let specActor = null;
  for (const a of state.actors) {
    if (!a.alive) continue;
    const isAlly = a.team === state.self.team;
    const d = Math.hypot(a.x - state.self.x, a.z - state.self.z);
    if (!isAlly && !specId && d > 28) continue;
    if (!isAlly && specId && state.actors.some((t) => t.id === specId)) {
      const sa = state.actors.find((t) => t.id === specId);
      if (sa && Math.hypot(a.x - sa.x, a.z - sa.z) > 28) continue;
    }
    if (a.id === specId) {
      specActor = a;
      continue;
    }
    c.fillStyle = isAlly ? '#4aa3ff' : '#ff4646';
    c.beginPath();
    c.arc(sx(a.x), sz(a.z), isAlly ? 3.5 : 3.8, 0, Math.PI * 2);
    c.fill();
  }

  // Self or spectated teammate directional arrow
  const focus = state.self.alive ? state.self : specActor;
  if (focus) {
    const px = sx(focus.x);
    const pz = sz(focus.z);
    c.save();
    c.translate(px, pz);
    if (!state.self.alive) {
      c.strokeStyle = 'rgba(245, 184, 46, 0.9)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.arc(0, 0, 7.5, 0, Math.PI * 2);
      c.stroke();
    }
    c.rotate(-focus.yaw);
    c.fillStyle = '#f5b82e';
    c.beginPath();
    c.moveTo(0, -6);
    c.lineTo(4.5, 5);
    c.lineTo(-4.5, 5);
    c.closePath();
    c.fill();
    c.restore();
  }
}

// ---------------------------------------------------------------------------
// Scoreboard & Lobby Renderers
// ---------------------------------------------------------------------------

function renderScoreTable(containerId, rows) {
  const el = $(containerId);
  el.innerHTML = `<div class="sb-row head"><span>PLAYER</span><span>TEAM</span><span>K</span><span>D</span></div>`;
  for (const r of rows) {
    const row = document.createElement('div');
    row.className = `sb-row ${r.team} ${r.isSelf ? 'self' : ''}`;
    row.innerHTML = `
      <span>${r.name}${r.isBot ? ' <em style="opacity:.6">(BOT)</em>' : ''}</span>
      <span>${r.team === 'blue' ? 'ALPHA' : 'BRAVO'}</span>
      <strong>${r.kills}</strong>
      <span>${r.deaths}</span>
    `;
    el.appendChild(row);
  }
}

function renderLobby(room) {
  $('lobby-code').textContent = room.code;
  const blueEl = $('team-blue-list');
  const redEl = $('team-red-list');
  blueEl.innerHTML = '';
  redEl.innerHTML = '';

  const all = [...room.players, ...room.bots];
  let bCount = 0;
  let rCount = 0;

  for (const p of all) {
    const div = document.createElement('div');
    const wName = WEAPONS[p.weapon]?.name || (p.weapon || '').toUpperCase();
    div.className = `slot-item ${p.isBot ? 'bot' : ''}`;
    div.innerHTML = `
      <span>${p.name}${p.id === room.hostId ? ' ★' : ''}${p.isBot ? ' (BOT)' : ''}</span>
      <span class="meta">${p.operator} · ${wName}</span>
    `;
    if (p.team === 'blue') {
      blueEl.appendChild(div);
      bCount++;
    } else {
      redEl.appendChild(div);
      rCount++;
    }
  }
  for (let i = bCount; i < 4; i++) {
    const empty = document.createElement('div');
    empty.className = 'slot-item empty';
    empty.innerHTML = `<span>Open slot</span><span class="meta">WAITING...</span>`;
    blueEl.appendChild(empty);
  }
  for (let i = rCount; i < 4; i++) {
    const empty = document.createElement('div');
    empty.className = 'slot-item empty';
    empty.innerHTML = `<span>Open slot</span><span class="meta">WAITING...</span>`;
    redEl.appendChild(empty);
  }
  $('blue-count').textContent = `${bCount}/4`;
  $('red-count').textContent = `${rCount}/4`;

  const isHost = room.hostId === network.selfId;
  $('btn-start-match').disabled = !isHost;
  $('btn-start-match').textContent = isHost ? 'DEPLOY MATCH' : 'WAITING FOR HOST...';
  $('lobby-bot-fill').checked = !!room.fillBots;
  $('lobby-bot-fill').disabled = !isHost;
}

function showScreen(name) {
  $('menu-screen').classList.toggle('hidden', name !== 'menu');
  $('lobby-screen').classList.toggle('hidden', name !== 'lobby');
  $('hud').classList.toggle('hidden', name !== 'hud');
  $('end-screen').classList.toggle('hidden', name !== 'end');
}

function showMenuError(msg) {
  const el = $('menu-error');
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 3500);
}

// ---------------------------------------------------------------------------
// Mobile Touch Joystick & Look Drag
// ---------------------------------------------------------------------------

function bindMobileControls() {
  const moveZone = $('move-zone');
  const joyBase = $('joystick-base');
  const joyKnob = $('joystick-knob');
  let moveTouchId = null;
  let moveOrigin = { x: 0, y: 0 };

  moveZone.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (moveTouchId !== null) return;
    const t = e.changedTouches[0];
    moveTouchId = t.identifier;
    const rect = moveZone.getBoundingClientRect();
    const pad = 60; // 55px radius + 5px breathing room
    const localX = Math.max(pad, Math.min(rect.width - pad, t.clientX - rect.left));
    const localY = Math.max(pad, Math.min(rect.height - pad, t.clientY - rect.top));
    moveOrigin = { x: rect.left + localX, y: rect.top + localY };
    joyBase.style.left = `${localX}px`;
    joyBase.style.top = `${localY}px`;
    joyBase.classList.remove('hidden');
    joyKnob.style.transform = 'translate(-50%, -50%)';
  }, { passive: false });

  moveZone.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier !== moveTouchId) continue;
      const dx = t.clientX - moveOrigin.x;
      const dy = t.clientY - moveOrigin.y;
      const maxR = 44;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxR);
      const ang = Math.atan2(dy, dx);
      const kx = Math.cos(ang) * clamped;
      const ky = Math.sin(ang) * clamped;
      joyKnob.style.transform = `translate(calc(-50% + ${kx}px), calc(-50% + ${ky}px))`;
      engine.setTouchMove(kx / maxR, ky / maxR);
    }
  }, { passive: false });

  const endMove = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === moveTouchId) {
        moveTouchId = null;
        joyBase.classList.add('hidden');
        engine.setTouchMove(0, 0);
      }
    }
  };
  moveZone.addEventListener('touchend', endMove);
  moveZone.addEventListener('touchcancel', endMove);

  // Right look drag zone
  const lookZone = $('look-zone');
  let lookTouchId = null;
  let lastLook = { x: 0, y: 0 };

  lookZone.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (lookTouchId !== null) return;
    const t = e.changedTouches[0];
    lookTouchId = t.identifier;
    lastLook = { x: t.clientX, y: t.clientY };
  }, { passive: false });

  lookZone.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier !== lookTouchId) continue;
      engine.addTouchLook(t.clientX - lastLook.x, t.clientY - lastLook.y);
      lastLook = { x: t.clientX, y: t.clientY };
    }
  }, { passive: false });

  const endLook = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === lookTouchId) lookTouchId = null;
    }
  };
  lookZone.addEventListener('touchend', endLook);
  lookZone.addEventListener('touchcancel', endLook);

  // Fire button with Free Fire-style inner joystick knob (drag to aim/headshot while firing!)
  const fireBtn = $('tb-fire');
  const fireKnob = $('fire-knob');
  let fireTouchId = null;
  let fireStart = { x: 0, y: 0 };
  let fireLast = { x: 0, y: 0 };
  let fireMouseDown = false;

  const moveFireKnob = (cx, cy) => {
    const dx = cx - fireStart.x;
    const dy = cy - fireStart.y;
    const maxR = 26;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const ang = Math.atan2(dy, dx);
    const kx = Math.cos(ang) * clamped;
    const ky = Math.sin(ang) * clamped;
    if (fireKnob) {
      fireKnob.style.transform = `translate(calc(-50% + ${kx}px), calc(-50% + ${ky}px))`;
    }
    fireBtn.classList.add('firing');
  };

  const resetFireKnob = () => {
    if (fireKnob) fireKnob.style.transform = 'translate(-50%, -50%)';
    fireBtn.classList.remove('firing');
  };

  fireBtn.addEventListener('touchstart', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const t = e.changedTouches[0];
    fireTouchId = t.identifier;
    fireStart = { x: t.clientX, y: t.clientY };
    fireLast = { x: t.clientX, y: t.clientY };
    moveFireKnob(t.clientX, t.clientY);
    engine.setFiring(true);
  }, { passive: false });

  fireBtn.addEventListener('touchmove', (e) => {
    e.preventDefault();
    e.stopPropagation();
    for (const t of e.changedTouches) {
      if (t.identifier !== fireTouchId) continue;
      engine.addTouchLook(t.clientX - fireLast.x, t.clientY - fireLast.y);
      fireLast = { x: t.clientX, y: t.clientY };
      moveFireKnob(t.clientX, t.clientY);
    }
  }, { passive: false });

  const endFire = () => {
    fireTouchId = null;
    resetFireKnob();
    engine.setFiring(false);
  };
  fireBtn.addEventListener('touchend', endFire);
  fireBtn.addEventListener('touchcancel', endFire);

  // Also support mouse-drag on fire button for desktop/touchscreen testing
  fireBtn.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    fireMouseDown = true;
    fireStart = { x: e.clientX, y: e.clientY };
    fireLast = { x: e.clientX, y: e.clientY };
    moveFireKnob(e.clientX, e.clientY);
    engine.setFiring(true);
  });
  window.addEventListener('mousemove', (e) => {
    if (!fireMouseDown) return;
    engine.addTouchLook(e.clientX - fireLast.x, e.clientY - fireLast.y);
    fireLast = { x: e.clientX, y: e.clientY };
    moveFireKnob(e.clientX, e.clientY);
  });
  window.addEventListener('mouseup', () => {
    if (!fireMouseDown) return;
    fireMouseDown = false;
    resetFireKnob();
    engine.setFiring(false);
  });

  $('tb-ads').addEventListener('touchstart', (e) => { e.preventDefault(); engine.toggleAds(); }, { passive: false });
  $('tb-reload').addEventListener('touchstart', (e) => { e.preventDefault(); engine.reload(); }, { passive: false });
  $('tb-jump').addEventListener('touchstart', (e) => { e.preventDefault(); engine.jump(); }, { passive: false });
  $('tb-crouch').addEventListener('touchstart', (e) => { e.preventDefault(); engine.toggleCrouch(); }, { passive: false });
}

// ---------------------------------------------------------------------------
// Long-Press Popup Guard & Fullscreen / Landscape Lock
// ---------------------------------------------------------------------------

function isEditable(el) {
  return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
}

function bindPopupGuards() {
  window.addEventListener('contextmenu', (e) => {
    if (!isEditable(e.target)) e.preventDefault();
  }, { passive: false });
  window.addEventListener('selectstart', (e) => {
    if (!isEditable(e.target)) e.preventDefault();
  }, { passive: false });
  window.addEventListener('dragstart', (e) => {
    e.preventDefault();
  }, { passive: false });
}

function isFullscreen() {
  return !!(document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement);
}

async function enterFullscreenAndLandscape() {
  const el = document.documentElement;
  try {
    if (el.requestFullscreen) {
      await el.requestFullscreen({ navigationUI: 'hide' });
    } else if (el.webkitRequestFullscreen) {
      el.webkitRequestFullscreen();
    } else if (el.msRequestFullscreen) {
      el.msRequestFullscreen();
    }
  } catch {
    // Some embedded views or iOS Safari restrict programmatic fullscreen
  }
  try {
    if (screen.orientation && screen.orientation.lock) {
      await screen.orientation.lock('landscape');
    }
  } catch {
    // Orientation lock requires fullscreen/supported browser
  }
}

async function toggleFullscreen() {
  if (isFullscreen()) {
    try {
      if (document.exitFullscreen) await document.exitFullscreen();
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    } catch {}
  } else {
    await enterFullscreenAndLandscape();
  }
  updateFullscreenButtons();
}

function updateFullscreenButtons() {
  const active = isFullscreen();
  const menuBtn = $('btn-fullscreen-menu');
  const hudBtn = $('btn-fullscreen-hud');
  const icon = active ? ACTION_ICONS.exitFullscreen : ACTION_ICONS.fullscreen;
  if (menuBtn) {
    menuBtn.innerHTML = icon;
    menuBtn.title = active ? 'Exit Fullscreen' : 'Fullscreen';
  }
  if (hudBtn) {
    hudBtn.innerHTML = icon;
    hudBtn.title = active ? 'Exit Fullscreen' : 'Fullscreen';
  }
}

function bindFullscreenControls() {
  const bindTap = (id, fn) => {
    const el = $(id);
    if (!el) return;
    el.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      fn();
    });
  };
  bindTap('btn-fullscreen-menu', toggleFullscreen);
  bindTap('btn-fullscreen-hud', toggleFullscreen);
  bindTap('btn-rotate-fullscreen', enterFullscreenAndLandscape);
  document.addEventListener('fullscreenchange', updateFullscreenButtons);
  document.addEventListener('webkitfullscreenchange', updateFullscreenButtons);
  updateFullscreenButtons();
}

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------

async function init() {
  bindPopupGuards();
  mountActionIcons();
  bindFullscreenControls();
  renderLoadoutSelectors();

  // Auto-save & restore player name across visits
  const nameInput = $('player-name');
  try {
    const savedName = localStorage.getItem('sz_player_name');
    if (savedName && savedName.trim()) {
      nameInput.value = savedName.trim().slice(0, 14);
    }
  } catch {}
  const savePlayerName = () => {
    try {
      const v = nameInput.value.trim().slice(0, 14);
      if (v) localStorage.setItem('sz_player_name', v);
      else localStorage.removeItem('sz_player_name');
    } catch {}
  };
  nameInput.addEventListener('input', savePlayerName);
  nameInput.addEventListener('change', savePlayerName);

  // Restore Auto Fire checkbox preference
  const autoFireEl = $('auto-fire-toggle');
  if (autoFireEl) {
    try {
      autoFireEl.checked = localStorage.getItem('sz_autofire') === '1';
    } catch {}
  }

  network = new NetworkClient({
    onConnection: (ok, reason) => {
      const s = $('server-status');
      if (ok) {
        s.textContent = reason === 'p2p' ? '● P2P Multiplayer Ready' : '● Multiplayer Server Online';
        s.classList.add('online');
        s.classList.remove('warn');
      } else if (reason === 'ws_blocked') {
        s.textContent = 'WebSocket blocked here · Bot TDM Ready';
        s.classList.remove('online');
        s.classList.add('warn');
      } else {
        s.textContent = 'Offline Mode · Instant Bot TDM Ready';
        s.classList.remove('online');
        s.classList.remove('warn');
      }
    },
    onMessage: (msg) => {
      if (msg.type === 'error') {
        showMenuError(msg.message);
      } else if (msg.type === 'status') {
        const s = $('server-status');
        s.textContent = msg.message;
      } else if (msg.type === 'joined' || msg.type === 'room_update') {
        if (engine && engine.mode !== 'playing') {
          showScreen('lobby');
          renderLobby(msg.room);
        }
      } else if (msg.type === 'match_start') {
        engine.startOnlineMatch(msg.room, network.selfId);
        $('hud-room-tag').textContent = `ROOM: ${msg.room.code}`;
        $('hud-room-tag').classList.remove('hidden');
        showScreen('hud');
      }
      engine?.handleNetworkMessage(msg);
    },
  });
  network.connect();

  const assets = new AssetStore();
  await assets.loadAll((pct, file) => {
    $('loading-fill').style.width = `${Math.round(pct * 100)}%`;
    $('loading-text').textContent = `Loading Blender model: ${file}`;
  });

  engine = new GameEngine($('game-canvas'), assets, network, {
    onMatchStateChange: (state) => {
      $('buy-modal').classList.add('hidden');
      $('sniper-scope').classList.add('hidden');
      $('spectate-hud').classList.add('hidden');
      $('hud').classList.remove('spectating');
      lastSpecWeaponId = null;
      if (state === 'playing') showScreen('hud');
      else if (state === 'menu') showScreen('menu');
    },
    onRoundEnd: (info) => {
      $('sniper-scope').classList.add('hidden');
      $('respawn-overlay').classList.add('hidden');
      $('spectate-hud').classList.add('hidden');
      $('hud').classList.remove('spectating');
      const teamName = info.winner === 'blue' ? 'ALPHA' : 'BRAVO';
      $('buy-round-title').textContent = `ROUND ${info.round} — ${teamName} WINS`;
      $('buy-round-title').className = `buy-round-title ${info.winner}`;
      $('buy-score-line').textContent = `ALPHA ${info.scores.blue} — ${info.scores.red} BRAVO · FIRST TO ${info.roundLimit}`;
      $('buy-sec').textContent = Math.max(1, Math.ceil(info.buyTime || 9));
      $('btn-buy-ready').classList.toggle('hidden', engine.online && !engine.isHost);
      renderBuyShop();
      $('buy-modal').classList.remove('hidden');
    },
    onRoundStart: () => {
      $('buy-modal').classList.add('hidden');
      $('respawn-overlay').classList.add('hidden');
      $('spectate-hud').classList.add('hidden');
      $('hud').classList.remove('spectating');
      lastSpecWeaponId = null;
    },
    onHitMarker: (head, info) => {
      const hm = $('hitmarker');
      hm.classList.remove('hidden');
      hm.classList.toggle('head', !!head);
      clearTimeout(hitMarkerTimer);
      hitMarkerTimer = setTimeout(() => hm.classList.add('hidden'), 120);
      if (info && info.dmg) {
        const hi = $('hit-info');
        if (hi) {
          const distTxt = info.dist ? ` · ${info.dist}m` : '';
          hi.textContent = `${head ? '★ ' : ''}-${info.dmg}${distTxt}`;
          hi.classList.remove('hidden');
          hi.classList.toggle('head', !!head);
          clearTimeout(hitInfoTimer);
          hitInfoTimer = setTimeout(() => hi.classList.add('hidden'), 750);
        }
      }
    },
    onShot: () => {
      const ch = $('crosshair');
      ch.style.transform = 'translate(-50%, -50%) scale(1.28)';
      setTimeout(() => (ch.style.transform = 'translate(-50%, -50%) scale(1)'), 80);
    },
    onDamaged: () => {
      const v = $('damage-vignette');
      v.classList.add('flash');
      setTimeout(() => v.classList.remove('flash'), 140);
    },
    onKillFeed: (kf) => {
      const feed = $('killfeed');
      const div = document.createElement('div');
      const wid = WEAPON_ICONS[kf.weapon] ? kf.weapon : 'm416';
      div.className = 'kf-item';
      div.innerHTML = `
        <span class="${kf.killerTeam}">${kf.killerName}</span>
        <span class="kf-gun">${WEAPON_ICONS[wid]}${kf.head ? '<i class="hs">★</i>' : ''}</span>
        <span class="${kf.victimTeam}">${kf.victimName}</span>
      `;
      feed.prepend(div);
      while (feed.children.length > 4) feed.lastChild.remove();
      setTimeout(() => div.remove(), 5500);
    },
    onHudUpdate: (st) => {
      $('score-blue').textContent = st.scores.blue;
      $('score-red').textContent = st.scores.red;
      if (st.gameMode === 'cs') {
        $('match-timer').textContent = `R${st.round}`;
        $('target-badge').textContent = `FIRST TO ${st.roundLimit} · ${st.blueAlive}v${st.redAlive}`;
        if (st.roundPhase === 'buy') {
          $('buy-sec').textContent = Math.max(0, Math.ceil(st.buyTimer));
        }
      } else {
        $('target-badge').textContent = `FIRST TO ${st.killLimit}`;
        const m = Math.floor(st.timeLeft / 60);
        const s = Math.floor(st.timeLeft % 60);
        $('match-timer').textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
      }

      $('hp-val').textContent = st.hp;
      const bar = $('hp-bar');
      bar.style.width = `${st.hp}%`;
      bar.style.background = st.hp > 50 ? '#34d399' : st.hp > 25 ? '#f5b82e' : '#ff4242';

      if (lastPrimaryIconId !== st.self.primaryId) {
        lastPrimaryIconId = st.self.primaryId;
        $('slot-primary-icon').innerHTML = WEAPON_ICONS[lastPrimaryIconId] || WEAPON_ICONS.m416;
      }
      if (lastSecondaryIconId !== st.self.secondaryId) {
        lastSecondaryIconId = st.self.secondaryId;
        $('slot-secondary-icon').innerHTML = WEAPON_ICONS[lastSecondaryIconId] || WEAPON_ICONS.deagle;
      }
      $('slot-primary').classList.toggle('active', st.slot === 'primary');
      $('slot-secondary').classList.toggle('active', st.slot === 'secondary');
      $('tb-ads').classList.toggle('active', !!st.ads);
      $('tb-crouch').classList.toggle('active', !!st.crouch);
      $('ammo-mag').textContent = st.mag;
      $('ammo-res').textContent = st.res;
      const hudRange = $('hud-range');
      if (hudRange && st.weapon) hudRange.textContent = `RNG ${st.weapon.range}m`;

      const spec = st.spectating;
      const isSpectating = !!spec;
      $('hud').classList.toggle('spectating', isSpectating);
      $('spectate-hud').classList.toggle('hidden', !isSpectating);
      if (isSpectating) {
        $('spec-name').textContent = spec.name || 'TEAMMATE';
        $('spec-count').textContent = `${spec.index}/${spec.count}`;
        $('spec-hp-val').textContent = spec.hp;
        const sBar = $('spec-hp-bar');
        sBar.style.width = `${spec.hp}%`;
        sBar.style.background = spec.hp > 50 ? '#34d399' : spec.hp > 25 ? '#f5b82e' : '#ff4242';
        $('spec-kills').textContent = `${spec.kills} ${spec.kills === 1 ? 'KILL' : 'KILLS'}`;
        $('spec-view-btn').textContent = spec.mode === 'fps' ? '1ST' : '3RD';
        $('spec-prev').disabled = spec.count <= 1;
        $('spec-next').disabled = spec.count <= 1;
        if (lastSpecWeaponId !== spec.weaponId) {
          lastSpecWeaponId = spec.weaponId;
          $('spec-gun-icon').innerHTML = WEAPON_ICONS[spec.weaponId] || WEAPON_ICONS.m416;
        }
      }

      const ai = st.aimInfo || { dist: null, maxRange: st.weapon?.range || 100, enemyInSight: false, inRange: false };
      const outRange = ai.enemyInSight && !ai.inRange;
      $('reload-label').classList.toggle('hidden', !st.reloading);
      $('sniper-scope').classList.toggle('hidden', !st.scoping || isSpectating);
      $('sniper-scope').classList.toggle('locked', !!st.lockedEnemy && !isSpectating);
      $('sniper-scope').classList.toggle('out-range', outRange && !isSpectating);
      if (st.scoping && !isSpectating) {
        const sMax = $('scope-max');
        const sDist = $('scope-dist');
        const sStatus = $('scope-status');
        if (sMax) sMax.textContent = `MAX ${ai.maxRange}m`;
        if (sDist) sDist.textContent = ai.dist !== null ? `${ai.dist}m` : `--m`;
        if (sStatus) {
          sStatus.textContent = ai.inRange ? 'LOCKED' : outRange ? 'OUT OF RANGE' : 'READY';
        }
      }

      const aimChip = $('aim-dist-chip');
      if (aimChip) {
        const showChip = !st.scoping && !isSpectating && st.alive && ai.enemyInSight && ai.dist !== null;
        aimChip.classList.toggle('hidden', !showChip);
        if (showChip) {
          aimChip.textContent = ai.inRange ? `${ai.dist}m` : `OUT ${ai.dist}m`;
          aimChip.classList.toggle('out', !ai.inRange);
        }
      }

      $('crosshair').classList.toggle('hidden', !!st.scoping || isSpectating);
      $('crosshair').classList.toggle('ads', st.ads);
      $('crosshair').classList.toggle('locked', !!st.lockedEnemy && !isSpectating);

      const showElim = !st.alive && !isSpectating && !(st.gameMode === 'cs' && st.roundPhase === 'buy');
      $('respawn-overlay').classList.toggle('hidden', !showElim);
      if (showElim) {
        if (st.gameMode === 'cs') {
          $('respawn-count').textContent = 'Waiting for next round...';
        } else {
          $('respawn-count').innerHTML = `Respawning in <strong id="respawn-sec">${Math.max(1, Math.ceil(st.respawnTimer))}</strong>s`;
        }
      }

      drawMinimap(st);
    },
    onMatchEnd: (winner, rows) => {
      $('buy-modal').classList.add('hidden');
      $('sniper-scope').classList.add('hidden');
      $('spectate-hud').classList.add('hidden');
      $('hud').classList.remove('spectating');
      showScreen('end');
      const isWin = winner === engine.self.team;
      const resEl = $('end-result');
      resEl.textContent = winner === 'draw' ? 'DRAW' : isWin ? 'VICTORY' : 'DEFEAT';
      resEl.className = `end-result ${isWin ? 'win' : 'lose'}`;
      $('end-blue').textContent = engine.scores.blue;
      $('end-red').textContent = engine.scores.red;
      renderScoreTable('end-table', rows);
    },
  });

  bindMobileControls();
  bindHeroDragRotate();

  // Teammate Spectator Controls (Clash Mode)
  const bindSpecBtn = (id, fn) => {
    const el = $(id);
    if (!el) return;
    el.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      fn();
    });
  };
  bindSpecBtn('spec-prev', () => engine.cycleSpectate(-1));
  bindSpecBtn('spec-next', () => engine.cycleSpectate(1));
  bindSpecBtn('spec-view-btn', () => engine.toggleSpectateMode());

  if (autoFireEl) {
    engine.setAutoFire(autoFireEl.checked);
    autoFireEl.addEventListener('change', (e) => {
      const on = !!e.target.checked;
      engine.setAutoFire(on);
      try {
        localStorage.setItem('sz_autofire', on ? '1' : '0');
      } catch {}
    });
  }
  engine.setLobbyPreview(selectedOp, selectedWeapon);

  // Mode toggle (TDM vs Free Fire Clash Squad)
  document.querySelectorAll('#mode-group .seg-btn').forEach((b) => {
    b.addEventListener('click', () => {
      selectedMode = b.dataset.val === 'cs' ? 'cs' : 'tdm';
      document.querySelectorAll('#mode-group .seg-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      $('kill-limit-group').classList.toggle('hidden', selectedMode === 'cs');
      $('round-limit-group').classList.toggle('hidden', selectedMode !== 'cs');
      updateStartMeta();
    });
  });

  // Segmented selectors
  document.querySelectorAll('#kill-limit-group .seg-btn').forEach((b) => {
    b.addEventListener('click', () => {
      selectedKillLimit = Number(b.dataset.val);
      document.querySelectorAll('#kill-limit-group .seg-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      updateStartMeta();
    });
  });
  document.querySelectorAll('#round-limit-group .seg-btn').forEach((b) => {
    b.addEventListener('click', () => {
      selectedRoundLimit = Number(b.dataset.val);
      document.querySelectorAll('#round-limit-group .seg-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      updateStartMeta();
    });
  });
  document.querySelectorAll('#team-size-group .seg-btn').forEach((b) => {
    b.addEventListener('click', () => {
      selectedTeamSize = Number(b.dataset.val);
      document.querySelectorAll('#team-size-group .seg-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      updateStartMeta();
    });
  });

  // Between-round Gun Shop ready button
  $('btn-buy-ready').addEventListener('click', () => engine.skipBuyPhase());

  // Main menu actions
  $('btn-instant').addEventListener('click', () => {
    $('hud-room-tag').classList.add('hidden');
    engine.startOfflineMatch({
      name: $('player-name').value.trim() || 'OPERATOR',
      operator: selectedOp,
      weapon: selectedWeapon,
      secondary: selectedSecondary,
      gameMode: selectedMode,
      roundLimit: selectedRoundLimit,
      killLimit: selectedKillLimit,
      teamSize: selectedTeamSize,
    });
  });

  $('btn-create-room').addEventListener('click', () => {
    if (!network.connected) {
      showMenuError('Multiplayer server offline. Click START for Instant Bot Match.');
      return;
    }
    network.createRoom({
      name: $('player-name').value.trim() || 'OPERATOR',
      operator: selectedOp,
      weapon: selectedWeapon,
      secondary: selectedSecondary,
      gameMode: selectedMode,
      roundLimit: selectedRoundLimit,
      killLimit: selectedKillLimit,
      fillBots: false,
    });
  });

  $('btn-join-room').addEventListener('click', () => {
    if (!network.connected) {
      showMenuError('Multiplayer server offline.');
      return;
    }
    const code = $('room-code-input').value.trim().toUpperCase();
    if (code.length < 4) {
      showMenuError('Enter a valid 6-character room code.');
      return;
    }
    network.joinRoom(code, {
      name: $('player-name').value.trim() || 'OPERATOR',
      operator: selectedOp,
      weapon: selectedWeapon,
      secondary: selectedSecondary,
    });
  });

  // Lobby actions
  $('btn-copy-code').addEventListener('click', () => {
    navigator.clipboard?.writeText($('lobby-code').textContent).catch(() => {});
    $('btn-copy-code').textContent = 'COPIED';
    setTimeout(() => ($('btn-copy-code').textContent = 'COPY'), 1200);
  });
  $('btn-switch-team').addEventListener('click', () => network.switchTeam());
  $('btn-leave-room').addEventListener('click', () => {
    network.leaveRoom();
    showScreen('menu');
  });
  $('lobby-bot-fill').addEventListener('change', (e) => {
    network.roomSettings({ fillBots: e.target.checked });
  });
  $('btn-start-match').addEventListener('click', () => network.startMatch());

  // HUD buttons
  const bindSlot = (id, slot) => {
    const el = $(id);
    const handler = (e) => {
      e.preventDefault();
      e.stopPropagation();
      engine.switchSlot(slot);
    };
    el.addEventListener('touchstart', handler, { passive: false });
    el.addEventListener('mousedown', handler);
  };
  bindSlot('slot-primary', 'primary');
  bindSlot('slot-secondary', 'secondary');
  $('btn-mute').addEventListener('click', () => {
    engine.sound.muted = !engine.sound.muted;
    $('btn-mute').innerHTML = engine.sound.muted ? ACTION_ICONS.soundOff : ACTION_ICONS.soundOn;
    $('btn-mute').title = engine.sound.muted ? 'Unmute' : 'Mute';
  });
  $('btn-score').addEventListener('click', () => {
    renderScoreTable('sb-table', engine.getScoreboard());
    $('scoreboard-modal').classList.toggle('hidden');
  });
  $('btn-close-sb').addEventListener('click', () => $('scoreboard-modal').classList.add('hidden'));
  $('btn-exit').addEventListener('click', () => {
    if (network.room) network.leaveRoom();
    engine.returnToMenu();
  });

  // End screen
  $('btn-play-again').addEventListener('click', () => {
    if (engine.online && network.room) {
      if (network.room.hostId === network.selfId) network.startMatch();
      else showScreen('lobby');
    } else {
      engine.startOfflineMatch({
        name: $('player-name').value.trim() || 'OPERATOR',
        operator: selectedOp,
        weapon: selectedWeapon,
        secondary: selectedSecondary,
        gameMode: selectedMode,
        roundLimit: selectedRoundLimit,
        killLimit: selectedKillLimit,
        teamSize: selectedTeamSize,
      });
    }
  });
  $('btn-back-menu').addEventListener('click', () => {
    if (network.room) network.leaveRoom();
    engine.returnToMenu();
  });

  // Show menu!
  $('loading-screen').classList.add('hidden');
  showScreen('menu');
}

init();
