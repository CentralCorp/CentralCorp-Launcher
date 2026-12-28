/**
 * Safe runtime renderer for CentralCorp Canva-like UI Builder layouts (v2).
 * Zero innerHTML: all icons, dropdown menus, custom pages, and elements use DOM APIs + textContent.
 * Protects essential launcher controls and mirrors the Studio canvas 1:1.
 */
'use strict';

import { LUCIDE_ICONS } from './lucide-icons.js';

const FONT_STACKS = {
    Poppins: "'Poppins', system-ui, sans-serif",
    Inter: "'Inter', system-ui, sans-serif",
    Roboto: "'Roboto', system-ui, sans-serif",
    'Roboto Mono': "'Roboto Mono', monospace",
    Outfit: "'Outfit', system-ui, sans-serif",
    'Space Grotesk': "'Space Grotesk', system-ui, sans-serif",
    'Plus Jakarta Sans': "'Plus Jakarta Sans', system-ui, sans-serif",
    Montserrat: "'Montserrat', system-ui, sans-serif",
    'Open Sans': "'Open Sans', system-ui, sans-serif",
    Lato: "'Lato', system-ui, sans-serif",
    Nunito: "'Nunito', system-ui, sans-serif",
    Raleway: "'Raleway', system-ui, sans-serif",
    Sora: "'Sora', system-ui, sans-serif",
    Syne: "'Syne', system-ui, sans-serif",
    'DM Sans': "'DM Sans', system-ui, sans-serif",
    Urbanist: "'Urbanist', system-ui, sans-serif",
    Manrope: "'Manrope', system-ui, sans-serif",
    Lexend: "'Lexend', system-ui, sans-serif",
    Rubik: "'Rubik', system-ui, sans-serif",
    'Work Sans': "'Work Sans', system-ui, sans-serif",
    Ubuntu: "'Ubuntu', system-ui, sans-serif",
    'Fira Code': "'Fira Code', monospace",
    'JetBrains Mono': "'JetBrains Mono', monospace",
    Orbitron: "'Orbitron', system-ui, sans-serif",
    Oxanium: "'Oxanium', system-ui, sans-serif",
    Rajdhani: "'Rajdhani', system-ui, sans-serif",
    'Playfair Display': "'Playfair Display', Georgia, serif",
    Merriweather: "'Merriweather', Georgia, serif",
    'Bebas Neue': "'Bebas Neue', system-ui, sans-serif",
    'System UI': 'system-ui, -apple-system, sans-serif',
};

const CUSTOM_FONT_RE = /^[A-Za-z0-9 ]{2,48}$/;

function sanitizeFontName(raw) {
    if (typeof raw !== 'string') return '';
    const clean = raw.trim().replace(/\s+/g, ' ');
    return CUSTOM_FONT_RE.test(clean) ? clean : '';
}

function loadGoogleFont(fontName) {
    const clean = sanitizeFontName(fontName);
    if (!clean || clean === 'System UI') return '';
    // Poppins is already bundled locally in the launcher & preview
    if (clean === 'Poppins') return FONT_STACKS.Poppins;
    if (typeof document !== 'undefined' && document.head) {
        const key = clean.toLowerCase();
        if (!document.head.querySelector(`link[data-cc-gfont="${CSS.escape(key)}"]`)) {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.dataset.ccGfont = key;
            const familyParam = encodeURIComponent(clean).replace(/%20/g, '+');
            link.href = `https://fonts.googleapis.com/css2?family=${familyParam}:wght@400;500;600;700;800&display=swap`;
            document.head.appendChild(link);
        }
    }
    return FONT_STACKS[clean] || `'${clean}', system-ui, sans-serif`;
}

function resolveFontStack(styleOrTheme) {
    const custom = sanitizeFontName(styleOrTheme?.custom_font || '');
    if (custom) {
        return loadGoogleFont(custom);
    }
    const fam = styleOrTheme?.font_family || '';
    if (fam && FONT_STACKS[fam]) {
        return loadGoogleFont(fam) || FONT_STACKS[fam];
    }
    return '';
}

const CORE_SVG_ICONS = {
    play: { fill: true, els: [['polygon', { points: '6 4 20 12 6 20 6 4' }]] },
    settings: { els: [['circle', { cx: 12, cy: 12, r: 3 }], ['path', { d: 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z' }]] },
    layers: { els: [['polygon', { points: '12 2 2 7 12 12 22 7 12 2' }], ['polyline', { points: '2 17 12 22 22 17' }], ['polyline', { points: '2 12 12 17 22 12' }]] },
    user: { els: [['circle', { cx: 12, cy: 8, r: 4 }], ['path', { d: 'M4 20c0-4 3.6-7 8-7s8 3 8 7' }]] },
    login: { els: [['path', { d: 'M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4' }], ['polyline', { points: '10 17 15 12 10 7' }], ['line', { x1: 15, y1: 12, x2: 3, y2: 12 }]] },
    microsoft: { rawColor: true, els: [['rect', { x: 2, y: 2, width: 9.5, height: 9.5, fill: '#f25022' }], ['rect', { x: 12.5, y: 2, width: 9.5, height: 9.5, fill: '#7fba00' }], ['rect', { x: 2, y: 12.5, width: 9.5, height: 9.5, fill: '#00a4ef' }], ['rect', { x: 12.5, y: 12.5, width: 9.5, height: 9.5, fill: '#ffb900' }]] },
    home: { els: [['path', { d: 'M3 10.5 12 3l9 7.5' }], ['path', { d: 'M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5' }]] },
    info: { els: [['circle', { cx: 12, cy: 12, r: 10 }], ['line', { x1: 12, y1: 16, x2: 12, y2: 12 }], ['circle', { cx: 12, cy: 8, r: 0.8, fill: 'currentColor' }]] },
    book: { els: [['path', { d: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20' }], ['path', { d: 'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z' }]] },
    star: { els: [['polygon', { points: '12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2' }]] },
    gift: { els: [['rect', { x: 3, y: 8, width: 18, height: 4, rx: 1 }], ['path', { d: 'M12 8v13' }], ['path', { d: 'M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7' }], ['path', { d: 'M7.5 8a2.5 2.5 0 1 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5' }]] },
    shield: { els: [['path', { d: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z' }]] },
    globe: { els: [['circle', { cx: 12, cy: 12, r: 10 }], ['line', { x1: 2, y1: 12, x2: 22, y2: 12 }], ['path', { d: 'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z' }]] },
    video: { els: [['rect', { x: 2, y: 6, width: 15, height: 12, rx: 2 }], ['polygon', { points: '23 7 17 12 23 17 23 7' }]] },
    image: { els: [['rect', { x: 3, y: 3, width: 18, height: 18, rx: 2 }], ['circle', { cx: 8.5, cy: 8.5, r: 1.5 }], ['polyline', { points: '21 15 16 10 5 21' }]] },
    heart: { els: [['path', { d: 'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z' }]] },
    trophy: { els: [['path', { d: 'M6 9H4a2 2 0 0 1-2-2V5h4' }], ['path', { d: 'M18 9h2a2 2 0 0 0 2-2V5h-4' }], ['path', { d: 'M12 17v4' }], ['path', { d: 'M8 21h8' }], ['path', { d: 'M6 4h12v6a6 6 0 0 1-12 0V4z' }]] },
    calendar: { els: [['rect', { x: 3, y: 4, width: 18, height: 18, rx: 2 }], ['line', { x1: 16, y1: 2, x2: 16, y2: 6 }], ['line', { x1: 8, y1: 2, x2: 8, y2: 6 }], ['line', { x1: 3, y1: 10, x2: 21, y2: 10 }]] },
    megaphone: { els: [['path', { d: 'm3 11 18-5v12L3 14v-3z' }], ['path', { d: 'M11.6 16.8a3 3 0 1 1-5.8-1.6' }]] },
    users: { els: [['path', { d: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' }], ['circle', { cx: 9, cy: 7, r: 4 }], ['path', { d: 'M22 21v-2a4 4 0 0 0-3-3.87' }], ['path', { d: 'M16 3.13a4 4 0 0 1 0 7.75' }]] },
    compass: { els: [['circle', { cx: 12, cy: 12, r: 10 }], ['polygon', { points: '16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76' }]] },
    sparkles: { els: [['path', { d: 'm12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3z' }]] },
    'file-text': { els: [['path', { d: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z' }], ['polyline', { points: '14 2 14 8 20 8' }], ['line', { x1: 8, y1: 13, x2: 16, y2: 13 }], ['line', { x1: 8, y1: 17, x2: 14, y2: 17 }]] },
    link: { els: [['path', { d: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71' }], ['path', { d: 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71' }]] },
    menu: { els: [['line', { x1: 3, y1: 6, x2: 21, y2: 6 }], ['line', { x1: 3, y1: 12, x2: 21, y2: 12 }], ['line', { x1: 3, y1: 18, x2: 21, y2: 18 }]] },
    'chevron-down': { els: [['polyline', { points: '6 9 12 15 18 9' }]] },
    discord: { fill: true, els: [['path', { d: 'M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.865-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z' }]] },
    'shopping-cart': { els: [['circle', { cx: 9, cy: 21, r: 1 }], ['circle', { cx: 20, cy: 21, r: 1 }], ['path', { d: 'M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6' }]] },
    wallet: { els: [['path', { d: 'M20 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z' }], ['path', { d: 'M16 14h2' }], ['path', { d: 'M2 10h20' }]] },
    map: { els: [['polygon', { points: '1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6' }], ['line', { x1: 8, y1: 2, x2: 8, y2: 18 }], ['line', { x1: 16, y1: 6, x2: 16, y2: 22 }]] },
    'help-circle': { els: [['circle', { cx: 12, cy: 12, r: 10 }], ['path', { d: 'M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3' }], ['circle', { cx: 12, cy: 17, r: 0.8, fill: 'currentColor' }]] },
    download: { els: [['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }], ['polyline', { points: '7 10 12 15 17 10' }], ['line', { x1: 12, y1: 15, x2: 12, y2: 3 }]] },
    'external-link': { els: [['path', { d: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6' }], ['polyline', { points: '15 3 21 3 21 9' }], ['line', { x1: 10, y1: 14, x2: 21, y2: 3 }]] },
    sword: { els: [['polyline', { points: '14.5 17.5 3 6 3 3 6 3 17.5 14.5' }], ['line', { x1: 13, y1: 19, x2: 19, y2: 13 }], ['line', { x1: 16, y1: 16, x2: 20, y2: 20 }], ['line', { x1: 19, y1: 21, x2: 21, y2: 19 }]] },
    pickaxe: { els: [['path', { d: 'M14 4l6 6' }], ['path', { d: 'M3 21l9-9' }], ['path', { d: 'M12.5 5.5C15 3 19 3 21 5c-2 2-2 6-4.5 8.5' }], ['path', { d: 'M15 3l6 6' }]] },
    crown: { els: [['polygon', { points: '2 18 4 7 9 12 12 5 15 12 20 7 22 18 2 18' }]] },
    bell: { els: [['path', { d: 'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9' }], ['path', { d: 'M13.73 21a2 2 0 0 1-3.46 0' }]] },
    lock: { els: [['rect', { x: 3, y: 11, width: 18, height: 11, rx: 2 }], ['path', { d: 'M7 11V7a5 5 0 0 1 10 0v4' }]] },
    mail: { els: [['rect', { x: 2, y: 4, width: 20, height: 16, rx: 2 }], ['polyline', { points: '22 6 12 13 2 6' }]] },
    terminal: { els: [['polyline', { points: '4 17 10 11 4 5' }], ['line', { x1: 12, y1: 19, x2: 20, y2: 19 }]] },
    folder: { els: [['path', { d: 'M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z' }]] },
    refresh: { els: [['polyline', { points: '23 4 23 10 17 10' }], ['polyline', { points: '1 20 1 14 7 14' }], ['path', { d: 'M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15' }]] },
    save: { els: [['path', { d: 'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z' }], ['polyline', { points: '17 21 17 13 7 13 7 21' }], ['polyline', { points: '7 3 7 8 15 8' }]] },
    tshirt: { els: [['path', { d: 'M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z' }]] },
    minus: { els: [['rect', { x: 4, y: 15, width: 16, height: 3, rx: 1.5, fill: 'currentColor', stroke: 'none' }]] },
    'x-circle': { els: [['circle', { cx: 12, cy: 12, r: 9.5 }], ['line', { x1: 15, y1: 9, x2: 9, y2: 15 }], ['line', { x1: 9, y1: 9, x2: 15, y2: 15 }]] },
    restore: { els: [['rect', { x: 4, y: 8, width: 12, height: 12, rx: 2 }], ['path', { d: 'M8 8V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2' }]] },
    upload: { els: [['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }], ['polyline', { points: '17 8 12 3 7 8' }], ['line', { x1: 12, y1: 3, x2: 12, y2: 15 }]] },
    'cloud-upload': { els: [['polyline', { points: '16 16 12 12 8 16' }], ['line', { x1: 12, y1: 12, x2: 12, y2: 21 }], ['path', { d: 'M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3' }]] },
    trash: { els: [['polyline', { points: '3 6 5 6 21 6' }], ['path', { d: 'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6' }], ['path', { d: 'M10 11v6' }], ['path', { d: 'M14 11v6' }], ['path', { d: 'M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2' }]] },
    edit: { els: [['path', { d: 'M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7' }], ['path', { d: 'M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z' }]] },
    plus: { els: [['line', { x1: 12, y1: 5, x2: 12, y2: 19 }], ['line', { x1: 5, y1: 12, x2: 19, y2: 12 }]] },
    'plus-circle': { els: [['circle', { cx: 12, cy: 12, r: 10 }], ['line', { x1: 12, y1: 8, x2: 12, y2: 16 }], ['line', { x1: 8, y1: 12, x2: 16, y2: 12 }]] },
    check: { els: [['polyline', { points: '20 6 9 17 4 12' }]] },
    'check-circle': { els: [['path', { d: 'M22 11.08V12a10 10 0 1 1-5.93-9.14' }], ['polyline', { points: '22 4 12 14.01 9 11.01' }]] },
    x: { els: [['line', { x1: 18, y1: 6, x2: 6, y2: 18 }], ['line', { x1: 6, y1: 6, x2: 18, y2: 18 }]] },
    'alert-triangle': { els: [['path', { d: 'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z' }], ['line', { x1: 12, y1: 9, x2: 12, y2: 13 }], ['circle', { cx: 12, cy: 17, r: 0.7, fill: 'currentColor' }]] },
    'alert-circle': { els: [['circle', { cx: 12, cy: 12, r: 10 }], ['line', { x1: 12, y1: 8, x2: 12, y2: 12 }], ['circle', { cx: 12, cy: 16, r: 0.7, fill: 'currentColor' }]] },
    ban: { els: [['circle', { cx: 12, cy: 12, r: 10 }], ['line', { x1: 4.93, y1: 4.93, x2: 19.07, y2: 19.07 }]] },
    eye: { els: [['path', { d: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z' }], ['circle', { cx: 12, cy: 12, r: 3 }]] },
    'eye-off': { els: [['path', { d: 'M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94' }], ['path', { d: 'M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19' }], ['line', { x1: 1, y1: 1, x2: 23, y2: 23 }]] },
    key: { els: [['path', { d: 'm21 2-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0 3 3L22 7l-3-3m-3.5 3.5L19 4' }]] },
    unlock: { els: [['rect', { x: 3, y: 11, width: 18, height: 11, rx: 2 }], ['path', { d: 'M7 11V7a5 5 0 0 1 9.9-1' }]] },
    'log-out': { els: [['path', { d: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4' }], ['polyline', { points: '16 17 21 12 16 7' }], ['line', { x1: 21, y1: 12, x2: 9, y2: 12 }]] },
    search: { els: [['circle', { cx: 11, cy: 11, r: 8 }], ['line', { x1: 21, y1: 21, x2: 16.65, y2: 16.65 }]] },
    sliders: { els: [['line', { x1: 4, y1: 21, x2: 4, y2: 14 }], ['line', { x1: 4, y1: 10, x2: 4, y2: 3 }], ['line', { x1: 12, y1: 21, x2: 12, y2: 12 }], ['line', { x1: 12, y1: 8, x2: 12, y2: 3 }], ['line', { x1: 20, y1: 21, x2: 20, y2: 16 }], ['line', { x1: 20, y1: 12, x2: 20, y2: 3 }], ['line', { x1: 1, y1: 14, x2: 7, y2: 14 }], ['line', { x1: 9, y1: 8, x2: 15, y2: 8 }], ['line', { x1: 17, y1: 16, x2: 23, y2: 16 }]] },
    palette: { els: [['circle', { cx: 13.5, cy: 6.5, r: 0.7, fill: 'currentColor' }], ['circle', { cx: 17.5, cy: 10.5, r: 0.7, fill: 'currentColor' }], ['circle', { cx: 8.5, cy: 7.5, r: 0.7, fill: 'currentColor' }], ['circle', { cx: 6.5, cy: 12.5, r: 0.7, fill: 'currentColor' }], ['path', { d: 'M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z' }]] },
    brush: { els: [['path', { d: 'm9.06 11.9 8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08' }], ['path', { d: 'M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z' }]] },
    wand: { els: [['path', { d: 'm15 4-1 1 4 4 1-1a2.83 2.83 0 0 0-4-4z' }], ['path', { d: 'm13 6-9.5 9.5a2.12 2.12 0 0 0 3 3L16 9' }], ['path', { d: 'M5 3v4M3 5h4M19 15v4M17 17h4' }]] },
    zap: { els: [['polygon', { points: '13 2 3 14 12 14 11 22 21 10 12 10 13 2' }]] },
    flame: { els: [['path', { d: 'M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z' }]] },
    snowflake: { els: [['line', { x1: 2, y1: 12, x2: 22, y2: 12 }], ['line', { x1: 12, y1: 2, x2: 12, y2: 22 }], ['path', { d: 'm20 16-4-4 4-4' }], ['path', { d: 'm4 8 4 4-4 4' }], ['path', { d: 'm16 4-4 4-4-4' }], ['path', { d: 'm8 20 4-4 4 4' }]] },
    sun: { els: [['circle', { cx: 12, cy: 12, r: 5 }], ['line', { x1: 12, y1: 1, x2: 12, y2: 3 }], ['line', { x1: 12, y1: 21, x2: 12, y2: 23 }], ['line', { x1: 4.22, y1: 4.22, x2: 5.64, y2: 5.64 }], ['line', { x1: 18.36, y1: 18.36, x2: 19.78, y2: 19.78 }], ['line', { x1: 1, y1: 12, x2: 3, y2: 12 }], ['line', { x1: 21, y1: 12, x2: 23, y2: 12 }], ['line', { x1: 4.22, y1: 19.78, x2: 5.64, y2: 18.36 }], ['line', { x1: 18.36, y1: 5.64, x2: 19.78, y2: 4.22 }]] },
    moon: { els: [['path', { d: 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z' }]] },
    music: { els: [['path', { d: 'M9 18V5l12-2v13' }], ['circle', { cx: 6, cy: 18, r: 3 }], ['circle', { cx: 18, cy: 16, r: 3 }]] },
    headphones: { els: [['path', { d: 'M3 18v-6a9 9 0 0 1 18 0v6' }], ['path', { d: 'M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z' }]] },
    mic: { els: [['path', { d: 'M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z' }], ['path', { d: 'M19 10v2a7 7 0 0 1-14 0v-2' }], ['line', { x1: 12, y1: 19, x2: 12, y2: 23 }], ['line', { x1: 8, y1: 23, x2: 16, y2: 23 }]] },
    volume: { els: [['polygon', { points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5' }], ['path', { d: 'M15.54 8.46a5 5 0 0 1 0 7.07' }], ['path', { d: 'M19.07 4.93a10 10 0 0 1 0 14.14' }]] },
    camera: { els: [['path', { d: 'M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z' }], ['circle', { cx: 12, cy: 13, r: 4 }]] },
    monitor: { els: [['rect', { x: 2, y: 3, width: 20, height: 14, rx: 2 }], ['line', { x1: 8, y1: 21, x2: 16, y2: 21 }], ['line', { x1: 12, y1: 17, x2: 12, y2: 21 }]] },
    smartphone: { els: [['rect', { x: 5, y: 2, width: 14, height: 20, rx: 2 }], ['line', { x1: 12, y1: 18, x2: 12.01, y2: 18 }]] },
    laptop: { els: [['path', { d: 'M20 16V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9' }], ['path', { d: 'M2 16h20l-1.5 3h-17z' }]] },
    cpu: { els: [['rect', { x: 4, y: 4, width: 16, height: 16, rx: 2 }], ['rect', { x: 9, y: 9, width: 6, height: 6 }], ['path', { d: 'M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3' }]] },
    'hard-drive': { els: [['line', { x1: 22, y1: 12, x2: 2, y2: 12 }], ['path', { d: 'M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z' }], ['circle', { cx: 6, cy: 16, r: 0.7, fill: 'currentColor' }], ['circle', { cx: 10, cy: 16, r: 0.7, fill: 'currentColor' }]] },
    database: { els: [['ellipse', { cx: 12, cy: 5, rx: 9, ry: 3 }], ['path', { d: 'M21 12c0 1.66-4 3-9 3s-9-1.34-9-3' }], ['path', { d: 'M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5' }]] },
    wifi: { els: [['path', { d: 'M5 12.55a11 11 0 0 1 14.08 0' }], ['path', { d: 'M1.42 9a16 16 0 0 1 21.16 0' }], ['path', { d: 'M8.53 16.11a6 6 0 0 1 6.95 0' }], ['circle', { cx: 12, cy: 20, r: 0.8, fill: 'currentColor' }]] },
    server: { els: [['rect', { x: 2, y: 2, width: 20, height: 8, rx: 2 }], ['rect', { x: 2, y: 14, width: 20, height: 8, rx: 2 }], ['circle', { cx: 6, cy: 6, r: 0.7, fill: 'currentColor' }], ['circle', { cx: 6, cy: 18, r: 0.7, fill: 'currentColor' }]] },
    package: { els: [['path', { d: 'm7.5 4.27 9 5.15' }], ['path', { d: 'M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z' }], ['path', { d: 'm3.3 7 8.7 5 8.7-5' }], ['path', { d: 'M12 22V12' }]] },
    box: { els: [['path', { d: 'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z' }], ['polyline', { points: '3.27 6.96 12 12.01 20.73 6.96' }], ['line', { x1: 12, y1: 22.08, x2: 12, y2: 12 }]] },
    archive: { els: [['polyline', { points: '21 8 21 21 3 21 3 8' }], ['rect', { x: 1, y: 3, width: 22, height: 5 }], ['line', { x1: 10, y1: 12, x2: 14, y2: 12 }]] },
    bookmark: { els: [['path', { d: 'm19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z' }]] },
    flag: { els: [['path', { d: 'M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z' }], ['line', { x1: 4, y1: 22, x2: 4, y2: 15 }]] },
    tag: { els: [['path', { d: 'M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z' }], ['circle', { cx: 7, cy: 7, r: 0.8, fill: 'currentColor' }]] },
    award: { els: [['circle', { cx: 12, cy: 8, r: 6 }], ['path', { d: 'M15.477 12.89 17 22l-5-3-5 3 1.523-9.11' }]] },
    gem: { els: [['polygon', { points: '6 3 18 3 22 9 12 22 2 9 6 3' }], ['polyline', { points: '2 9 22 9' }], ['polyline', { points: '12 22 8 9 12 3 16 9 12 22' }]] },
    coins: { els: [['circle', { cx: 8, cy: 8, r: 6 }], ['path', { d: 'M18.09 10.37A6 6 0 1 1 10.34 18' }], ['path', { d: 'M7 6h1v4' }]] },
    rocket: { els: [['path', { d: 'M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z' }], ['path', { d: 'm12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z' }], ['path', { d: 'M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0' }], ['path', { d: 'M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5' }]] },
    gamepad: { els: [['rect', { x: 2, y: 6, width: 20, height: 12, rx: 2 }], ['path', { d: 'M6 12h4M8 10v4' }], ['circle', { cx: 15, cy: 13, r: 0.8, fill: 'currentColor' }], ['circle', { cx: 18, cy: 11, r: 0.8, fill: 'currentColor' }]] },
    dice: { els: [['rect', { x: 3, y: 3, width: 18, height: 18, rx: 2 }], ['circle', { cx: 8.5, cy: 8.5, r: 0.9, fill: 'currentColor' }], ['circle', { cx: 15.5, cy: 8.5, r: 0.9, fill: 'currentColor' }], ['circle', { cx: 12, cy: 12, r: 0.9, fill: 'currentColor' }], ['circle', { cx: 8.5, cy: 15.5, r: 0.9, fill: 'currentColor' }], ['circle', { cx: 15.5, cy: 15.5, r: 0.9, fill: 'currentColor' }]] },
    target: { els: [['circle', { cx: 12, cy: 12, r: 10 }], ['circle', { cx: 12, cy: 12, r: 6 }], ['circle', { cx: 12, cy: 12, r: 2 }]] },
    smile: { els: [['circle', { cx: 12, cy: 12, r: 10 }], ['path', { d: 'M8 14s1.5 2 4 2 4-2 4-2' }], ['circle', { cx: 9, cy: 9, r: 0.8, fill: 'currentColor' }], ['circle', { cx: 15, cy: 9, r: 0.8, fill: 'currentColor' }]] },
    'message-circle': { els: [['path', { d: 'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z' }]] },
    share: { els: [['circle', { cx: 18, cy: 5, r: 3 }], ['circle', { cx: 6, cy: 12, r: 3 }], ['circle', { cx: 18, cy: 19, r: 3 }], ['line', { x1: 8.59, y1: 13.51, x2: 15.42, y2: 17.49 }], ['line', { x1: 15.41, y1: 6.51, x2: 8.59, y2: 10.49 }]] },
    copy: { els: [['rect', { x: 9, y: 9, width: 13, height: 13, rx: 2 }], ['path', { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' }]] },
    clock: { els: [['circle', { cx: 12, cy: 12, r: 10 }], ['polyline', { points: '12 6 12 12 16 14' }]] },
    hourglass: { els: [['path', { d: 'M5 22h14M5 2h14' }], ['path', { d: 'M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22' }], ['path', { d: 'M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2' }]] },
    power: { els: [['path', { d: 'M18.36 6.64a9 9 0 1 1-12.73 0' }], ['line', { x1: 12, y1: 2, x2: 12, y2: 12 }]] },
    pause: { els: [['rect', { x: 6, y: 4, width: 4, height: 16 }], ['rect', { x: 14, y: 4, width: 4, height: 16 }]] },
    'chevron-up': { els: [['polyline', { points: '18 15 12 9 6 15' }]] },
    'chevron-left': { els: [['polyline', { points: '15 18 9 12 15 6' }]] },
    'chevron-right': { els: [['polyline', { points: '9 18 15 12 9 6' }]] },
    'arrow-left': { els: [['line', { x1: 19, y1: 12, x2: 5, y2: 12 }], ['polyline', { points: '12 19 5 12 12 5' }]] },
    'arrow-right': { els: [['line', { x1: 5, y1: 12, x2: 19, y2: 12 }], ['polyline', { points: '12 5 19 12 12 19' }]] },
    'arrow-up': { els: [['line', { x1: 12, y1: 19, x2: 12, y2: 5 }], ['polyline', { points: '5 12 12 5 19 12' }]] },
    'arrow-down': { els: [['line', { x1: 12, y1: 5, x2: 12, y2: 19 }], ['polyline', { points: '19 12 12 19 5 12' }]] },
    list: { els: [['line', { x1: 8, y1: 6, x2: 21, y2: 6 }], ['line', { x1: 8, y1: 12, x2: 21, y2: 12 }], ['line', { x1: 8, y1: 18, x2: 21, y2: 18 }], ['circle', { cx: 3.5, cy: 6, r: 0.7, fill: 'currentColor' }], ['circle', { cx: 3.5, cy: 12, r: 0.7, fill: 'currentColor' }], ['circle', { cx: 3.5, cy: 18, r: 0.7, fill: 'currentColor' }]] },
    grid: { els: [['rect', { x: 3, y: 3, width: 7, height: 7 }], ['rect', { x: 14, y: 3, width: 7, height: 7 }], ['rect', { x: 14, y: 14, width: 7, height: 7 }], ['rect', { x: 3, y: 14, width: 7, height: 7 }]] },
    layout: { els: [['rect', { x: 3, y: 3, width: 18, height: 18, rx: 2 }], ['line', { x1: 3, y1: 9, x2: 21, y2: 9 }], ['line', { x1: 9, y1: 21, x2: 9, y2: 9 }]] },
    youtube: { fill: true, els: [['path', { d: 'M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z' }]] },
    twitch: { els: [['path', { d: 'M21 2H3v16h5v4l4-4h5l4-4V2z' }], ['line', { x1: 11, y1: 7, x2: 11, y2: 11 }], ['line', { x1: 16, y1: 7, x2: 16, y2: 11 }]] },
    github: { fill: true, els: [['path', { d: 'M12 .5C5.73.5.5 5.73.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.55 0-.27-.01-1.17-.02-2.12-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.19-3.08-.12-.29-.52-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11.1 11.1 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.58.23 2.75.11 3.04.74.8 1.19 1.83 1.19 3.08 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.06.78 2.13 0 1.54-.01 2.78-.01 3.16 0 .31.21.67.8.55C20.21 21.39 23.5 17.08 23.5 12 23.5 5.73 18.27.5 12 .5z' }]] },
};

const SVG_ICONS = { ...LUCIDE_ICONS, ...CORE_SVG_ICONS };

const DEFAULT_SYSTEM_ICONS = {
    instance_selector: 'layers',
    play_button: 'play',
    settings_button: 'settings',
    login_header: 'user',
    login_button: 'login',
    login_microsoft_section: 'microsoft',
    settings_accounts_tab: 'user',
    settings_ram_tab: 'terminal',
    settings_launch_tab: 'play',
    settings_mods_tab: 'layers',
    settings_skin_tab: 'tshirt',
    settings_lang_tab: 'globe',
    settings_logs_tab: 'file-text',
    settings_logs_refresh_btn: 'refresh',
    settings_logs_send_btn: 'send',
    settings_save_tab: 'save',
    settings_add_account_btn: 'user',
    settings_launch_close: 'minus',
    settings_launch_close_all: 'x-circle',
    settings_launch_open: 'restore',
    settings_skin_dropzone: 'cloud-upload',
    settings_lang_selector: 'globe',
};

const SHADOW_MAP = {
    none: 'none',
    soft: '0 8px 24px rgba(0, 0, 0, 0.28)',
    strong: '0 14px 38px rgba(0, 0, 0, 0.48)',
    glow: '0 0 22px var(--accent-color-glow, rgba(0, 189, 122, 0.42))',
};

const HOME_SELECTOR_MAP = {
    player_avatar: '.player-avatar-wrapper',
    player_role: '.player-role',
    player_money: '.player-monnaie',
    instance_selector: '#instance-selector-wrapper',
    play_button: '#play-btn',
    settings_button: '#settings-btn',
    news_section: '.news-section',
    maintenance_notice: '#maintenance-notice',
    server_status: '.info-section .server',
    video_widget: '.ytb-container',
    advert_banner: '#advert-banner',
};

const LOGIN_SELECTOR_MAP = {
    login_card: '.panel.login .login-card-main',
    login_header: '.login-header',
    login_info: '#info-login',
    login_azuriom_form: '#azuriom-auth-section',
    login_username_field: '#login-username-group',
    login_password_field: '#login-password-group',
    login_button: '#login-btn',
    login_auth_divider: '#auth-divider',
    login_microsoft_desc: '#microsoft-auth-desc',
    login_microsoft_section: '#microsoft-auth-section',
    login_forgot_link: '#password-reset-link',
    login_register_link: '#new-user-link',
    login_cancel_btn: '#cancel-login-btn',
};

const SETTINGS_SELECTOR_MAP = {
    settings_sidebar: '.panel.settings .tabs-settings-btn',
    settings_accounts_tab: '#accounts-tab',
    settings_ram_tab: '#ram-tab',
    settings_launch_tab: '#launch-tab',
    settings_mods_tab: '#mods-tab',
    settings_skin_tab: '#skin-tab',
    settings_lang_tab: '#lang-tab',
    settings_logs_tab: '#logs-tab',
    settings_save_tab: '#save-tab',
    settings_add_account_btn: '#add-account-btn',
    settings_accounts_panel: { selector: '.panel.settings .tabs-settings-content', index: 0 },
    settings_ram_title: '#ram-title',
    settings_ram_info: '#ram-info',
    settings_ram_slider: '.panel.settings .memory-slider',
    settings_ram_stats: '.panel.settings .ram-info-block',
    settings_ram_panel: { selector: '.panel.settings .tabs-settings-content', index: 1 },
    settings_launch_title: '#launch-title',
    settings_launch_options: '.panel.settings .launch-options-container',
    settings_launch_close: '#launch-opt-close',
    settings_launch_close_all: '#launch-opt-close-all',
    settings_launch_open: '#launch-opt-open',
    settings_launch_panel: { selector: '.panel.settings .tabs-settings-content', index: 2 },
    settings_mods_title: '#mods-title',
    settings_mods_info: '#mods-info',
    settings_mods_list: '#mods-list',
    settings_mods_panel: { selector: '.panel.settings .tabs-settings-content', index: 3 },
    settings_skin_title: '#skin-title',
    settings_skin_viewer: '.panel.settings .skin-preview-container',
    settings_skin_dropzone: '#skinUploadContainer',
    settings_capes_section: '#capesSection',
    settings_skin_panel: { selector: '.panel.settings .tabs-settings-content', index: 4 },
    settings_lang_title: '#lang-title',
    settings_lang_selector: '#lang-selector-card',
    settings_lang_panel: { selector: '.panel.settings .tabs-settings-content', index: 5 },
    settings_logs_title: '#logs-title',
    settings_logs_info: '#logs-info',
    settings_logs_viewer: '#logs-viewer',
    settings_logs_refresh_btn: '#logs-refresh-btn',
    settings_logs_send_btn: '#logs-send-btn',
    settings_logs_report_id: '#logs-report-id',
    settings_logs_panel: { selector: '.panel.settings .tabs-settings-content', index: 6 },
};

const NON_HIDEABLE_IDS = new Set([
    'instance_selector',
    'play_button',
    'settings_button',
    'login_card',
    'login_azuriom_form',
    'login_username_field',
    'login_password_field',
    'login_button',
    'login_microsoft_section',
    'login_forgot_link',
    'login_register_link',
    'login_cancel_btn',
    'settings_accounts_tab',
    'settings_lang_tab',
    'settings_save_tab',
    'settings_lang_selector',
    'settings_lang_panel',
]);

let dropdownDismissBound = false;
let currentUiLang = 'en';
const originalMounts = new WeakMap();
let settingsTabObserver = null;
let accountsObserver = null;
let lastAccountsPanelItem = null;
const lazyStyleObservers = new Map();

function rememberOriginalMount(node) {
    if (node && !originalMounts.has(node) && node.parentNode) {
        originalMounts.set(node, { parent: node.parentNode, next: node.nextSibling, placeholder: null });
    }
}

function ensureFlowPlaceholder(node) {
    const info = node && originalMounts.get(node);
    if (!info || info.placeholder || !node.parentNode || node.parentNode !== info.parent) return;
    if (typeof node.closest === 'function') {
        const panel = node.closest('.panel');
        if (panel && !panel.classList.contains('active') && getComputedStyle(panel).display === 'none') {
            return;
        }
    }
    const rect = node.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const cs = typeof getComputedStyle === 'function' ? getComputedStyle(node) : null;
    const ph = document.createElement('div');
    ph.className = 'cc-flow-placeholder';
    ph.setAttribute('aria-hidden', 'true');
    ph.style.width = `${rect.width}px`;
    ph.style.height = `${rect.height}px`;
    if (cs) {
        ph.style.marginTop = cs.marginTop;
        ph.style.marginRight = cs.marginRight;
        ph.style.marginBottom = cs.marginBottom;
        ph.style.marginLeft = cs.marginLeft;
    }
    info.parent.insertBefore(ph, node);
    info.placeholder = ph;
}

function restoreOriginalMount(node) {
    const info = node && originalMounts.get(node);
    if (!info || !info.parent || !info.parent.isConnected) return;
    if (
        node.classList?.contains('tab-btn-css') &&
        info.parent.classList?.contains('tabs-settings-btn') &&
        info.parent.classList?.contains('cc-layout-free-el')
    ) {
        const settingsContent = info.parent.closest('.settings-content');
        if (settingsContent) {
            let floatRail = settingsContent.querySelector('.cc-settings-tabs-float');
            if (!floatRail) {
                floatRail = document.createElement('div');
                floatRail.className = 'cc-settings-tabs-float';
                settingsContent.appendChild(floatRail);
            }
            if (node.parentNode !== floatRail) floatRail.appendChild(node);
            return;
        }
    }
    if (info.placeholder) {
        if (info.placeholder.parentNode === info.parent) {
            info.parent.insertBefore(node, info.placeholder);
        }
        info.placeholder.remove();
        info.placeholder = null;
        return;
    }
    if (node.parentNode === info.parent) return;
    if (info.next && info.next.parentNode === info.parent) {
        info.parent.insertBefore(node, info.next);
    } else {
        info.parent.appendChild(node);
    }
}

function stampSettingsPanelIndices(settingsContent) {
    if (!settingsContent) return;
    Array.from(settingsContent.querySelectorAll('.tabs-settings-content')).forEach((panel, idx) => {
        if (!panel.dataset.ccOrigTabIndex) {
            panel.dataset.ccOrigTabIndex = String(idx);
        }
    });
}

function getSettingsPanelIndex(settingsContent, panel) {
    if (!settingsContent || !panel) return -1;
    stampSettingsPanelIndices(settingsContent);
    const raw = panel.dataset.ccOrigTabIndex;
    return raw !== undefined ? Number(raw) : -1;
}

function syncSettingsFreeLayers() {
    const settingsContent = document.querySelector('.panel.settings .settings-content');
    if (!settingsContent) return;
    stampSettingsPanelIndices(settingsContent);
    const layers = Array.from(settingsContent.querySelectorAll('.cc-settings-free-layer'));
    layers.forEach((layer) => {
        const idx = layer.dataset.ccTabIndex;
        const panel = settingsContent.querySelector(`.tabs-settings-content[data-cc-orig-tab-index="${CSS.escape(String(idx))}"]`);
        layer.classList.toggle('active', Boolean(panel && panel.classList.contains('active-tab-content')));
    });
}

function ensureSettingsTabObserver() {
    const settingsContent = document.querySelector('.panel.settings .settings-content');
    if (!settingsContent || typeof MutationObserver === 'undefined') return;
    stampSettingsPanelIndices(settingsContent);
    if (settingsTabObserver) settingsTabObserver.disconnect();
    settingsTabObserver = new MutationObserver(() => syncSettingsFreeLayers());
    settingsContent.querySelectorAll('.tabs-settings-content').forEach((panel) => {
        settingsTabObserver.observe(panel, { attributes: true, attributeFilter: ['class'] });
    });
}

function getOrCreateSettingsFreeLayer(settingsContent, tabIdx) {
    let layer = settingsContent.querySelector(`.cc-settings-free-layer[data-cc-tab-index="${tabIdx}"]`);
    if (!layer) {
        layer = document.createElement('div');
        layer.className = 'cc-settings-free-layer';
        layer.dataset.ccTabIndex = String(tabIdx);
        settingsContent.appendChild(layer);
    }
    return layer;
}

function resolveActiveUiLang(layout) {
    try {
        const saved = localStorage.getItem('cc_lang');
        if (saved && saved.trim() && saved.trim().toLowerCase() !== 'auto') {
            return saved.trim().toLowerCase();
        }
    } catch (_) {
        // ignore storage errors
    }
    const def = String(layout?.default_language || 'auto').trim().toLowerCase();
    if (def && def !== 'auto') return def;
    const navLang = (Array.isArray(navigator.languages) && navigator.languages[0]) || navigator.language || 'en';
    return String(navLang).split('-')[0].toLowerCase() || 'en';
}

function pickI18nLocal(baseValue, i18nMap) {
    if (i18nMap && typeof i18nMap === 'object') {
        const full = currentUiLang.toLowerCase();
        const short = full.split('-')[0];
        if (full && typeof i18nMap[full] === 'string' && i18nMap[full].trim()) {
            return i18nMap[full];
        }
        if (short && typeof i18nMap[short] === 'string' && i18nMap[short].trim()) {
            return i18nMap[short];
        }
    }
    return baseValue || '';
}

export function appendSafeRichText(container, raw) {
    if (!container) return;
    container.textContent = '';
    const src = String(raw ?? '')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/?(?:b|strong)>/gi, '**')
        .replace(/<\/?(?:i|em)>/gi, '*')
        .replace(/<\/?u>/gi, '__')
        .replace(/<\/?(?:s|del|strike)>/gi, '~~')
        .replace(/<[^>]*>/g, '');

    const lines = src.split('\n');
    const tokenRe = /(\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|\*[^*\n]+\*)/g;

    lines.forEach((line, lineIdx) => {
        if (lineIdx > 0) container.appendChild(document.createElement('br'));
        let last = 0;
        let match;
        tokenRe.lastIndex = 0;
        while ((match = tokenRe.exec(line)) !== null) {
            if (match.index > last) {
                container.appendChild(document.createTextNode(line.slice(last, match.index)));
            }
            const tok = match[0];
            let node;
            if (tok.startsWith('**') && tok.endsWith('**')) {
                node = document.createElement('strong');
                node.textContent = tok.slice(2, -2);
            } else if (tok.startsWith('__') && tok.endsWith('__')) {
                node = document.createElement('u');
                node.textContent = tok.slice(2, -2);
            } else if (tok.startsWith('~~') && tok.endsWith('~~')) {
                node = document.createElement('s');
                node.textContent = tok.slice(2, -2);
            } else {
                node = document.createElement('em');
                node.textContent = tok.slice(1, -1);
            }
            container.appendChild(node);
            last = match.index + tok.length;
        }
        if (last < line.length) {
            container.appendChild(document.createTextNode(line.slice(last)));
        }
    });
}

export function safeHttpUrl(raw) {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed || /[\x00-\x1F\x7F"'<>`\\]/.test(trimmed)) return '';
    try {
        const parsed = new URL(trimmed);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? trimmed : '';
    } catch {
        return '';
    }
}

export function extractYouTubeId(raw) {
    const safe = safeHttpUrl(raw);
    if (!safe) return '';
    try {
        const parsed = new URL(safe);
        const host = parsed.hostname.toLowerCase();
        let id = '';
        if (host === 'youtu.be') {
            id = parsed.pathname.replace(/^\/+/, '').split('/')[0] || '';
        } else if (host.includes('youtube.com') || host.includes('youtube-nocookie.com')) {
            if (parsed.searchParams.get('v')) {
                id = parsed.searchParams.get('v');
            } else if (parsed.pathname.startsWith('/shorts/')) {
                id = parsed.pathname.slice(8).split('/')[0] || '';
            } else if (parsed.pathname.startsWith('/embed/')) {
                id = parsed.pathname.slice(7).split('/')[0] || '';
            }
        }
        return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : '';
    } catch {
        return '';
    }
}

function createSvgIcon(iconName, sizePx = 18, iconColor = '') {
    const spec = SVG_ICONS[iconName];
    if (!spec) return null;
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    if (spec.rawColor) {
        svg.setAttribute('fill', 'none');
    } else if (spec.fill) {
        svg.setAttribute('fill', 'currentColor');
        svg.setAttribute('stroke', 'none');
    } else {
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '2');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
    }
    for (const [tag, attrs] of spec.els) {
        const child = document.createElementNS(NS, tag);
        for (const [k, v] of Object.entries(attrs)) {
            child.setAttribute(k, String(v));
        }
        svg.appendChild(child);
    }
    const wrap = document.createElement('span');
    wrap.className = 'cc-svg-ico';
    wrap.style.width = `${sizePx}px`;
    wrap.style.height = `${sizePx}px`;
    if (iconColor && !spec.rawColor) {
        wrap.style.color = iconColor;
    }
    wrap.appendChild(svg);
    return wrap;
}

function appendIconNode(container, iconName, iconUrl, sizePx = 18, iconColor = '') {
    const safeIconUrl = safeHttpUrl(iconUrl || '');
    if (safeIconUrl) {
        const img = document.createElement('img');
        img.src = safeIconUrl;
        img.alt = '';
        img.className = 'cc-btn-img-ico';
        img.style.width = `${sizePx}px`;
        img.style.height = `${sizePx}px`;
        container.appendChild(img);
        return true;
    }
    if (iconName && iconName !== 'none') {
        const svg = createSvgIcon(iconName, sizePx, iconColor);
        if (svg) {
            container.appendChild(svg);
            return true;
        }
    }
    return false;
}

function clamp(val, min, max) {
    const num = Number(val);
    if (!Number.isFinite(num)) return min;
    return Math.max(min, Math.min(max, num));
}

function applyInteractiveStates(node, style = {}) {
    if (!node || !style) return;
    const setOrClear = (prop, attr, val) => {
        if (val) {
            node.style.setProperty(prop, val);
            node.setAttribute(attr, '1');
        } else {
            node.style.removeProperty(prop);
            node.removeAttribute(attr);
        }
    };
    setOrClear('--cc-hover-bg', 'data-cc-hbg', style.hover_bg || '');
    setOrClear('--cc-hover-color', 'data-cc-hc', style.hover_color || '');
    setOrClear('--cc-hover-border-color', 'data-cc-hbd', style.hover_border_color || '');
    setOrClear(
        '--cc-hover-shadow',
        'data-cc-hsh',
        style.hover_shadow && Object.prototype.hasOwnProperty.call(SHADOW_MAP, style.hover_shadow) ? SHADOW_MAP[style.hover_shadow] : ''
    );
    setOrClear('--cc-active-bg', 'data-cc-abg', style.active_bg || '');
    setOrClear('--cc-active-color', 'data-cc-ac', style.active_color || '');
    setOrClear('--cc-active-border-color', 'data-cc-abd', style.active_border_color || '');
    setOrClear(
        '--cc-active-shadow',
        'data-cc-ash',
        style.active_shadow && Object.prototype.hasOwnProperty.call(SHADOW_MAP, style.active_shadow) ? SHADOW_MAP[style.active_shadow] : ''
    );
}

function applySafeStyle(node, style = {}, theme = {}, options = false) {
    if (!node || !style) return;
    const opts = typeof options === 'boolean' ? { skipBoxChrome: options } : (options || {});
    const skipBoxChrome = Boolean(opts.skipBoxChrome);
    const isSystem = Boolean(opts.isSystem);
    const isTabPanel = Boolean(opts.isTabPanel);

    if (!skipBoxChrome) {
        if (style.bg) node.style.background = style.bg;
        if (style.border_color) {
            node.style.borderColor = style.border_color;
            if (!(Number(style.border_width) > 0)) {
                const cs = typeof getComputedStyle === 'function' ? getComputedStyle(node) : null;
                if (!cs || parseFloat(cs.borderTopWidth || '0') === 0 || cs.borderTopStyle === 'none') {
                    node.style.borderWidth = '1px';
                    node.style.borderStyle = 'solid';
                }
            }
        }
        if (Number(style.border_width) > 0) {
            node.style.borderWidth = `${clamp(style.border_width, 0, 12)}px`;
            node.style.borderStyle = 'solid';
        }
        if (style.radius !== null && style.radius !== undefined) {
            node.style.borderRadius = `${clamp(style.radius, 0, 64)}px`;
        }
        if (style.padding !== null && style.padding !== undefined) {
            node.style.padding = `${clamp(style.padding, 0, 64)}px`;
        }
        // Only fall back to theme.glass_blur on custom elements; system wrappers
        // (news_section, video_widget, tabs-settings-content, etc.) must keep their own CSS blur
        // or stay transparent so empty areas never turn into giant blurred rectangles.
        if (style.blur !== null && style.blur !== undefined) {
            const clampedBlur = clamp(style.blur, 0, 32);
            const blurVal = clampedBlur > 0 ? `blur(${clampedBlur}px)` : 'none';
            node.style.backdropFilter = blurVal;
            node.style.webkitBackdropFilter = blurVal;
        } else if (!isSystem && theme.glass_blur !== null && theme.glass_blur !== undefined) {
            const clampedBlur = clamp(theme.glass_blur, 0, 32);
            const blurVal = clampedBlur > 0 ? `blur(${clampedBlur}px)` : 'none';
            node.style.backdropFilter = blurVal;
            node.style.webkitBackdropFilter = blurVal;
        }
        if (style.shadow && Object.prototype.hasOwnProperty.call(SHADOW_MAP, style.shadow)) {
            node.style.boxShadow = SHADOW_MAP[style.shadow];
        }
        applyInteractiveStates(node, style);
    }
    if (style.color) node.style.color = style.color;
    const fontStack = resolveFontStack(style);
    if (fontStack) {
        node.style.fontFamily = fontStack;
    }
    if (style.font_size !== null && style.font_size !== undefined) {
        node.style.fontSize = `${clamp(style.font_size, 10, 72)}px`;
    }
    if (style.font_weight) node.style.fontWeight = String(style.font_weight);

    if (style.opacity !== null && style.opacity !== undefined) {
        const op = clamp(style.opacity, 0.1, 1);
        if (isTabPanel) {
            // Never set inline opacity on .tabs-settings-content — CSS hides inactive tabs with opacity: 0.
            if (op < 1) node.style.setProperty('--cc-tab-opacity', String(op));
            else node.style.removeProperty('--cc-tab-opacity');
        } else if (isSystem) {
            // Only apply explicit transparency (< 1) so CSS hover/disabled/hidden opacities keep working.
            if (op < 1) node.style.opacity = String(op);
            else node.style.removeProperty('opacity');
        } else {
            node.style.opacity = String(op);
        }
    }
}

function applyTextProps(elNode, style = {}) {
    if (!elNode || !style) return;
    if (style.color) elNode.style.color = style.color;
    const fontStack = resolveFontStack(style);
    if (fontStack) elNode.style.fontFamily = fontStack;
    if (style.font_size !== null && style.font_size !== undefined) elNode.style.fontSize = `${clamp(style.font_size, 10, 72)}px`;
    if (style.font_weight) elNode.style.fontWeight = String(style.font_weight);
}

function applyAccountCardCustomization(accountsHost, item) {
    if (!accountsHost || !item) return;
    const ac = item.content?.account_card || {};
    const style = item.style || {};

    const setVar = (name, val) => {
        if (val !== '' && val !== null && val !== undefined) {
            accountsHost.style.setProperty(name, String(val));
        } else {
            accountsHost.style.removeProperty(name);
        }
    };
    setVar('--cc-acc-gap', ac.gap ? `${clamp(ac.gap, 4, 32)}px` : '');
    setVar('--cc-acc-card-bg', ac.card_bg || '');
    setVar('--cc-acc-card-border', ac.card_border || '');
    setVar('--cc-acc-card-height', ac.card_height ? `${clamp(ac.card_height, 52, 120)}px` : '');
    setVar('--cc-acc-card-radius', ac.card_radius !== null && ac.card_radius !== undefined ? `${clamp(ac.card_radius, 0, 48)}px` : '');
    setVar('--cc-acc-avatar-size', ac.avatar_size ? `${clamp(ac.avatar_size, 24, 72)}px` : '');
    setVar('--cc-acc-avatar-radius', ac.avatar_radius !== null && ac.avatar_radius !== undefined ? `${clamp(ac.avatar_radius, 0, 36)}px` : '');
    setVar('--cc-acc-name-color', ac.name_color || '');
    setVar('--cc-acc-uuid-color', ac.uuid_color || '');
    setVar('--cc-acc-del-bg', ac.delete_bg || '');
    setVar('--cc-acc-del-border', ac.delete_border || '');
    setVar('--cc-acc-del-color', ac.delete_color || '');
    setVar('--cc-badge-az-bg', ac.badge_az_bg || '');
    setVar('--cc-badge-az-color', ac.badge_az_color || '');
    setVar('--cc-badge-ms-bg', ac.badge_ms_bg || '');
    setVar('--cc-badge-ms-color', ac.badge_ms_color || '');

    const showAvatar = ac.show_avatar !== false;
    const showName = ac.show_name !== false;
    const showUuid = ac.show_uuid !== false;
    const showBadge = ac.show_badge !== false;
    const showDelete = ac.show_delete !== false;
    const delIcon = ac.delete_icon && ac.delete_icon !== 'none' ? ac.delete_icon : '';
    const delIconUrl = safeHttpUrl(ac.delete_icon_url || '');

    accountsHost.querySelectorAll('.account').forEach((card) => {
        applyInteractiveStates(card, style);
        const img = card.querySelector('.account-image');
        if (img) img.style.display = showAvatar ? '' : 'none';
        const nameEl = card.querySelector('.account-name');
        if (nameEl) {
            nameEl.style.display = showName ? '' : 'none';
            applyTextProps(nameEl, style);
            if (ac.name_color) nameEl.style.color = ac.name_color;
        }
        const uuidEl = card.querySelector('.account-uuid');
        const uuidTextEl = card.querySelector('.account-uuid-text');
        const badgeEl = card.querySelector('.account-provider-badge');
        if (uuidEl) {
            uuidEl.style.display = (showUuid || showBadge) ? '' : 'none';
            applyTextProps(uuidEl, { font_family: style.font_family, custom_font: style.custom_font });
        }
        if (uuidTextEl) {
            uuidTextEl.style.display = showUuid ? '' : 'none';
            if (ac.uuid_color) uuidTextEl.style.color = ac.uuid_color;
        }
        if (badgeEl) {
            badgeEl.style.display = showBadge ? '' : 'none';
        }
        const delWrap = card.querySelector('.account-delete');
        if (delWrap) {
            delWrap.style.display = showDelete ? '' : 'none';
            if (showDelete && (delIcon || delIconUrl)) {
                if (!delWrap.dataset.ccOrigSaved) {
                    delWrap.dataset.ccOrigSaved = '1';
                }
                delWrap.textContent = '';
                appendIconNode(delWrap, delIcon, delIconUrl, 18, ac.delete_color || '');
            }
        }
    });
}

function ensureAccountsObserver(accountsHost) {
    if (!accountsHost || typeof MutationObserver === 'undefined') return;
    if (accountsObserver) accountsObserver.disconnect();
    accountsObserver = new MutationObserver(() => {
        if (lastAccountsPanelItem && accountsHost.isConnected) {
            applyAccountCardCustomization(accountsHost, lastAccountsPanelItem);
        }
    });
    accountsObserver.observe(accountsHost, { childList: true });
}

function applySystemElementStyles(target, item, theme) {
    const style = item.style || {};
    const id = item.id;

    // Elements whose visible box/chrome belongs to a specific child node
    if (id === 'settings_launch_close' || id === 'settings_launch_close_all' || id === 'settings_launch_open') {
        const btn = target.querySelector('.launch-icon-btn');
        if (btn) {
            applySafeStyle(btn, style, theme, { isSystem: true });
            if (style.bg) btn.style.setProperty('--cc-launch-bg', style.bg);
            if (style.color) btn.style.setProperty('--cc-launch-color', style.color);
            if (style.border_color) btn.style.setProperty('--cc-launch-border-color', style.border_color);
            if (Number(style.border_width) > 0) btn.style.setProperty('--cc-launch-border-w', `${clamp(style.border_width, 0, 12)}px`);
            if (style.radius !== null && style.radius !== undefined) btn.style.setProperty('--cc-launch-radius', `${clamp(style.radius, 0, 64)}px`);
            if (style.shadow && Object.prototype.hasOwnProperty.call(SHADOW_MAP, style.shadow)) {
                btn.style.setProperty('--cc-launch-shadow', SHADOW_MAP[style.shadow]);
            }
            if (style.icon_color) {
                btn.querySelectorAll('.cc-svg-ico, i').forEach((ico) => { ico.style.color = style.icon_color; });
            }
        }
        if (style.opacity !== null && style.opacity !== undefined) {
            const op = clamp(style.opacity, 0.1, 1);
            if (op < 1) target.style.opacity = String(op);
            else target.style.removeProperty('opacity');
        }
        const tipEl = target.querySelector('.launch-tooltip');
        if (tipEl) applyTextProps(tipEl, { font_family: style.font_family, custom_font: style.custom_font });
        return;
    }

    if (id === 'settings_ram_slider') {
        if (style.bg) target.style.setProperty('--cc-slider-track-bg', style.bg);
        if (style.color) {
            target.style.setProperty('--cc-slider-label-color', style.color);
            target.style.setProperty('--cc-slider-fill-bg', style.color);
        }
        if (style.border_color) {
            target.style.setProperty('--cc-slider-border-color', style.border_color);
            if (!(Number(style.border_width) > 0)) {
                target.style.setProperty('--cc-slider-track-border-w', '1px');
                target.style.setProperty('--cc-slider-track-h', '8px');
            }
        }
        if (Number(style.border_width) > 0) {
            const bw = clamp(style.border_width, 0, 12);
            target.style.setProperty('--cc-slider-border-width', `${bw}px`);
            target.style.setProperty('--cc-slider-track-border-w', `${Math.min(bw, 4)}px`);
            target.style.setProperty('--cc-slider-track-h', `${Math.max(8, bw * 2 + 4)}px`);
        }
        if (style.radius !== null && style.radius !== undefined) {
            const r = `${clamp(style.radius, 0, 64)}px`;
            target.style.setProperty('--cc-slider-radius', r);
            target.style.setProperty('--cc-slider-thumb-radius', r);
        }
        const sliderFont = resolveFontStack(style);
        if (sliderFont) target.style.setProperty('--cc-slider-font-family', sliderFont);
        if (style.font_size !== null && style.font_size !== undefined) target.style.setProperty('--cc-slider-font-size', `${clamp(style.font_size, 10, 48)}px`);
        if (style.font_weight) target.style.setProperty('--cc-slider-font-weight', String(style.font_weight));
        if (style.shadow && Object.prototype.hasOwnProperty.call(SHADOW_MAP, style.shadow)) {
            target.style.setProperty('--cc-slider-shadow', SHADOW_MAP[style.shadow]);
        }
        if (style.blur !== null && style.blur !== undefined) {
            const b = clamp(style.blur, 0, 32);
            const bv = b > 0 ? `blur(${b}px)` : 'none';
            target.style.setProperty('--cc-slider-blur', bv);
            target.style.backdropFilter = bv;
            target.style.webkitBackdropFilter = bv;
        }
        if (style.padding !== null && style.padding !== undefined) {
            target.style.padding = `${clamp(style.padding, 0, 64)}px`;
        }
        if (style.opacity !== null && style.opacity !== undefined) {
            const op = clamp(style.opacity, 0.1, 1);
            if (op < 1) target.style.opacity = String(op);
            else target.style.removeProperty('opacity');
        }
        if (style.hover_color) target.style.setProperty('--cc-hover-color', style.hover_color);
        if (style.active_color) target.style.setProperty('--cc-active-color', style.active_color);
        return;
    }

    if (id === 'login_username_field' || id === 'login_password_field') {
        const labelEl = target.querySelector('label');
        const inputEl = target.querySelector('.login-input');
        if (labelEl) applyTextProps(labelEl, style);
        if (inputEl) {
            applySafeStyle(inputEl, style, theme, { isSystem: true });
            if (style.placeholder_color) {
                inputEl.style.setProperty('--cc-placeholder-color', style.placeholder_color);
                inputEl.setAttribute('data-cc-placeholder', '1');
            } else {
                inputEl.style.removeProperty('--cc-placeholder-color');
                inputEl.removeAttribute('data-cc-placeholder');
            }
        }
        if (style.opacity !== null && style.opacity !== undefined) {
            const op = clamp(style.opacity, 0.1, 1);
            if (op < 1) target.style.opacity = String(op);
            else target.style.removeProperty('opacity');
        }
        return;
    }

    if (id === 'login_auth_divider') {
        applySafeStyle(target, style, theme, { isSystem: true });
        if (style.border_color) target.style.setProperty('--cc-divider-line-color', style.border_color);
        if (Number(style.border_width) > 0) target.style.setProperty('--cc-divider-line-h', `${clamp(style.border_width, 1, 12)}px`);
        // Avoid outer box border when user only meant to color the divider lines
        if (style.border_color && !style.bg) {
            target.style.borderWidth = '0';
            target.style.borderStyle = 'none';
        }
        const sp = target.querySelector('#auth-divider-text');
        if (sp) applyTextProps(sp, style);
        return;
    }

    if (id === 'login_microsoft_section') {
        const msBtn = target.querySelector('#microsoft-login-btn');
        if (msBtn) {
            applySafeStyle(msBtn, style, theme, { isSystem: true });
            if (style.icon_color) {
                msBtn.querySelectorAll('.cc-svg-ico').forEach((ico) => { ico.style.color = style.icon_color; });
            }
        }
        if (style.opacity !== null && style.opacity !== undefined) {
            const op = clamp(style.opacity, 0.1, 1);
            if (op < 1) target.style.opacity = String(op);
            else target.style.removeProperty('opacity');
        }
        return;
    }

    if (id === 'settings_skin_dropzone') {
        const dz = target.querySelector('.skin-dropzone');
        if (dz) applySafeStyle(dz, style, theme, { isSystem: true });
        target.querySelectorAll('.dropzone-text, .dropzone-subtext, .dropzone-requirements').forEach((n) => applyTextProps(n, style));
        target.querySelectorAll('.dropzone-icon, .cc-svg-ico').forEach((n) => {
            const ic = style.icon_color || style.color || '';
            if (ic) n.style.color = ic;
        });
        if (style.opacity !== null && style.opacity !== undefined) {
            const op = clamp(style.opacity, 0.1, 1);
            if (op < 1) target.style.opacity = String(op);
            else target.style.removeProperty('opacity');
        }
        return;
    }

    if (id === 'player_avatar') {
        const head = target.querySelector('.player-head');
        if (head) applySafeStyle(head, style, theme, { isSystem: true });
        if (style.opacity !== null && style.opacity !== undefined) {
            const op = clamp(style.opacity, 0.1, 1);
            if (op < 1) target.style.opacity = String(op);
            else target.style.removeProperty('opacity');
        }
        return;
    }

    if (id === 'instance_selector') {
        const btn = target.querySelector('#instance-selector-btn');
        if (btn) applySafeStyle(btn, style, theme, { isSystem: true });
        if (style.opacity !== null && style.opacity !== undefined) {
            const op = clamp(style.opacity, 0.1, 1);
            if (op < 1) target.style.opacity = String(op);
            else target.style.removeProperty('opacity');
        }
        const popoverEl = target.querySelector('#instance-popover');
        const popoverHeaderEl = target.querySelector('#instance-popover-header');
        const popCfg = item.content?.popover && typeof item.content.popover === 'object'
            ? item.content.popover
            : {};
        if (popoverEl) {
            popoverEl.classList.toggle('cc-hide-header', popCfg.show_header === false);
            popoverEl.classList.toggle('cc-hide-icon', popCfg.show_icon === false);
            popoverEl.classList.toggle('cc-hide-desc', popCfg.show_desc === false);
            popoverEl.classList.toggle('cc-hide-version', popCfg.show_version === false);
            popoverEl.classList.toggle('cc-hide-loader', popCfg.show_loader === false);
            popoverEl.classList.toggle('cc-hide-dot', popCfg.show_dot === false);
            if (typeof popCfg.width === 'number' && popCfg.width >= 200) {
                popoverEl.style.width = `${clamp(popCfg.width, 200, 460)}px`;
            } else {
                popoverEl.style.removeProperty('width');
            }
            const popVars = {
                '--cc-pop-bg': popCfg.bg,
                '--cc-pop-border': popCfg.border_color,
                '--cc-pop-radius': typeof popCfg.radius === 'number' ? `${clamp(popCfg.radius, 0, 32)}px` : '',
                '--cc-pop-card-bg': popCfg.card_bg,
                '--cc-pop-card-border': popCfg.card_border,
                '--cc-pop-active-bg': popCfg.active_bg,
                '--cc-pop-active-border': popCfg.active_border,
                '--cc-pop-icon-bg': popCfg.icon_bg,
                '--cc-pop-pill-bg': popCfg.pill_bg,
                '--cc-pop-pill-color': popCfg.pill_color,
                '--cc-pop-dot-color': popCfg.dot_color,
                '--cc-pop-title-color': popCfg.title_color,
            };
            for (const [k, v] of Object.entries(popVars)) {
                if (v) popoverEl.style.setProperty(k, v);
                else popoverEl.style.removeProperty(k);
            }
        }
        if (popoverHeaderEl) {
            const locHeader = pickI18nLocal(popCfg.header_text, popCfg.header_text_i18n);
            if (locHeader) popoverHeaderEl.textContent = locHeader;
        }
        return;
    }

    if (id === 'maintenance_notice') {
        const card = target.querySelector('.maintenance-notice-card');
        const txt = target.querySelector('.maintenance-notice-text');
        const ico = target.querySelector('.maintenance-notice-icon');
        if (card) applySafeStyle(card, style, theme, { isSystem: true });
        if (txt) applyTextProps(txt, style);
        if (ico && (style.icon_color || style.color)) ico.style.color = style.icon_color || style.color;
        if (style.opacity !== null && style.opacity !== undefined) {
            const op = clamp(style.opacity, 0.1, 1);
            if (op < 1) target.style.opacity = String(op);
            else target.style.removeProperty('opacity');
        }
        return;
    }

    // Default: apply directly on target node
    applySafeStyle(target, style, theme, {
        isSystem: true,
        isTabPanel: id.endsWith('_panel'),
    });

    if (id === 'login_card') {
        if (style.shadow === 'none' || style.bg) {
            target.style.setProperty('--cc-card-glow', 'none');
        } else {
            target.style.removeProperty('--cc-card-glow');
        }
    }

    // Propagate text / font / card overrides to real inner child nodes that declare explicit CSS font/color
    if (id === 'login_header') {
        const titleEl = target.querySelector('#login-title');
        if (titleEl) applyTextProps(titleEl, style);
        const iconEl = target.querySelector('#login-header-icon');
        if (iconEl) {
            if (style.icon_color || style.color) iconEl.style.color = style.icon_color || style.color;
            if (style.icon_size || (style.font_size !== null && style.font_size !== undefined)) {
                const szNum = style.icon_size ? clamp(style.icon_size, 14, 72) : Math.round(clamp(style.font_size, 14, 72) * 1.4);
                const sz = `${szNum}px`;
                iconEl.style.setProperty('--cc-login-icon-size', sz);
                iconEl.style.fontSize = sz;
                if (iconEl.classList.contains('cc-svg-ico')) {
                    iconEl.style.width = sz;
                    iconEl.style.height = sz;
                }
            }
        }
    } else if (id === 'login_azuriom_form') {
        target.querySelectorAll('.login-input-group label').forEach((n) => applyTextProps(n, style));
        target.querySelectorAll('.login-input').forEach((n) => applyTextProps(n, style));
    } else if (id === 'settings_lang_selector') {
        const info = target.querySelector('#lang-info');
        const sel = target.querySelector('#language-select');
        const icoWrap = target.querySelector('.cc-lang-ico-wrap');
        if (info) applyTextProps(info, style);
        if (icoWrap && (style.icon_color || style.color)) icoWrap.style.color = style.icon_color || style.color;
        if (sel) {
            applyTextProps(sel, style);
            if (style.bg) sel.style.background = style.bg;
            if (style.border_color) sel.style.borderColor = style.border_color;
            if (style.radius !== null && style.radius !== undefined) sel.style.borderRadius = `${clamp(style.radius, 0, 48)}px`;
            applyInteractiveStates(sel, style);
        }
    } else if (id === 'settings_ram_stats') {
        target.querySelectorAll('#total-ram, #free-ram').forEach((n) => applyTextProps(n, style));
    } else if (id === 'settings_mods_list') {
        const applyMods = () => {
            target.querySelectorAll('.mods-container, .mods-container-name h2, .mod-description').forEach((n) => applyTextProps(n, style));
        };
        applyMods();
        ensureLazyStyleObserver(id, target, applyMods);
    } else if (id === 'settings_accounts_panel') {
        const accountsHost = target.querySelector('.accounts');
        if (accountsHost) {
            lastAccountsPanelItem = item;
            applyAccountCardCustomization(accountsHost, item);
            ensureAccountsObserver(accountsHost);
        }
    } else if (id === 'settings_skin_viewer') {
        const box = target.querySelector('.skin-2d-fallback-wrap, .skin-3d-canvas, .skin-renderer-settings');
        if (box) {
            if (style.bg) box.style.background = style.bg;
            if (style.border_color) box.style.borderColor = style.border_color;
            if (Number(style.border_width) > 0) {
                box.style.borderWidth = `${clamp(style.border_width, 0, 12)}px`;
                box.style.borderStyle = 'solid';
            }
            if (style.radius !== null && style.radius !== undefined) box.style.borderRadius = `${clamp(style.radius, 0, 64)}px`;
            if (style.shadow && Object.prototype.hasOwnProperty.call(SHADOW_MAP, style.shadow)) box.style.boxShadow = SHADOW_MAP[style.shadow];
            if (style.blur !== null && style.blur !== undefined) {
                const bv = clamp(style.blur, 0, 32) > 0 ? `blur(${clamp(style.blur, 0, 32)}px)` : 'none';
                box.style.backdropFilter = bv;
                box.style.webkitBackdropFilter = bv;
            }
        }
        target.querySelectorAll('.skin-rotate-hint, .skin-model-btn').forEach((n) => {
            applyTextProps(n, style);
            if (n.classList.contains('skin-model-btn')) applyInteractiveStates(n, style);
        });
    } else if (id === 'settings_capes_section') {
        const applyCapes = () => {
            target.querySelectorAll('#capesSectionTitle, .cape-card-label').forEach((n) => applyTextProps(n, style));
            target.querySelectorAll('.cape-card').forEach((n) => applyInteractiveStates(n, style));
        };
        applyCapes();
        ensureLazyStyleObserver(id, target, applyCapes);
    } else if (id === 'server_status') {
        target.querySelectorAll('.server-text .name, .server-text .desc, .etat-text .text').forEach((n) => applyTextProps(n, style));
    } else if (id === 'news_section') {
        const applyNews = () => {
            target.querySelectorAll('.news-block .title, .news-item .title, .bbWrapper, .date').forEach((n) => applyTextProps(n, style));
        };
        applyNews();
        ensureLazyStyleObserver(id, target, applyNews);
    }
}

function ensureLazyStyleObserver(key, host, callback) {
    if (!host || typeof MutationObserver === 'undefined') return;
    const prev = lazyStyleObservers.get(key);
    if (prev) prev.disconnect();
    let scheduled = false;
    const obs = new MutationObserver(() => {
        if (!host.isConnected || scheduled) return;
        scheduled = true;
        const run = () => {
            scheduled = false;
            if (host.isConnected) callback();
        };
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run);
        else setTimeout(run, 0);
    });
    obs.observe(host, { childList: true, subtree: true });
    lazyStyleObservers.set(key, obs);
}

function hexToRgba(hex, alpha) {
    if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return null;
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function darkenHex(hex, amount = 0.16) {
    if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return null;
    const f = Math.max(0, Math.min(1, 1 - amount));
    const r = Math.round(parseInt(hex.slice(1, 3), 16) * f);
    const g = Math.round(parseInt(hex.slice(3, 5), 16) * f);
    const b = Math.round(parseInt(hex.slice(5, 7), 16) * f);
    return `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

function applyTheme(theme = {}, hasBackdropNavbar = false) {
    const root = document.documentElement;
    if (theme.accent_color && /^#[0-9a-fA-F]{6}$/.test(theme.accent_color)) {
        root.style.setProperty('--accent-color', theme.accent_color);
        const dark = darkenHex(theme.accent_color, 0.16);
        const glow = hexToRgba(theme.accent_color, 0.4);
        const subtle = hexToRgba(theme.accent_color, 0.15);
        const borderAccent = hexToRgba(theme.accent_color, 0.3);
        if (dark) root.style.setProperty('--accent-color-dark', dark);
        if (glow) root.style.setProperty('--accent-color-glow', glow);
        if (subtle) root.style.setProperty('--accent-color-subtle', subtle);
        if (borderAccent) root.style.setProperty('--border-accent', borderAccent);
    }
    if (theme.bg_color) root.style.setProperty('--bg-primary', theme.bg_color);
    if (theme.card_bg) {
        root.style.setProperty('--bg-card', theme.card_bg);
        root.style.setProperty('--cc-card-bg', theme.card_bg);
    } else {
        root.style.removeProperty('--cc-card-bg');
    }
    if (theme.card_border) root.style.setProperty('--border-subtle', theme.card_border);
    if (theme.text_primary) root.style.setProperty('--text-primary', theme.text_primary);
    if (theme.text_secondary) root.style.setProperty('--text-secondary', theme.text_secondary);
    if (theme.border_radius !== undefined) {
        const r = clamp(theme.border_radius, 0, 48);
        root.style.setProperty('--radius-md', `${r}px`);
        root.style.setProperty('--radius-sm', `${Math.max(0, Math.round(r * 0.67))}px`);
        root.style.setProperty('--radius-lg', `${Math.round(r * 1.33)}px`);
    }
    if (theme.glass_blur !== undefined) root.style.setProperty('--cc-glass-blur', `${clamp(theme.glass_blur, 0, 32)}px`);
    if (theme.sidebar_width !== undefined) root.style.setProperty('--cc-sidebar-width', `${clamp(theme.sidebar_width, 48, 140)}px`);
    const themeFontStack = resolveFontStack(theme);
    if (themeFontStack) {
        root.style.setProperty('--cc-font-family', themeFontStack);
        document.body.style.fontFamily = themeFontStack;
    }

    const pos = ['left', 'right', 'top', 'bottom', 'none'].includes(theme.sidebar_position)
        ? theme.sidebar_position
        : 'left';
    document.body.classList.remove('cc-sidebar-right', 'cc-sidebar-top', 'cc-sidebar-bottom', 'cc-sidebar-none', 'cc-sidebar-backdrop-managed');
    if (pos !== 'left') {
        document.body.classList.add(`cc-sidebar-${pos}`);
    }
    if (hasBackdropNavbar) {
        document.body.classList.add('cc-sidebar-backdrop-managed');
    }

    const sidebar = document.querySelector('.sidebar');
    if (sidebar) {
        if (hasBackdropNavbar) {
            // Visual background/border/blur is provided by the movable/deletable home_navbar backdrop block.
            sidebar.style.background = 'transparent';
            sidebar.style.border = '0';
            const w = clamp(theme.sidebar_width ?? 72, 48, 140);
            if (pos === 'left' || pos === 'right') {
                sidebar.style.width = `${w}px`;
                sidebar.style.minWidth = `${w}px`;
                sidebar.style.height = '100%';
            } else if (pos === 'top' || pos === 'bottom') {
                sidebar.style.width = '100%';
                sidebar.style.minWidth = '0';
                sidebar.style.height = `${Math.min(w, 92)}px`;
            } else {
                sidebar.style.width = '0';
                sidebar.style.minWidth = '0';
            }
        } else if (pos === 'left' || pos === 'right') {
            sidebar.style.removeProperty('border');
            const w = clamp(theme.sidebar_width ?? 72, 48, 140);
            sidebar.style.width = `${w}px`;
            sidebar.style.minWidth = `${w}px`;
            sidebar.style.height = '100%';
            if (theme.sidebar_bg) sidebar.style.background = theme.sidebar_bg;
            else sidebar.style.removeProperty('background');
        } else if (pos === 'top' || pos === 'bottom') {
            sidebar.style.removeProperty('border');
            const h = clamp(theme.sidebar_width ?? 72, 48, 92);
            sidebar.style.width = '100%';
            sidebar.style.minWidth = '0';
            sidebar.style.height = `${h}px`;
            if (theme.sidebar_bg) sidebar.style.background = theme.sidebar_bg;
            else sidebar.style.removeProperty('background');
        } else {
            sidebar.style.removeProperty('border');
            sidebar.style.width = '0';
            sidebar.style.minWidth = '0';
            sidebar.style.background = 'transparent';
        }
    }

    const bgUrl = safeHttpUrl(theme.bg_image || '');
    const bgColor = theme.bg_color || '#0e1015';
    const opacity = clamp(theme.bg_overlay_opacity ?? 0.4, 0, 0.95);
    if (bgUrl) {
        document.body.style.backgroundColor = bgColor;
        document.body.style.backgroundImage = `linear-gradient(rgba(0,0,0,${opacity}), rgba(0,0,0,${opacity})), url("${bgUrl}")`;
        document.body.style.backgroundRepeat = 'no-repeat';
        document.body.style.backgroundPosition = 'center center';
        document.body.style.backgroundSize = 'cover';
        document.body.style.backgroundAttachment = 'fixed';
    } else if (theme.bg_color && theme.bg_color.toLowerCase() !== '#0e1015') {
        document.body.style.backgroundColor = bgColor;
        document.body.style.backgroundImage = `linear-gradient(rgba(0,0,0,${opacity * 0.6}), rgba(0,0,0,${opacity * 0.6}))`;
    }
}

function resolveButtonDisplay(item, fallbackText = '') {
    const c = item.content || {};
    const defaultIcon = DEFAULT_SYSTEM_ICONS[item.id] || '';
    const iconName = c.icon === 'none' ? '' : (c.icon || defaultIcon);
    const iconUrl = safeHttpUrl(c.icon_url || '');
    const hasAnyIcon = Boolean(iconUrl || iconName);
    const mode = c.icon_mode && c.icon_mode !== 'default'
        ? c.icon_mode
        : (item.id === 'login_button' ? 'text'
            : (item.id === 'login_microsoft_section' ? 'both'
                : (item.type === 'system' && !item.text ? 'icon'
                    : (hasAnyIcon ? (item.text && (item.layout?.w ?? 0) >= 7 ? 'both' : 'icon') : 'text'))));

    const showIcon = (mode === 'icon' || mode === 'both') && hasAnyIcon;
    const showText = mode === 'text' || mode === 'both' || !showIcon;
    const localizedText = pickI18nLocal(item.text, item.text_i18n);
    const text = localizedText || fallbackText || item.label || '';
    return { iconName, iconUrl, showIcon, showText, text };
}

function populateButtonNode(btn, item, fallbackText = '', includeChevron = false) {
    const s = item.style || {};
    const isSettingsTab = Boolean(item.id && item.id.startsWith('settings_') && item.id.endsWith('_tab'));
    const defaultIconPx = isSettingsTab ? 15 : 19;
    const iconPx = s.icon_size
        ? clamp(s.icon_size, 10, 64)
        : (s.font_size ? Math.round(clamp(s.font_size, 10, 48) * 1.15) : defaultIconPx);
    const iconColor = s.icon_color || '';
    const { iconName, iconUrl, showIcon, showText, text } = resolveButtonDisplay(item, fallbackText);

    btn.textContent = '';
    if (showIcon) {
        appendIconNode(btn, iconName, iconUrl, iconPx, iconColor);
    }
    if (showText && text) {
        const span = document.createElement('span');
        span.textContent = text;
        btn.appendChild(span);
    }
    if (includeChevron) {
        const chev = createSvgIcon('chevron-down', 14, iconColor);
        if (chev) {
            chev.style.opacity = '0.82';
            btn.appendChild(chev);
        }
    }
    const tip = pickI18nLocal(item.content?.tooltip, item.content?.tooltip_i18n) || text;
    if (tip) btn.title = tip;
}

function executeAction(actionType, actionTarget, handlers) {
    if (actionType === 'home') {
        handlers.openPage('home');
    } else if (actionType === 'page' && actionTarget) {
        handlers.openPage(actionTarget);
    } else if (actionType === 'url') {
        const target = safeHttpUrl(actionTarget || '');
        if (target && handlers.openExternalUrl) {
            handlers.openExternalUrl(target);
        }
    }
}

function resolveDropdownDirection(item) {
    const dir = item.content?.menu_dir || 'auto';
    if (dir !== 'auto') return dir;
    const l = item.layout || {};
    if (Number(l.x) > 65) return 'left';
    if (Number(l.y) > 68) return 'up';
    return 'down';
}

function buildCustomElementNode(item, theme, handlers) {
    const node = document.createElement('div');
    node.className = `cc-custom-el cc-custom-el-${item.type}`;
    node.dataset.ccId = item.id;

    const l = item.layout || {};
    const isLegacyDefaultNavbar = item.id === 'home_navbar'
        && item.type === 'backdrop'
        && l.mode === 'free'
        && Math.abs(Number(l.x ?? 0) - 0) < 0.15
        && Math.abs(Number(l.y ?? 0) - 3.6) < 0.15
        && Math.abs(Number(l.w ?? 0) - 5.6) < 0.15
        && Math.abs(Number(l.h ?? 0) - 96.4) < 0.15;

    if (item.id === 'home_navbar' && item.type === 'backdrop' && (l.mode !== 'free' || isLegacyDefaultNavbar)) {
        const pos = ['left', 'right', 'top', 'bottom', 'none'].includes(theme.sidebar_position)
            ? theme.sidebar_position
            : 'left';
        if (pos === 'none') return null;
        const w = clamp(theme.sidebar_width ?? 72, 48, 140);
        const h = clamp(theme.sidebar_width ?? 72, 48, 92);
        node.style.position = 'absolute';
        if (pos === 'left') {
            node.style.left = '0';
            node.style.right = 'auto';
            node.style.top = '26px';
            node.style.bottom = '0';
            node.style.width = `${w}px`;
            node.style.height = 'auto';
        } else if (pos === 'right') {
            node.style.right = '0';
            node.style.left = 'auto';
            node.style.top = '26px';
            node.style.bottom = '0';
            node.style.width = `${w}px`;
            node.style.height = 'auto';
        } else if (pos === 'top') {
            node.style.left = '0';
            node.style.right = '0';
            node.style.top = '26px';
            node.style.bottom = 'auto';
            node.style.width = 'auto';
            node.style.height = `${h}px`;
        } else if (pos === 'bottom') {
            node.style.left = '0';
            node.style.right = '0';
            node.style.bottom = '0';
            node.style.top = 'auto';
            node.style.width = 'auto';
            node.style.height = `${h}px`;
        }
        node.style.zIndex = String(clamp(l.z || 2, 1, 100));
    } else if (l.mode === 'free') {
        node.style.position = 'absolute';
        node.style.left = `${clamp(l.x, 0, 97.5)}%`;
        node.style.top = `${clamp(l.y, 0, 97.0)}%`;
        node.style.width = `${clamp(l.w, 2.5, 100)}%`;
        node.style.height = `${clamp(l.h, 3.0, 100)}%`;
        node.style.zIndex = String(clamp(l.z || 10, 1, 100));
    }

    if (l.align) {
        node.style.textAlign = l.align;
        node.style.alignItems = l.align === 'left' ? 'flex-start' : l.align === 'right' ? 'flex-end' : 'center';
    }

    const isBtnLike = item.type === 'button' || item.type === 'dropdown';
    applySafeStyle(node, item.style || {}, theme, isBtnLike);

    const content = item.content || {};

    if (item.type === 'text') {
        const p = document.createElement('div');
        p.className = 'cc-custom-el-body';
        appendSafeRichText(p, pickI18nLocal(item.text, item.text_i18n));
        node.appendChild(p);
    } else if (item.type === 'card') {
        const titleTxt = pickI18nLocal(item.text, item.text_i18n);
        const subTxt = pickI18nLocal(content.subtitle, content.subtitle_i18n);
        const bodyTxt = pickI18nLocal(content.body, content.body_i18n);
        if (titleTxt) {
            const title = document.createElement('h3');
            title.className = 'cc-custom-el-title';
            title.textContent = titleTxt;
            node.appendChild(title);
        }
        if (subTxt) {
            const sub = document.createElement('p');
            sub.className = 'cc-custom-el-subtitle';
            sub.textContent = subTxt;
            node.appendChild(sub);
        }
        if (bodyTxt) {
            const body = document.createElement('p');
            body.className = 'cc-custom-el-body';
            appendSafeRichText(body, bodyTxt);
            node.appendChild(body);
        }
    } else if (item.type === 'image') {
        const imgUrl = safeHttpUrl(content.url || '');
        if (!imgUrl) return null;
        node.style.padding = '0';
        const img = document.createElement('img');
        img.className = 'cc-custom-el-img';
        img.src = imgUrl;
        img.alt = content.alt || '';
        img.loading = 'lazy';
        img.style.objectFit = content.object_fit === 'contain' ? 'contain' : 'cover';
        node.appendChild(img);
    } else if (item.type === 'video') {
        const videoUrl = safeHttpUrl(content.url || '');
        if (!videoUrl) return null;
        node.style.padding = '0';
        const ytId = extractYouTubeId(videoUrl);
        if (ytId) {
            const iframe = document.createElement('iframe');
            iframe.className = 'cc-custom-el-iframe';
            iframe.src = `https://www.youtube-nocookie.com/embed/${ytId}`;
            iframe.setAttribute('allowfullscreen', '');
            iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
            iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation');
            node.appendChild(iframe);
        } else {
            const cleanPath = videoUrl.split('?')[0].toLowerCase();
            if (!cleanPath.endsWith('.mp4') && !cleanPath.endsWith('.webm') && !cleanPath.endsWith('.ogg')) {
                return null;
            }
            const video = document.createElement('video');
            video.className = 'cc-custom-el-video';
            video.controls = true;
            video.preload = 'metadata';
            video.playsInline = true;
            video.src = videoUrl;
            node.appendChild(video);
        }
    } else if (item.type === 'button') {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cc-custom-el-btn';
        if (content.action_type === 'page' && content.action_target) {
            btn.dataset.ccPageTarget = content.action_target;
        }
        applySafeStyle(btn, item.style || {}, theme, false);
        populateButtonNode(btn, item, item.label || 'Ouvrir', false);
        btn.addEventListener('click', () => executeAction(content.action_type, content.action_target, handlers));
        node.appendChild(btn);
    } else if (item.type === 'dropdown') {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cc-custom-el-btn';
        btn.setAttribute('aria-haspopup', 'menu');
        btn.setAttribute('aria-expanded', 'false');
        applySafeStyle(btn, item.style || {}, theme, false);
        populateButtonNode(btn, item, item.label || 'Menu', true);

        const dir = resolveDropdownDirection(item);
        const menu = document.createElement('div');
        menu.className = `cc-dropdown-menu dir-${dir}`;
        menu.setAttribute('role', 'menu');

        const menuItems = Array.isArray(content.menu_items) ? content.menu_items : [];
        menuItems.forEach((mi) => {
            if (!mi || typeof mi !== 'object') return;
            const entry = document.createElement('button');
            entry.type = 'button';
            entry.className = 'cc-dropdown-item';
            entry.setAttribute('role', 'menuitem');
            appendIconNode(entry, mi.icon, mi.icon_url, 15);
            const span = document.createElement('span');
            const linkFallbacks = { fr: 'Lien', en: 'Link', es: 'Enlace', de: 'Link', ru: 'Ссылка' };
            span.textContent = pickI18nLocal(mi.label, mi.label_i18n) || linkFallbacks[currentUiLang.split('-')[0]] || 'Link';
            entry.appendChild(span);
            entry.addEventListener('click', (ev) => {
                ev.stopPropagation();
                menu.classList.remove('open');
                btn.setAttribute('aria-expanded', 'false');
                executeAction(mi.action_type, mi.action_target, handlers);
            });
            menu.appendChild(entry);
        });

        btn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            const isOpen = menu.classList.contains('open');
            document.querySelectorAll('.cc-dropdown-menu.open').forEach((m) => m.classList.remove('open'));
            document.querySelectorAll('.cc-custom-el-dropdown [aria-expanded="true"]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
            if (!isOpen && menuItems.length > 0) {
                menu.classList.add('open');
                btn.setAttribute('aria-expanded', 'true');
            } else {
                btn.setAttribute('aria-expanded', 'false');
            }
        });

        node.appendChild(btn);
        node.appendChild(menu);
    } else if (item.type === 'advert') {
        const marquee = document.createElement('div');
        marquee.className = 'cc-advert-marquee';
        if (content.scroll === false) {
            marquee.classList.add('no-scroll');
        } else {
            const speed = clamp(content.scroll_speed ?? 18, 5, 60);
            marquee.style.setProperty('--cc-advert-duration', `${speed}s`);
        }
        marquee.textContent = pickI18nLocal(item.text, item.text_i18n);
        node.appendChild(marquee);
    } else if (item.type === 'backdrop') {
        // Pure glassmorphic navbar/container background block (no interactive children)
        node.setAttribute('aria-hidden', 'true');
    } else if (item.type === 'divider') {
        const line = document.createElement('div');
        line.className = 'cc-custom-el-divider-line';
        if (item.style?.color) line.style.background = item.style.color;
        node.appendChild(line);
    }

    const localizedTip = pickI18nLocal(content.tooltip, content.tooltip_i18n);
    if (localizedTip) {
        node.title = String(localizedTip);
    }

    return node;
}

function getDefaultTranslatedLabel(node, fallback = '') {
    if (!node) return fallback;
    if (!node.dataset.ccDefaultText) {
        const current = (node.textContent || '').trim();
        if (current) node.dataset.ccDefaultText = current;
    }
    return node.dataset.ccDefaultText || fallback;
}

function applySystemButtonCustomization(target, item) {
    const c = item.content || {};
    const s = item.style || {};
    const hasCustomIcon = Boolean((c.icon && c.icon !== DEFAULT_SYSTEM_ICONS[item.id]) || safeHttpUrl(c.icon_url || '') || s.icon_color || s.icon_size);
    const hasCustomMode = c.icon_mode && c.icon_mode !== 'default';
    const locText = pickI18nLocal(item.text, item.text_i18n);
    const hasCustomText = Boolean(locText);
    const locPlaceholder = pickI18nLocal(c.placeholder, c.placeholder_i18n);
    const locTip = pickI18nLocal(c.tooltip, c.tooltip_i18n);

    if (item.id === 'login_username_field' || item.id === 'login_password_field') {
        const labelEl = target.querySelector('label');
        const inputEl = target.querySelector('.login-input');
        if (labelEl && locText) labelEl.textContent = locText;
        if (inputEl && locPlaceholder) inputEl.setAttribute('placeholder', locPlaceholder);
        return;
    }

    if (item.id === 'settings_lang_selector') {
        const infoEl = target.querySelector('#lang-info');
        if (infoEl && locText) {
            appendSafeRichText(infoEl, locText);
        }
        const mode = c.icon_mode && c.icon_mode !== 'default' ? c.icon_mode : 'both';
        const showIcon = mode === 'icon' || mode === 'both';
        const showText = mode === 'text' || mode === 'both';
        if (infoEl) infoEl.style.display = showText ? '' : 'none';
        let existingWrap = target.querySelector('.cc-lang-ico-wrap');
        if (showIcon) {
            const iconName = c.icon === 'none' ? '' : (c.icon || DEFAULT_SYSTEM_ICONS.settings_lang_selector || 'globe');
            const iconUrl = safeHttpUrl(c.icon_url || '');
            const iconPx = s.icon_size ? clamp(s.icon_size, 10, 64) : 22;
            const iconColor = s.icon_color || s.color || '#ffffff';
            if (iconName || iconUrl) {
                if (!existingWrap) {
                    existingWrap = document.createElement('span');
                    existingWrap.className = 'cc-lang-ico-wrap';
                    target.insertBefore(existingWrap, infoEl || target.firstChild);
                }
                existingWrap.textContent = '';
                appendIconNode(existingWrap, iconName, iconUrl, iconPx, iconColor);
            } else if (existingWrap) {
                existingWrap.remove();
            }
        } else if (existingWrap) {
            existingWrap.remove();
        }
        return;
    }

    if (item.id === 'settings_skin_dropzone') {
        const dzText = target.querySelector('.dropzone-text');
        const dzSub = target.querySelector('.dropzone-subtext');
        const dzReq = target.querySelector('.dropzone-requirements');
        const locSub = pickI18nLocal(c.subtitle, c.subtitle_i18n);
        const locBody = pickI18nLocal(c.body, c.body_i18n);
        if (dzText && locText) appendSafeRichText(dzText, locText);
        if (dzSub && locSub) appendSafeRichText(dzSub, locSub);
        if (dzReq && locBody) appendSafeRichText(dzReq, locBody);

        const mode = c.icon_mode && c.icon_mode !== 'default' ? c.icon_mode : 'both';
        const showIcon = mode === 'icon' || mode === 'both';
        const showText = mode === 'text' || mode === 'both';
        [dzText, dzSub, dzReq].forEach((n) => {
            if (n) n.style.display = showText ? '' : 'none';
        });

        const icoEl = target.querySelector('.dropzone-icon, .cc-dz-custom-ico');
        if (icoEl) {
            if (!showIcon) {
                icoEl.style.display = 'none';
            } else {
                icoEl.style.display = '';
                const iconName = c.icon === 'none' ? '' : (c.icon || DEFAULT_SYSTEM_ICONS.settings_skin_dropzone || 'cloud-upload');
                const iconUrl = safeHttpUrl(c.icon_url || '');
                const iconPx = s.icon_size ? clamp(s.icon_size, 14, 72) : 38;
                const iconColor = s.icon_color || s.color || '';
                if (hasCustomIcon || hasCustomMode) {
                    const holder = document.createElement('span');
                    holder.className = 'dropzone-icon cc-dz-custom-ico';
                    holder.style.display = 'inline-flex';
                    holder.style.alignItems = 'center';
                    holder.style.justifyContent = 'center';
                    if (iconColor) holder.style.color = iconColor;
                    if (appendIconNode(holder, iconName, iconUrl, iconPx, iconColor)) {
                        icoEl.replaceWith(holder);
                    }
                }
            }
        }
        return;
    }

    if (item.id === 'settings_launch_close' || item.id === 'settings_launch_close_all' || item.id === 'settings_launch_open') {
        const tipEl = target.querySelector('.launch-tooltip');
        const fallback = getDefaultTranslatedLabel(tipEl, item.label || '');
        if (tipEl) {
            tipEl.textContent = locTip || fallback;
        }
        if (!hasCustomIcon && !hasCustomMode && !hasCustomText) return;
        const btn = target.querySelector('.launch-icon-btn');
        if (!btn) return;
        btn.classList.add('cc-has-custom-content');
        const iconPx = s.icon_size
            ? clamp(s.icon_size, 12, 64)
            : (s.font_size ? Math.round(clamp(s.font_size, 12, 64) * 1.4) : 34);
        const iconColor = s.icon_color || '';
        const { iconName, iconUrl, showIcon, showText, text } = resolveButtonDisplay(item, fallback);
        btn.textContent = '';
        if (showIcon) appendIconNode(btn, iconName, iconUrl, showText ? Math.min(iconPx, 28) : iconPx, iconColor);
        if (showText && text) {
            const sp = document.createElement('span');
            sp.textContent = text;
            btn.appendChild(sp);
        }
        return;
    }

    if (!hasCustomIcon && !hasCustomMode && !hasCustomText) {
        return;
    }

    if (item.id === 'play_button' || item.id === 'settings_button') {
        const fallback = getDefaultTranslatedLabel(target, '');
        target.classList.add('cc-has-custom-content');
        populateButtonNode(target, item, fallback, false);
    } else if (item.id === 'instance_selector') {
        const btn = target.querySelector('#instance-selector-btn');
        if (!btn) return;
        const corner = btn.querySelector('.instance-selector-corner');
        const fallback = getDefaultTranslatedLabel(btn, '');
        btn.classList.add('cc-has-custom-content');
        populateButtonNode(btn, item, fallback, false);
        if (corner) btn.appendChild(corner);
    } else if (item.id === 'login_button') {
        const fallback = getDefaultTranslatedLabel(target, '');
        target.classList.add('cc-has-custom-content');
        populateButtonNode(target, item, fallback, false);
    } else if (item.id === 'login_header') {
        const { iconName, iconUrl, showIcon, showText } = resolveButtonDisplay(item, '');
        const titleEl = target.querySelector('#login-title');
        if (titleEl) {
            if (locText) titleEl.textContent = locText;
            titleEl.style.display = (hasCustomMode && !showText) ? 'none' : '';
        }
        const iconEl = target.querySelector('#login-header-icon');
        if (iconEl && (hasCustomIcon || hasCustomMode)) {
            if (!showIcon) {
                iconEl.style.display = 'none';
            } else {
                const szPx = s.icon_size ? clamp(s.icon_size, 14, 72) : 48;
                const holder = document.createElement('span');
                holder.id = 'login-header-icon';
                holder.className = 'cc-svg-ico login-icon';
                // Preserve contextual display (e.g. display: none in Microsoft-only mode!)
                holder.style.display = iconEl.style.display;
                if (appendIconNode(holder, iconName, iconUrl, szPx, s.icon_color || s.color || '')) {
                    iconEl.replaceWith(holder);
                }
            }
        }
    } else if (item.id === 'login_info') {
        if (locText && !target.textContent.trim()) {
            target.textContent = locText;
        }
    } else if (item.id === 'login_microsoft_desc') {
        if (locText) {
            appendSafeRichText(target, locText);
        }
    } else if (item.id === 'login_auth_divider') {
        const sp = target.querySelector('#auth-divider-text');
        if (sp && locText) sp.textContent = locText;
    } else if (item.id === 'login_microsoft_section') {
        if (target.style.display === 'none') return;
        const msBtn = target.querySelector('#microsoft-login-btn');
        if (msBtn) {
            const msSpan = msBtn.querySelector('#microsoft-login-text');
            const fallback = (msSpan && msSpan.textContent && msSpan.textContent.trim())
                ? msSpan.textContent.trim()
                : getDefaultTranslatedLabel(msBtn, '');
            if (!fallback && !locText && !hasCustomIcon && !hasCustomMode) return;
            msBtn.classList.add('cc-has-custom-content');
            populateButtonNode(msBtn, item, fallback, false);
            const newSpan = msBtn.querySelector('span:not(.cc-svg-ico)');
            if (newSpan && !newSpan.id) newSpan.id = 'microsoft-login-text';
        }
    } else if (item.id === 'login_cancel_btn') {
        const fallback = getDefaultTranslatedLabel(target, '');
        if (locText || hasCustomIcon || hasCustomMode) {
            target.classList.add('cc-has-custom-content');
            populateButtonNode(target, item, fallback, false);
        }
    } else if (item.id === 'settings_ram_info' || item.id === 'settings_mods_info' || item.id === 'settings_logs_info') {
        if (locText) {
            target.classList.add('cc-has-custom-content');
            appendSafeRichText(target, locText);
        }
    } else if (
        item.id === 'login_forgot_link' ||
        item.id === 'login_register_link' ||
        item.id === 'settings_ram_title' ||
        item.id === 'settings_launch_title' ||
        item.id === 'settings_mods_title' ||
        item.id === 'settings_skin_title' ||
        item.id === 'settings_lang_title' ||
        item.id === 'settings_logs_title'
    ) {
        if (locText) {
            target.textContent = locText;
        }
    } else if (
        item.id === 'settings_accounts_tab' ||
        item.id === 'settings_ram_tab' ||
        item.id === 'settings_launch_tab' ||
        item.id === 'settings_mods_tab' ||
        item.id === 'settings_skin_tab' ||
        item.id === 'settings_lang_tab' ||
        item.id === 'settings_logs_tab' ||
        item.id === 'settings_logs_refresh_btn' ||
        item.id === 'settings_logs_send_btn' ||
        item.id === 'settings_save_tab' ||
        item.id === 'settings_add_account_btn'
    ) {
        const fallbackLabel = getDefaultTranslatedLabel(target, item.label || '');
        target.classList.add('cc-has-custom-content');
        populateButtonNode(target, item, fallbackLabel, false);
    }
}

function resolveTargetNode(spec, id = '') {
    if (id) {
        const stamped = document.querySelector(`[data-cc-sys-id="${CSS.escape(id)}"]`);
        if (stamped) return stamped;
    }
    if (!spec) return null;
    let node = null;
    if (typeof spec === 'string') node = document.querySelector(spec);
    else if (typeof spec === 'object' && spec.selector) {
        const list = document.querySelectorAll(spec.selector);
        node = list[spec.index || 0] || null;
    }
    if (node && id && !node.dataset.ccSysId) {
        node.dataset.ccSysId = id;
    }
    return node;
}

function applySystemElements(items, selectorMap, theme, customLayerHost, handlers) {
    if (!Array.isArray(items)) return;

    const homeContent = document.querySelector('.panel.home .home-content');
    const loginContent = document.querySelector('.panel.login .login-content');
    const settingsContent = document.querySelector('.panel.settings .settings-content');
    const settingsTabPanels = settingsContent
        ? Array.from(settingsContent.querySelectorAll('.tabs-settings-content'))
        : [];

    const CONTAINER_PRIORITY = new Set([
        'login_card',
        'login_azuriom_form',
        'login_microsoft_section',
        'settings_sidebar',
        'settings_launch_options',
    ]);
    const orderedItems = [...items].sort((a, b) => {
        const pa = a && (CONTAINER_PRIORITY.has(a.id) || String(a.id || '').endsWith('_panel')) ? 0 : 1;
        const pb = b && (CONTAINER_PRIORITY.has(b.id) || String(b.id || '').endsWith('_panel')) ? 0 : 1;
        return pa - pb;
    });

    orderedItems.forEach((item) => {
        if (!item || typeof item !== 'object') return;

        if (item.type !== 'system') {
            if (item.visible === false || !customLayerHost) return;
            const node = buildCustomElementNode(item, theme, handlers);
            if (node) customLayerHost.appendChild(node);
            return;
        }

        const spec = selectorMap[item.id];
        const target = resolveTargetNode(spec, item.id);
        if (!target) return;

        rememberOriginalMount(target);

        const wasUserHidden = target.dataset.ccUserHidden === '1';
        const isUserHidden = !NON_HIDEABLE_IDS.has(item.id) && item.hideable && item.visible === false;
        const keepSlotOnHide = !item.id.endsWith('_panel') && item.id !== 'video_widget' && item.id !== 'advert_banner';
        if (isUserHidden) {
            target.dataset.ccUserHidden = '1';
            if (keepSlotOnHide) {
                target.style.removeProperty('display');
                target.classList.add('cc-user-hidden');
                target.style.visibility = 'hidden';
                target.style.pointerEvents = 'none';
                target.setAttribute('aria-hidden', 'true');
                if ((item.id === 'player_role' || item.id === 'player_money') && !target.textContent) {
                    target.textContent = '\u00A0';
                }
                if (target.tagName === 'BUTTON' || target.tagName === 'A' || target.tagName === 'INPUT') {
                    target.tabIndex = -1;
                }
            } else {
                target.style.display = 'none';
            }
        } else {
            delete target.dataset.ccUserHidden;
            target.classList.remove('cc-user-hidden');
            if (wasUserHidden) {
                target.style.removeProperty('visibility');
                target.style.removeProperty('pointer-events');
                target.removeAttribute('aria-hidden');
                if (target.tagName === 'BUTTON' || target.tagName === 'A' || target.tagName === 'INPUT') {
                    target.removeAttribute('tabindex');
                }
            }
            if (
                item.id === 'maintenance_notice' ||
                item.id === 'login_cancel_btn' ||
                item.id === 'login_azuriom_form' ||
                item.id === 'login_username_field' ||
                item.id === 'login_password_field' ||
                item.id === 'login_auth_divider' ||
                item.id === 'login_microsoft_desc' ||
                item.id === 'login_microsoft_section' ||
                item.id === 'login_button' ||
                item.id === 'settings_capes_section' ||
                item.id === 'settings_skin_dropzone' ||
                item.id === 'settings_logs_report_id' ||
                item.id === 'player_role' ||
                item.id === 'player_money' ||
                item.id === 'video_widget' ||
                item.id === 'advert_banner'
            ) {
                // Keep contextual visibility controlled by runtime state handlers
                if (wasUserHidden) {
                    target.style.removeProperty('display');
                }
            } else if (item.id === 'settings_mods_tab') {
                // Keep vanilla/modded visibility controlled by updateModsTabVisibility()
                if (wasUserHidden) {
                    target.style.removeProperty('display');
                }
            } else if (!item.id.endsWith('_panel')) {
                target.style.removeProperty('display');
            }
        }

        const sysTip = pickI18nLocal(item.content?.tooltip, item.content?.tooltip_i18n);
        if (sysTip) {
            target.title = String(sysTip);
        }

        applySystemButtonCustomization(target, item);
        applySystemElementStyles(target, item, theme);

        const l = item.layout || {};
        if (l.mode === 'free') {
            // Decouple settings sidebar backdrop from its tab buttons so moving/resizing the bar NEVER drags tabs
            if (item.id === 'settings_sidebar' && settingsContent) {
                let floatRail = settingsContent.querySelector('.cc-settings-tabs-float');
                if (!floatRail) {
                    floatRail = document.createElement('div');
                    floatRail.className = 'cc-settings-tabs-float';
                    settingsContent.appendChild(floatRail);
                }
                Array.from(target.querySelectorAll(':scope > .tab-btn-css')).forEach((btn) => {
                    rememberOriginalMount(btn);
                    if (!btn.classList.contains('cc-layout-free-el')) {
                        floatRail.appendChild(btn);
                    }
                });
            }
            // Reparent out of ANY ancestor with backdrop-filter, transform, overflow:hidden, or max-width (they trap position:fixed!)
            if (selectorMap === HOME_SELECTOR_MAP && homeContent && target.parentNode !== homeContent) {
                homeContent.appendChild(target);
            } else if (selectorMap === LOGIN_SELECTOR_MAP && loginContent && target.parentNode !== loginContent) {
                if (item.id !== 'login_card') ensureFlowPlaceholder(target);
                loginContent.appendChild(target);
            } else if (selectorMap === SETTINGS_SELECTOR_MAP && settingsContent && item.id !== 'settings_sidebar') {
                if (item.id.endsWith('_panel')) {
                    if (target.parentNode !== settingsContent) settingsContent.appendChild(target);
                } else {
                    const tabPanelAncestor = target.closest('.tabs-settings-content');
                    const origInfo = originalMounts.get(target);
                    const origPanel = tabPanelAncestor || (origInfo?.parent?.closest ? origInfo.parent.closest('.tabs-settings-content') : null);
                    const tabIdx = origPanel ? getSettingsPanelIndex(settingsContent, origPanel) : -1;
                    if (tabIdx >= 0) {
                        const freeLayer = getOrCreateSettingsFreeLayer(settingsContent, tabIdx);
                        if (target.parentNode !== freeLayer) {
                            if (item.id.startsWith('settings_launch_')) ensureFlowPlaceholder(target);
                            freeLayer.appendChild(target);
                        }
                    } else if (target.closest('.tabs-settings-btn, .cc-settings-tabs-float')) {
                        settingsContent.appendChild(target);
                    }
                }
            }
            target.classList.add('cc-layout-free-el');
            target.style.left = `${clamp(l.x, 0, 97.5)}%`;
            target.style.top = `${clamp(l.y, 0, 97.0)}%`;
            target.style.width = `${clamp(l.w, 2.5, 100)}%`;
            target.style.height = `${clamp(l.h, 3.0, 100)}%`;
            target.style.zIndex = (item.id === 'settings_sidebar' || item.id === 'login_card')
                ? String(clamp(l.z || 4, 1, 10))
                : String(clamp(l.z || 22, 1, 100));
        } else {
            if (item.id === 'settings_sidebar') {
                const floatRail = document.querySelector('.panel.settings .cc-settings-tabs-float');
                if (floatRail) {
                    Array.from(floatRail.querySelectorAll(':scope > .tab-btn-css')).forEach((btn) => {
                        if (!btn.classList.contains('cc-layout-free-el')) {
                            target.appendChild(btn);
                        }
                    });
                    if (!floatRail.children.length) floatRail.remove();
                }
            }
            target.classList.remove('cc-layout-free-el');
            target.style.removeProperty('left');
            target.style.removeProperty('top');
            target.style.removeProperty('width');
            target.style.removeProperty('height');
            target.style.removeProperty('z-index');
            restoreOriginalMount(target);
        }
    });
}

function collectReferencedPageIds(homeElements) {
    const refs = new Set();
    if (!Array.isArray(homeElements)) return refs;
    homeElements.forEach((item) => {
        const c = item?.content || {};
        if (item?.type === 'button' && c.action_type === 'page' && c.action_target) {
            refs.add(c.action_target);
        } else if (item?.type === 'dropdown' && Array.isArray(c.menu_items)) {
            c.menu_items.forEach((mi) => {
                if (mi?.action_type === 'page' && mi.action_target) refs.add(mi.action_target);
            });
        }
    });
    return refs;
}

function buildCustomPages(customPages, theme, handlers, explicitNav, homeElements) {
    document.querySelectorAll('.cc-static-page-panel, .cc-custom-nav-group').forEach((n) => n.remove());

    if (!Array.isArray(customPages) || customPages.length === 0) return;

    const sidebarMiddle = document.querySelector('.sidebar-middle');
    const panelsHost = document.querySelector('.panels');
    if (!panelsHost) return;

    const referencedPages = collectReferencedPageIds(homeElements);
    const shouldAddLegacyButtons = !explicitNav && theme.sidebar_position !== 'none';
    const navGroup = document.createElement('div');
    navGroup.className = 'cc-custom-nav-group';

    customPages.forEach((page) => {
        if (!page || !page.id) return;

        // Only auto-inject legacy sidebar buttons for old v1 presets with no explicit_nav flag
        if (shouldAddLegacyButtons && !referencedPages.has(page.id)) {
            const navBtn = document.createElement('button');
            navBtn.type = 'button';
            navBtn.className = 'cc-custom-nav-btn';
            navBtn.title = pickI18nLocal(page.title, page.title_i18n) || 'Page';
            navBtn.dataset.ccPageId = page.id;
            appendIconNode(navBtn, page.icon || 'file-text', '', 18);
            navBtn.addEventListener('click', () => handlers.openPage(page.id));
            navGroup.appendChild(navBtn);
        }

        const panel = document.createElement('section');
        panel.className = 'cc-static-page-panel';
        panel.dataset.ccPageId = page.id;
        if (page.bg_color) panel.style.backgroundColor = page.bg_color;
        const pageBg = safeHttpUrl(page.bg_image || '');
        if (pageBg) {
            panel.style.backgroundImage = `linear-gradient(rgba(0,0,0,0.45), rgba(0,0,0,0.45)), url("${pageBg}")`;
            panel.style.backgroundSize = 'cover';
            panel.style.backgroundPosition = 'center';
        }

        const showHeader = page.show_header !== false;
        const showTitle = page.show_title !== false;
        const headerLayout = page.header_layout && typeof page.header_layout === 'object' ? page.header_layout : {};
        const headerStyle = page.header_style && typeof page.header_style === 'object' ? page.header_style : {};
        const backCfg = page.back_button && typeof page.back_button === 'object' ? page.back_button : {};
        const backVisible = backCfg.visible !== false;
        const backLayout = backCfg.layout && typeof backCfg.layout === 'object' ? backCfg.layout : {};
        const backStyle = backCfg.style && typeof backCfg.style === 'object' ? backCfg.style : {};
        const headerIsFree = headerLayout.mode === 'free';
        const backIsFree = backLayout.mode === 'free';

        let header = null;
        if (showHeader) {
            header = document.createElement('div');
            header.className = 'cc-static-page-header';
            header.dataset.ccId = '__page_header__';
            applySafeStyle(header, headerStyle, theme, false);
            if (headerIsFree) {
                header.classList.add('cc-layout-free-el');
                header.style.left = `${clamp(headerLayout.x ?? 2, 0, 97.5)}%`;
                header.style.top = `${clamp(headerLayout.y ?? 6.4, 0, 97.0)}%`;
                header.style.width = `${clamp(headerLayout.w ?? 96, 2.5, 100)}%`;
                header.style.height = `${clamp(headerLayout.h ?? 8, 3.0, 100)}%`;
                header.style.zIndex = String(clamp(headerLayout.z ?? 10, 1, 100));
            }
            if (showTitle) {
                const title = document.createElement('h2');
                title.className = 'cc-static-page-title';
                title.textContent = pickI18nLocal(page.title, page.title_i18n) || 'Page';
                applyTextProps(title, headerStyle);
                header.appendChild(title);
            } else {
                const spacer = document.createElement('div');
                spacer.style.flex = '1';
                header.appendChild(spacer);
            }
        }

        let backBtn = null;
        if (backVisible) {
            backBtn = document.createElement('button');
            backBtn.type = 'button';
            backBtn.className = 'cc-static-page-back';
            backBtn.dataset.ccId = '__page_back__';
            const backLabels = { fr: 'Accueil', en: 'Home', es: 'Inicio', de: 'Startseite', ru: 'Главная' };
            const defaultBackLabel = backLabels[currentUiLang.split('-')[0]] || backLabels.en;
            const resolvedIcon = backCfg.icon === undefined ? 'arrow-left' : backCfg.icon;
            const resolvedMode = backCfg.icon_mode && backCfg.icon_mode !== 'default' ? backCfg.icon_mode : 'both';
            const virtualBack = {
                id: '__page_back__',
                type: 'button',
                label: defaultBackLabel,
                text: backCfg.text || '',
                text_i18n: backCfg.text_i18n || {},
                layout: backLayout,
                style: backStyle,
                content: {
                    icon: resolvedIcon,
                    icon_url: backCfg.icon_url || '',
                    icon_mode: resolvedMode,
                    tooltip: backCfg.tooltip || '',
                    tooltip_i18n: backCfg.tooltip_i18n || {},
                },
            };
            applySafeStyle(backBtn, backStyle, theme, false);
            populateButtonNode(backBtn, virtualBack, defaultBackLabel, false);
            backBtn.addEventListener('click', () => handlers.openPage('home'));
            if (backIsFree) {
                backBtn.classList.add('cc-layout-free-el');
                backBtn.style.left = `${clamp(backLayout.x ?? 84, 0, 97.5)}%`;
                backBtn.style.top = `${clamp(backLayout.y ?? 6, 0, 97.0)}%`;
                backBtn.style.width = `${clamp(backLayout.w ?? 12, 2.5, 100)}%`;
                backBtn.style.height = `${clamp(backLayout.h ?? 5, 3.0, 100)}%`;
                backBtn.style.zIndex = String(clamp(backLayout.z ?? 20, 1, 100));
            }
        }

        if (header) {
            if (backBtn && !backIsFree) {
                header.appendChild(backBtn);
            }
            panel.appendChild(header);
        }

        const elements = Array.isArray(page.elements) ? page.elements.filter((i) => i && i.visible !== false) : [];
        const hasFree = elements.some((i) => i.layout?.mode === 'free') || backIsFree || headerIsFree;
        const body = document.createElement('div');
        body.className = hasFree ? 'cc-static-page-canvas' : 'cc-static-page-flow';

        if (backBtn && (!header || backIsFree)) {
            if (backIsFree) {
                panel.appendChild(backBtn);
            } else {
                backBtn.style.alignSelf = 'flex-start';
                body.appendChild(backBtn);
            }
        }

        elements.forEach((item) => {
            const node = buildCustomElementNode(item, theme, handlers);
            if (node) body.appendChild(node);
        });

        panel.appendChild(body);
        panelsHost.appendChild(panel);
    });

    if (sidebarMiddle && navGroup.children.length > 0) {
        sidebarMiddle.appendChild(navGroup);
    }
}

export function applyUiLayout(config, { openExternalUrl } = {}) {
    const layout = config && config.ui_layout;
    if (!layout || typeof layout !== 'object' || layout.version !== 1) return;

    currentUiLang = resolveActiveUiLang(layout);

    const homeEls = Array.isArray(layout.elements?.home) ? layout.elements.home : [];
    const hasBackdropNavbar = Boolean(
        layout.explicit_nav || homeEls.some((i) => i && i.type === 'backdrop')
    );

    const theme = layout.theme || {};
    applyTheme(theme, hasBackdropNavbar);

    if (!dropdownDismissBound) {
        dropdownDismissBound = true;
        document.addEventListener('click', () => {
            document.querySelectorAll('.cc-dropdown-menu.open').forEach((m) => m.classList.remove('open'));
            document.querySelectorAll('.cc-custom-el-dropdown [aria-expanded="true"]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                document.querySelectorAll('.cc-dropdown-menu.open').forEach((m) => m.classList.remove('open'));
                document.querySelectorAll('.cc-custom-el-dropdown [aria-expanded="true"]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
            }
        });
    }

    const openPage = (pageId) => {
        const homePanel = document.querySelector('.panel.home');
        const customPanels = document.querySelectorAll('.cc-static-page-panel');
        const navBtns = document.querySelectorAll('.cc-custom-nav-btn');
        const pageTargets = document.querySelectorAll('[data-cc-page-target]');

        document.querySelectorAll('.cc-dropdown-menu.open').forEach((m) => m.classList.remove('open'));
        document.querySelectorAll('.cc-custom-el-dropdown [aria-expanded="true"]').forEach((b) => b.setAttribute('aria-expanded', 'false'));

        if (pageId === 'home') {
            customPanels.forEach((p) => p.classList.remove('active'));
            navBtns.forEach((b) => b.classList.remove('active'));
            pageTargets.forEach((b) => b.classList.remove('cc-page-link-active'));
            if (homePanel) homePanel.classList.add('active');
            return;
        }

        let found = false;
        customPanels.forEach((p) => {
            const match = p.dataset.ccPageId === pageId;
            p.classList.toggle('active', match);
            if (match) found = true;
        });
        navBtns.forEach((b) => b.classList.toggle('active', b.dataset.ccPageId === pageId));
        pageTargets.forEach((b) => b.classList.toggle('cc-page-link-active', b.dataset.ccPageTarget === pageId));
        if (found && homePanel) {
            homePanel.classList.remove('active');
        }
    };

    const handlers = { openExternalUrl, openPage };

    document.querySelectorAll('.cc-custom-layer, .cc-backdrop-layer').forEach((n) => n.remove());

    const makeLayers = (host, items) => {
        if (!host || !Array.isArray(items)) return { custom: null, backdrop: null };
        let backdrop = null;
        if (items.some((i) => i && i.type === 'backdrop' && i.visible !== false)) {
            backdrop = document.createElement('div');
            backdrop.className = 'cc-backdrop-layer';
            host.insertBefore(backdrop, host.firstChild);
        }
        let custom = null;
        if (items.some((i) => i && i.type !== 'system' && i.type !== 'backdrop')) {
            custom = document.createElement('div');
            custom.className = 'cc-custom-layer';
            host.appendChild(custom);
        }
        return { custom, backdrop };
    };

    const homeLayers = makeLayers(document.querySelector('.panel.home .home-content'), layout.elements?.home);
    const loginLayers = makeLayers(document.querySelector('.panel.login .login-content'), layout.elements?.login);
    const settingsLayers = makeLayers(document.querySelector('.panel.settings .settings-content'), layout.elements?.settings);

    const applyScreen = (items, selectorMap, layers) => {
        if (!Array.isArray(items)) return;
        const nonBackdrop = [];
        items.forEach((item) => {
            if (item && item.type === 'backdrop') {
                if (item.visible !== false && layers.backdrop) {
                    const node = buildCustomElementNode(item, theme, handlers);
                    if (node) layers.backdrop.appendChild(node);
                }
            } else {
                nonBackdrop.push(item);
            }
        });
        applySystemElements(nonBackdrop, selectorMap, theme, layers.custom, handlers);
    };

    applyScreen(layout.elements?.home, HOME_SELECTOR_MAP, homeLayers);
    applyScreen(layout.elements?.login, LOGIN_SELECTOR_MAP, loginLayers);
    const loginEls = Array.isArray(layout.elements?.login) ? layout.elements.login : [];
    const anyLoginFree = loginEls.some((it) => it && it.type === 'system' && it.id !== 'login_card' && it.layout?.mode === 'free');
    const loginCardMain = document.querySelector('.panel.login .login-card-main');
    if (loginCardMain) {
        loginCardMain.classList.toggle('cc-login-card-detached', anyLoginFree);
    }
    const rawAuthMode = String(config?.auth_mode || '').toLowerCase();
    const isMsOnly = rawAuthMode === 'microsoft';
    const isAzOnly = rawAuthMode !== 'microsoft' && rawAuthMode !== 'both';
    const setAuthDisplay = (id, show, displayVal = '') => {
        const node = document.getElementById(id);
        if (!node || node.dataset.ccUserHidden === '1') return;
        if (!show) node.style.display = 'none';
        else if (displayVal) node.style.display = displayVal;
        else node.style.removeProperty('display');
    };
    setAuthDisplay('azuriom-auth-section', !isMsOnly, 'flex');
    setAuthDisplay('login-username-group', !isMsOnly);
    setAuthDisplay('login-password-group', !isMsOnly);
    setAuthDisplay('login-btn', !isMsOnly);
    setAuthDisplay('auth-divider', rawAuthMode === 'both', 'flex');
    setAuthDisplay('microsoft-auth-section', !isAzOnly, 'flex');
    setAuthDisplay('microsoft-auth-desc', isMsOnly, 'block');
    applyScreen(layout.elements?.settings, SETTINGS_SELECTOR_MAP, settingsLayers);
    ensureSettingsTabObserver();
    syncSettingsFreeLayers();
    buildCustomPages(layout.custom_pages, theme, handlers, Boolean(layout.explicit_nav), layout.elements?.home);
}
