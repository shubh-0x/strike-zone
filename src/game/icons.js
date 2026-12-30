/**
 * STRIKE ZONE — Tactical HUD Action Icons & Weapon Silhouette SVGs
 * Crisp, zero-latency inline vector graphics matching the 3D Blender models.
 */

export const ACTION_ICONS = {
  fire: `<svg viewBox="0 0 64 64" fill="none" draggable="false" aria-hidden="true">
    <path d="M18 46L34 30M26 52l6-6M12 38l6-6" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" opacity="0.55"/>
    <path d="M29 35l11-11c4.5-4.5 11.5-9.5 15-10-0.5 3.5-5.5 10.5-10 15L34 40z" fill="currentColor"/>
    <path d="M27 33l8 8-3.5 3.5-8-8z" fill="currentColor" opacity="0.88"/>
    <path d="M49 9l2 4M55 15l4-2M54 24l4 1M40 10l-1-4" stroke="#f5b82e" stroke-width="2.8" stroke-linecap="round"/>
  </svg>`,

  ads: `<svg viewBox="0 0 48 48" fill="none" draggable="false" aria-hidden="true">
    <circle cx="24" cy="24" r="14" stroke="currentColor" stroke-width="3"/>
    <circle cx="24" cy="24" r="6" stroke="currentColor" stroke-width="2" opacity="0.65"/>
    <path d="M24 4v9M24 35v9M4 24h9M35 24h9" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
    <circle cx="24" cy="24" r="2.6" fill="#f5b82e"/>
  </svg>`,

  reload: `<svg viewBox="0 0 48 48" fill="none" draggable="false" aria-hidden="true">
    <path d="M37 19A14 14 0 0 0 12 16M11 29a14 14 0 0 0 25 3" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M38 11v9h-9M10 37v-9h9" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="21.5" y="18" width="5" height="12" rx="2.5" fill="#f5b82e"/>
  </svg>`,

  jump: `<svg viewBox="0 0 48 48" fill="none" draggable="false" aria-hidden="true">
    <circle cx="28" cy="10" r="4" fill="currentColor"/>
    <path d="M14 23l8-5 7 3 6-6" stroke="currentColor" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M22 18l-2 10 9 3 4 9" stroke="currentColor" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M20 28l-8 7" stroke="currentColor" stroke-width="3.8" stroke-linecap="round"/>
    <path d="M8 42h12M11 39l3-3 3 3" stroke="#f5b82e" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  crouch: `<svg viewBox="0 0 48 48" fill="none" draggable="false" aria-hidden="true">
    <circle cx="27" cy="14" r="4.2" fill="currentColor"/>
    <path d="M26 19l-6 10h12l4 10" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M20 29l-6 10" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
    <path d="M24 22l9 4h6" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M10 14l4 4 4-4M14 9v9" stroke="#f5b82e" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  fullscreen: `<svg viewBox="0 0 24 24" fill="none" draggable="false" aria-hidden="true">
    <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  exitFullscreen: `<svg viewBox="0 0 24 24" fill="none" draggable="false" aria-hidden="true">
    <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  soundOn: `<svg viewBox="0 0 24 24" fill="none" draggable="false" aria-hidden="true">
    <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>
    <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`,

  soundOff: `<svg viewBox="0 0 24 24" fill="none" draggable="false" aria-hidden="true">
    <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" opacity="0.55"/>
    <path d="M16 9l5 6M21 9l-5 6" stroke="#ff6b6b" stroke-width="2.4" stroke-linecap="round"/>
  </svg>`,

  scoreboard: `<svg viewBox="0 0 24 24" fill="none" draggable="false" aria-hidden="true">
    <rect x="3" y="13" width="4.5" height="8" rx="1" fill="currentColor" opacity="0.8"/>
    <rect x="9.75" y="4" width="4.5" height="17" rx="1" fill="#f5b82e"/>
    <rect x="16.5" y="9" width="4.5" height="12" rx="1" fill="currentColor" opacity="0.8"/>
  </svg>`,

  exit: `<svg viewBox="0 0 24 24" fill="none" draggable="false" aria-hidden="true">
    <path d="M10 4H5v16h5" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M9 12h11M16 8l4 4-4 4" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
};

/**
 * Crisp side-profile gun silhouettes matching the 5 Blender 3D models.
 */
export const WEAPON_ICONS = {
  m416: `<svg viewBox="0 0 120 42" fill="currentColor" draggable="false" aria-hidden="true">
    <!-- Crane stock & buffer tube -->
    <path d="M4 13h8v14H6l-2-3zM12 15h14v5H12z" opacity="0.9"/>
    <!-- Holo sight -->
    <rect x="36" y="7" width="13" height="6" rx="1.2" opacity="0.95"/>
    <circle cx="42.5" cy="10" r="1.4" fill="#ff4242"/>
    <!-- Receiver & handguard -->
    <path d="M26 13h58v8H26z"/>
    <rect x="57" y="14" width="24" height="6" rx="1" opacity="0.82"/>
    <!-- Pistol grip -->
    <path d="M28 21h7l-2 15h-6z"/>
    <!-- Curved STANAG magazine -->
    <path d="M44 21h9l3 16h-8z" opacity="0.92"/>
    <!-- Foregrip -->
    <path d="M68 21h5l-1 10h-4z" opacity="0.85"/>
    <!-- Barrel & flash hider -->
    <rect x="84" y="15.5" width="25" height="3.2"/>
    <rect x="108" y="14.5" width="7" height="5.2" rx="1"/>
    <!-- Front flip sight -->
    <path d="M80 9h4v4h-4z"/>
  </svg>`,

  akm: `<svg viewBox="0 0 120 42" fill="currentColor" draggable="false" aria-hidden="true">
    <!-- Classic wooden angled stock -->
    <path d="M4 16l24-3v9L5 28z" opacity="0.85"/>
    <!-- Stamped receiver & dust cover -->
    <path d="M28 13h34v9H28z"/>
    <rect x="44" y="10" width="5" height="3"/>
    <!-- Wooden handguard & gas tube -->
    <path d="M62 14h21v7H62z" opacity="0.86"/>
    <rect x="62" y="10.5" width="20" height="3"/>
    <!-- Pistol grip -->
    <path d="M30 22h7l-3 14h-6z"/>
    <!-- Iconic banana curved magazine -->
    <path d="M47 22h9c2 6 5 11 10 15l-7 3c-6-4-10-10-12-18z"/>
    <!-- Barrel, front sight tower & slant brake -->
    <rect x="83" y="15.5" width="27" height="3"/>
    <path d="M100 8h4v8h-4z"/>
    <path d="M110 14.5l6 1-1 4.2h-5z"/>
  </svg>`,

  mp5: `<svg viewBox="0 0 120 42" fill="currentColor" draggable="false" aria-hidden="true">
    <!-- Skeleton folding stock -->
    <path d="M10 12h4v16h-4zM14 14h18v2.6H14zM14 23h18v2.6H14z" opacity="0.88"/>
    <!-- Compact red-dot tube optic -->
    <rect x="41" y="6" width="12" height="5.5" rx="2"/>
    <circle cx="47" cy="8.7" r="1.2" fill="#ff4242"/>
    <rect x="45" y="11" width="4" height="2.5"/>
    <!-- Chunky SMG body -->
    <rect x="32" y="13" width="44" height="10" rx="1.8"/>
    <!-- Grip -->
    <path d="M34 23h7l-2 13h-6z"/>
    <!-- Straight stick magazine -->
    <path d="M49 23h7v16h-7z" opacity="0.92"/>
    <!-- Vertical foregrip -->
    <rect x="65" y="23" width="5" height="10" rx="1"/>
    <!-- Suppressor can -->
    <rect x="76" y="14.2" width="32" height="6.2" rx="1.5"/>
  </svg>`,

  s12k: `<svg viewBox="0 0 120 42" fill="currentColor" draggable="false" aria-hidden="true">
    <!-- Heavy polymer buttstock -->
    <path d="M4 15l28-1v9L6 29l-2-3z" opacity="0.9"/>
    <!-- Heavy receiver -->
    <rect x="32" y="12" width="28" height="10" rx="1.5"/>
    <!-- Side shell saddle dots -->
    <g fill="#ff4242">
      <rect x="37" y="14.5" width="2.4" height="5" rx="0.8"/>
      <rect x="41" y="14.5" width="2.4" height="5" rx="0.8"/>
      <rect x="45" y="14.5" width="2.4" height="5" rx="0.8"/>
      <rect x="49" y="14.5" width="2.4" height="5" rx="0.8"/>
    </g>
    <!-- Grip -->
    <path d="M33 22h7l-3 14h-6z"/>
    <!-- Heat shield barrel + choke -->
    <rect x="60" y="12.5" width="48" height="4.8" rx="1"/>
    <rect x="108" y="11.8" width="6" height="6.2" rx="1"/>
    <!-- Mag tube + ribbed pump forend -->
    <rect x="60" y="18.2" width="40" height="3.6" opacity="0.8"/>
    <rect x="65" y="17.8" width="22" height="6.8" rx="1.6" opacity="0.92"/>
  </svg>`,

  deagle: `<svg viewBox="0 0 88 52" fill="currentColor" draggable="false" aria-hidden="true">
    <!-- Machined Desert Eagle slide -->
    <path d="M16 10h56l3 4v8H16z"/>
    <!-- Rear & front sights -->
    <rect x="19" y="7" width="5" height="3"/>
    <circle cx="70" cy="8.5" r="2" fill="#4ade80"/>
    <!-- Lower frame & trigger guard -->
    <path d="M16 22h52v5H38v9h-8l-1-9H16z" opacity="0.9"/>
    <!-- Tactical under-barrel rail light -->
    <rect x="48" y="27" width="16" height="6" rx="1.2" opacity="0.85"/>
    <circle cx="63" cy="30" r="1.4" fill="#ff4242"/>
    <!-- Angled beefy grip -->
    <path d="M16 25h15l-4 22H12z"/>
  </svg>`,

  awm: `<svg viewBox="0 0 132 42" fill="currentColor" draggable="false" aria-hidden="true">
    <!-- Olive chassis buttstock & cheek riser -->
    <path d="M3 16h24v9L6 29l-3-2z" opacity="0.88"/>
    <rect x="9" y="13" width="12" height="3.2" rx="1"/>
    <!-- Telescopic sniper scope & dual mounts -->
    <rect x="33" y="5" width="32" height="6.4" rx="1.6"/>
    <rect x="27" y="4" width="8" height="8.2" rx="1.2"/>
    <rect x="61" y="3.5" width="10" height="9.2" rx="1.4"/>
    <rect x="38" y="11" width="3.5" height="3.5"/>
    <rect x="55" y="11" width="3.5" height="3.5"/>
    <!-- Heavy receiver & bolt handle -->
    <rect x="27" y="14.5" width="44" height="8.5" rx="1.2"/>
    <circle cx="38" cy="18.5" r="2.1" fill="#f5b82e"/>
    <!-- Grip & box magazine -->
    <path d="M28 23h6l-3 13h-5z"/>
    <rect x="42" y="23" width="8" height="10" rx="1" opacity="0.9"/>
    <!-- Long fluted sniper barrel + muzzle brake -->
    <rect x="71" y="16" width="47" height="3.6"/>
    <rect x="118" y="14.5" width="10" height="6.6" rx="1"/>
    <!-- Folded front bipod -->
    <path d="M74 22h18v3H74z" opacity="0.72"/>
  </svg>`,

  usp: `<svg viewBox="0 0 104 46" fill="currentColor" draggable="false" aria-hidden="true">
    <!-- Sleek matte slide & eject port -->
    <rect x="14" y="11" width="38" height="8.5" rx="1.2"/>
    <rect x="27" y="12.5" width="10" height="4" opacity="0.35"/>
    <!-- 3-dot green night sights -->
    <circle cx="17" cy="9.5" r="1.5" fill="#4ade80"/>
    <circle cx="49" cy="9.5" r="1.5" fill="#4ade80"/>
    <!-- Extended tactical suppressor -->
    <rect x="52" y="11.5" width="44" height="7" rx="1.5"/>
    <rect x="93" y="11" width="5" height="8" rx="1" opacity="0.75"/>
    <!-- Lower frame & trigger guard -->
    <path d="M14 19.5h36v4.5H30v7.5h-6l-1-7.5H14z" opacity="0.88"/>
    <!-- Angled grip -->
    <path d="M13 22.5h12l-3.5 19H10z"/>
  </svg>`,
};

/**
 * Crisp operator helmet/mask portrait SVGs matching the 4 Blender player skins.
 */
export const OPERATOR_ICONS = {
  vanguard: `<svg viewBox="0 0 48 48" fill="none" draggable="false" aria-hidden="true">
    <path d="M10 24c0-9 6-15 14-15s14 6 14 15v5H10z" fill="currentColor" opacity="0.92"/>
    <path d="M12 21h24v3H12z" fill="#2584ff"/>
    <rect x="13" y="23" width="22" height="8" rx="3" fill="#0f1722" stroke="currentColor" stroke-width="1.8"/>
    <rect x="21" y="12" width="6" height="6" rx="1" fill="#0f1722"/>
    <path d="M15 31h18c0 6-4 10-9 10s-9-4-9-10z" fill="currentColor" opacity="0.62"/>
  </svg>`,

  breacher: `<svg viewBox="0 0 48 48" fill="none" draggable="false" aria-hidden="true">
    <path d="M8 25c0-10 6.5-16 16-16s16 6 16 16v8H8z" fill="currentColor" opacity="0.95"/>
    <rect x="11" y="21" width="26" height="8" rx="2" fill="#f5b82e"/>
    <path d="M11 30h26l-3 10H14z" fill="currentColor" opacity="0.7"/>
    <rect x="13" y="16" width="22" height="3.2" rx="1" fill="#2584ff"/>
  </svg>`,

  phantom: `<svg viewBox="0 0 48 48" fill="none" draggable="false" aria-hidden="true">
    <path d="M10 24c0-9 6-15 14-15s14 6 14 15v6H10z" fill="currentColor" opacity="0.88"/>
    <rect x="13" y="18" width="22" height="4" rx="1" fill="#2584ff"/>
    <circle cx="17" cy="23" r="4.2" fill="#0f1722" stroke="currentColor" stroke-width="1.5"/>
    <circle cx="24" cy="22" r="4.2" fill="#0f1722" stroke="currentColor" stroke-width="1.5"/>
    <circle cx="31" cy="23" r="4.2" fill="#0f1722" stroke="currentColor" stroke-width="1.5"/>
    <circle cx="17" cy="23" r="2.2" fill="#2ef875"/>
    <circle cx="24" cy="22" r="2.2" fill="#2ef875"/>
    <circle cx="31" cy="23" r="2.2" fill="#2ef875"/>
    <path d="M13 30h22c0 6-5 10-11 10s-11-4-11-10z" fill="currentColor" opacity="0.68"/>
  </svg>`,

  ghost: `<svg viewBox="0 0 48 48" fill="none" draggable="false" aria-hidden="true">
    <path d="M10 23c0-8 6-14 14-14s14 6 14 14v8H10z" fill="currentColor" opacity="0.85"/>
    <rect x="12" y="15" width="24" height="3" rx="1" fill="#2584ff"/>
    <rect x="13" y="20" width="22" height="6" rx="2" fill="#0f1722"/>
    <path d="M14 27h20l-2 11-5 3h-6l-5-3z" fill="#e5e0d4"/>
    <path d="M19 32h3v4h-3zM26 32h3v4h-3z" fill="#0f1722"/>
    <rect x="22.8" y="29" width="2.4" height="3" rx="1" fill="#0f1722"/>
  </svg>`,
};
