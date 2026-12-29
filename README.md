# STRIKE ZONE — 4v4 3D TDM

A mobile-first 3D **4v4 Team Deathmatch** shooter inspired by BGMI TDM, built with **Three.js** and **29 custom Blender 4.0 `.glb` 3D models**.

**Created by ❤️ SHUBHANSHU**

## Features
- **4 Distinct Blender Operator Models**: Vanguard (Assault), Breacher (Heavy), Phantom (Recon), Ghost (Spec-Ops) with articulated limbs & Blue/Red team accents.
- **5 Blender Weapon Models**: M416 (AR), AKM (Heavy MG), UMP-45 (SMG), S12K (Shotgun), and Desert Eagle (Pistol) with ADS zoom, recoil, reload, muzzle flashes, tracers, and procedural Web Audio SFX.
- **Enterable 3D Compound Map**: Open-bay center Warehouse, 2-story Compound Houses with exterior stairs to rooftop cover, 1-story Villas, Watchtowers, Shipping Containers, Armored Jeeps, Sandbag Walls, Concrete Barriers, Crates, Oil Drums, Palm/Cypress Trees, Medkits & Ammo pickups.
- **Multiplayer + Smart Bot Backfill**:
  - Works **directly on GitHub Pages** via **PeerJS WebRTC P2P rooms** (6-character room codes, 1–4 players per team, automatic AI bot fill up to 4v4).
  - Also includes an optional dedicated Node.js WebSocket server (`npm run start`) for low-latency centralized hosting.
- **Mobile-First Experience**: Landscape orientation lock, fullscreen address-bar hide toggle, long-press copy/download popup blocking, floating thumbstick, swipe-to-aim, drag-to-aim fire button, live minimap, killfeed, and scoreboard.
