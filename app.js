/* Lil Bean LB-01 Tactile × DeerFlow Standalone PWA & Web BLE Companion (Tatai Edition) */
(() => {
  'use strict';

  // --- BLE GATT UUIDs & Opcodes (exact match with firmware/include/protocol.h) ---
  const UUID_SERVICE     = '7a1b0001-4c69-6c42-6561-6e5f76310000';
  const UUID_DEV_INFO    = '7a1b0002-4c69-6c42-6561-6e5f76310000';
  const UUID_STATUS      = '7a1b0003-4c69-6c42-6561-6e5f76310000';
  const UUID_OWNER_CTRL  = '7a1b0004-4c69-6c42-6561-6e5f76310000';

  const OP_HEARTBEAT_ACK   = 0x01;
  const OP_SET_MOOD        = 0x02;
  const OP_UNPAIR          = 0x03;
  const OP_PING_FIND       = 0x05;
  const OP_SET_PHONE       = 0x06;
  const OP_HEARTBEAT_SEND  = 0x07;
  const OP_SET_LOVE_NOTE   = 0x09;
  const OP_SET_DECISION    = 0x0B;
  const OP_NIGHTLIGHT      = 0x0D;
  const OP_FEATURE_FLAGS   = 0x0F;
  const OP_SET_SHADER      = 0x13;
  const OP_SET_PACK        = 0x14;
  const OP_SET_COMBO       = 0x15;
  const OP_SET_WIFI        = 0x16;
  const OP_SET_SRV_TARGET  = 0x17;
  const OP_SET_SRV_MON     = 0x18;
  const OP_VIDEO_FRAME     = 0x19;

  const VIDEO_FLAG_RLE     = 0x01;
  const VIDEO_FLAG_COMMIT  = 0x02;
  const VIDEO_FLAG_CLEAR   = 0x04;
  const VIDEO_FLAG_NO_ACK  = 0x08;

  // --- 20 Gotcha Expressions & 4 Personality Packs (exact match with firmware/include/protocol.h MochiExpression 0..19) ---
  const EXPRESSIONS = [
    { id: 0,  name: 'SLEEPY',    glyph: '- -', pack: 1 },
    { id: 1,  name: 'AWAKE',     glyph: '• •', pack: 1 },
    { id: 2,  name: 'BLINK',     glyph: '— —', pack: 1 },
    { id: 3,  name: 'HAPPY',     glyph: '^ ^', pack: 1 },
    { id: 4,  name: 'WINK',      glyph: 'O ^', pack: 1 },
    { id: 5,  name: 'GOTCHA 0',  glyph: '0-0', pack: 2 },
    { id: 6,  name: 'WINGED',    glyph: '» «', pack: 2 },
    { id: 7,  name: 'STARRY',    glyph: '✦ ✦', pack: 1 },
    { id: 8,  name: 'SPARKLE',   glyph: '✧ ✧', pack: 1 },
    { id: 9,  name: 'HYPNO',     glyph: '@ @', pack: 2 },
    { id: 10, name: 'BORED',     glyph: '¬_¬', pack: 3 },
    { id: 11, name: 'SHADES',    glyph: '■-■', pack: 2 },
    { id: 12, name: 'SMUG',      glyph: '¬ ‿', pack: 3 },
    { id: 13, name: 'MECHA',     glyph: '▲ ▲', pack: 2 },
    { id: 14, name: 'SLANT',     glyph: '\\ /', pack: 2 },
    { id: 15, name: 'FLAME',     glyph: '🔥',  pack: 3 },
    { id: 16, name: 'CRYING',    glyph: 'T_T', pack: 3 },
    { id: 17, name: 'SKEPTIC',   glyph: '•_~', pack: 3 },
    { id: 18, name: 'ROBO',      glyph: '[-]', pack: 2 },
    { id: 19, name: 'DOTS',      glyph: '· ·', pack: 3 }
  ];

  const PACKS = [
    { id: 0, name: 'ALL (20)' },
    { id: 1, name: 'POOKIE' },
    { id: 2, name: 'CYBER' },
    { id: 3, name: 'MEME' }
  ];

  const SHADERS = [
    { id: 0, name: 'SOLID' },
    { id: 1, name: 'SCANLINE' },
    { id: 2, name: 'DOT MATRIX' },
    { id: 3, name: 'AUTO ECO' }
  ];

  const FEATURES = [
    { key: 'heartbeat',  title: 'HEARTBEAT SYNC', sub: 'Couple tap burst & haptic pulse' },
    { key: 'tamagotchi', title: 'POOKIE CARE',    sub: 'Affection meter & sleepy Zzz mood' },
    { key: 'mic_blow',   title: 'MIC BLOW-PET',   sub: 'INMP441 breath reactive petting' },
    { key: 'love_notes', title: 'LOVE NOTES',     sub: '20 secret notes in ESP32 NVS' },
    { key: 'decision',   title: 'DATE SPINNER',   sub: 'OLED choice wheel mini-game' },
    { key: 'nightlight', title: 'NIGHTLIGHT',     sub: '100% white OLED floodlight (22s)' },
    { key: 'sleep_80m',  title: 'SLEEP 80MHZ',    sub: 'Low-power 0.5 FPS standby throttle' },
    { key: 'sos',        title: 'SOS LIFELINE',   sub: '3s stealth squeeze & distress alert' },
    { key: 'sep_alarm',  title: '20S LINK ALARM', sub: 'Lost contact card after 20s out-of-range' }
  ];

  // --- App State ---
  const state = {
    tab: 'home',
    studioPro: localStorage.getItem('lb_studio_pro') === '1',
    obsidian: localStorage.getItem('lb_skin') === 'obsidian',
    demoMode: true,
    bleConnected: false,
    bleDevice: null,
    bleCharOwner: null,
    batteryPct: 85,
    batteryMv: 4045,
    rssi: -54,
    activeExpr: 0,
    activePack: 0,
    activeShader: 0,
    nightlight: false,
    oledMode: 'FACE', // FACE | HEARTBEAT | NOTE | SPINNER | SERVER | LOST | PING | VIDEO
    oledModeTimer: null,
    serverSubpage: 0,
    loveNotes: JSON.parse(localStorage.getItem('lb_notes') || 'null') || [
      'Pretty girl Tatai <3',
      'Drink water & smile!',
      'Proud of you always ♥',
      'Text me when you get home',
      'You are my favorite human'
    ],
    jogMode: 'SPINNER',
    jogAngle: 72,
    selectedChoiceIdx: 1,
    comboSlot: 0,
    armedStep: null,
    combos: [
      [{ expr: 3, ms: 450 }, { expr: 14, ms: 450 }, { expr: 5, ms: 500 }, { expr: 19, ms: 600 }],
      [{ expr: 1, ms: 400 }, { expr: 2, ms: 400 }, { expr: 12, ms: 450 }, { expr: 3, ms: 600 }]
    ],
    features: FEATURES.map(() => true),
    safetyGuardOpen: false,
    // Video player state (128x64 = 1024-byte XBM frames)
    videoTitle: 'IDLE',
    videoFrames: [],
    videoIdx: 0,
    videoPlaying: false,
    videoInvert: false,
    videoFpsMs: 110,
    lastVideoTick: 0,
    blinkTimer: 0,
    isBlinking: false,
    gazeX: 0,
    gazeY: 0
  };

  // Offscreen 128x64 1-bit pixel buffer (0 or 1 per pixel)
  const W = 128, H = 64;
  const fb = new Uint8Array(W * H);

  function haptic(ms = 12) {
    if (navigator.vibrate) {
      try { navigator.vibrate(ms); } catch (_) {}
    }
  }

  function showToast(msg) {
    const bar = document.getElementById('toastBar');
    const txt = document.getElementById('toastMsg');
    if (!bar || !txt) return;
    txt.textContent = msg;
    bar.classList.add('visible');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => bar.classList.remove('visible'), 3200);
  }

  // --- Low-level 128x64 Framebuffer Drawing Primitives ---
  function fbClear(val = 0) {
    fb.fill(val ? 1 : 0);
  }

  function fbPix(x, y, val = 1) {
    x = x | 0; y = y | 0;
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    fb[y * W + x] = val ? 1 : 0;
  }

  function fbFillRect(x, y, w, h, val = 1) {
    for (let j = y; j < y + h; j++) {
      for (let i = x; i < x + w; i++) fbPix(i, j, val);
    }
  }

  function fbRect(x, y, w, h, val = 1) {
    for (let i = x; i < x + w; i++) { fbPix(i, y, val); fbPix(i, y + h - 1, val); }
    for (let j = y; j < y + h; j++) { fbPix(x, j, val); fbPix(x + w - 1, j, val); }
  }

  function fbFillCircle(cx, cy, r, val = 1) {
    const r2 = r * r;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy <= r2) fbPix(cx + dx, cy + dy, val);
      }
    }
  }

  function fbFillRoundRect(x, y, w, h, r, val = 1) {
    fbFillRect(x + r, y, w - 2 * r, h, val);
    fbFillRect(x, y + r, w, h - 2 * r, val);
    fbFillCircle(x + r, y + r, r, val);
    fbFillCircle(x + w - 1 - r, y + r, r, val);
    fbFillCircle(x + r, y + h - 1 - r, r, val);
    fbFillCircle(x + w - 1 - r, y + h - 1 - r, r, val);
  }

  function fbLine(x0, y0, x1, y1, thick = 1, val = 1) {
    x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0;
    const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
    const dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    while (true) {
      if (thick <= 1) fbPix(x0, y0, val);
      else fbFillCircle(x0, y0, thick >> 1, val);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  function fbHeart(cx, cy, size, val = 1) {
    for (let dy = -size; dy <= size; dy++) {
      for (let dx = -size; dx <= size; dx++) {
        const nx = dx / (size * 0.85);
        const ny = -dy / (size * 0.85) + 0.25;
        const eq = Math.pow(nx * nx + ny * ny - 1, 3) - nx * nx * ny * ny * ny;
        if (eq <= 0) fbPix(cx + dx, cy + dy, val);
      }
    }
  }

  // Render crisp 1-bit text onto an auxiliary 128x64 canvas & threshold into fb
  const txtCanvas = document.createElement('canvas');
  txtCanvas.width = W; txtCanvas.height = H;
  const txtCtx = txtCanvas.getContext('2d', { willReadFrequently: true });

  function fbDrawTextLines(lines, startY = 12, lineHeight = 13, fontPx = 10) {
    txtCtx.clearRect(0, 0, W, H);
    txtCtx.fillStyle = '#000';
    txtCtx.fillRect(0, 0, W, H);
    txtCtx.fillStyle = '#fff';
    txtCtx.font = `bold ${fontPx}px monospace`;
    txtCtx.textAlign = 'center';
    txtCtx.textBaseline = 'top';
    lines.forEach((ln, idx) => {
      txtCtx.fillText(ln, W / 2, startY + idx * lineHeight);
    });
    const img = txtCtx.getImageData(0, 0, W, H).data;
    for (let i = 0; i < W * H; i++) {
      if (img[i * 4] > 115) fb[i] = 1;
    }
  }

  // --- Gotcha 20-Expression 1-Bit Vector Renderer ---
  function renderGotchaFace(exprId, nowMs) {
    fbClear(0);
    if (state.nightlight) {
      fbClear(1);
      return;
    }

    const gx = Math.round(Math.sin(nowMs / 1700) * 2) + ((nowMs % 7500 >= 3200 && nowMs % 7500 < 4100) ? 2 : (nowMs % 7500 >= 4100 && nowMs % 7500 < 4900) ? -2 : 0);
    const gy = Math.round(Math.cos(nowMs / 2100) * 1);
    const lx = 40 + gx, rx = 88 + gx, ey = 28 + gy;
    const dblBlink = (nowMs % 7500 >= 6800 && nowMs % 7500 < 6920) || (nowMs % 7500 >= 7050 && nowMs % 7500 < 7170);
    const blink = state.isBlinking || dblBlink;

    const drawStdEye = (cx, cy) => {
      if (blink) {
        fbFillRoundRect(cx - 12, cy - 2, 24, 4, 2, 1);
      } else {
        fbFillRoundRect(cx - 11, cy - 13, 22, 26, 7, 1);
        fbFillCircle(cx - 4, cy - 5, 3, 0);
      }
    };

    switch (exprId) {
      case 0: // NORMAL
        drawStdEye(lx, ey); drawStdEye(rx, ey);
        fbLine(58, 48, 64, 51, 2, 1); fbLine(64, 51, 70, 48, 2, 1);
        break;
      case 1: // HAPPY (^ ^)
        fbLine(lx - 11, ey + 4, lx, ey - 8, 3, 1); fbLine(lx, ey - 8, lx + 11, ey + 4, 3, 1);
        fbLine(rx - 11, ey + 4, rx, ey - 8, 3, 1); fbLine(rx, ey - 8, rx + 11, ey + 4, 3, 1);
        fbLine(55, 47, 64, 53, 2, 1); fbLine(64, 53, 73, 47, 2, 1);
        break;
      case 2: // WINK
        drawStdEye(lx, ey);
        fbLine(rx - 10, ey - 6, rx + 8, ey, 3, 1); fbLine(rx + 8, ey, rx - 10, ey + 6, 3, 1);
        fbLine(57, 48, 65, 52, 2, 1); fbLine(65, 52, 72, 46, 2, 1);
        break;
      case 3: // LOVE
        fbHeart(lx, ey, 12, 1); fbHeart(rx, ey, 12, 1);
        fbLine(57, 49, 64, 53, 2, 1); fbLine(64, 53, 71, 49, 2, 1);
        break;
      case 4: // STARRY
        for (const cx of [lx, rx]) {
          fbLine(cx - 11, cyOr(ey), cx + 11, cyOr(ey), 3, 1);
          fbLine(cx, ey - 11, cx, ey + 11, 3, 1);
          fbLine(cx - 7, ey - 7, cx + 7, ey + 7, 2, 1);
          fbLine(cx + 7, ey - 7, cx - 7, ey + 7, 2, 1);
        }
        fbFillCircle(64, 50, 4, 1);
        break;
      case 5: // BLUSH
        drawStdEye(lx, ey); drawStdEye(rx, ey);
        for (let k = -6; k <= 6; k += 4) {
          fbLine(18 + k, 46, 15 + k, 52, 1, 1);
          fbLine(110 + k, 46, 107 + k, 52, 1, 1);
        }
        fbLine(58, 49, 64, 52, 2, 1); fbLine(64, 52, 70, 49, 2, 1);
        break;
      case 6: // SLEEPY
        fbFillRoundRect(lx - 12, ey, 24, 4, 2, 1);
        fbFillRoundRect(rx - 12, ey, 24, 4, 2, 1);
        fbDrawTextLines(['zZ'], 6, 10, 9);
        fbFillCircle(64, 50, 3, 1);
        break;
      case 7: // DIZZY
        for (const cx of [lx, rx]) {
          fbFillCircle(cx, ey, 11, 1); fbFillCircle(cx, ey, 7, 0);
          fbFillCircle(cx, ey, 4, 1); fbFillCircle(cx + 2, ey, 2, 0);
        }
        fbLine(56, 51, 61, 48, 2, 1); fbLine(61, 48, 67, 52, 2, 1); fbLine(67, 52, 72, 49, 2, 1);
        break;
      case 8: // CRY
        fbFillRoundRect(lx - 12, ey - 4, 24, 5, 2, 1);
        fbFillRoundRect(rx - 12, ey - 4, 24, 5, 2, 1);
        fbFillRect(lx - 4, ey + 2, 6, 18, 1);
        fbFillRect(rx - 2, ey + 2, 6, 18, 1);
        fbLine(57, 53, 64, 48, 2, 1); fbLine(64, 48, 71, 53, 2, 1);
        break;
      case 9: // ANGRY
        drawStdEye(lx, ey + 3); drawStdEye(rx, ey + 3);
        fbLine(lx - 13, ey - 14, lx + 12, ey - 5, 4, 0);
        fbLine(rx + 13, ey - 14, rx - 12, ey - 5, 4, 0);
        fbLine(lx - 12, ey - 12, lx + 11, ey - 4, 3, 1);
        fbLine(rx + 12, ey - 12, rx - 11, ey - 4, 3, 1);
        fbLine(56, 53, 64, 48, 2, 1); fbLine(64, 48, 72, 53, 2, 1);
        break;
      case 10: // SURPRISED
        fbFillCircle(lx, ey, 11, 1); fbFillCircle(lx, ey, 6, 0); fbFillCircle(lx, ey, 2, 1);
        fbFillCircle(rx, ey, 11, 1); fbFillCircle(rx, ey, 6, 0); fbFillCircle(rx, ey, 2, 1);
        fbFillCircle(64, 51, 6, 1); fbFillCircle(64, 51, 3, 0);
        break;
      case 11: // SMUG
        fbFillRoundRect(lx - 11, ey - 3, 22, 10, 3, 1);
        fbFillRoundRect(rx - 11, ey - 3, 22, 10, 3, 1);
        fbFillRect(lx - 12, ey - 6, 24, 5, 0);
        fbLine(56, 50, 72, 46, 2, 1);
        break;
      case 12: // SHY (> <)
        fbLine(lx - 9, ey - 7, lx + 7, ey, 3, 1); fbLine(lx + 7, ey, lx - 9, ey + 7, 3, 1);
        fbLine(rx + 9, ey - 7, rx - 7, ey, 3, 1); fbLine(rx - 7, ey, rx + 9, ey + 7, 3, 1);
        fbLine(58, 50, 62, 53, 2, 1); fbLine(62, 53, 66, 50, 2, 1); fbLine(66, 50, 70, 53, 2, 1);
        break;
      case 13: // DEADPAN
        fbFillRect(lx - 12, ey - 2, 24, 5, 1);
        fbFillRect(rx - 12, ey - 2, 24, 5, 1);
        fbFillRect(56, 50, 16, 3, 1);
        break;
      case 14: // SPARKLE
        drawStdEye(lx, ey); drawStdEye(rx, ey);
        fbFillCircle(lx + 4, ey + 4, 2, 0); fbFillCircle(rx + 4, ey + 4, 2, 0);
        fbLine(16, 14, 22, 14, 1, 1); fbLine(19, 11, 19, 17, 1, 1);
        fbLine(106, 16, 112, 16, 1, 1); fbLine(109, 13, 109, 19, 1, 1);
        fbLine(56, 48, 64, 53, 2, 1); fbLine(64, 53, 72, 48, 2, 1);
        break;
      case 15: // BORED
        fbFillRoundRect(lx - 11, ey - 4, 22, 14, 5, 1);
        fbFillRoundRect(rx - 11, ey - 4, 22, 14, 5, 1);
        fbFillRect(lx - 12, ey - 8, 24, 8, 0);
        fbFillRect(rx - 12, ey - 8, 24, 8, 0);
        fbFillRect(58, 50, 12, 2, 1);
        break;
      case 16: // FOCUSED
        fbFillRoundRect(lx - 12, ey - 8, 24, 16, 3, 1);
        fbFillRoundRect(rx - 12, ey - 8, 24, 16, 3, 1);
        fbFillRect(52, 24, 24, 3, 1);
        fbFillRect(59, 50, 10, 2, 1);
        break;
      case 17: // PANIC
        fbRect(lx - 10, ey - 10, 20, 20, 1); fbFillCircle(lx, ey, 3, 1);
        fbRect(rx - 10, ey - 10, 20, 20, 1); fbFillCircle(rx, ey, 3, 1);
        fbRect(56, 45, 16, 12, 1);
        break;
      case 18: // GLITCH
        fbFillRect(lx - 12, ey - 10, 22, 9, 1);
        fbFillRect(lx - 8, ey + 1, 22, 8, 1);
        fbFillRect(rx - 10, ey - 11, 20, 20, 1);
        fbFillRect(rx - 5, ey - 5, 14, 6, 0);
        for (let x = 20; x < 108; x += 8) fbFillRect(x, 51 + ((x >> 3) % 2) * 2, 5, 2, 1);
        break;
      case 19: // UWU
      default:
        fbLine(lx - 10, ey - 2, lx - 5, ey + 5, 2, 1); fbLine(lx - 5, ey + 5, lx + 2, ey - 2, 2, 1);
        fbLine(rx - 2, ey - 2, rx + 5, ey + 5, 2, 1); fbLine(rx + 5, ey + 5, rx + 10, ey - 2, 2, 1);
        fbLine(54, 48, 59, 53, 2, 1); fbLine(59, 53, 64, 49, 2, 1);
        fbLine(64, 49, 69, 53, 2, 1); fbLine(69, 53, 74, 48, 2, 1);
        break;
    }

    // Apply 1-bit Shader pass (matches firmware/src/display/gotcha_faces.cpp)
    if (state.activeShader === 1) { // SCANLINE
      for (let y = 1; y < H; y += 2) {
        for (let x = 0; x < W; x++) fb[y * W + x] = 0;
      }
    } else if (state.activeShader === 2) { // DOT MATRIX
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          if (((x + y) & 1) === 1) fb[y * W + x] = 0;
        }
      }
    } else if (state.activeShader === 3) { // AUTO ECO
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          if ((y % 3 === 2) || ((x % 3 === 2) && (y & 1))) fb[y * W + x] = 0;
        }
      }
    }
  }

  function cyOr(v) { return v; }

  // --- Special OLED Card Modes (Heartbeat, Love Note, Spinner, Server Tracker, Lost, Video) ---
  function renderSpecialOledMode(nowMs) {
    fbClear(0);
    if (state.oledMode === 'HEARTBEAT') {
      const pulse = 13 + Math.round(Math.sin(nowMs / 110) * 3);
      fbHeart(30, 31, pulse, 1);
      fbHeart(98, 31, pulse, 1);
      fbDrawTextLines(['HEARTBEAT', 'TATAI ♥'], 19, 14, 10);
    } else if (state.oledMode === 'NOTE') {
      const slot = Number(document.getElementById('noteSlotSelect')?.value || 0);
      const txt = state.loveNotes[slot] || 'Pretty girl Tatai <3';
      fbRect(2, 2, 124, 60, 1);
      const words = txt.split(' ');
      let l1 = '', l2 = '';
      words.forEach((w) => {
        if ((l1 + ' ' + w).trim().length <= 16) l1 = (l1 + ' ' + w).trim();
        else l2 = (l2 + ' ' + w).trim().slice(0, 16);
      });
      fbDrawTextLines([`NOTE #0${slot + 1} ♥`, l1, l2], 10, 16, 10);
    } else if (state.oledMode === 'SPINNER') {
      const choices = getParsedChoices();
      const pick = choices[state.selectedChoiceIdx % choices.length] || 'BOBA';
      fbRect(3, 3, 122, 58, 1);
      fbDrawTextLines(['DATE SPINNER', `>> ${pick.toUpperCase()} <<`], 14, 20, 11);
    } else if (state.oledMode === 'SERVER') {
      const host = document.getElementById('srvHost')?.value || '192.168.1.100';
      const sub = state.serverSubpage % 4;
      fbRect(0, 0, 128, 64, 1);
      if (sub === 0) {
        fbDrawTextLines([`SRV ${host.slice(0, 13)}`, 'CPU 24%  RAM 61%', 'DSK 48%  TMP 46C'], 8, 17, 10);
      } else if (sub === 1) {
        fbDrawTextLines(['30M CPU SPARKLINE'], 6, 12, 9);
        let prevY = 48;
        for (let x = 10; x < 118; x += 6) {
          const y = 38 + Math.round(Math.sin((x + nowMs / 120) * 0.15) * 11);
          fbLine(x - 6, prevY, x, y, 2, 1);
          prevY = y;
        }
      } else if (sub === 2) {
        fbDrawTextLines(['GPU & CONTAINERS', 'RTX 38%  VRAM 4.2G', 'DOCKER: 7 UP / 0 ERR'], 8, 17, 9);
      } else {
        fbDrawTextLines(['WEB LATENCY PROBE', 'HTTP 200 OK • 14ms', 'UPTIME: 18d 04h'], 8, 17, 9);
      }
    } else if (state.oledMode === 'LOST') {
      const ph = document.getElementById('finderPhoneInput')?.value || '01849630774';
      fbRect(1, 1, 126, 62, 1);
      fbDrawTextLines(['LOST LIL BEAN!', ph, 'CALL TATAI ASAP'], 9, 17, 10);
    } else if (state.oledMode === 'PING') {
      const inv = Math.floor(nowMs / 180) % 2 === 1;
      fbClear(inv ? 1 : 0);
      fbDrawTextLines(['HERE! <3', 'BUZZ • CHIRP'], 16, 18, 12);
      if (inv) {
        for (let i = 0; i < W * H; i++) fb[i] = fb[i] ? 0 : 1;
      }
    } else if (state.oledMode === 'VIDEO' && state.videoFrames.length > 0) {
      const xbm = state.videoFrames[state.videoIdx % state.videoFrames.length];
      unpackXbmToFb(xbm);
    }
  }

  // --- 1-Bit Atkinson Dithering & XBM (1024-byte) Codec (matches firmware & Android/iOS) ---
  function packFbToXbm() {
    const out = new Uint8Array(1024);
    for (let y = 0; y < H; y++) {
      for (let bx = 0; bx < 16; bx++) {
        let b = 0;
        for (let bit = 0; bit < 8; bit++) {
          if (fb[y * W + bx * 8 + bit]) b |= (1 << bit);
        }
        out[y * 16 + bx] = b;
      }
    }
    return out;
  }

  function unpackXbmToFb(xbm) {
    for (let y = 0; y < H; y++) {
      for (let bx = 0; bx < 16; bx++) {
        const b = xbm[y * 16 + bx];
        for (let bit = 0; bit < 8; bit++) {
          fb[y * W + bx * 8 + bit] = (b & (1 << bit)) ? 1 : 0;
        }
      }
    }
  }

  function ditherRgbaToXbm(rgba, invert) {
    const luma = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) {
      let y = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
      if (invert) y = 255 - y;
      luma[i] = y;
    }
    // Atkinson error diffusion (1/8 distributed to 6 neighbors)
    const out = new Uint8Array(1024);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = y * W + x;
        const oldP = luma[idx];
        const newP = oldP >= 124 ? 255 : 0;
        const err = (oldP - newP) / 8.0;
        if (newP > 0) {
          out[y * 16 + (x >> 3)] |= (1 << (x & 7));
        }
        if (x + 1 < W) luma[idx + 1] += err;
        if (x + 2 < W) luma[idx + 2] += err;
        if (y + 1 < H) {
          if (x - 1 >= 0) luma[idx + W - 1] += err;
          luma[idx + W] += err;
          if (x + 1 < W) luma[idx + W + 1] += err;
        }
        if (y + 2 < H) luma[idx + 2 * W] += err;
      }
    }
    return out;
  }

  // Encode 1024-byte XBM frame into BLE 0x19 RLE or Raw chunks (exact match with firmware oled_video_player.cpp)
  function encodeVideoFrameChunks(xbm1024, maxPayload = 200) {
    // Try RLE [count, value] pairs
    const rle = [];
    let i = 0;
    while (i < 1024) {
      const val = xbm1024[i];
      let run = 1;
      while (i + run < 1024 && xbm1024[i + run] === val && run < 255) run++;
      rle.push(run, val);
      i += run;
    }
    const useRle = rle.length < 1024;
    const packets = [];
    if (useRle) {
      // Ensure even byte boundaries per chunk so [count, val] pairs stay aligned
      const step = maxPayload & ~1;
      let dstOff = 0;
      for (let pos = 0; pos < rle.length; pos += step) {
        const slice = rle.slice(pos, Math.min(rle.length, pos + step));
        const isLast = (pos + step) >= rle.length;
        const flags = VIDEO_FLAG_RLE | VIDEO_FLAG_NO_ACK | (isLast ? VIDEO_FLAG_COMMIT : 0);
        const pkt = new Uint8Array(4 + slice.length);
        pkt[0] = OP_VIDEO_FRAME;
        pkt[1] = flags;
        pkt[2] = dstOff & 0xFF;
        pkt[3] = (dstOff >> 8) & 0xFF;
        pkt.set(slice, 4);
        packets.push(pkt);
        for (let k = 0; k < slice.length; k += 2) dstOff += slice[k];
      }
    } else {
      for (let off = 0; off < 1024; off += maxPayload) {
        const end = Math.min(1024, off + maxPayload);
        const isLast = end >= 1024;
        const flags = VIDEO_FLAG_NO_ACK | (isLast ? VIDEO_FLAG_COMMIT : 0);
        const pkt = new Uint8Array(4 + (end - off));
        pkt[0] = OP_VIDEO_FRAME;
        pkt[1] = flags;
        pkt[2] = off & 0xFF;
        pkt[3] = (off >> 8) & 0xFF;
        pkt.set(xbm1024.subarray(off, end), 4);
        packets.push(pkt);
      }
    }
    return packets;
  }

  // --- Built-in Procedural 128x64 Video Clips ---
  function buildPresetFrames(presetName) {
    const frames = [];
    const total = 28;
    for (let f = 0; f < total; f++) {
      fbClear(0);
      const t = (f / total) * Math.PI * 2;
      if (presetName === 'LOVE_ME_NOT') {
        const lyrics = [
          ['HE LOVES ME...', '✿  ✿  ✿'],
          ['LOVE ME NOT...', '✿  ✿  ·'],
          ['HE LOVES ME ♥', 'PRETTY TATAI']
        ];
        const grp = lyrics[Math.floor((f / total) * lyrics.length) % lyrics.length];
        fbRect(2, 2, 124, 60, 1);
        fbHeart(18, 20 + Math.round(Math.sin(t) * 3), 6, 1);
        fbHeart(110, 20 - Math.round(Math.sin(t) * 3), 6, 1);
        fbDrawTextLines(grp, 16, 18, 10);
      } else if (presetName === 'BATMAN') {
        const cx = 64, cy = 32 + Math.round(Math.sin(t) * 3);
        fbFillCircle(cx, cy, 27, 1);
        fbFillCircle(cx, cy, 24, 0);
        // Bat silhouette emblem
        fbFillRoundRect(cx - 20, cy - 6, 40, 12, 5, 1);
        fbFillRect(cx - 4, cy - 13, 8, 9, 1);
        fbPix(cx - 4, cy - 15, 1); fbPix(cx + 3, cy - 15, 1);
        fbFillCircle(cx - 12, cy + 7, 4, 0);
        fbFillCircle(cx + 12, cy + 7, 4, 0);
      } else if (presetName === 'HEARTWAVE') {
        for (let x = 0; x < W; x += 3) {
          const y = 32 + Math.round(Math.sin(t + x * 0.09) * 16);
          fbFillCircle(x, y, 2, 1);
        }
        fbHeart(64, 32, 13 + Math.round(Math.sin(t * 2) * 3), 1);
      } else { // STARFIELD
        for (let s = 0; s < 26; s++) {
          const ang = s * 2.39996;
          const dist = ((s * 7 + f * 3) % 58) + 3;
          const sx = 64 + Math.round(Math.cos(ang) * dist);
          const sy = 32 + Math.round(Math.sin(ang) * dist * 0.5);
          fbFillRect(sx, sy, dist > 35 ? 2 : 1, dist > 35 ? 2 : 1, 1);
        }
        fbDrawTextLines(['LIL BEAN ★'], 26, 12, 10);
      }
      if (state.videoInvert) {
        for (let i = 0; i < W * H; i++) fb[i] = fb[i] ? 0 : 1;
      }
      frames.push(packFbToXbm());
    }
    return frames;
  }

  // --- Universal Media File Extractor (MP4 / MOV / WEBM / Photo / GIF -> 128x64 Atkinson XBM) ---
  async function extractMediaFramesFromFile(file) {
    const workCanvas = document.createElement('canvas');
    workCanvas.width = W; workCanvas.height = H;
    const wctx = workCanvas.getContext('2d', { willReadFrequently: true });

    const drawLetterboxed = (source, sw, sh) => {
      wctx.fillStyle = '#000';
      wctx.fillRect(0, 0, W, H);
      const scale = Math.min(W / sw, H / sh);
      const dw = Math.round(sw * scale);
      const dh = Math.round(sh * scale);
      const dx = Math.round((W - dw) / 2);
      const dy = Math.round((H - dh) / 2);
      wctx.drawImage(source, dx, dy, dw, dh);
      const rgba = wctx.getImageData(0, 0, W, H).data;
      return ditherRgbaToXbm(rgba, state.videoInvert);
    };

    const url = URL.createObjectURL(file);
    try {
      if (file.type.startsWith('video/')) {
        const video = document.createElement('video');
        video.src = url;
        video.muted = true;
        video.playsInline = true;
        video.preload = 'auto';
        await new Promise((res, rej) => {
          video.onloadedmetadata = res;
          video.onerror = () => rej(new Error('Could not decode video'));
        });
        const dur = Math.min(video.duration || 3.0, 6.0);
        const maxFrames = Math.max(8, Math.min(48, Math.floor(dur * 8)));
        const frames = [];
        for (let i = 0; i < maxFrames; i++) {
          video.currentTime = (i / maxFrames) * dur;
          await new Promise((res) => {
            const done = () => { video.onseeked = null; res(); };
            video.onseeked = done;
            setTimeout(done, 250);
          });
          frames.push(drawLetterboxed(video, video.videoWidth || W, video.videoHeight || H));
        }
        return frames;
      } else {
        const img = new Image();
        img.src = url;
        await new Promise((res, rej) => {
          img.onload = res;
          img.onerror = () => rej(new Error('Could not decode image'));
        });
        // Create subtle 12-frame pan/breathing clip for single photos, or static frame
        const base = drawLetterboxed(img, img.naturalWidth || W, img.naturalHeight || H);
        return [base];
      }
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  // --- Render 128x64 Phosphor Dot-Matrix Canvas (256x128 physical px) ---
  function paintOledCanvas() {
    const canvas = document.getElementById('oledCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#140F0E';
    ctx.fillRect(0, 0, 256, 128);

    // ST7789V RGB565 Color-Accent Tinting (matches physical 1.69" IPS display!)
    let litColor = '#F6F1EC';
    if (state.nightlight) litColor = '#FFFFFF';
    else if (state.oledMode === 'HEARTBEAT' || state.oledMode === 'NOTE') litColor = '#FF5A6E';
    else if (state.oledMode === 'SERVER') litColor = '#5EEAD4';
    else if (state.oledMode === 'SPINNER') litColor = '#FBBF24';
    else if (state.oledMode === 'LOST' || state.oledMode === 'PING') litColor = '#FB7185';
    else if (state.oledMode === 'FACE') {
      const e = state.activeExpr;
      if (e === 1 || e === 3 || e === 4) litColor = '#FF5A6E';
      else if (e === 7 || e === 8) litColor = '#FBBF24';
      else if (e === 5 || e === 6 || e === 11 || e === 18) litColor = '#5EEAD4';
      else if (e === 13 || e === 15) litColor = '#FB7185';
    }

    // Subtle inactive dot grid + glowing phosphor lit pixels
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (fb[y * W + x]) {
          ctx.fillStyle = litColor;
          ctx.fillRect(x * 2, y * 2, 1.85, 1.85);
        } else if ((x & 1) === 0 && (y & 1) === 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.025)';
          ctx.fillRect(x * 2, y * 2, 1, 1);
        }
      }
    }
  }

  // --- Main 30 FPS Animation Loop ---
  function tickLoop(nowMs) {
    // Natural blink every ~3.8s
    if (nowMs - state.blinkTimer > 3800) {
      state.isBlinking = true;
      if (nowMs - state.blinkTimer > 3950) {
        state.isBlinking = false;
        state.blinkTimer = nowMs;
      }
    }

    // Advance video frame if playing
    if (state.videoPlaying && state.videoFrames.length > 0) {
      state.oledMode = 'VIDEO';
      if (nowMs - state.lastVideoTick >= state.videoFpsMs) {
        state.lastVideoTick = nowMs;
        const frame = state.videoFrames[state.videoIdx % state.videoFrames.length];
        if (state.bleConnected && state.bleCharOwner) {
          streamXbmOverBle(frame);
        }
        if (state.videoFrames.length > 1) {
          state.videoIdx = (state.videoIdx + 1) % state.videoFrames.length;
        }
        const badge = document.getElementById('videoClipBadge');
        if (badge) badge.textContent = `${state.videoTitle} • ${state.videoIdx + 1}/${state.videoFrames.length}`;
      }
    }

    if (state.oledMode === 'FACE') {
      renderGotchaFace(state.activeExpr, nowMs);
    } else {
      renderSpecialOledMode(nowMs);
    }

    paintOledCanvas();
    requestAnimationFrame(tickLoop);
  }

  // --- Web Bluetooth Transport (works in Bluefy on iOS & Chrome on Desktop/Android) ---
  async function connectWebBle() {
    if (!navigator.bluetooth) {
      showToast('iOS Safari hides WebBLE — Demo Mode is ON! (Use Bluefy app for live BLE)');
      return;
    }
    try {
      const device = await navigator.bluetooth.requestDevice({
        filters: [{ services: [UUID_SERVICE] }, { namePrefix: 'Lil Bean' }],
        optionalServices: [UUID_SERVICE]
      });
      const server = await device.gatt.connect();
      const service = await server.getPrimaryService(UUID_SERVICE);
      state.bleCharOwner = await service.getCharacteristic(UUID_OWNER_CTRL);
      state.bleDevice = device;
      state.bleConnected = true;
      state.demoMode = false;

      try {
        const stChar = await service.getCharacteristic(UUID_STATUS);
        await stChar.startNotifications();
        stChar.addEventListener('characteristicvaluechanged', (ev) => {
          const dv = ev.target.value;
          if (dv.byteLength >= 6) {
            state.batteryMv = dv.getUint16(4, true);
            state.batteryPct = Math.max(0, Math.min(100, Math.round((state.batteryMv - 3400) / 8)));
            refreshTelemetryUi();
          }
        });
      } catch (_) {}

      device.addEventListener('gattserverdisconnected', () => {
        state.bleConnected = false;
        state.bleCharOwner = null;
        refreshTelemetryUi();
        showToast('Lil Bean BLE disconnected.');
      });

      refreshTelemetryUi();
      showToast('Paired & Connected to Lil Bean over BLE!');
    } catch (err) {
      showToast('BLE scan cancelled or unavailable — Demo Mode active.');
    }
  }

  async function sendBlePacket(bytes) {
    if (state.bleConnected && state.bleCharOwner) {
      try {
        if (state.bleCharOwner.writeValueWithResponse) {
          await state.bleCharOwner.writeValueWithResponse(bytes);
        } else {
          await state.bleCharOwner.writeValue(bytes);
        }
        return true;
      } catch (_) {
        return false;
      }
    }
    return false;
  }

  let bleVideoBusy = false;
  async function streamXbmOverBle(xbm1024) {
    if (bleVideoBusy || !state.bleConnected || !state.bleCharOwner) return;
    bleVideoBusy = true;
    try {
      const chunks = encodeVideoFrameChunks(xbm1024, 180);
      for (const pkt of chunks) {
        if (state.bleCharOwner.writeValueWithoutResponse) {
          await state.bleCharOwner.writeValueWithoutResponse(pkt);
        } else {
          await state.bleCharOwner.writeValue(pkt);
        }
      }
    } catch (_) {
    } finally {
      bleVideoBusy = false;
    }
  }

  // --- UI Helpers & Action Handlers ---
  function setTemporaryOledMode(mode, headline, durationMs = 3200) {
    state.videoPlaying = false;
    state.oledMode = mode;
    if (headline) document.getElementById('oledHeadline').textContent = headline;
    clearTimeout(state.oledModeTimer);
    if (durationMs > 0) {
      state.oledModeTimer = setTimeout(() => {
        state.oledMode = 'FACE';
        const ex = EXPRESSIONS[state.activeExpr];
        document.getElementById('oledHeadline').textContent = `FACE #${String(ex.id).padStart(2, '0')} • ${ex.name}`;
      }, durationMs);
    }
  }

  function refreshTelemetryUi() {
    const led = document.getElementById('statusLed');
    const stText = document.getElementById('statusText');
    const sub = document.getElementById('telemetrySub');
    const tag = document.getElementById('connModeTag');
    const demoTitle = document.getElementById('demoModeTitle');
    const demoBtn = document.getElementById('btnDemoToggle');

    if (state.bleConnected) {
      led.className = 'led-dot';
      stText.textContent = `CONNECTED • ${state.batteryPct}%`;
      sub.textContent = `${state.batteryMv}mV • LIVE BLE`;
      tag.textContent = 'LIVE BLE';
    } else if (state.demoMode) {
      led.className = 'led-dot demo';
      stText.textContent = `SIMULATED BEAN • ${state.batteryPct}%`;
      sub.textContent = `${state.batteryMv}mV • ${state.rssi}dBm`;
      tag.textContent = 'DEMO ACTIVE';
    } else {
      led.className = 'led-dot offline';
      stText.textContent = 'OFFLINE • READY';
      sub.textContent = '-- mV • -- dBm';
      tag.textContent = 'STANDBY';
    }

    if (demoTitle && demoBtn) {
      demoTitle.textContent = state.demoMode ? '● SIMULATED BEAN (DEMO ACTIVE)' : '○ HARDWARE-FREE DEMO MODE';
      demoTitle.style.color = state.demoMode ? 'var(--emerald)' : 'var(--oled-white)';
      demoBtn.textContent = state.demoMode ? 'STOP DEMO' : 'START DEMO';
      demoBtn.classList.toggle('active', state.demoMode);
    }

    document.getElementById('batPctVal').textContent = state.demoMode || state.bleConnected ? `${state.batteryPct}%` : '--%';
    document.getElementById('batMvVal').textContent = state.demoMode || state.bleConnected ? `${state.batteryMv} mV • 1S LiPo OK` : 'Connect or enable Demo';
    document.getElementById('radarRssiVal').textContent = state.demoMode || state.bleConnected ? `IMMEDIATE • ${state.rssi} dBm` : 'SCANNING...';
  }

  function getParsedChoices() {
    const raw = document.getElementById('decisionInput')?.value || 'Pizza, Boba, Coffee, Movie';
    const arr = raw.split(',').map((s) => s.trim()).filter(Boolean);
    return arr.length ? arr : ['Pizza', 'Boba', 'Coffee'];
  }

  function renderStudioControls() {
    // Packs
    const pWrap = document.getElementById('packChips');
    pWrap.innerHTML = '';
    PACKS.forEach((p) => {
      const b = document.createElement('button');
      b.className = 'chip' + (state.activePack === p.id ? ' active' : '');
      b.textContent = p.name;
      b.onclick = () => {
        haptic(10);
        state.activePack = p.id;
        sendBlePacket(new Uint8Array([OP_SET_PACK, p.id]));
        renderStudioControls();
      };
      pWrap.appendChild(b);
    });

    // Shaders
    const sWrap = document.getElementById('shaderChips');
    sWrap.innerHTML = '';
    SHADERS.forEach((s) => {
      const b = document.createElement('button');
      b.className = 'chip' + (state.activeShader === s.id ? ' active' : '');
      b.textContent = s.name;
      b.onclick = () => {
        haptic(10);
        state.activeShader = s.id;
        document.getElementById('shaderBadge').textContent = s.name;
        sendBlePacket(new Uint8Array([OP_SET_SHADER, s.id, 0]));
        renderStudioControls();
      };
      sWrap.appendChild(b);
    });

    // 20 Expressions Grid
    const grid = document.getElementById('exprGrid');
    grid.innerHTML = '';
    const filtered = EXPRESSIONS.filter((e) => state.activePack === 0 || e.pack === state.activePack);
    filtered.forEach((ex) => {
      const btn = document.createElement('button');
      btn.className = 'expr-btn' + (state.activeExpr === ex.id ? ' active' : '');
      btn.innerHTML = `<span class="glyph">${ex.glyph}</span><span class="ename">${ex.name}</span>`;
      btn.onclick = () => {
        haptic(12);
        if (state.armedStep !== null) {
          state.combos[state.comboSlot][state.armedStep].expr = ex.id;
          state.armedStep = null;
          renderComboSteps();
        }
        selectExpression(ex.id);
      };
      grid.appendChild(btn);
    });

    renderComboSteps();
  }

  let comboTimers = [];
  function cancelComboTimers() {
    comboTimers.forEach((t) => clearTimeout(t));
    comboTimers = [];
  }

  function selectExpression(id) {
    state.activeExpr = id;
    state.videoPlaying = false;
    state.oledMode = 'FACE';
    const ex = EXPRESSIONS[id] || EXPRESSIONS[0];
    document.getElementById('activeFaceLabel').textContent = `#${String(ex.id).padStart(2, '0')} ${ex.name}`;
    document.getElementById('oledHeadline').textContent = `FACE #${String(ex.id).padStart(2, '0')} • ${ex.name}`;
    sendBlePacket(new Uint8Array([OP_SET_MOOD, ex.id]));
    renderStudioControls();
  }

  function renderComboSteps() {
    const row = document.getElementById('comboStepsRow');
    if (!row) return;
    row.innerHTML = '';
    const steps = state.combos[state.comboSlot];
    steps.forEach((st, idx) => {
      const ex = EXPRESSIONS[st.expr] || EXPRESSIONS[0];
      const div = document.createElement('div');
      div.className = 'combo-step' + (state.armedStep === idx ? ' armed' : '');
      div.innerHTML = `<div style="font-size:11px;font-weight:800;color:#FFD5DC;">${ex.glyph}</div>
                       <div style="font-size:9px;color:#A9A19B;margin-top:2px;">${ex.name}</div>
                       <div style="font-size:9px;color:var(--rose);">${st.ms}ms</div>`;
      div.onclick = () => {
        haptic(10);
        state.armedStep = state.armedStep === idx ? null : idx;
        renderComboSteps();
      };
      row.appendChild(div);
    });
  }

  function renderFeatureMatrix() {
    const wrap = document.getElementById('featureMatrixList');
    if (!wrap) return;
    wrap.innerHTML = '';
    let count = 0;
    FEATURES.forEach((f, idx) => {
      const on = state.features[idx];
      if (on) count++;
      const row = document.createElement('div');
      row.className = 'switch-row';
      row.innerHTML = `<div>
          <div style="font-family:var(--mono);font-size:11.5px;font-weight:800;color:var(--oled-white);">${f.title}</div>
          <div style="font-size:10.5px;color:var(--oled-muted);">${f.sub}</div>
        </div>
        <span class="pill-toggle ${on ? 'on' : ''}">${on ? 'ON' : 'OFF'}</span>`;
      row.onclick = () => {
        haptic(10);
        state.features[idx] = !state.features[idx];
        let mask = 0;
        state.features.forEach((v, bit) => { if (v) mask |= (1 << bit); });
        sendBlePacket(new Uint8Array([OP_FEATURE_FLAGS, mask & 0xFF, (mask >> 8) & 0xFF]));
        renderFeatureMatrix();
      };
      wrap.appendChild(row);
    });
    document.getElementById('activeFeatBadge').textContent = `${count}/9 ON`;
  }

  // --- Rotary Jog Wheel Pointer Handling ---
  function initJogWheel() {
    const wheel = document.getElementById('jogWheel');
    const ind = document.getElementById('jogIndicator');
    if (!wheel || !ind) return;
    let dragging = false;
    let lastBucket = Math.floor(state.jogAngle / 18);

    const updateAngleFromEvent = (clientX, clientY) => {
      const rect = wheel.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let deg = Math.atan2(clientY - cy, clientX - cx) * (180 / Math.PI) + 90;
      if (deg < 0) deg += 360;
      state.jogAngle = deg;
      ind.style.transform = `rotate(${deg.toFixed(1)}deg)`;
      const bucket = Math.floor(deg / 18) % 20;
      if (bucket !== lastBucket) {
        lastBucket = bucket;
        haptic(8);
        if (state.jogMode === 'SPINNER') {
          const choices = getParsedChoices();
          state.selectedChoiceIdx = bucket % choices.length;
          const pick = choices[state.selectedChoiceIdx].toUpperCase();
          document.getElementById('jogCenterVal').textContent = pick;
          setTemporaryOledMode('SPINNER', `CHOICE: ${pick}`, 2600);
        } else {
          selectExpression(bucket % 20);
          document.getElementById('jogCenterVal').textContent = EXPRESSIONS[bucket % 20].name;
        }
      }
    };

    ind.style.transform = `rotate(${state.jogAngle}deg)`;
    wheel.addEventListener('pointerdown', (e) => {
      dragging = true;
      wheel.setPointerCapture(e.pointerId);
      updateAngleFromEvent(e.clientX, e.clientY);
    });
    wheel.addEventListener('pointermove', (e) => {
      if (dragging) updateAngleFromEvent(e.clientX, e.clientY);
    });
    wheel.addEventListener('pointerup', () => { dragging = false; });
    wheel.addEventListener('pointercancel', () => { dragging = false; });
  }

  // --- Public App Controller ---
  window.App = {
    switchTab(tab) {
      haptic(10);
      state.tab = tab;
      document.querySelectorAll('.piano-key').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.tab === tab);
      });
      document.querySelectorAll('.tab-panel').forEach((p) => {
        p.classList.toggle('active', p.id === `panel-${tab}`);
      });
      const labels = {
        home: '01 // POOKIE COMPANION • TATAI',
        play: '02 // TACTILE JOG & GAMES',
        studio: '03 // GOTCHA & VIDEO STUDIO',
        safety: '04 // SAFETY & DEMO TELEMETRY'
      };
      document.getElementById('oledChannel').textContent = labels[tab] || labels.home;
    },

    setStudioPro(isPro) {
      haptic(10);
      state.studioPro = !!isPro;
      localStorage.setItem('lb_studio_pro', state.studioPro ? '1' : '0');
      document.getElementById('btnStudioSimple')?.classList.toggle('active', !state.studioPro);
      document.getElementById('btnStudioPro')?.classList.toggle('active', state.studioPro);
      const sub = document.getElementById('studioModeSub');
      if (sub) sub.textContent = state.studioPro ? 'Pro Engineering View (All Controls)' : 'Simple Gift View (Tatai)';
      const srvTile = document.getElementById('studioServerTile');
      if (srvTile) srvTile.style.display = state.studioPro ? 'block' : 'none';
    },

    toggleSkin() {
      haptic(12);
      state.obsidian = !state.obsidian;
      document.body.classList.toggle('skin-obsidian', state.obsidian);
      localStorage.setItem('lb_skin', state.obsidian ? 'obsidian' : 'ceramic');
      document.getElementById('btnSkinToggle').textContent = state.obsidian ? '🌑 SKIN: OBSIDIAN' : '🪨 SKIN: CERAMIC';
    },

    dismissInstallBanner() {
      document.getElementById('a2hsBanner')?.classList.add('hidden');
      localStorage.setItem('lb_hide_a2hs', '1');
    },

    connectWebBle,

    sendHeartbeat() {
      haptic([25, 40, 35]);
      sendBlePacket(new Uint8Array([OP_HEARTBEAT_SEND]));
      setTemporaryOledMode('HEARTBEAT', 'HEARTBEAT SENT ♥', 2400);
      showToast('Heartbeat sent to Tatai\'s Lil Bean ♥');
      if (state.demoMode) {
        setTimeout(() => {
          haptic([30, 50, 30]);
          showToast('♥ Tatai\'s Lil Bean pulsed a Heartbeat back!');
        }, 950);
      }
    },

    onNoteSlotChange() {
      const slot = Number(document.getElementById('noteSlotSelect').value);
      document.getElementById('noteSlotBadge').textContent = `SLOT #0${slot + 1}`;
      document.getElementById('loveNoteInput').value = state.loveNotes[slot] || '';
    },

    syncLoveNote() {
      haptic(15);
      const slot = Number(document.getElementById('noteSlotSelect').value);
      const txt = (document.getElementById('loveNoteInput').value || '').trim() || 'Pretty girl Tatai <3';
      state.loveNotes[slot] = txt;
      localStorage.setItem('lb_notes', JSON.stringify(state.loveNotes));

      const pkt = new Uint8Array(50);
      pkt[0] = OP_SET_LOVE_NOTE;
      pkt[1] = slot;
      const enc = new TextEncoder().encode(txt.slice(0, 47));
      pkt.set(enc, 2);
      sendBlePacket(pkt);

      setTemporaryOledMode('NOTE', `SAVED NOTE #0${slot + 1}`, 3500);
      showToast(`Love Note #0${slot + 1} beamed to OLED!`);
    },

    setJogMode(mode) {
      haptic(10);
      state.jogMode = mode;
      document.getElementById('jogModeSpinner').classList.toggle('active', mode === 'SPINNER');
      document.getElementById('jogModeFaces').classList.toggle('active', mode === 'FACES');
      document.getElementById('jogCenterSub').textContent = mode === 'SPINNER' ? 'CHOICE' : 'FACE';
    },

    spinRandomChoice() {
      haptic([15, 30, 15, 30, 25]);
      const choices = getParsedChoices();
      state.selectedChoiceIdx = Math.floor(Math.random() * choices.length);
      const pick = choices[state.selectedChoiceIdx].toUpperCase();
      document.getElementById('jogCenterVal').textContent = pick;

      // Encode 0x0B packet
      const pkt = new Uint8Array(130);
      pkt[0] = OP_SET_DECISION;
      pkt[1] = Math.min(8, choices.length);
      choices.slice(0, 8).forEach((c, idx) => {
        const b = new TextEncoder().encode(c.slice(0, 15));
        pkt.set(b, 2 + idx * 16);
      });
      sendBlePacket(pkt);

      setTemporaryOledMode('SPINNER', `WINNER: ${pick}`, 3500);
      showToast(`Date Spinner landed on: ${pick}!`);
    },

    pingFind() {
      haptic([40, 40, 40]);
      sendBlePacket(new Uint8Array([OP_PING_FIND]));
      setTemporaryOledMode('PING', 'FIND PING: HERE! <3', 2800);
      showToast('Pinging Lil Bean (chirp + haptic buzz)!');
    },

    toggleNightlight() {
      haptic(15);
      state.nightlight = !state.nightlight;
      state.videoPlaying = false;
      state.oledMode = 'FACE';
      sendBlePacket(new Uint8Array([OP_NIGHTLIGHT, state.nightlight ? 1 : 0]));
      const btn = document.getElementById('btnNightlight');
      btn.textContent = state.nightlight ? '💡 TORCH: ON' : '💡 TORCH: OFF';
      btn.classList.toggle('active', state.nightlight);
      document.getElementById('oledHeadline').textContent = state.nightlight ? '100% OLED TORCH ON' : 'TORCH OFF';
    },

    selectComboSlot(slot) {
      haptic(10);
      state.comboSlot = slot;
      state.armedStep = null;
      document.getElementById('comboSlot0').classList.toggle('active', slot === 0);
      document.getElementById('comboSlot1').classList.toggle('active', slot === 1);
      renderComboSteps();
    },

    previewCombo() {
      haptic(15);
      cancelComboTimers();
      const steps = state.combos[state.comboSlot];
      let delayAcc = 0;
      steps.forEach((st) => {
        comboTimers.push(setTimeout(() => selectExpression(st.expr), delayAcc));
        delayAcc += st.ms;
      });
      showToast('Playing 4-step Gotcha Combo on OLED!');
    },

    saveCombo() {
      haptic(18);
      const steps = state.combos[state.comboSlot];
      // Exact 10-byte OwnerSetComboCmd layout (firmware/include/protocol.h)
      const pkt = new Uint8Array(10);
      pkt[0] = OP_SET_COMBO;
      pkt[1] = state.comboSlot & 1;
      pkt[2] = Math.max(2, Math.min(4, steps.length));
      for (let i = 0; i < 4; i++) {
        pkt[3 + i] = steps[i] ? (steps[i].expr % 20) : 3;
      }
      const avgDur100 = Math.max(3, Math.min(15, Math.round((steps[0]?.ms || 500) / 100)));
      pkt[7] = avgDur100;
      pkt[8] = 0xFF; // COMBO_SHADER_KEEP
      pkt[9] = 0x03; // COMBO_FLAG_PREVIEW | COMBO_FLAG_SAVE_NVS
      sendBlePacket(pkt);
      this.previewCombo();
      showToast(`Combo Slot #${state.comboSlot + 1} saved to NVS (10B)!`);
    },

    toggleServerPreview() {
      haptic(12);
      if (state.oledMode === 'SERVER') {
        state.oledMode = 'FACE';
        document.getElementById('btnSrvPreview').classList.remove('active');
      } else {
        setTemporaryOledMode('SERVER', 'SERVER TRACKER IOT', 0);
        document.getElementById('btnSrvPreview').classList.add('active');
      }
    },

    cycleServerSubpage() {
      haptic(10);
      state.serverSubpage = (state.serverSubpage + 1) % 4;
      setTemporaryOledMode('SERVER', `SERVER PAGE ${state.serverSubpage + 1}/4`, 0);
      document.getElementById('btnSrvPreview').classList.add('active');
    },

    syncServerConfig() {
      haptic(15);
      const ssid = document.getElementById('srvSsid').value.trim();
      const pass = document.getElementById('srvPass').value;
      const host = document.getElementById('srvHost').value.trim();
      const port = Number(document.getElementById('srvPort').value) || 9876;

      if (ssid) {
        // Exact 65-byte OwnerSetWifiCredsCmd: [0x16, ssid[32], pass[32]]
        const wPkt = new Uint8Array(65);
        wPkt[0] = OP_SET_WIFI;
        wPkt.set(new TextEncoder().encode(ssid).subarray(0, 31), 1);
        wPkt.set(new TextEncoder().encode(pass).subarray(0, 31), 33);
        sendBlePacket(wPkt);
      }
      if (host) {
        // Exact 84-byte OwnerSetServerTargetCmd: [0x17, slot, port_lo, port_hi, host[48], token[32]]
        const tPkt = new Uint8Array(84);
        tPkt[0] = OP_SET_SRV_TARGET;
        tPkt[1] = 0;
        tPkt[2] = port & 0xFF;
        tPkt[3] = (port >> 8) & 0xFF;
        tPkt.set(new TextEncoder().encode(host).subarray(0, 47), 4);
        sendBlePacket(tPkt);
      }
      sendBlePacket(new Uint8Array([OP_SET_SRV_MON, 1]));
      setTemporaryOledMode('SERVER', `POLLING ${host}:${port}`, 6000);
      showToast(`Server Tracker synced (${host}:${port})!`);
    },

    loadPresetClip(name) {
      haptic(15);
      cancelComboTimers();
      state.videoTitle = name;
      state.videoFrames = buildPresetFrames(name);
      state.videoIdx = 0;
      state.videoPlaying = true;
      state.oledMode = 'VIDEO';
      clearTimeout(state.oledModeTimer);
      document.getElementById('oledHeadline').textContent = `STREAM: ${name} (1-BIT)`;
      showToast(`Streaming 128×64 1-bit clip: ${name}`);
    },

    async handleMediaFile(ev) {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      cancelComboTimers();
      showToast(`Atkinson-dithering "${file.name}" to 128×64 1-bit...`);
      try {
        const frames = await extractMediaFramesFromFile(file);
        state.videoTitle = file.name.slice(0, 12).toUpperCase();
        state.videoFrames = frames;
        state.videoIdx = 0;
        state.videoPlaying = true;
        state.oledMode = 'VIDEO';
        clearTimeout(state.oledModeTimer);
        document.getElementById('oledHeadline').textContent = `MEDIA: ${state.videoTitle}`;
        showToast(`Loaded ${frames.length} dithered 128×64 frame(s)!`);
      } catch (err) {
        showToast('Could not decode selected media file.');
      }
      ev.target.value = '';
    },

    toggleVideoInvert() {
      haptic(10);
      state.videoInvert = !state.videoInvert;
      const btn = document.getElementById('btnVideoInvert');
      btn.textContent = state.videoInvert ? 'INVERT: ON' : 'INVERT: OFF';
      btn.classList.toggle('active', state.videoInvert);
      if (state.videoFrames.length > 0) {
        state.videoFrames = state.videoFrames.map((xbm) => {
          const copy = new Uint8Array(1024);
          for (let i = 0; i < 1024; i++) copy[i] = (~xbm[i]) & 0xFF;
          return copy;
        });
      }
    },

    toggleVideoPlayback() {
      haptic(12);
      if (state.videoFrames.length === 0) {
        this.loadPresetClip('LOVE_ME_NOT');
        return;
      }
      state.videoPlaying = !state.videoPlaying;
      if (state.videoPlaying) state.oledMode = 'VIDEO';
      document.getElementById('btnVideoPlay').textContent = state.videoPlaying ? '⏸ PAUSE STREAM' : '▶ STREAM / PLAY';
    },

    stopVideoPlayer() {
      haptic(12);
      state.videoPlaying = false;
      state.oledMode = 'FACE';
      document.getElementById('videoClipBadge').textContent = 'IDLE';
      document.getElementById('btnVideoPlay').textContent = '▶ STREAM / PLAY';
      sendBlePacket(new Uint8Array([OP_VIDEO_FRAME, VIDEO_FLAG_CLEAR, 0, 0]));
      showToast('Stopped video stream & restored Gotcha pet face.');
    },

    toggleDemoMode() {
      haptic(15);
      state.demoMode = !state.demoMode;
      refreshTelemetryUi();
      showToast(state.demoMode ? 'Simulated Bean Demo Mode ACTIVE!' : 'Demo Mode paused.');
    },

    previewLostCard() {
      haptic(15);
      setTemporaryOledMode('LOST', 'EMERGENCY LOST SCREEN', 4000);
    },

    syncFinderPhone() {
      haptic(15);
      const ph = (document.getElementById('finderPhoneInput').value || '').trim();
      const pkt = new Uint8Array(21);
      pkt[0] = OP_SET_PHONE;
      pkt.set(new TextEncoder().encode(ph.slice(0, 19)), 1);
      sendBlePacket(pkt);
      setTemporaryOledMode('LOST', `FINDER: ${ph}`, 3500);
      showToast(`Emergency contact synced: ${ph}`);
    },

    toggleSafetyGuard() {
      haptic(20);
      state.safetyGuardOpen = !state.safetyGuardOpen;
      document.getElementById('unpairZone').style.display = state.safetyGuardOpen ? 'block' : 'none';
      document.getElementById('guardTitle').textContent = state.safetyGuardOpen ? '⚠ SAFETY GUARD OPEN' : '🔒 SAFETY GUARD COVER';
      document.getElementById('btnFlipGuard').textContent = state.safetyGuardOpen ? 'CLOSE ▲' : 'FLIP ▼';
    },

    unpairBean() {
      haptic([30, 40, 30]);
      sendBlePacket(new Uint8Array([OP_UNPAIR]));
      state.safetyGuardOpen = false;
      this.toggleSafetyGuard();
      if (state.bleDevice && state.bleDevice.gatt.connected) {
        state.bleDevice.gatt.disconnect();
      }
      showToast('Unpair command (0x03) sent.');
    }
  };

  // --- Boot Initialization ---
  document.addEventListener('DOMContentLoaded', () => {
    if (state.obsidian) {
      document.body.classList.add('skin-obsidian');
      document.getElementById('btnSkinToggle').textContent = '🌑 SKIN: OBSIDIAN';
    }

    // Hide install hint if already running as standalone Home Screen PWA on iOS
    const isStandalone = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
    if (isStandalone || localStorage.getItem('lb_hide_a2hs') === '1') {
      document.getElementById('a2hsBanner')?.classList.add('hidden');
    }

    // Tap OLED directly to cycle expressions when in FACE mode
    document.getElementById('oledTapArea')?.addEventListener('click', () => {
      haptic(10);
      if (state.oledMode === 'FACE') {
        selectExpression((state.activeExpr + 1) % 20);
      } else {
        state.videoPlaying = false;
        state.oledMode = 'FACE';
      }
    });

    // Subtle simulated RSSI jitter in Demo Mode
    setInterval(() => {
      if (state.demoMode && !state.bleConnected) {
        state.rssi = -56 + Math.floor(Math.random() * 7);
        refreshTelemetryUi();
      }
    }, 2500);

    renderStudioControls();
    renderFeatureMatrix();
    initJogWheel();
    App.setStudioPro(state.studioPro);
    refreshTelemetryUi();
    requestAnimationFrame(tickLoop);

    // Register Offline PWA Service Worker
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  });
})();
