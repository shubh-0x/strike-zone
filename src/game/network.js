/**
 * STRIKE ZONE — Dual-Mode Multiplayer Client
 *
 * 1. Dedicated WebSocket Server mode (`ws://.../ws` or `?server=wss://...`)
 *    Used automatically when served by `node server/index.js` or Vite proxy.
 * 2. PeerJS WebRTC P2P mode (zero backend required!)
 *    Used automatically on GitHub Pages / static hosting so friends on phones
 *    can create & join 6-char room codes directly over WebRTC DataChannels,
 *    with host-authoritative teams, bot backfill (4v4), kills, respawns & scores.
 */

import { Peer } from 'peerjs';

const MAX_PER_TEAM = 4;
const BOT_NAMES_BLUE = ['ALPHA-REX', 'ALPHA-HAWK', 'ALPHA-KAI', 'ALPHA-NOVA'];
const BOT_NAMES_RED = ['BRAVO-WOLF', 'BRAVO-VIPER', 'BRAVO-ZED', 'BRAVO-JAX'];
const OPERATORS = ['vanguard', 'breacher', 'phantom', 'ghost'];
const WEAPONS = ['m416', 'akm', 'mp5', 's12k', 'awm'];
const SECONDARIES = ['deagle', 'usp'];
const PEER_PREFIX = 'strikezone-tdm-v1-';
const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

function makeCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

export class NetworkClient {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.mode = 'none'; // 'ws' | 'p2p' | 'none'
    this.ws = null;
    this.peer = null;
    this.isHost = false;
    this.hostConn = null;
    this.guestConns = new Map(); // clientId -> DataConnection
    this.p2pRoom = null;
    this.p2pTick = null;
    this.selfId = null;
    this.connected = false;
    this.room = null;
    this.connectTimer = null;
    this.retryTimer = null;
    this.statusReason = 'checking';
  }

  connect() {
    clearTimeout(this.connectTimer);
    clearTimeout(this.retryTimer);

    const params = new URLSearchParams(location.search);
    const customServer = params.get('server');
    const isStaticHost = location.hostname.endsWith('github.io') || location.protocol === 'file:';

    if (isStaticHost && !customServer) {
      this.enableP2P();
      return;
    }

    if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return;

    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = customServer || `${proto}//${location.host}/ws`;
    let settled = false;

    const fallbackToP2P = () => {
      if (settled) return;
      settled = true;
      clearTimeout(this.connectTimer);
      this.enableP2P();
    };

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      this.connectTimer = setTimeout(() => {
        if (ws.readyState !== 1) {
          try { ws.close(); } catch {}
          fallbackToP2P();
        }
      }, 2200);

      ws.addEventListener('open', () => {
        settled = true;
        clearTimeout(this.connectTimer);
        this.mode = 'ws';
        this.connected = true;
        this.statusReason = 'online';
        this.handlers.onConnection?.(true, 'online');
      });

      ws.addEventListener('close', () => {
        if (this.mode === 'ws' && this.connected) {
          this.connected = false;
          this.enableP2P();
        } else {
          fallbackToP2P();
        }
      });

      ws.addEventListener('error', () => {
        fallbackToP2P();
      });

      ws.addEventListener('message', (ev) => {
        let msg;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        if (msg.type === 'welcome') this.selfId = msg.id;
        if (msg.room) this.room = msg.room;
        this.handlers.onMessage?.(msg);
      });
    } catch {
      fallbackToP2P();
    }
  }

  enableP2P() {
    this.mode = 'p2p';
    this.connected = true;
    this.statusReason = 'p2p';
    this.handlers.onConnection?.(true, 'p2p');
  }

  // -------------------------------------------------------------------------
  // Unified Room Actions
  // -------------------------------------------------------------------------

  send(msg) {
    if (this.mode === 'ws') {
      if (this.ws && this.ws.readyState === 1) {
        this.ws.send(JSON.stringify(msg));
        return true;
      }
      return false;
    }
    if (this.mode === 'p2p') {
      if (this.isHost) {
        this.hostHandle(this.selfId, msg);
        return true;
      }
      if (this.hostConn && this.hostConn.open) {
        this.hostConn.send(msg);
        return true;
      }
      return false;
    }
    return false;
  }

  createRoom(opts) {
    if (this.mode === 'ws') return this.send({ type: 'create_room', ...opts });
    this.startP2PHost(opts);
    return true;
  }

  joinRoom(code, opts) {
    if (this.mode === 'ws') return this.send({ type: 'join_room', code, ...opts });
    this.startP2PGuest(code, opts);
    return true;
  }

  leaveRoom() {
    if (this.mode === 'ws') {
      this.room = null;
      return this.send({ type: 'leave_room' });
    }
    if (this.mode === 'p2p') {
      this.cleanupP2P();
      return true;
    }
    return false;
  }

  switchTeam() { return this.send({ type: 'switch_team' }); }
  selectLoadout(data) { return this.send({ type: 'select_loadout', ...data }); }
  roomSettings(data) { return this.send({ type: 'room_settings', ...data }); }
  startMatch() { return this.send({ type: 'start_match' }); }
  skipBuy() { return this.send({ type: 'skip_buy' }); }
  sendState(s) { return this.send({ type: 'state', ...s }); }
  sendBotStates(bots) { return this.send({ type: 'bot_states', bots }); }
  sendShoot(data) { return this.send({ type: 'shoot', ...data }); }
  sendHeal() { return this.send({ type: 'heal' }); }

  // -------------------------------------------------------------------------
  // PeerJS P2P Host & Guest Implementation
  // -------------------------------------------------------------------------

  cleanupP2P() {
    clearInterval(this.p2pTick);
    this.p2pTick = null;
    for (const conn of this.guestConns.values()) {
      try { conn.close(); } catch {}
    }
    this.guestConns.clear();
    if (this.hostConn) {
      try { this.hostConn.close(); } catch {}
      this.hostConn = null;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch {}
      this.peer = null;
    }
    this.p2pRoom = null;
    this.room = null;
    this.isHost = false;
  }

  startP2PHost(opts) {
    this.cleanupP2P();
    this.isHost = true;
    const code = makeCode();
    const peerId = `${PEER_PREFIX}${code}`;

    this.emitLocal({ type: 'status', message: 'Creating room...' });

    let peer;
    try {
      peer = new Peer(peerId, { config: ICE_CONFIG });
    } catch {
      this.emitLocal({ type: 'error', message: 'WebRTC unavailable in this browser.' });
      return;
    }
    this.peer = peer;

    peer.on('open', (id) => {
      this.selfId = id;
      const room = {
        code,
        hostId: id,
        phase: 'lobby',
        gameMode: opts.gameMode === 'cs' ? 'cs' : 'tdm',
        roundLimit: [3, 5, 7].includes(opts.roundLimit) ? opts.roundLimit : 3,
        round: 1,
        roundPhase: 'playing', // 'playing' | 'buy'
        buyUntil: 0,
        killLimit: [20, 40, 60].includes(opts.killLimit) ? opts.killLimit : 40,
        timeLimit: 300,
        fillBots: Boolean(opts.fillBots),
        scores: { blue: 0, red: 0 },
        endTime: 0,
        players: new Map(),
        bots: [],
      };
      room.players.set(id, {
        id,
        name: String(opts.name || 'OPERATOR').slice(0, 14).toUpperCase(),
        team: 'blue',
        isBot: false,
        operator: OPERATORS.includes(opts.operator) ? opts.operator : 'vanguard',
        weapon: WEAPONS.includes(opts.weapon) ? opts.weapon : 'm416',
        secondary: SECONDARIES.includes(opts.secondary) ? opts.secondary : 'deagle',
        hp: 100,
        alive: true,
        kills: 0,
        deaths: 0,
        ready: true,
        respawnAt: 0,
      });
      this.p2pRoom = room;
      this.ensureP2PBots(room);
      this.room = this.serializeP2PRoom(room);
      this.emitLocal({ type: 'joined', room: this.room, selfId: id });
      this.startP2PTick();
    });

    peer.on('connection', (conn) => {
      conn.on('open', () => {
        this.guestConns.set(conn.peer, conn);
      });
      conn.on('data', (data) => {
        if (data && typeof data === 'object') {
          this.hostHandle(conn.peer, data, conn);
        }
      });
      conn.on('close', () => {
        this.guestConns.delete(conn.peer);
        this.hostRemovePlayer(conn.peer);
      });
      conn.on('error', () => {
        this.guestConns.delete(conn.peer);
        this.hostRemovePlayer(conn.peer);
      });
    });

    peer.on('error', (err) => {
      console.warn('PeerJS host error:', err);
      if (err.type === 'unavailable-id') {
        this.startP2PHost(opts);
        return;
      }
      this.emitLocal({ type: 'error', message: `Room error: ${err.type || 'connection failed'}.` });
    });
  }

  startP2PGuest(rawCode, opts) {
    this.cleanupP2P();
    this.isHost = false;
    const code = String(rawCode || '').trim().toUpperCase();
    const targetPeerId = `${PEER_PREFIX}${code}`;

    let peer;
    try {
      peer = new Peer(undefined, { config: ICE_CONFIG });
    } catch {
      this.emitLocal({ type: 'error', message: 'WebRTC unavailable in this browser.' });
      return;
    }
    this.peer = peer;

    const failTimer = setTimeout(() => {
      if (!this.hostConn || !this.hostConn.open) {
        this.emitLocal({ type: 'error', message: `Could not reach room ${code}. Check code & try again.` });
        this.cleanupP2P();
      }
    }, 9000);

    peer.on('open', (id) => {
      this.selfId = id;
      const conn = peer.connect(targetPeerId, { reliable: true });
      this.hostConn = conn;
      conn.on('open', () => {
        clearTimeout(failTimer);
        conn.send({
          type: 'join_hello',
          name: String(opts.name || 'OPERATOR').slice(0, 14).toUpperCase(),
          operator: OPERATORS.includes(opts.operator) ? opts.operator : 'vanguard',
          weapon: WEAPONS.includes(opts.weapon) ? opts.weapon : 'm416',
        });
      });
      conn.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.room) this.room = msg.room;
        this.handlers.onMessage?.(msg);
      });
      conn.on('close', () => {
        clearTimeout(failTimer);
        this.emitLocal({ type: 'error', message: 'Disconnected from room host.' });
      });
      conn.on('error', () => {
        clearTimeout(failTimer);
        this.emitLocal({ type: 'error', message: `Room ${code} connection failed.` });
      });
    });

    peer.on('error', (err) => {
      clearTimeout(failTimer);
      if (err.type === 'peer-unavailable') {
        this.emitLocal({ type: 'error', message: `Room ${code} not found.` });
      } else {
        this.emitLocal({ type: 'error', message: `Connection error: ${err.type || 'failed'}.` });
      }
      this.cleanupP2P();
    });
  }

  emitLocal(msg) {
    if (msg.room) this.room = msg.room;
    this.handlers.onMessage?.(msg);
  }

  hostBroadcast(msg, excludeId = null) {
    if (excludeId !== this.selfId) {
      this.emitLocal(msg);
    }
    for (const [id, conn] of this.guestConns.entries()) {
      if (id !== excludeId && conn.open) {
        try { conn.send(msg); } catch {}
      }
    }
  }

  hostSend(id, msg) {
    if (id === this.selfId) {
      this.emitLocal(msg);
      return;
    }
    const conn = this.guestConns.get(id);
    if (conn && conn.open) {
      try { conn.send(msg); } catch {}
    }
  }

  hostGetTeamCounts(room) {
    let blue = 0;
    let red = 0;
    for (const p of room.players.values()) {
      if (p.team === 'blue') blue++;
      else red++;
    }
    return { blue, red };
  }

  ensureP2PBots(room) {
    room.bots = [];
    if (!room.fillBots) return;
    const { blue, red } = this.hostGetTeamCounts(room);
    for (let i = 0; i < Math.max(0, MAX_PER_TEAM - blue); i++) {
      room.bots.push({
        id: `bot_b_${i}`,
        name: BOT_NAMES_BLUE[i],
        team: 'blue',
        isBot: true,
        operator: OPERATORS[i % OPERATORS.length],
        weapon: WEAPONS[i % WEAPONS.length],
        hp: 100, alive: true, kills: 0, deaths: 0, respawnAt: 0,
      });
    }
    for (let i = 0; i < Math.max(0, MAX_PER_TEAM - red); i++) {
      room.bots.push({
        id: `bot_r_${i}`,
        name: BOT_NAMES_RED[i],
        team: 'red',
        isBot: true,
        operator: OPERATORS[(i + 1) % OPERATORS.length],
        weapon: WEAPONS[(i + 2) % WEAPONS.length],
        hp: 100, alive: true, kills: 0, deaths: 0, respawnAt: 0,
      });
    }
  }

  serializeP2PRoom(room) {
    return {
      code: room.code,
      hostId: room.hostId,
      phase: room.phase,
      gameMode: room.gameMode || 'tdm',
      roundLimit: room.roundLimit || 3,
      round: room.round || 1,
      roundPhase: room.roundPhase || 'playing',
      buyUntil: room.buyUntil || 0,
      killLimit: room.killLimit,
      fillBots: room.fillBots,
      scores: { ...room.scores },
      timeLeft: room.endTime ? Math.max(0, Math.round((room.endTime - Date.now()) / 1000)) : room.timeLimit,
      players: [...room.players.values()].map((p) => ({ ...p })),
      bots: room.bots.map((b) => ({ ...b })),
    };
  }

  hostRemovePlayer(id) {
    const room = this.p2pRoom;
    if (!room || !room.players.has(id)) return;
    room.players.delete(id);
    this.ensureP2PBots(room);
    this.hostBroadcast({ type: 'room_update', room: this.serializeP2PRoom(room) });
  }

  hostGetFighter(room, id) {
    if (room.players.has(id)) return room.players.get(id);
    return room.bots.find((b) => b.id === id) || null;
  }

  hostCheckCsRoundEnd(room) {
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
      room.phase = 'ended';
      this.hostBroadcast({ type: 'match_end', winner: roundWinner, room: this.serializeP2PRoom(room) });
      return;
    }
    room.roundPhase = 'buy';
    room.buyUntil = Date.now() + 9000;
    this.hostBroadcast({
      type: 'round_end',
      winner: roundWinner,
      round: room.round,
      scores: { ...room.scores },
      buyTime: 9,
      roundLimit: room.roundLimit,
    });
  }

  hostStartNextCsRound(room) {
    if (!room || room.phase !== 'playing') return;
    room.round++;
    room.roundPhase = 'playing';
    room.buyUntil = 0;
    for (const f of [...room.players.values(), ...room.bots]) {
      f.alive = true;
      f.hp = 100;
      f.respawnAt = 0;
    }
    this.hostBroadcast({
      type: 'round_start',
      round: room.round,
      scores: { ...room.scores },
      room: this.serializeP2PRoom(room),
    });
  }

  hostApplyDamage(room, attackerId, targetId, dmg, head, weapon) {
    if (room.phase !== 'playing' || (room.gameMode === 'cs' && room.roundPhase !== 'playing')) return;
    const target = this.hostGetFighter(room, targetId);
    const attacker = this.hostGetFighter(room, attackerId);
    if (!target || !target.alive) return;
    if (attacker && attacker.team === target.team) return;

    const clamped = Math.max(1, Math.min(200, Number(dmg) || 0));
    target.hp = Math.max(0, target.hp - clamped);

    if (!target.isBot) {
      this.hostSend(targetId, { type: 'damaged', hp: target.hp, amount: clamped, fromId: attackerId, head: !!head });
    }
    if (attacker && !attacker.isBot) {
      this.hostSend(attackerId, { type: 'hit_confirm', targetId, head: !!head, killed: target.hp <= 0, dmg: clamped });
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
      this.hostBroadcast({
        type: 'kill',
        killerId: attackerId,
        killerName: attacker ? attacker.name : 'SYSTEM',
        killerTeam: attacker ? attacker.team : (target.team === 'blue' ? 'red' : 'blue'),
        victimId: targetId,
        victimName: target.name,
        victimTeam: target.team,
        weapon: weapon || 'm416',
        head: !!head,
        scores: { ...room.scores },
      });

      if (room.gameMode === 'cs') {
        this.hostCheckCsRoundEnd(room);
      } else if (room.scores.blue >= room.killLimit) {
        room.phase = 'ended';
        this.hostBroadcast({ type: 'match_end', winner: 'blue', room: this.serializeP2PRoom(room) });
      } else if (room.scores.red >= room.killLimit) {
        room.phase = 'ended';
        this.hostBroadcast({ type: 'match_end', winner: 'red', room: this.serializeP2PRoom(room) });
      }
    }
  }

  hostHandle(senderId, msg, conn = null) {
    const room = this.p2pRoom;
    if (!room) return;

    switch (msg.type) {
      case 'join_hello': {
        const counts = this.hostGetTeamCounts(room);
        if (counts.blue + counts.red >= MAX_PER_TEAM * 2) {
          conn?.send({ type: 'error', message: 'Room is full (4v4 max).' });
          return;
        }
        const team = counts.blue <= counts.red ? 'blue' : 'red';
        room.players.set(senderId, {
          id: senderId,
          name: String(msg.name || 'OPERATOR').slice(0, 14).toUpperCase(),
          team,
          isBot: false,
          operator: OPERATORS.includes(msg.operator) ? msg.operator : 'vanguard',
          weapon: WEAPONS.includes(msg.weapon) ? msg.weapon : 'm416',
          secondary: SECONDARIES.includes(msg.secondary) ? msg.secondary : 'deagle',
          hp: 100, alive: true, kills: 0, deaths: 0, ready: true, respawnAt: 0,
        });
        this.ensureP2PBots(room);
        const snap = this.serializeP2PRoom(room);
        this.hostSend(senderId, { type: 'joined', room: snap, selfId: senderId });
        this.hostBroadcast({ type: 'room_update', room: snap }, senderId);
        break;
      }
      case 'switch_team': {
        if (room.phase !== 'lobby') return;
        const p = room.players.get(senderId);
        if (!p) return;
        const target = p.team === 'blue' ? 'red' : 'blue';
        if (this.hostGetTeamCounts(room)[target] >= MAX_PER_TEAM) return;
        p.team = target;
        this.ensureP2PBots(room);
        this.hostBroadcast({ type: 'room_update', room: this.serializeP2PRoom(room) });
        break;
      }
      case 'select_loadout': {
        const p = room.players.get(senderId);
        if (!p) return;
        if (OPERATORS.includes(msg.operator)) p.operator = msg.operator;
        if (WEAPONS.includes(msg.weapon)) p.weapon = msg.weapon;
        if (SECONDARIES.includes(msg.secondary)) p.secondary = msg.secondary;
        this.hostBroadcast({ type: 'room_update', room: this.serializeP2PRoom(room) });
        break;
      }
      case 'room_settings': {
        if (senderId !== room.hostId) return;
        if (typeof msg.fillBots === 'boolean') room.fillBots = msg.fillBots;
        if ([20, 40, 60].includes(msg.killLimit)) room.killLimit = msg.killLimit;
        if (msg.gameMode === 'cs' || msg.gameMode === 'tdm') room.gameMode = msg.gameMode;
        if ([3, 5, 7].includes(msg.roundLimit)) room.roundLimit = msg.roundLimit;
        this.ensureP2PBots(room);
        this.hostBroadcast({ type: 'room_update', room: this.serializeP2PRoom(room) });
        break;
      }
      case 'start_match': {
        if (senderId !== room.hostId) return;
        room.phase = 'playing';
        room.round = 1;
        room.roundPhase = 'playing';
        room.buyUntil = 0;
        room.scores = { blue: 0, red: 0 };
        room.endTime = Date.now() + (room.gameMode === 'cs' ? 1200 : room.timeLimit) * 1000;
        this.ensureP2PBots(room);
        for (const p of room.players.values()) {
          p.hp = 100; p.alive = true; p.kills = 0; p.deaths = 0; p.respawnAt = 0;
        }
        this.hostBroadcast({ type: 'match_start', room: this.serializeP2PRoom(room) });
        break;
      }
      case 'skip_buy': {
        if (senderId === room.hostId && room.gameMode === 'cs' && room.roundPhase === 'buy') {
          this.hostStartNextCsRound(room);
        }
        break;
      }
      case 'state': {
        if (room.phase !== 'playing') return;
        const p = room.players.get(senderId);
        if (!p) return;
        if (typeof msg.hp === 'number') p.hp = Math.max(0, Math.min(100, Math.ceil(msg.hp)));
        this.hostBroadcast({
          type: 'p_state',
          id: senderId,
          x: msg.x, y: msg.y, z: msg.z, yaw: msg.yaw, pitch: msg.pitch,
          crouch: !!msg.crouch, w: msg.w, moving: !!msg.m, alive: p.alive,
          hp: Math.ceil(p.hp),
        }, senderId);
        break;
      }
      case 'bot_states': {
        if (senderId !== room.hostId || room.phase !== 'playing') return;
        this.hostBroadcast({ type: 'bot_states', bots: msg.bots }, senderId);
        break;
      }
      case 'shoot': {
        if (room.phase !== 'playing') return;
        const shooterId = (msg.asBot && senderId === room.hostId) ? msg.asBot : senderId;
        this.hostBroadcast({
          type: 'tracer',
          fromId: shooterId,
          sx: msg.sx, sy: msg.sy, sz: msg.sz,
          ex: msg.ex, ey: msg.ey, ez: msg.ez,
          weapon: msg.weapon,
        }, senderId);
        if (msg.hitId && msg.dmg) {
          this.hostApplyDamage(room, shooterId, msg.hitId, msg.dmg, msg.head, msg.weapon);
        }
        break;
      }
      case 'heal': {
        const p = room.players.get(senderId);
        if (p && p.alive) {
          p.hp = Math.min(100, p.hp + 50);
          this.hostSend(senderId, { type: 'damaged', hp: p.hp, amount: 0, heal: true });
        }
        break;
      }
    }
  }

  startP2PTick() {
    clearInterval(this.p2pTick);
    this.p2pTick = setInterval(() => {
      const room = this.p2pRoom;
      if (!room || room.phase !== 'playing') return;
      const now = Date.now();
      if (room.gameMode === 'cs') {
        if (room.roundPhase === 'buy' && room.buyUntil && now >= room.buyUntil) {
          this.hostStartNextCsRound(room);
        }
        return;
      }
      if (now >= room.endTime) {
        const w = room.scores.blue > room.scores.red ? 'blue' : room.scores.red > room.scores.blue ? 'red' : 'draw';
        room.phase = 'ended';
        this.hostBroadcast({ type: 'match_end', winner: w, room: this.serializeP2PRoom(room) });
        return;
      }
      for (const f of [...room.players.values(), ...room.bots]) {
        if (!f.alive && f.respawnAt && now >= f.respawnAt) {
          f.alive = true; f.hp = 100; f.respawnAt = 0;
          this.hostBroadcast({ type: 'respawn', id: f.id, team: f.team });
        }
      }
    }, 250);
  }
}
