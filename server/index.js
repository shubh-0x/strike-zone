/**
 * STRIKE ZONE — Real-Time 4v4 TDM WebSocket Multiplayer Server
 * Serves the built static game (dist/) + handles rooms, teams, loadouts,
 * authoritative health/score/kills, killfeed, pickups, and host-synced bots.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT || 3000);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

// ---------------------------------------------------------------------------
// Room & Match State
// ---------------------------------------------------------------------------

const MAX_PER_TEAM = 4;
const BOT_NAMES_BLUE = ['ALPHA-REX', 'ALPHA-HAWK', 'ALPHA-KAI', 'ALPHA-NOVA'];
const BOT_NAMES_RED = ['BRAVO-WOLF', 'BRAVO-VIPER', 'BRAVO-ZED', 'BRAVO-JAX'];
const OPERATORS = ['vanguard', 'breacher', 'phantom', 'ghost'];
const WEAPONS = ['m416', 'akm', 'mp5', 's12k', 'awm'];
const SECONDARIES = ['deagle', 'usp'];

const rooms = new Map();
let nextClientId = 1;

function makeCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return rooms.has(code) ? makeCode() : code;
}

function send(ws, msg) {
  if (ws && ws.readyState === 1) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcast(room, msg, excludeId = null) {
  const raw = JSON.stringify(msg);
  for (const p of room.players.values()) {
    if (p.id !== excludeId && p.ws && p.ws.readyState === 1) {
      p.ws.send(raw);
    }
  }
}

function getTeamCounts(room) {
  let blue = 0;
  let red = 0;
  for (const p of room.players.values()) {
    if (p.team === 'blue') blue++;
    else red++;
  }
  return { blue, red };
}

function ensureBots(room) {
  room.bots = [];
  if (!room.fillBots) return;
  const { blue, red } = getTeamCounts(room);
  const needBlue = Math.max(0, MAX_PER_TEAM - blue);
  const needRed = Math.max(0, MAX_PER_TEAM - red);
  for (let i = 0; i < needBlue; i++) {
    room.bots.push({
      id: `bot_b_${i}`,
      name: BOT_NAMES_BLUE[i],
      team: 'blue',
      isBot: true,
      operator: OPERATORS[(i) % OPERATORS.length],
      weapon: WEAPONS[(i) % WEAPONS.length],
      hp: 100,
      alive: true,
      kills: 0,
      deaths: 0,
      assists: 0,
      respawnAt: 0,
      x: -6 + i * 4,
      y: 0,
      z: 36,
      yaw: 0,
      pitch: 0,
      crouch: false,
    });
  }
  for (let i = 0; i < needRed; i++) {
    room.bots.push({
      id: `bot_r_${i}`,
      name: BOT_NAMES_RED[i],
      team: 'red',
      isBot: true,
      operator: OPERATORS[(i + 1) % OPERATORS.length],
      weapon: WEAPONS[(i + 2) % WEAPONS.length],
      hp: 100,
      alive: true,
      kills: 0,
      deaths: 0,
      assists: 0,
      respawnAt: 0,
      x: -6 + i * 4,
      y: 0,
      z: -36,
      yaw: Math.PI,
      pitch: 0,
      crouch: false,
    });
  }
}

function serializeRoom(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    phase: room.phase, // 'lobby' | 'playing' | 'ended'
    gameMode: room.gameMode || 'tdm',
    roundLimit: room.roundLimit || 3,
    round: room.round || 1,
    roundPhase: room.roundPhase || 'playing',
    buyUntil: room.buyUntil || 0,
    killLimit: room.killLimit,
    fillBots: room.fillBots,
    isPublic: room.isPublic,
    scores: room.scores,
    timeLeft: Math.max(0, Math.round((room.endTime - Date.now()) / 1000)),
    players: [...room.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      team: p.team,
      isBot: false,
      operator: p.operator,
      weapon: p.weapon,
      secondary: p.secondary,
      kills: p.kills,
      deaths: p.deaths,
      hp: p.hp,
      alive: p.alive,
      ready: p.ready,
    })),
    bots: room.bots.map((b) => ({
      id: b.id,
      name: b.name,
      team: b.team,
      isBot: true,
      operator: b.operator,
      weapon: b.weapon,
      kills: b.kills,
      deaths: b.deaths,
      hp: b.hp,
      alive: b.alive,
    })),
  };
}

function getFighter(room, id) {
  if (room.players.has(id)) return room.players.get(id);
  return room.bots.find((b) => b.id === id) || null;
}

function startMatch(room) {
  room.phase = 'playing';
  room.round = 1;
  room.roundPhase = 'playing';
  room.buyUntil = 0;
  room.scores = { blue: 0, red: 0 };
  room.endTime = Date.now() + (room.gameMode === 'cs' ? 1200 : room.timeLimit) * 1000;
  ensureBots(room);
  for (const p of room.players.values()) {
    p.hp = 100;
    p.alive = true;
    p.kills = 0;
    p.deaths = 0;
    p.respawnAt = 0;
  }
  broadcast(room, { type: 'match_start', room: serializeRoom(room) });
}

function endMatch(room, winner) {
  if (room.phase !== 'playing') return;
  room.phase = 'ended';
  broadcast(room, {
    type: 'match_end',
    winner,
    room: serializeRoom(room),
  });
}

function startNextCsRound(room) {
  if (!room || room.phase !== 'playing') return;
  room.round++;
  room.roundPhase = 'playing';
  room.buyUntil = 0;
  for (const f of [...room.players.values(), ...room.bots]) {
    f.alive = true;
    f.hp = 100;
    f.respawnAt = 0;
  }
  broadcast(room, { type: 'round_start', round: room.round, scores: { ...room.scores }, room: serializeRoom(room) });
}

function checkCsRoundEnd(room) {
  if (room.gameMode !== 'cs' || room.phase !== 'playing' || room.roundPhase !== 'playing') return;
  const all = [...room.players.values(), ...room.bots];
  const blueTotal = all.filter((f) => f.team === 'blue').length;
  const redTotal = all.filter((f) => f.team === 'red').length;
  if (blueTotal === 0 || redTotal === 0) return;
  const blueAlive = all.filter((f) => f.team === 'blue' && f.alive).length;
  const redAlive = all.filter((f) => f.team === 'red' && f.alive).length;
  let roundWinner = null;
  if (redAlive === 0) roundWinner = 'blue';
  else if (blueAlive === 0) roundWinner = 'red';
  if (!roundWinner) return;

  room.scores[roundWinner] = (room.scores[roundWinner] || 0) + 1;
  if (room.scores[roundWinner] >= room.roundLimit) {
    endMatch(room, roundWinner);
    return;
  }
  room.roundPhase = 'buy';
  room.buyUntil = Date.now() + 9000;
  broadcast(room, {
    type: 'round_end',
    winner: roundWinner,
    round: room.round,
    scores: { ...room.scores },
    buyTime: 9,
    roundLimit: room.roundLimit,
  });
}

function applyDamage(room, attackerId, targetId, dmg, hitHead, weapon) {
  if (room.phase !== 'playing' || (room.gameMode === 'cs' && room.roundPhase !== 'playing')) return;
  const target = getFighter(room, targetId);
  const attacker = getFighter(room, attackerId);
  if (!target || !target.alive) return;
  if (attacker && attacker.team === target.team) return;

  const clamped = Math.max(1, Math.min(200, Number(dmg) || 0));
  target.hp = Math.max(0, target.hp - clamped);

  if (target.isBot === false) {
    send(target.ws, {
      type: 'damaged',
      hp: target.hp,
      amount: clamped,
      fromId: attackerId,
      head: !!hitHead,
    });
  }

  if (attacker && attacker.isBot === false) {
    send(attacker.ws, {
      type: 'hit_confirm',
      targetId,
      head: !!hitHead,
      killed: target.hp <= 0,
      dmg: clamped,
    });
  }

  if (target.hp <= 0) {
    target.alive = false;
    target.deaths++;
    target.respawnAt = room.gameMode === 'cs' ? 0 : Date.now() + 3000;
    if (attacker) {
      attacker.kills++;
      if (room.gameMode !== 'cs') {
        room.scores[attacker.team] = (room.scores[attacker.team] || 0) + 1;
      }
    } else if (room.gameMode !== 'cs') {
      const opp = target.team === 'blue' ? 'red' : 'blue';
      room.scores[opp] = (room.scores[opp] || 0) + 1;
    }

    broadcast(room, {
      type: 'kill',
      killerId: attackerId,
      killerName: attacker ? attacker.name : 'SYSTEM',
      killerTeam: attacker ? attacker.team : (target.team === 'blue' ? 'red' : 'blue'),
      victimId: targetId,
      victimName: target.name,
      victimTeam: target.team,
      weapon: weapon || 'm416',
      head: !!hitHead,
      scores: room.scores,
    });

    if (room.gameMode === 'cs') {
      checkCsRoundEnd(room);
    } else if (room.scores.blue >= room.killLimit) endMatch(room, 'blue');
    else if (room.scores.red >= room.killLimit) endMatch(room, 'red');
  }
}

// Tick respawns, CS buy phase timer, and match timer every 250ms
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (room.phase !== 'playing') continue;
    if (room.gameMode === 'cs') {
      if (room.roundPhase === 'buy' && room.buyUntil && now >= room.buyUntil) {
        startNextCsRound(room);
      }
      continue;
    }
    if (now >= room.endTime) {
      const w = room.scores.blue > room.scores.red ? 'blue' : room.scores.red > room.scores.blue ? 'red' : 'draw';
      endMatch(room, w);
      continue;
    }
    for (const f of [...room.players.values(), ...room.bots]) {
      if (!f.alive && f.respawnAt && now >= f.respawnAt) {
        f.alive = true;
        f.hp = 100;
        f.respawnAt = 0;
        broadcast(room, { type: 'respawn', id: f.id, team: f.team });
      }
    }
  }
}, 250);

// ---------------------------------------------------------------------------
// HTTP Static Server + REST
// ---------------------------------------------------------------------------

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/favicon.ico') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (urlPath === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size }));
    return;
  }

  if (urlPath === '/api/rooms') {
    const list = [...rooms.values()]
      .filter((r) => r.isPublic && r.phase !== 'ended')
      .map((r) => {
        const c = getTeamCounts(r);
        return {
          code: r.code,
          phase: r.phase,
          humans: c.blue + c.red,
          maxHumans: MAX_PER_TEAM * 2,
          killLimit: r.killLimit,
          scores: r.scores,
        };
      });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ rooms: list }));
    return;
  }

  // Static files from dist/
  let filePath = path.join(DIST_DIR, urlPath === '/' ? 'index.html' : urlPath);
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found. Run npm run build first.');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  });
});

// ---------------------------------------------------------------------------
// WebSocket Server
// ---------------------------------------------------------------------------

const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  const clientId = `p_${nextClientId++}`;
  let currentRoom = null;

  send(ws, { type: 'welcome', id: clientId });

  function leaveRoom() {
    if (!currentRoom) return;
    const room = currentRoom;
    room.players.delete(clientId);
    currentRoom = null;
    if (room.players.size === 0) {
      rooms.delete(room.code);
      return;
    }
    if (room.hostId === clientId) {
      room.hostId = room.players.keys().next().value;
    }
    ensureBots(room);
    broadcast(room, { type: 'room_update', room: serializeRoom(room) });
  }

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    switch (msg.type) {
      case 'create_room': {
        leaveRoom();
        const code = makeCode();
        const room = {
          code,
          hostId: clientId,
          phase: 'lobby',
          gameMode: msg.gameMode === 'cs' ? 'cs' : 'tdm',
          roundLimit: [3, 5, 7].includes(msg.roundLimit) ? msg.roundLimit : 3,
          round: 1,
          roundPhase: 'playing',
          buyUntil: 0,
          killLimit: [20, 40, 60].includes(msg.killLimit) ? msg.killLimit : 40,
          timeLimit: 300,
          fillBots: Boolean(msg.fillBots),
          isPublic: msg.isPublic !== false,
          scores: { blue: 0, red: 0 },
          endTime: 0,
          players: new Map(),
          bots: [],
        };
        const player = {
          id: clientId,
          ws,
          name: String(msg.name || 'OPERATOR').slice(0, 14).toUpperCase(),
          team: 'blue',
          operator: OPERATORS.includes(msg.operator) ? msg.operator : 'vanguard',
          weapon: WEAPONS.includes(msg.weapon) ? msg.weapon : 'm416',
          secondary: SECONDARIES.includes(msg.secondary) ? msg.secondary : 'deagle',
          hp: 100,
          alive: true,
          kills: 0,
          deaths: 0,
          ready: true,
          respawnAt: 0,
          x: 0, y: 0, z: 36, yaw: 0, pitch: 0, crouch: false,
        };
        room.players.set(clientId, player);
        ensureBots(room);
        rooms.set(code, room);
        currentRoom = room;
        send(ws, { type: 'joined', room: serializeRoom(room), selfId: clientId });
        break;
      }

      case 'join_room': {
        const code = String(msg.code || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          send(ws, { type: 'error', message: `Room ${code} not found.` });
          return;
        }
        const counts = getTeamCounts(room);
        if (counts.blue + counts.red >= MAX_PER_TEAM * 2) {
          send(ws, { type: 'error', message: 'Room is full (4v4 max).' });
          return;
        }
        leaveRoom();
        const team = counts.blue <= counts.red ? 'blue' : 'red';
        const player = {
          id: clientId,
          ws,
          name: String(msg.name || 'OPERATOR').slice(0, 14).toUpperCase(),
          team,
          operator: OPERATORS.includes(msg.operator) ? msg.operator : 'vanguard',
          weapon: WEAPONS.includes(msg.weapon) ? msg.weapon : 'm416',
          secondary: SECONDARIES.includes(msg.secondary) ? msg.secondary : 'deagle',
          hp: 100,
          alive: true,
          kills: 0,
          deaths: 0,
          ready: true,
          respawnAt: 0,
          x: 0, y: 0, z: team === 'blue' ? 36 : -36, yaw: team === 'blue' ? 0 : Math.PI, pitch: 0, crouch: false,
        };
        room.players.set(clientId, player);
        ensureBots(room);
        currentRoom = room;
        send(ws, { type: 'joined', room: serializeRoom(room), selfId: clientId });
        broadcast(room, { type: 'room_update', room: serializeRoom(room) }, clientId);
        break;
      }

      case 'leave_room':
        leaveRoom();
        break;

      case 'switch_team': {
        if (!currentRoom || currentRoom.phase !== 'lobby') return;
        const p = currentRoom.players.get(clientId);
        if (!p) return;
        const target = p.team === 'blue' ? 'red' : 'blue';
        const counts = getTeamCounts(currentRoom);
        if (counts[target] >= MAX_PER_TEAM) return;
        p.team = target;
        ensureBots(currentRoom);
        broadcast(currentRoom, { type: 'room_update', room: serializeRoom(currentRoom) });
        break;
      }

      case 'select_loadout': {
        if (!currentRoom) return;
        const p = currentRoom.players.get(clientId);
        if (!p) return;
        if (OPERATORS.includes(msg.operator)) p.operator = msg.operator;
        if (WEAPONS.includes(msg.weapon)) p.weapon = msg.weapon;
        if (SECONDARIES.includes(msg.secondary)) p.secondary = msg.secondary;
        if (msg.name) p.name = String(msg.name).slice(0, 14).toUpperCase();
        broadcast(currentRoom, { type: 'room_update', room: serializeRoom(currentRoom) });
        break;
      }

      case 'room_settings': {
        if (!currentRoom || currentRoom.hostId !== clientId) return;
        if (typeof msg.fillBots === 'boolean') currentRoom.fillBots = msg.fillBots;
        if ([20, 40, 60].includes(msg.killLimit)) currentRoom.killLimit = msg.killLimit;
        if (msg.gameMode === 'cs' || msg.gameMode === 'tdm') currentRoom.gameMode = msg.gameMode;
        if ([3, 5, 7].includes(msg.roundLimit)) currentRoom.roundLimit = msg.roundLimit;
        ensureBots(currentRoom);
        broadcast(currentRoom, { type: 'room_update', room: serializeRoom(currentRoom) });
        break;
      }

      case 'skip_buy': {
        if (currentRoom && currentRoom.hostId === clientId && currentRoom.gameMode === 'cs' && currentRoom.roundPhase === 'buy') {
          startNextCsRound(currentRoom);
        }
        break;
      }

      case 'start_match': {
        if (!currentRoom || currentRoom.hostId !== clientId) return;
        startMatch(currentRoom);
        break;
      }

      case 'state': {
        if (!currentRoom || currentRoom.phase !== 'playing') return;
        const p = currentRoom.players.get(clientId);
        if (!p) return;
        p.x = Number(msg.x) || 0;
        p.y = Number(msg.y) || 0;
        p.z = Number(msg.z) || 0;
        p.yaw = Number(msg.yaw) || 0;
        p.pitch = Number(msg.pitch) || 0;
        p.crouch = !!msg.crouch;
        p.activeWeapon = msg.w || p.weapon;
        if (typeof msg.hp === 'number') p.hp = Math.max(0, Math.min(100, Math.ceil(msg.hp)));
        broadcast(currentRoom, {
          type: 'p_state',
          id: clientId,
          x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch,
          crouch: p.crouch, w: p.activeWeapon, moving: !!msg.m, alive: p.alive,
          hp: Math.ceil(p.hp),
        }, clientId);
        break;
      }

      case 'bot_states': {
        if (!currentRoom || currentRoom.hostId !== clientId || currentRoom.phase !== 'playing') return;
        if (!Array.isArray(msg.bots)) return;
        for (const bs of msg.bots) {
          const b = currentRoom.bots.find((x) => x.id === bs.id);
          if (b) {
            b.x = bs.x; b.y = bs.y; b.z = bs.z;
            b.yaw = bs.yaw; b.pitch = bs.pitch;
            b.crouch = !!bs.crouch;
          }
        }
        broadcast(currentRoom, { type: 'bot_states', bots: msg.bots }, clientId);
        break;
      }

      case 'shoot': {
        if (!currentRoom || currentRoom.phase !== 'playing') return;
        const shooterId = (msg.asBot && currentRoom.hostId === clientId) ? msg.asBot : clientId;
        broadcast(currentRoom, {
          type: 'tracer',
          fromId: shooterId,
          sx: msg.sx, sy: msg.sy, sz: msg.sz,
          ex: msg.ex, ey: msg.ey, ez: msg.ez,
          weapon: msg.weapon,
        }, clientId);
        if (msg.hitId && msg.dmg) {
          applyDamage(currentRoom, shooterId, msg.hitId, msg.dmg, msg.head, msg.weapon);
        }
        break;
      }

      case 'heal': {
        if (!currentRoom || currentRoom.phase !== 'playing') return;
        const p = currentRoom.players.get(clientId);
        if (p && p.alive) {
          p.hp = Math.min(100, p.hp + 50);
          send(ws, { type: 'damaged', hp: p.hp, amount: 0, heal: true });
        }
        break;
      }
    }
  });

  ws.on('close', leaveRoom);
  ws.on('error', leaveRoom);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`STRIKE ZONE server running on http://0.0.0.0:${PORT}`);
});
