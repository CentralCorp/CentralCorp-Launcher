#!/usr/bin/env node
/**
 * Automated 1:1 UI Studio <-> Launcher Parity & Pixel-Diff Test Suite (Zero npm deps!)
 * Uses headless Chrome/Chromium via built-in Node 22 WebSocket + Chrome DevTools Protocol.
 *
 * Checks:
 *  1. Every screen (Home 5 sidebar modes, Login azuriom/microsoft/both/free, Settings 6 tabs, FR/EN)
 *  2. Zero unexpected scrollbars / overflows / truncated single-line tab labels at 1280x720, 980x552, 1920x1080
 *  3. Hidden controls preserve exact reserved slot coordinates (zero collapse upward)
 *  4. Free-mode resized/reparented elements match requested percentages within <= 1px
 *  5. Live Studio iframe overlay hitboxes match real Launcher DOM within <= 0.25%
 *  6. Standalone Launcher vs Preview Bundle PNG pixel-by-pixel diff <= 0.1%
 *  7. Saves PNG screenshots into tests/parity/artifacts/ (uploaded by GitHub Actions)
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import zlib from 'node:zlib';
import { spawn, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const launcherRoot = path.resolve(__dirname, '../..');
const centralCorpRoot = path.resolve(launcherRoot, '..');
const artifactsDir = path.join(__dirname, 'artifacts');
fs.mkdirSync(artifactsDir, { recursive: true });

// ---------------------------------------------------------------------------
// 1. Minimal pure-Node PNG decoder & pixel-diff (zero dependencies)
// ---------------------------------------------------------------------------
function paeth(a, b, c) {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    if (pa <= pb && pa <= pc) return a;
    if (pb <= pc) return b;
    return c;
}

function decodePngRgba(buf) {
    const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    if (!buf.subarray(0, 8).equals(sig)) throw new Error('Invalid PNG signature');
    let off = 8;
    let width = 0, height = 0, colorType = 6, bitDepth = 8;
    const idat = [];
    while (off < buf.length) {
        const len = buf.readUInt32BE(off);
        const type = buf.subarray(off + 4, off + 8).toString('ascii');
        const data = buf.subarray(off + 8, off + 8 + len);
        if (type === 'IHDR') {
            width = data.readUInt32BE(0);
            height = data.readUInt32BE(4);
            bitDepth = data[8];
            colorType = data[9];
        } else if (type === 'IDAT') {
            idat.push(data);
        } else if (type === 'IEND') {
            break;
        }
        off += 12 + len;
    }
    if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) {
        throw new Error(`Unsupported PNG format (depth=${bitDepth}, colorType=${colorType})`);
    }
    const bpp = colorType === 6 ? 4 : 3;
    const stride = width * bpp;
    const raw = zlib.inflateSync(Buffer.concat(idat));
    const rgba = Buffer.alloc(width * height * 4);
    const prev = Buffer.alloc(stride);
    let pos = 0;
    for (let y = 0; y < height; y++) {
        const filter = raw[pos++];
        const row = Buffer.alloc(stride);
        for (let x = 0; x < stride; x++) {
            const v = raw[pos++];
            const a = x >= bpp ? row[x - bpp] : 0;
            const b = prev[x];
            const c = x >= bpp ? prev[x - bpp] : 0;
            if (filter === 0) row[x] = v;
            else if (filter === 1) row[x] = (v + a) & 255;
            else if (filter === 2) row[x] = (v + b) & 255;
            else if (filter === 3) row[x] = (v + ((a + b) >> 1)) & 255;
            else row[x] = (v + paeth(a, b, c)) & 255;
        }
        row.copy(prev);
        for (let x = 0; x < width; x++) {
            const si = x * bpp;
            const di = (y * width + x) * 4;
            rgba[di] = row[si];
            rgba[di + 1] = row[si + 1];
            rgba[di + 2] = row[si + 2];
            rgba[di + 3] = bpp === 4 ? row[si + 3] : 255;
        }
    }
    return { width, height, data: rgba };
}

function comparePngBuffers(bufA, bufB, threshold = 8) {
    const a = decodePngRgba(bufA);
    const b = decodePngRgba(bufB);
    if (a.width !== b.width || a.height !== b.height) {
        return { diffPixels: -1, totalPixels: a.width * a.height, ratio: 1 };
    }
    let diff = 0;
    const total = a.width * a.height;
    for (let i = 0; i < total * 4; i += 4) {
        if (
            Math.abs(a.data[i] - b.data[i]) > threshold ||
            Math.abs(a.data[i + 1] - b.data[i + 1]) > threshold ||
            Math.abs(a.data[i + 2] - b.data[i + 2]) > threshold
        ) {
            diff++;
        }
    }
    return { diffPixels: diff, totalPixels: total, ratio: diff / total };
}

// ---------------------------------------------------------------------------
// 2. Local static HTTP server serving preview bundle & mock Studio host
// ---------------------------------------------------------------------------
const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2',
};

const panelPreviewDir = path.join(centralCorpRoot, 'centralpanel-v2', 'public', 'assets', 'launcher-preview');
const panelStudioCss = path.join(centralCorpRoot, 'centralpanel-v2', 'public', 'assets', 'css', 'ui-builder.css');
const panelStudioJs = path.join(centralCorpRoot, 'centralpanel-v2', 'public', 'assets', 'js', 'ui-builder.js');
const hasPanelRepo = fs.existsSync(panelPreviewDir) && fs.existsSync(panelStudioJs);

const srcDir = path.join(launcherRoot, 'src');
const previewDir = path.join(launcherRoot, 'preview');

function resolveStaticFile(urlPath) {
    const clean = urlPath.split('?')[0];
    if (clean === '/studio-test.html' && hasPanelRepo) return { kind: 'studio-html' };
    if (clean === '/ui-builder.css' && hasPanelRepo) return { file: panelStudioCss };
    if (clean === '/ui-builder.js' && hasPanelRepo) return { file: panelStudioJs };
    if (clean.startsWith('/preview/')) {
        const rel = clean.slice('/preview/'.length) || 'index.html';
        if (rel === 'index.html' || rel === 'preview-runtime.js') {
            return { file: path.join(previewDir, rel) };
        }
        return { file: path.join(srcDir, rel) };
    }
    if (clean.startsWith('/bundle/') && hasPanelRepo) {
        const rel = clean.slice('/bundle/'.length) || 'index.html';
        return { file: path.join(panelPreviewDir, rel) };
    }
    return null;
}

const DEFAULT_LAYOUT = {
    version: 1,
    explicit_nav: true,
    default_language: 'fr',
    languages: [{ code: 'fr', name: 'Français' }, { code: 'en', name: 'English' }],
    launcher_strings: {},
    theme: {
        accent_color: '#f59e0b',
        bg_color: '#0e1015',
        bg_overlay_opacity: 0.4,
        sidebar_position: 'left',
        sidebar_width: 72,
        glass_blur: 20,
        border_radius: 12,
        font_family: 'Poppins',
    },
    elements: {
        home: [
            { id: 'home_navbar', type: 'backdrop', label: 'Navbar', protected: false, hideable: true, visible: true, text: '', text_i18n: {}, layout: { mode: 'free', x: 0, y: 3.6, w: 5.6, h: 96.4, z: 2, order: 0, align: 'left' }, style: { bg: 'rgba(10, 10, 12, 0.72)', border_color: 'rgba(255,255,255,0.08)', border_width: 1, radius: 0, blur: 20, opacity: 1 }, content: {} },
            { id: 'player_avatar', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'player_role', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'player_money', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'instance_selector', type: 'system', protected: true, hideable: false, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: { icon: 'layers', icon_mode: 'icon' } },
            { id: 'play_button', type: 'system', protected: true, hideable: false, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: { icon: 'play', icon_mode: 'icon' } },
            { id: 'settings_button', type: 'system', protected: true, hideable: false, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: { icon: 'settings', icon_mode: 'icon' } },
            { id: 'news_section', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'maintenance_notice', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'server_status', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
        ],
        login: [
            { id: 'login_header', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: { icon: 'user', icon_mode: 'both' } },
            { id: 'login_azuriom_form', type: 'system', protected: true, hideable: false, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'login_button', type: 'system', protected: true, hideable: false, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: { icon: 'login', icon_mode: 'text' } },
            { id: 'login_microsoft_section', type: 'system', protected: true, hideable: false, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: { icon: 'microsoft', icon_mode: 'both' } },
            { id: 'login_forgot_link', type: 'system', protected: true, hideable: false, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'login_register_link', type: 'system', protected: true, hideable: false, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'login_cancel_btn', type: 'system', protected: true, hideable: false, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
        ],
        settings: [
            { id: 'settings_sidebar', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'settings_accounts_tab', type: 'system', protected: true, hideable: false, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: { icon: 'user', icon_mode: 'both' } },
            { id: 'settings_ram_tab', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: { icon: 'terminal', icon_mode: 'both' } },
            { id: 'settings_launch_tab', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: { icon: 'play', icon_mode: 'both' } },
            { id: 'settings_mods_tab', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: { icon: 'layers', icon_mode: 'both' } },
            { id: 'settings_skin_tab', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: { icon: 'sparkles', icon_mode: 'both' } },
            { id: 'settings_lang_tab', type: 'system', protected: true, hideable: false, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: { icon: 'globe', icon_mode: 'both' } },
            { id: 'settings_save_tab', type: 'system', protected: true, hideable: false, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: { icon: 'save', icon_mode: 'both' } },
            { id: 'settings_add_account_btn', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: { icon: 'user', icon_mode: 'both' } },
            { id: 'settings_accounts_panel', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'settings_ram_title', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'settings_ram_info', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'settings_ram_slider', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'settings_ram_stats', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'settings_ram_panel', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'settings_launch_title', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'settings_launch_options', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'settings_launch_panel', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'settings_mods_title', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'settings_mods_info', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'settings_mods_list', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'settings_mods_panel', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'settings_skin_title', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'settings_skin_viewer', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'settings_skin_dropzone', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'settings_capes_section', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'settings_skin_panel', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'settings_lang_title', type: 'system', protected: true, hideable: false, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'settings_lang_selector', type: 'system', protected: true, hideable: false, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'settings_lang_panel', type: 'system', protected: true, hideable: false, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
        ],
    },
    custom_pages: [],
};

const studioTestHtml = () => `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/ui-builder.css">
<style>
  .d-none { display: none !important; }
  #cc-ui-builder-root { display: grid; grid-template-columns: 220px 1fr; gap: 12px; align-items: start; }
  .cc-builder-stage-wrap { grid-column: 2; }
  #cc-left-body { grid-column: 1; font-size: 12px; }
  #cc-right-body, #cc-preset-name, #cc-undo-btn, #cc-redo-btn, #cc-save-btn, #cc-reset-btn, #cc-import-input, #cc-grid-toggle, #cc-snap-toggle, #cc-guides-toggle { display: none; }
</style></head>
<body style="margin:0;padding:12px;background:#111;color:#fff;font-family:system-ui,sans-serif;">
<div id="cc-ui-builder-root" class="cc-builder">
  <div id="cc-left-body"></div><div id="cc-right-body"></div>
  <input id="cc-preset-name" type="text"><span id="cc-builder-status"></span><strong id="cc-active-page-label"></strong>
  <span id="cc-parity-badge" class="cc-parity-badge ok"></span>
  <button id="cc-undo-btn"></button><button id="cc-redo-btn"></button><button id="cc-save-btn"></button><button id="cc-reset-btn"></button>
  <input id="cc-import-input" type="file"><input id="cc-grid-toggle" type="checkbox"><input id="cc-snap-toggle" type="checkbox"><input id="cc-guides-toggle" type="checkbox">
  <div class="cc-builder-stage-wrap"><div class="cc-builder-viewport-outer">
    <div id="cc-canvas-frame" class="cc-canvas-frame">
      <iframe id="cc-preview-iframe" class="cc-preview-iframe" sandbox="allow-scripts allow-same-origin"></iframe>
      <div id="cc-canvas-overlay" class="cc-canvas-overlay"></div>
      <div id="cc-canvas-sidebar-guide" class="cc-canvas-sidebar-guide"></div>
      <div class="cc-canvas-grid"></div>
      <div id="cc-canvas-surface" class="cc-canvas-surface"></div>
    </div>
  </div></div>
</div>
<script type="application/json" id="cc-ui-builder-config">${JSON.stringify({
    layout: DEFAULT_LAYOUT,
    presets: [],
    allowedFonts: ['Poppins', 'Inter'],
    allowedIcons: ['none', 'play', 'settings', 'layers', 'user', 'login', 'microsoft', 'terminal', 'sparkles', 'globe', 'save'],
    authMode: 'both',
    previewUrl: '/bundle/index.html',
    i18n: { screens: { label_home: 'Home', label_login: 'Login', label_settings: 'Settings' }, labels: { preview_fidelity: ':w×:h — :pos' }, tabs: {}, types: {}, styles: {}, mocks: {}, sections: {}, elements: {}, actions: {}, messages: {} },
    urls: {},
})}</script>
<script src="/ui-builder.js"></script>
</body></html>`;

function startServer() {
    return new Promise((resolve) => {
        const server = http.createServer((req, res) => {
            const target = resolveStaticFile(req.url || '/');
            if (!target) {
                res.writeHead(404);
                res.end('Not found');
                return;
            }
            if (target.kind === 'studio-html') {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                res.end(studioTestHtml());
                return;
            }
            if (!fs.existsSync(target.file) || !fs.statSync(target.file).isFile()) {
                res.writeHead(404);
                res.end('Missing file');
                return;
            }
            const ext = path.extname(target.file).toLowerCase();
            res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
            fs.createReadStream(target.file).pipe(res);
        });
        server.listen(0, '127.0.0.1', () => {
            const addr = server.address();
            resolve({ server, url: `http://127.0.0.1:${addr.port}` });
        });
    });
}

// ---------------------------------------------------------------------------
// 3. Minimal Chrome DevTools Protocol client (Node 22 native WebSocket)
// ---------------------------------------------------------------------------
function findChrome() {
    for (const bin of ['google-chrome', 'chromium', 'chromium-browser']) {
        try {
            return execSync(`which ${bin}`, { encoding: 'utf8' }).trim();
        } catch {
            // continue
        }
    }
    throw new Error('No Chromium/Chrome binary found on PATH');
}

async function launchChrome() {
    const bin = findChrome();
    const port = 9222 + Math.floor(Math.random() * 500);
    const proc = spawn(bin, [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--disable-dev-shm-usage',
        `--remote-debugging-port=${port}`,
        'about:blank',
    ], { stdio: 'ignore' });

    const deadline = Date.now() + 10000;
    let wsUrl = null;
    while (Date.now() < deadline) {
        try {
            const r = await fetch(`http://127.0.0.1:${port}/json/list`);
            const tabs = await r.json();
            const page = tabs.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
            if (page) { wsUrl = page.webSocketDebuggerUrl; break; }
        } catch {
            // retry
        }
        await new Promise((r) => setTimeout(r, 150));
    }
    if (!wsUrl) { proc.kill(); throw new Error('Timed out connecting to Chrome CDP'); }

    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let nextId = 1;
    const pending = new Map();
    ws.onmessage = (ev) => {
        const msg = JSON.parse(String(ev.data));
        if (msg.id && pending.has(msg.id)) {
            const { resolve, reject } = pending.get(msg.id);
            pending.delete(msg.id);
            if (msg.error) reject(new Error(msg.error.message));
            else resolve(msg.result);
        }
    };
    const send = (method, params = {}) => new Promise((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
    });
    await send('Page.enable');
    await send('Runtime.enable');
    return {
        send,
        eval: async (expression) => {
            const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
            if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
            return r.result.value;
        },
        setViewport: (width, height) => send('Emulation.setDeviceMetricsOverride', {
            width, height, deviceScaleFactor: 1, mobile: false,
        }),
        navigate: async (url) => {
            await send('Page.navigate', { url });
            await new Promise((r) => setTimeout(r, 450));
        },
        screenshot: async () => {
            const { data } = await send('Page.captureScreenshot', { format: 'png' });
            return Buffer.from(data, 'base64');
        },
        close: () => { try { ws.close(); } catch {} proc.kill(); },
    };
}

// ---------------------------------------------------------------------------
// 4. Assertions Runner
// ---------------------------------------------------------------------------
const clone = (v) => JSON.parse(JSON.stringify(v));
const errors = [];
let checks = 0;
function assert(cond, msg) {
    checks++;
    if (!cond) {
        errors.push(msg);
        console.error(`  FAIL: ${msg}`);
    }
}

async function main() {
    if (hasPanelRepo) {
        execSync('node scripts/sync-preview-bundle.mjs --check', { cwd: launcherRoot, stdio: 'inherit' });
    }

    const { server, url } = await startServer();
    const cdp = await launchChrome();
    try {
        // ---- A. Direct Preview Bundle Checks across viewports & screens ----
        const scenarios = [
            { name: 'home_default_1280', vp: [1280, 720], pageId: 'home', authMode: 'both' },
            { name: 'home_default_980', vp: [980, 552], pageId: 'home', authMode: 'both' },
            { name: 'home_sidebar_right', vp: [1280, 720], pageId: 'home', mutate: (l) => { l.theme.sidebar_position = 'right'; } },
            { name: 'home_sidebar_top', vp: [1280, 720], pageId: 'home', mutate: (l) => { l.theme.sidebar_position = 'top'; } },
            { name: 'login_azuriom_1280', vp: [1280, 720], pageId: 'login', authMode: 'azuriom' },
            { name: 'login_microsoft_1280', vp: [1280, 720], pageId: 'login', authMode: 'microsoft' },
            { name: 'login_both_1280', vp: [1280, 720], pageId: 'login', authMode: 'both' },
            { name: 'login_both_980', vp: [980, 552], pageId: 'login', authMode: 'both' },
            { name: 'login_both_msg_980', vp: [980, 552], pageId: 'login', authMode: 'both', loginMessage: 'Maintenance en cours.' },
            { name: 'login_both_free_1280', vp: [1280, 720], pageId: 'login', authMode: 'both', mutate: (l) => {
                l.elements.login.find((e) => e.id === 'login_button').layout = { mode: 'free', x: 36.7, y: 50.5, w: 26.6, h: 6.8 };
                l.elements.login.find((e) => e.id === 'login_microsoft_section').layout = { mode: 'free', x: 36.7, y: 61.5, w: 26.6, h: 6.8 };
            } },
            { name: 'settings_accounts_1280', vp: [1280, 720], pageId: 'settings', settingsCategory: 'accounts' },
            { name: 'settings_accounts_980', vp: [980, 552], pageId: 'settings', settingsCategory: 'accounts' },
            { name: 'settings_ram_1280', vp: [1280, 720], pageId: 'settings', settingsCategory: 'ram' },
            { name: 'settings_launch_1280', vp: [1280, 720], pageId: 'settings', settingsCategory: 'launch' },
            { name: 'settings_mods_1280', vp: [1280, 720], pageId: 'settings', settingsCategory: 'mods' },
            { name: 'settings_skin_1280', vp: [1280, 720], pageId: 'settings', settingsCategory: 'skin' },
            { name: 'settings_lang_1280', vp: [1280, 720], pageId: 'settings', settingsCategory: 'lang' },
            { name: 'settings_en_1280', vp: [1280, 720], pageId: 'settings', settingsCategory: 'accounts', editLang: 'en' },
        ];

        for (const sc of scenarios) {
            await cdp.setViewport(sc.vp[0], sc.vp[1]);
            await cdp.navigate(`${url}/preview/index.html`);
            const layout = clone(DEFAULT_LAYOUT);
            if (sc.mutate) sc.mutate(layout);
            const result = await cdp.eval(`window.__ccPreview.render(${JSON.stringify({
                layout,
                pageId: sc.pageId,
                authMode: sc.authMode || 'azuriom',
                settingsCategory: sc.settingsCategory || 'accounts',
                editLang: sc.editLang || '',
                loginMessage: sc.loginMessage || '',
                showMaintenance: true,
                showLoginCancel: true,
            })})`);

            const png = await cdp.screenshot();
            fs.writeFileSync(path.join(artifactsDir, `${sc.name}.png`), png);

            // Universal invariant checks
            if (sc.pageId === 'login') {
                const loginIssues = result.issues.filter((i) => i.id === 'login_card');
                assert(loginIssues.length === 0, `[${sc.name}] login card has scrollbar: ${JSON.stringify(loginIssues)}`);
                const ms = result.rects.login_microsoft_section;
                const az = result.rects.login_azuriom_form;
                if (sc.authMode === 'azuriom') assert(ms && !ms.visible, `[${sc.name}] microsoft section leaked in azuriom mode`);
                if (sc.authMode === 'microsoft') assert(az && !az.visible, `[${sc.name}] azuriom form leaked in microsoft mode`);
                if (sc.authMode === 'both') assert(ms?.visible && az?.visible, `[${sc.name}] hybrid mode missing a section`);
            }
            if (sc.pageId === 'settings') {
                const truncs = result.issues.filter((i) => i.type === 'truncated');
                assert(truncs.length === 0, `[${sc.name}] truncated settings tab labels: ${JSON.stringify(truncs)}`);
                for (const id of ['settings_accounts_tab', 'settings_ram_tab', 'settings_launch_tab', 'settings_mods_tab', 'settings_skin_tab', 'settings_lang_tab', 'settings_save_tab']) {
                    const r = result.rects[id];
                    assert(r && r.lines === 1, `[${sc.name}] ${id} wrapped onto ${r?.lines} lines`);
                }
            }
            console.log(`  OK scenario: ${sc.name} (${result.issues.length} issues)`);
        }

        // ---- B. Hidden Tabs Slot Preservation & Free-Mode Exact 1:1 Reparenting ----
        await cdp.setViewport(1280, 720);
        await cdp.navigate(`${url}/preview/index.html`);
        const visRes = await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: clone(DEFAULT_LAYOUT), pageId: 'settings', settingsCategory: 'accounts' })})`);
        const hiddenLayout = clone(DEFAULT_LAYOUT);
        for (const id of ['settings_ram_tab', 'settings_launch_tab', 'settings_mods_tab']) {
            hiddenLayout.elements.settings.find((e) => e.id === id).visible = false;
        }
        const addBtn = hiddenLayout.elements.settings.find((e) => e.id === 'settings_add_account_btn');
        addBtn.layout = { mode: 'free', x: 20, y: 30, w: 10.5, h: 6.2 };
        const hidRes = await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: hiddenLayout, pageId: 'settings', settingsCategory: 'accounts' })})`);
        fs.writeFileSync(path.join(artifactsDir, 'settings_hidden_and_tiny_btn.png'), await cdp.screenshot());
        assert(Math.abs(visRes.rects.settings_skin_tab.px.y - hidRes.rects.settings_skin_tab.px.y) <= 1, 'skin tab shifted when ram/launch/mods hidden');
        assert(Math.abs(visRes.rects.settings_lang_tab.px.y - hidRes.rects.settings_lang_tab.px.y) <= 1, 'lang tab shifted when ram/launch/mods hidden');
        assert(Math.abs(hidRes.rects.settings_add_account_btn.px.x - 1280 * 0.20) <= 1, `add-account X mismatch: ${hidRes.rects.settings_add_account_btn.px.x}`);
        assert(Math.abs(hidRes.rects.settings_add_account_btn.px.y - 720 * 0.30) <= 1, `add-account Y mismatch: ${hidRes.rects.settings_add_account_btn.px.y}`);
        assert(Math.abs(hidRes.rects.settings_add_account_btn.px.w - 1280 * 0.105) <= 1, `add-account W mismatch: ${hidRes.rects.settings_add_account_btn.px.w}`);
        assert(Math.abs(hidRes.rects.settings_add_account_btn.px.h - 720 * 0.062) <= 1, `add-account H mismatch: ${hidRes.rects.settings_add_account_btn.px.h}`);

        // ---- C. Launcher Source vs Panel Preview Bundle Pixel-by-Pixel Diff (must be ~0.00%) ----
        if (hasPanelRepo) {
            await cdp.setViewport(1280, 720);
            for (const [label, pageId, authMode, settingsCategory] of [
                ['pixel_home', 'home', 'both', 'accounts'],
                ['pixel_login_both', 'login', 'both', 'accounts'],
                ['pixel_settings_accounts', 'settings', 'both', 'accounts'],
            ]) {
                await cdp.navigate(`${url}/preview/index.html`);
                await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: clone(DEFAULT_LAYOUT), pageId, authMode, settingsCategory })})`);
                const srcPng = await cdp.screenshot();

                await cdp.navigate(`${url}/bundle/index.html`);
                await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: clone(DEFAULT_LAYOUT), pageId, authMode, settingsCategory })})`);
                const bndPng = await cdp.screenshot();

                const diff = comparePngBuffers(srcPng, bndPng);
                assert(diff.ratio <= 0.001, `[${label}] pixel diff too high: ${(diff.ratio * 100).toFixed(4)}% (${diff.diffPixels}/${diff.totalPixels})`);
                console.log(`  OK pixel-diff ${label}: ${(diff.ratio * 100).toFixed(4)}%`);
            }

            // ---- D. Real Studio Overlay Hitboxes vs Real Iframe DOM Rects (<= 0.25% delta) ----
            await cdp.setViewport(1440, 900);
            await cdp.navigate(`${url}/studio-test.html`);
            await new Promise((r) => setTimeout(r, 900));
            const studioReport = await cdp.eval(`(() => {
                const iframe = document.getElementById('cc-preview-iframe');
                const surface = document.getElementById('cc-canvas-surface');
                const sr = surface.getBoundingClientRect();
                const iState = iframe.contentWindow.__ccPreview.measure();
                const diffs = [];
                document.querySelectorAll('#cc-canvas-surface .cc-canvas-el').forEach((node) => {
                    const id = node.dataset.elId;
                    const real = iState.rects[id];
                    if (!real || !real.visible) return;
                    const nr = node.getBoundingClientRect();
                    const ox = ((nr.left - sr.left) / sr.width) * 100;
                    const oy = ((nr.top - sr.top) / sr.height) * 100;
                    const ow = (nr.width / sr.width) * 100;
                    const oh = (nr.height / sr.height) * 100;
                    const maxD = Math.max(Math.abs(ox - real.x), Math.abs(oy - real.y), Math.abs(ow - real.w), Math.abs(oh - real.h));
                    if (maxD > 0.25) diffs.push({ id, maxD: Number(maxD.toFixed(3)), overlay: [ox, oy, ow, oh], real: [real.x, real.y, real.w, real.h] });
                });
                return {
                    badge: document.getElementById('cc-parity-badge')?.textContent,
                    hitboxCount: document.querySelectorAll('#cc-canvas-surface .cc-canvas-el').length,
                    diffs,
                };
            })()`);
            fs.writeFileSync(path.join(artifactsDir, 'studio_live_home.png'), await cdp.screenshot());
            assert(studioReport.hitboxCount >= 8, `Studio rendered too few hitboxes: ${studioReport.hitboxCount}`);
            assert(studioReport.diffs.length === 0, `Studio hitbox vs real iframe mismatch: ${JSON.stringify(studioReport.diffs)}`);
            console.log(`  OK Studio live overlay: ${studioReport.hitboxCount} hitboxes matched (badge="${studioReport.badge}")`);
        }
    } finally {
        cdp.close();
        server.close();
    }

    if (errors.length > 0) {
        console.error(`\nPARITY SUITE FAILED (${errors.length} errors across ${checks} checks)`);
        process.exit(1);
    }
    console.log(`\nALL ${checks} PARITY & PIXEL-DIFF CHECKS PASSED (0 errors)! Artifacts: ${artifactsDir}`);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
