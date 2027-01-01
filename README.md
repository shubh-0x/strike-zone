# STRIKE ZONE

A fast-paced, mobile-first **3D 4v4 multiplayer shooter** playable directly in the browser on phones and desktops. Features custom 3D models built with Blender, live 3D lobby preview, room-code multiplayer, and instant bot matches.

**Play Live:** https://shubh-0x.github.io/strike-zone/

---

## Features

- **Two Game Modes**
  - **TDM (Team Deathmatch):** Fast respawns with `1v1`, `2v2`, or `4v4` teams and `20`, `40`, or `60` kill targets.
  - **Round Mode:** Two-team elimination rounds — first team to win `3`, `5`, or `7` rounds wins the match, with a between-round weapon shop to pick your primary and sidearm.
- **Multiplayer & Bots**
  - Create or join private rooms with a **6-character room code**.
  - Runs automatically over **PeerJS WebRTC P2P** on static hosting, with a **Node.js WebSocket server** included for self-hosting.
  - Rooms are **players-only by default**, with an optional toggle for the host to fill empty slots with AI bots.
- **31 Custom Blender 3D Models (`.glb`)**
  - Enterable center warehouse, 2-story compound houses with exterior stairs, single-story villas, watchtower, shipping containers, crates, sandbags, oil drums, vehicles, perimeter walls, trees, rocks, and tactical pickups.
- **4 Playable Operators**
  - `VANGUARD` (Assault), `BREACHER` (Heavy), `PHANTOM` (Recon), `GHOST` (Spec-Ops) — previewed on a rotatable full-body 3D lobby stage.
- **7 Weapons**
  - **Primary:** `M416` (AR), `AKM` (Heavy Rifle), `UMP-45` (SMG), `S12K` (Shotgun), `AWM` (Sniper with circular scope overlay)
  - **Sidearms:** `D-EAGLE` (Pistol), `USP-S` (Silenced Pistol)
- **Mobile-First Controls & HUD**
  - Landscape orientation lock and one-tap fullscreen toggle.
  - Virtual movement joystick, right-side drag-to-aim zone, and a **drag-to-aim fire button** with a sliding inner joystick knob.
  - Optional in-match **`AUTO FIRE`** toggle that automatically fires on target lock across all weapons, including sniper and pistols.
  - Icon-based HUD action buttons and weapon silhouettes, plus live minimap and killfeed.
  - Automatic callsign and preference saving via `localStorage`.

---

## Controls

| Action | Mobile (Touch) | Desktop |
| --- | --- | --- |
| Move | Left virtual joystick | `W` `A` `S` `D` |
| Aim / Look | Drag right side or fire button | Mouse |
| Fire | Fire button (drag knob while firing) | Left Click |
| ADS / Scope | Scope icon button | Right Click |
| Reload | Reload icon button | `R` |
| Jump | Jump icon button | `Space` |
| Crouch | Crouch icon button | `C` / `Ctrl` |
| Switch Weapon | Inventory slot icons (`1` / `2`) | `1` / `2` |
| Scoreboard | Scoreboard icon button | Top-right button |

---

## Tech Stack

- **3D Rendering:** Three.js
- **3D Assets:** Blender (Python script exporting glTF `.glb` models)
- **Frontend & Bundler:** Vanilla JavaScript, CSS, Vite
- **Networking:** PeerJS (WebRTC P2P) + `ws` (Node.js WebSocket server)

---

## Local Development

```bash
npm install
npm run dev      # Start Vite development server
npm run build    # Build production bundle to dist/
npm run server   # Start optional WebSocket multiplayer server
npm run assets   # Regenerate all 3D .glb models with Blender
```

---

## Project Structure

```text
├── blender/generate_assets.py   # Procedural Blender 3D asset generator
├── public/models/               # Exported .glb models (operators, weapons, map)
├── server/index.js              # Optional Node.js WebSocket room server
├── src/
│   ├── main.js                  # UI, lobby, minimap, touch controls, persistence
│   ├── style.css                # Responsive HUD, lobby, and mobile styling
│   └── game/
│       ├── assets.js            # glTF model loader & cloning
│       ├── constants.js         # Operators, weapons, movement & team settings
│       ├── engine.js            # Three.js scene, physics, combat, AI, rounds
│       ├── icons.js             # Inline SVG action & weapon silhouettes
│       ├── mapData.js           # Arena layout, spawns, colliders, pickups
│       ├── network.js           # Dual-mode WebRTC P2P / WebSocket client
│       ├── sound.js             # Procedural Web Audio weapon & hit effects
│       └── textures.js          # Procedural ground/arena textures
├── index.html
└── vite.config.js
```
