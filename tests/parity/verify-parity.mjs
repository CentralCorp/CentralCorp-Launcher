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
            { id: 'login_card', type: 'system', protected: true, hideable: false, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'login_header', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: { icon: 'user', icon_mode: 'both' } },
            { id: 'login_info', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'login_azuriom_form', type: 'system', protected: true, hideable: false, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'login_username_field', type: 'system', protected: true, hideable: false, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'login_password_field', type: 'system', protected: true, hideable: false, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
            { id: 'login_button', type: 'system', protected: true, hideable: false, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: { icon: 'login', icon_mode: 'text' } },
            { id: 'login_auth_divider', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: {} },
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
            { id: 'settings_skin_tab', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: { icon: 'tshirt', icon_mode: 'both' } },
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
            { id: 'settings_launch_close', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: { icon: 'minus', icon_mode: 'icon' } },
            { id: 'settings_launch_close_all', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: { icon: 'x-circle', icon_mode: 'icon' } },
            { id: 'settings_launch_open', type: 'system', protected: true, hideable: true, visible: true, text: '', layout: { mode: 'default' }, style: {}, content: { icon: 'restore', icon_mode: 'icon' } },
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

            // D2: Verify Studio hitbox positions + non-blocking container selection on Settings -> Launch and Login -> Hybrid
            const clickThroughCheck = await cdp.eval(`(async () => {
                const wait = (ms) => new Promise((r) => setTimeout(r, ms));
                const checkAtCenter = (elId) => {
                    const node = document.querySelector('#cc-canvas-surface .cc-canvas-el[data-el-id="' + elId + '"]');
                    if (!node) return { ok: false, reason: 'missing' };
                    node.scrollIntoView({ block: 'center', inline: 'center' });
                    const r = node.getBoundingClientRect();
                    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
                    const hitId = hit?.closest?.('.cc-canvas-el')?.dataset?.elId || null;
                    return { ok: hitId === elId, expected: elId, hitId, x: node.style.left, y: node.style.top };
                };
                const checkAlign = () => {
                    const iframe = document.getElementById('cc-preview-iframe');
                    const surface = document.getElementById('cc-canvas-surface');
                    const sr = surface.getBoundingClientRect();
                    const iState = iframe.contentWindow.__ccPreview.measure();
                    const diffs = [];
                    document.querySelectorAll('#cc-canvas-surface .cc-canvas-el').forEach((node) => {
                        const id = node.dataset.elId;
                        const real = iState.rects[id];
                        if (!real || !real.visible) { diffs.push({ id, reason: 'ghost-hitbox' }); return; }
                        const nr = node.getBoundingClientRect();
                        const ox = ((nr.left - sr.left) / sr.width) * 100;
                        const oy = ((nr.top - sr.top) / sr.height) * 100;
                        const ow = (nr.width / sr.width) * 100;
                        const oh = (nr.height / sr.height) * 100;
                        const maxD = Math.max(Math.abs(ox - real.x), Math.abs(oy - real.y), Math.abs(ow - real.w), Math.abs(oh - real.h));
                        if (maxD > 0.25) diffs.push({ id, maxD: Number(maxD.toFixed(3)) });
                    });
                    return diffs;
                };

                // Switch Studio to Settings page -> Launch category
                const settingsPageBtn = Array.from(document.querySelectorAll('#cc-left-body .cc-page-item')).find((b) => b.textContent.toLowerCase().includes('settings') || b.textContent.toLowerCase().includes('param'));
                if (settingsPageBtn) settingsPageBtn.click();
                await wait(500);
                // Select Launch tab in Studio context bar (i18n fallback renders key "cat_launch")
                const launchCatBtn = Array.from(document.querySelectorAll('button')).find((b) => /cat_launch|lancement|\blaunch\b/i.test(b.textContent));
                if (launchCatBtn) launchCatBtn.click();
                await wait(500);
                const launchPanelEl = document.querySelector('#cc-canvas-surface .cc-canvas-el[data-el-id="settings_launch_panel"]');
                if (launchPanelEl) launchPanelEl.classList.add('selected');
                const launchDiffs = checkAlign();
                const launchHits = ['settings_launch_close', 'settings_launch_close_all', 'settings_launch_open'].map(checkAtCenter);

                // Switch Studio to Login page (authMode defaults to both)
                const loginPageBtn = Array.from(document.querySelectorAll('#cc-left-body .cc-page-item')).find((b) => b.textContent.toLowerCase().includes('login') || b.textContent.toLowerCase().includes('connexion'));
                if (loginPageBtn) loginPageBtn.click();
                await wait(500);
                const loginCardEl = document.querySelector('#cc-canvas-surface .cc-canvas-el[data-el-id="login_card"]');
                if (loginCardEl) loginCardEl.classList.add('selected');
                const loginDiffs = checkAlign();
                const loginHits = ['login_username_field', 'login_password_field', 'login_auth_divider', 'login_button', 'login_microsoft_section'].map(checkAtCenter);

                return { launchDiffs, launchHits, loginDiffs, loginHits };
            })()`);
            assert(clickThroughCheck.launchDiffs.length === 0, `Launch hitbox mismatch/ghost: ${JSON.stringify(clickThroughCheck.launchDiffs)}`);
            assert(clickThroughCheck.launchHits.every((h) => h.ok), `Launch buttons blocked by container: ${JSON.stringify(clickThroughCheck.launchHits)}`);
            assert(clickThroughCheck.loginDiffs.length === 0, `Login hitbox mismatch/ghost: ${JSON.stringify(clickThroughCheck.loginDiffs)}`);
            assert(clickThroughCheck.loginHits.every((h) => h.ok), `Login fields blocked by container: ${JSON.stringify(clickThroughCheck.loginHits)}`);
            console.log('  OK Studio click-through & alignment: launch options + login hybrid (even with containers selected!)');
        }

        // ---- E. Live Custom Style Application Checks (Zero Dead Style Controls) ----
        await cdp.setViewport(1280, 720);
        // E1: Skin tab custom icon + RAM slider full styles
        await cdp.navigate(`${url}/preview/index.html`);
        const styleLayout = clone(DEFAULT_LAYOUT);
        const skinTab = styleLayout.elements.settings.find((e) => e.id === 'settings_skin_tab');
        skinTab.content = { icon: 'crown', icon_mode: 'both' };
        const ramSlider = styleLayout.elements.settings.find((e) => e.id === 'settings_ram_slider');
        ramSlider.style = {
            bg: '#223344', color: '#ff3366', border_color: '#00ccff', border_width: 4,
            radius: 10, font_family: 'Inter', font_size: 15, font_weight: '700', blur: 8, shadow: 'glow',
        };
        const launchBox = styleLayout.elements.settings.find((e) => e.id === 'settings_launch_options');
        launchBox.style = { bg: '#112233', border_color: '#ffaa00', border_width: 2, radius: 20, padding: 14, shadow: 'soft' };
        const lClose = styleLayout.elements.settings.find((e) => e.id === 'settings_launch_close');
        lClose.text = 'Fermer';
        lClose.content = { icon: 'shield', icon_mode: 'both', tooltip: 'Fermer custom' };
        lClose.style = { bg: '#331122', color: '#ffcc00', border_color: '#ff0066', border_width: 3, radius: 50 };
        const dz = styleLayout.elements.settings.find((e) => e.id === 'settings_skin_dropzone');
        dz.style = { bg: '#123456', border_color: '#00ff99', border_width: 3, radius: 22, color: '#ffaa00' };
        const langSel = styleLayout.elements.settings.find((e) => e.id === 'settings_lang_selector');
        langSel.style = { color: '#66ffcc', font_family: 'Inter', font_size: 16 };

        await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: styleLayout, pageId: 'settings', settingsCategory: 'ram' })})`);
        const ramCheck = await cdp.eval(`(() => {
            const s = document.querySelector('.panel.settings .memory-slider');
            const cs = getComputedStyle(s);
            const after = getComputedStyle(s.querySelector('.slider-touch-left span'), ':after');
            const skinSvg = document.querySelector('#skin-tab .cc-svg-ico svg');
            return {
                hasCustomSkinSvg: Boolean(skinSvg),
                trackBg: cs.getPropertyValue('--cc-slider-track-bg').trim(),
                labelColor: after.color,
                labelFontSize: after.fontSize,
                labelFontWeight: after.fontWeight,
                thumbBorderColor: cs.getPropertyValue('--cc-slider-border-color').trim(),
                radius: cs.getPropertyValue('--cc-slider-radius').trim(),
                blur: cs.getPropertyValue('--cc-slider-blur').trim(),
                shadow: cs.getPropertyValue('--cc-slider-shadow').trim(),
            };
        })()`);
        assert(ramCheck.hasCustomSkinSvg, 'skin tab custom SVG icon was not applied');
        assert(ramCheck.trackBg === '#223344', `RAM slider track bg dead: ${ramCheck.trackBg}`);
        assert(ramCheck.labelColor === 'rgb(255, 51, 102)', `RAM slider label color dead: ${ramCheck.labelColor}`);
        assert(ramCheck.labelFontSize === '15px', `RAM slider font_size dead: ${ramCheck.labelFontSize}`);
        assert(ramCheck.labelFontWeight === '700', `RAM slider font_weight dead: ${ramCheck.labelFontWeight}`);
        assert(ramCheck.thumbBorderColor === '#00ccff', `RAM slider border_color dead: ${ramCheck.thumbBorderColor}`);
        assert(ramCheck.radius === '10px', `RAM slider radius dead: ${ramCheck.radius}`);
        assert(ramCheck.blur === 'blur(8px)', `RAM slider blur dead: ${ramCheck.blur}`);
        assert(ramCheck.shadow.includes('rgba'), `RAM slider shadow dead: ${ramCheck.shadow}`);
        console.log('  OK style-check: skin tab icon + RAM slider full style controls');

        await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: styleLayout, pageId: 'settings', settingsCategory: 'launch' })})`);
        const launchCheck = await cdp.eval(`(() => {
            const box = getComputedStyle(document.querySelector('.panel.settings .launch-options-container'));
            const opt0 = document.querySelectorAll('.panel.settings .launch-option')[0];
            const btn0 = getComputedStyle(opt0.querySelector('.launch-icon-btn'));
            return {
                boxBg: box.backgroundColor,
                boxBorder: box.borderTopColor,
                btnBg: btn0.backgroundColor,
                btnColor: btn0.color,
                btnRadius: btn0.borderTopLeftRadius,
                btnHasText: opt0.querySelector('.launch-icon-btn').textContent.includes('Fermer'),
                btnHasSvg: Boolean(opt0.querySelector('.launch-icon-btn .cc-svg-ico svg')),
                tip: opt0.querySelector('.launch-tooltip').textContent,
            };
        })()`);
        assert(launchCheck.boxBg === 'rgb(17, 34, 51)', `launch container bg dead: ${launchCheck.boxBg}`);
        assert(launchCheck.boxBorder === 'rgb(255, 170, 0)', `launch container border dead: ${launchCheck.boxBorder}`);
        assert(launchCheck.btnBg === 'rgb(51, 17, 34)', `launch option 0 bg dead: ${launchCheck.btnBg}`);
        assert(launchCheck.btnColor === 'rgb(255, 204, 0)', `launch option 0 color dead: ${launchCheck.btnColor}`);
        assert(launchCheck.btnRadius === '50px', `launch option 0 radius dead: ${launchCheck.btnRadius}`);
        assert(launchCheck.btnHasText && launchCheck.btnHasSvg, 'launch option 0 icon+text mode failed');
        assert(launchCheck.tip === 'Fermer custom', `launch option 0 tooltip failed: ${launchCheck.tip}`);
        console.log('  OK style-check: launch options container + individual option full controls');

        await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: styleLayout, pageId: 'settings', settingsCategory: 'skin' })})`);
        const dzCheck = await cdp.eval(`(() => {
            const dz = getComputedStyle(document.querySelector('#skinUploadContainer .skin-dropzone'));
            return { bg: dz.backgroundColor, border: dz.borderTopColor, radius: dz.borderTopLeftRadius };
        })()`);
        assert(dzCheck.bg === 'rgb(18, 52, 86)', `skin dropzone bg dead: ${dzCheck.bg}`);
        assert(dzCheck.border === 'rgb(0, 255, 153)', `skin dropzone border dead: ${dzCheck.border}`);
        assert(dzCheck.radius === '22px', `skin dropzone radius dead: ${dzCheck.radius}`);
        console.log('  OK style-check: skin dropzone inner box styles');

        await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: styleLayout, pageId: 'settings', settingsCategory: 'lang' })})`);
        const langCheck = await cdp.eval(`(() => {
            const info = getComputedStyle(document.getElementById('lang-info'));
            const sel = getComputedStyle(document.getElementById('language-select'));
            return { infoColor: info.color, selSize: sel.fontSize };
        })()`);
        assert(langCheck.infoColor === 'rgb(102, 255, 204)', `lang info color dead: ${langCheck.infoColor}`);
        assert(langCheck.selSize === '16px', `lang select font_size dead: ${langCheck.selSize}`);
        console.log('  OK style-check: lang selector child propagation');

        // E2: Login card backdrop + granular username/password + auth divider
        const loginStyleLayout = clone(DEFAULT_LAYOUT);
        loginStyleLayout.elements.login.find((e) => e.id === 'login_card').style = { bg: '#101828', border_color: '#22d3ee', border_width: 3, radius: 14 };
        const uf = loginStyleLayout.elements.login.find((e) => e.id === 'login_username_field');
        uf.text = 'Pseudo RP';
        uf.content = { placeholder: 'Votre pseudo...' };
        uf.style = { bg: '#111122', color: '#00ffaa', border_color: '#00ffaa', border_width: 2, radius: 6, font_size: 14 };
        const pf = loginStyleLayout.elements.login.find((e) => e.id === 'login_password_field');
        pf.text = 'Code secret';
        pf.content = { placeholder: '••••••' };
        pf.style = { bg: '#221111', color: '#ff8899', border_color: '#ff4466', border_width: 2, radius: 20, font_size: 16 };
        const div = loginStyleLayout.elements.login.find((e) => e.id === 'login_auth_divider');
        div.text = '—';
        div.style = { color: '#fbbf24', border_color: '#fbbf24', border_width: 2 };

        await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: loginStyleLayout, pageId: 'login', authMode: 'both' })})`);
        const loginCheck = await cdp.eval(`(() => {
            const card = getComputedStyle(document.querySelector('.panel.login .login-card-main'));
            const uLab = document.getElementById('username-label');
            const uInp = document.querySelector('.panel.login .Mail');
            const pLab = document.getElementById('password-label');
            const pInp = document.querySelector('.panel.login .Password');
            const dEl = document.getElementById('auth-divider');
            return {
                cardBg: card.backgroundColor,
                cardBorder: card.borderTopColor,
                uLabText: uLab.textContent,
                uLabColor: getComputedStyle(uLab).color,
                uPh: uInp.placeholder,
                uRadius: getComputedStyle(uInp).borderTopLeftRadius,
                pLabText: pLab.textContent,
                pLabColor: getComputedStyle(pLab).color,
                pPh: pInp.placeholder,
                pRadius: getComputedStyle(pInp).borderTopLeftRadius,
                divText: document.getElementById('auth-divider-text').textContent,
                divLineColor: getComputedStyle(dEl).getPropertyValue('--cc-divider-line-color').trim(),
            };
        })()`);
        assert(loginCheck.cardBg === 'rgb(16, 24, 40)', `login_card bg dead: ${loginCheck.cardBg}`);
        assert(loginCheck.cardBorder === 'rgb(34, 211, 238)', `login_card border dead: ${loginCheck.cardBorder}`);
        assert(loginCheck.uLabText === 'Pseudo RP' && loginCheck.uPh === 'Votre pseudo...', 'username label/placeholder failed');
        assert(loginCheck.uLabColor === 'rgb(0, 255, 170)' && loginCheck.uRadius === '6px', 'username style failed');
        assert(loginCheck.pLabText === 'Code secret' && loginCheck.pPh === '••••••', 'password label/placeholder failed');
        assert(loginCheck.pLabColor === 'rgb(255, 136, 153)' && loginCheck.pRadius === '20px', 'password style failed');
        assert(loginCheck.divText === '—' && loginCheck.divLineColor === '#fbbf24', 'auth divider customization failed');
        console.log('  OK style-check: login_card + separate username/password + auth divider');

        // ---- F. Advanced Customization Suite (Icons, Custom Fonts, Hover/Active, Dropzone, Accounts, Lang, MS Login) ----
        const advLayout = clone(DEFAULT_LAYOUT);
        advLayout.theme.custom_font = 'Chakra Petch';
        const lh = advLayout.elements.login.find((e) => e.id === 'login_header');
        lh.content = { icon: 'crown', icon_mode: 'both' };
        lh.style = { icon_color: '#f59e0b', icon_size: 44 };
        let msDescItem = advLayout.elements.login.find((e) => e.id === 'login_microsoft_desc');
        if (!msDescItem) {
            msDescItem = { id: 'login_microsoft_desc', type: 'system', label: 'Texte MS', protected: true, hideable: true, visible: true, text: '', text_i18n: {}, layout: { mode: 'default', x: 36.7, y: 56.5, w: 26.6, h: 6.0, z: 11, order: 8, align: 'center' }, style: {}, content: {} };
            advLayout.elements.login.push(msDescItem);
        }
        msDescItem.text = 'Connexion sécurisée Xbox Live';
        msDescItem.style = { color: '#38bdf8', font_size: 14 };
        const advUf = advLayout.elements.login.find((e) => e.id === 'login_username_field');
        advUf.style = { placeholder_color: '#ff6699', color: '#ffffff' };

        await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: advLayout, pageId: 'login', authMode: 'microsoft' })})`);
        const msAdvCheck = await cdp.eval(`(() => {
            const hIcon = document.getElementById('login-header-icon');
            const hero = document.getElementById('login-ms-hero-logo');
            const desc = document.getElementById('microsoft-auth-desc');
            const gfont = document.head.querySelector('link[data-cc-gfont="chakra petch"]');
            const uInp = document.querySelector('.panel.login .Mail');
            return {
                headerIconHidden: hIcon ? getComputedStyle(hIcon).display === 'none' : true,
                heroVisible: hero ? getComputedStyle(hero).display !== 'none' : false,
                descText: desc?.textContent || '',
                descColor: desc ? getComputedStyle(desc).color : '',
                hasGFontLink: Boolean(gfont && gfont.href.includes('Chakra+Petch')),
                placeholderColorVar: uInp ? getComputedStyle(uInp).getPropertyValue('--cc-placeholder-color').trim() : '',
                hasPlaceholderAttr: uInp?.getAttribute('data-cc-placeholder') === '1',
                bodyFont: getComputedStyle(document.body).fontFamily,
            };
        })()`);
        assert(msAdvCheck.headerIconHidden, 'login_header custom icon leaked in microsoft-only mode (double icon bug!)');
        assert(msAdvCheck.heroVisible, 'Microsoft hero logo missing in microsoft-only mode');
        assert(msAdvCheck.descText === 'Connexion sécurisée Xbox Live' && msAdvCheck.descColor === 'rgb(56, 189, 248)', `login_microsoft_desc failed: ${JSON.stringify(msAdvCheck)}`);
        assert(msAdvCheck.hasGFontLink && msAdvCheck.bodyFont.includes('Chakra Petch'), `custom_font Google Font link/family failed: ${JSON.stringify(msAdvCheck)}`);
        assert(msAdvCheck.placeholderColorVar === '#ff6699' && msAdvCheck.hasPlaceholderAttr, `placeholder_color failed: ${JSON.stringify(msAdvCheck)}`);
        console.log('  OK adv-check: microsoft single icon fix + separate ms desc + placeholder_color + custom Google Font');

        // F2: Lang selector text + rendered icon + hover/active isolation
        const langAdv = advLayout.elements.settings.find((e) => e.id === 'settings_lang_selector');
        langAdv.text = 'Choisissez votre langue préférée';
        langAdv.content = { icon: 'globe', icon_mode: 'both' };
        langAdv.style = { icon_color: '#22d3ee', icon_size: 28, hover_bg: '#1e293b', active_border_color: '#f43f5e' };
        await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: advLayout, pageId: 'settings', settingsCategory: 'lang' })})`);
        const langAdvCheck = await cdp.eval(`(() => {
            const info = document.getElementById('lang-info');
            const ico = document.querySelector('#lang-selector-card .cc-lang-ico-wrap .cc-svg-ico');
            const sel = document.getElementById('language-select');
            return {
                infoText: info?.textContent || '',
                hasIcon: Boolean(ico && ico.querySelector('svg')),
                icoSize: ico?.style.width,
                icoColor: ico ? getComputedStyle(ico).color : '',
                hasHbg: sel?.getAttribute('data-cc-hbg') === '1',
                noHc: !sel?.hasAttribute('data-cc-hc'),
                hasAbd: sel?.getAttribute('data-cc-abd') === '1',
                hoverBg: sel ? getComputedStyle(sel).getPropertyValue('--cc-hover-bg').trim() : '',
                activeBd: sel ? getComputedStyle(sel).getPropertyValue('--cc-active-border-color').trim() : '',
            };
        })()`);
        assert(langAdvCheck.infoText === 'Choisissez votre langue préférée', `lang selector custom text failed: ${langAdvCheck.infoText}`);
        assert(langAdvCheck.hasIcon && langAdvCheck.icoSize === '28px' && langAdvCheck.icoColor === 'rgb(34, 211, 238)', `lang selector icon failed: ${JSON.stringify(langAdvCheck)}`);
        assert(langAdvCheck.hasHbg && langAdvCheck.noHc && langAdvCheck.hasAbd, `per-property hover/active isolation failed: ${JSON.stringify(langAdvCheck)}`);
        console.log('  OK adv-check: lang selector icon+text+size+color & per-property hover/active isolation');

        // F3: Skin PNG Dropzone full customization
        const dzAdv = advLayout.elements.settings.find((e) => e.id === 'settings_skin_dropzone');
        dzAdv.text = 'Glissez votre skin ici';
        dzAdv.content = { icon: 'rocket', icon_mode: 'both', subtitle: 'Ou cliquez pour ouvrir', body: 'PNG 64x64 uniquement' };
        dzAdv.style = { icon_color: '#a855f7', icon_size: 46, hover_bg: '#2e1065', active_border_color: '#c084fc' };
        await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: advLayout, pageId: 'settings', settingsCategory: 'skin' })})`);
        const dzAdvCheck = await cdp.eval(`(() => {
            const dz = document.querySelector('#skinUploadContainer .skin-dropzone');
            const ico = document.querySelector('#skinUploadContainer .cc-dz-custom-ico .cc-svg-ico');
            return {
                text: document.querySelector('#skinUploadContainer .dropzone-text')?.textContent || '',
                sub: document.querySelector('#skinUploadContainer .dropzone-subtext')?.textContent || '',
                req: document.querySelector('#skinUploadContainer .dropzone-requirements')?.textContent || '',
                hasSvg: Boolean(ico && ico.querySelector('svg')),
                icoSize: ico?.style.width,
                hasHoverBg: dz?.getAttribute('data-cc-hbg') === '1',
                hasActiveBd: dz?.getAttribute('data-cc-abd') === '1',
            };
        })()`);
        assert(dzAdvCheck.text === 'Glissez votre skin ici' && dzAdvCheck.sub === 'Ou cliquez pour ouvrir' && dzAdvCheck.req === 'PNG 64x64 uniquement', `dropzone texts failed: ${JSON.stringify(dzAdvCheck)}`);
        assert(dzAdvCheck.hasSvg && dzAdvCheck.icoSize === '46px' && dzAdvCheck.hasHoverBg && dzAdvCheck.hasActiveBd, `dropzone icon/hover failed: ${JSON.stringify(dzAdvCheck)}`);
        console.log('  OK adv-check: skin dropzone full icon, texts, and hover/active customization');

        // F4: Account Card full customization (toggles, colors, avatar size, custom delete icon)
        const accPanel = advLayout.elements.settings.find((e) => e.id === 'settings_accounts_panel');
        accPanel.style = { hover_bg: '#0f172a', active_border_color: '#38bdf8' };
        accPanel.content = {
            account_card: {
                show_avatar: true, show_name: true, show_uuid: false, show_badge: false, show_delete: true,
                avatar_size: 42, avatar_radius: 21, card_bg: '#111827', card_border: '#374151', card_radius: 18,
                card_height: 68, gap: 16, name_color: '#fde047', uuid_color: '#94a3b8',
                delete_bg: '#7f1d1d', delete_border: '#ef4444', delete_color: '#fca5a5', delete_icon: 'trash',
            },
        };
        await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: advLayout, pageId: 'settings', settingsCategory: 'accounts' })})`);
        const accCheck = await cdp.eval(`(() => {
            const host = document.querySelector('.panel.settings .accounts');
            const card = host.querySelector('.account');
            const cs = getComputedStyle(host);
            return {
                uuidHidden: getComputedStyle(card.querySelector('.account-uuid-text')).display === 'none',
                badgeHidden: getComputedStyle(card.querySelector('.account-provider-badge')).display === 'none',
                avatarSize: cs.getPropertyValue('--cc-acc-avatar-size').trim(),
                cardBg: cs.getPropertyValue('--cc-acc-card-bg').trim(),
                nameColor: getComputedStyle(card.querySelector('.account-name')).color,
                hasDelSvg: Boolean(card.querySelector('.account-delete .cc-svg-ico svg')),
                hasActiveBd: card.getAttribute('data-cc-abd') === '1',
                hasHoverBg: card.getAttribute('data-cc-hbg') === '1',
            };
        })()`);
        assert(accCheck.uuidHidden && accCheck.badgeHidden, `account toggles failed: ${JSON.stringify(accCheck)}`);
        assert(accCheck.avatarSize === '42px' && accCheck.cardBg === '#111827' && accCheck.nameColor === 'rgb(253, 224, 71)', `account card vars failed: ${JSON.stringify(accCheck)}`);
        assert(accCheck.hasDelSvg && accCheck.hasActiveBd && accCheck.hasHoverBg, `account delete icon/states failed: ${JSON.stringify(accCheck)}`);
        console.log('  OK adv-check: account card full toggles, colors, sizing, delete icon & hover/active');

        // ---- G. Drag Stability, Popover Options & Click-Only, Overlap Selection, Hidden Role Slot Preservation ----
        // G1: Dragging login_username_field must NOT swap with or move login_password_field
        await cdp.setViewport(1280, 720);
        await cdp.navigate(`${url}/preview/index.html`);
        const baseLogin = await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: clone(DEFAULT_LAYOUT), pageId: 'login', authMode: 'both' })})`);
        const dragLoginLayout = clone(DEFAULT_LAYOUT);
        dragLoginLayout.elements.login.find((e) => e.id === 'login_username_field').layout = { mode: 'free', x: 10, y: 20, w: 26.6, h: 9.0 };
        const afterLoginDrag = await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: dragLoginLayout, pageId: 'login', authMode: 'both' })})`);
        assert(Math.abs(afterLoginDrag.rects.login_username_field.px.x - 1280 * 0.10) <= 1.5, `username dragged X wrong: ${afterLoginDrag.rects.login_username_field.px.x}`);
        assert(Math.abs(afterLoginDrag.rects.login_password_field.px.y - baseLogin.rects.login_password_field.px.y) <= 2, `password jumped when username moved: ${baseLogin.rects.login_password_field.px.y} -> ${afterLoginDrag.rects.login_password_field.px.y}`);
        // Also simulate repeated live drag patch frames (cc-preview:patch) on login_username_field
        await cdp.navigate(`${url}/preview/index.html`);
        await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: clone(DEFAULT_LAYOUT), pageId: 'login', authMode: 'both' })})`);
        const patchCheck = await cdp.eval(`(() => {
            window.postMessage({ type: 'cc-preview:patch', payload: { id: 'login_username_field', layout: { x: 12, y: 18, w: 26, h: 9 } } }, window.location.origin);
            window.postMessage({ type: 'cc-preview:patch', payload: { id: 'login_username_field', layout: { x: 15, y: 22, w: 26, h: 9 } } }, window.location.origin);
            return new Promise((res) => setTimeout(() => {
                const u = document.getElementById('login-username-group');
                const p = document.getElementById('login-password-group');
                res({
                    uFree: u.classList.contains('cc-layout-free-el'),
                    pFree: p.classList.contains('cc-layout-free-el'),
                    uLeft: u.style.left,
                    pY: Math.round(p.getBoundingClientRect().top),
                });
            }, 60));
        })()`);
        assert(patchCheck.uFree && !patchCheck.pFree && patchCheck.uLeft === '15%', `live login patch corrupted password/username: ${JSON.stringify(patchCheck)}`);
        assert(Math.abs(patchCheck.pY - baseLogin.rects.login_password_field.px.y) <= 2, `live login patch shifted password: ${patchCheck.pY} vs ${baseLogin.rects.login_password_field.px.y}`);
        console.log('  OK reg-check: login username/password drag & patch stability (no swap, no sibling jump)');

        // G2: Instance popover hidden by default + all 6 cc-hide-* toggles applied identically in 1:1 preview
        const popLayout = clone(DEFAULT_LAYOUT);
        const instItem = popLayout.elements.home.find((e) => e.id === 'instance_selector');
        instItem.content = {
            ...(instItem.content || {}),
            popover: {
                header_text: 'Mes Serveurs',
                width: 340,
                bg: '#111827',
                show_header: false,
                show_icon: false,
                show_desc: false,
                show_version: false,
                show_loader: false,
                show_dot: false,
            },
        };
        await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: popLayout, pageId: 'home', previewPopover: false })})`);
        const popClosed = await cdp.eval(`document.getElementById('instance-popover').classList.contains('open')`);
        assert(!popClosed, 'instance popover should be closed when previewPopover=false');
        await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: popLayout, pageId: 'home', previewPopover: true })})`);
        const popCheck = await cdp.eval(`(() => {
            const p = document.getElementById('instance-popover');
            return {
                open: p.classList.contains('open'),
                headerText: document.getElementById('instance-popover-header').textContent,
                width: p.style.width,
                hHeader: getComputedStyle(p.querySelector('.instance-popover-header')).display === 'none',
                hIcon: getComputedStyle(p.querySelector('.instance-card-icon-wrap')).display === 'none',
                hDesc: getComputedStyle(p.querySelector('.instance-card-desc')).display === 'none',
                hVer: getComputedStyle(p.querySelector('.instance-meta-pill.version')).display === 'none',
                hLoader: getComputedStyle(p.querySelector('.instance-meta-pill.loader')).display === 'none',
                hDot: getComputedStyle(p.querySelector('.instance-card-check')).display === 'none',
            };
        })()`);
        assert(popCheck.open && popCheck.headerText === 'Mes Serveurs' && popCheck.width === '340px', `popover props failed: ${JSON.stringify(popCheck)}`);
        assert(popCheck.hHeader && popCheck.hIcon && popCheck.hDesc && popCheck.hVer && popCheck.hLoader && popCheck.hDot, `popover hide toggles failed: ${JSON.stringify(popCheck)}`);
        console.log('  OK reg-check: instance popover click-only default & all 6 toggles applied in 1:1 preview');

        // G3: Studio overlap selection — Main Server remains clickable even when News feed is selected underneath
        if (hasPanelRepo) {
            await cdp.setViewport(1440, 900);
            await cdp.navigate(`${url}/studio-test.html`);
            await new Promise((r) => setTimeout(r, 800));
            const overlapCheck = await cdp.eval(`(() => {
                const news = document.querySelector('#cc-canvas-surface .cc-canvas-el[data-el-id="news_section"]');
                const srv = document.querySelector('#cc-canvas-surface .cc-canvas-el[data-el-id="server_status"]');
                if (!news || !srv) return { ok: false, reason: 'missing' };
                news.classList.add('selected');
                const nr = news.getBoundingClientRect();
                srv.style.left = ((nr.left - document.getElementById('cc-canvas-surface').getBoundingClientRect().left + 60) / document.getElementById('cc-canvas-surface').getBoundingClientRect().width * 100) + '%';
                srv.style.top = ((nr.top - document.getElementById('cc-canvas-surface').getBoundingClientRect().top + 40) / document.getElementById('cc-canvas-surface').getBoundingClientRect().height * 100) + '%';
                srv.scrollIntoView({ block: 'center' });
                const sr = srv.getBoundingClientRect();
                const hit = document.elementFromPoint(sr.left + sr.width / 2, sr.top + sr.height / 2);
                const hitId = hit?.closest?.('.cc-canvas-el')?.dataset?.elId || null;
                return { ok: hitId === 'server_status', hitId, newsIsContainer: news.classList.contains('is-container-hitbox') };
            })()`);
            assert(overlapCheck.ok && overlapCheck.newsIsContainer, `Main Server blocked by selected News feed: ${JSON.stringify(overlapCheck)}`);
            console.log('  OK reg-check: Main Server stays clickable even over selected News feed');
        }

        // G4: Hiding player_role preserves player_money vertical position
        await cdp.setViewport(1280, 720);
        await cdp.navigate(`${url}/preview/index.html`);
        const baseHome = await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: clone(DEFAULT_LAYOUT), pageId: 'home' })})`);
        const hideRoleLayout = clone(DEFAULT_LAYOUT);
        hideRoleLayout.elements.home.find((e) => e.id === 'player_role').visible = false;
        const afterHideRole = await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: hideRoleLayout, pageId: 'home' })})`);
        assert(Math.abs(afterHideRole.rects.player_money.px.y - baseHome.rects.player_money.px.y) <= 1, `player_money jumped when player_role hidden: ${baseHome.rects.player_money.px.y} -> ${afterHideRole.rects.player_money.px.y}`);
        console.log('  OK reg-check: hiding player_role keeps player_money locked in place');

        // G5: Free-mode login controls MUST remain hidden in microsoft mode & msDesc hidden in azuriom/both
        const freeLoginLayout = clone(DEFAULT_LAYOUT);
        ['login_username_field', 'login_password_field', 'login_button', 'login_microsoft_desc'].forEach((id) => {
            const el = freeLoginLayout.elements.login.find((x) => x.id === id);
            if (el) {
                el.layout = { ...(el.layout || {}), mode: 'free', x: 35, y: 35, w: 30, h: 8, z: 22 };
            }
        });
        await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: freeLoginLayout, pageId: 'login', authMode: 'microsoft' })})`);
        const msVis = await cdp.eval(`(() => ({
            user: getComputedStyle(document.getElementById('login-username-group')).display,
            pass: getComputedStyle(document.getElementById('login-password-group')).display,
            btn: getComputedStyle(document.getElementById('login-btn')).display,
            msDesc: getComputedStyle(document.getElementById('microsoft-auth-desc')).display,
        }))()`);
        assert(msVis.user === 'none' && msVis.pass === 'none' && msVis.btn === 'none' && msVis.msDesc !== 'none', `free-mode microsoft visibility leak: ${JSON.stringify(msVis)}`);
        await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: freeLoginLayout, pageId: 'login', authMode: 'azuriom' })})`);
        const azVis = await cdp.eval(`(() => ({
            user: getComputedStyle(document.getElementById('login-username-group')).display,
            msDesc: getComputedStyle(document.getElementById('microsoft-auth-desc')).display,
        }))()`);
        assert(azVis.user !== 'none' && azVis.msDesc === 'none', `free-mode azuriom visibility leak: ${JSON.stringify(azVis)}`);
        await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: freeLoginLayout, pageId: 'login', authMode: 'both' })})`);
        const bothVis = await cdp.eval(`(() => ({
            user: getComputedStyle(document.getElementById('login-username-group')).display,
            msDesc: getComputedStyle(document.getElementById('microsoft-auth-desc')).display,
        }))()`);
        assert(bothVis.user !== 'none' && bothVis.msDesc === 'none', `free-mode hybrid visibility leak: ${JSON.stringify(bothVis)}`);
        console.log('  OK reg-check: free-mode login controls strictly scoped across microsoft/azuriom/both');

        // G6: Free-mode settings_accounts_panel + settings_ram_slider preserve immutable tab index mapping
        const freeSettingsLayout = clone(DEFAULT_LAYOUT);
        const freeAccPanel = freeSettingsLayout.elements.settings.find((x) => x.id === 'settings_accounts_panel');
        const ramSliderFree = freeSettingsLayout.elements.settings.find((x) => x.id === 'settings_ram_slider');
        freeAccPanel.layout = { ...(freeAccPanel.layout || {}), mode: 'free', x: 18, y: 10, w: 74, h: 75, z: 5 };
        ramSliderFree.layout = { ...(ramSliderFree.layout || {}), mode: 'free', x: 22, y: 40, w: 50, h: 12, z: 22 };
        await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: freeSettingsLayout, pageId: 'settings', settingsCategory: 'ram' })})`);
        const freeTabCheck = await cdp.eval(`(() => {
            const slider = document.querySelector('.panel.settings .memory-slider');
            const layer = slider?.closest('.cc-settings-free-layer');
            return {
                tabIdx: layer?.dataset?.ccTabIndex || null,
                layerActive: Boolean(layer?.classList.contains('active')),
                origPanels: document.querySelectorAll('.panel.settings .tabs-settings-content[data-cc-orig-tab-index]').length,
            };
        })()`);
        assert(freeTabCheck.tabIdx === '1' && freeTabCheck.layerActive && freeTabCheck.origPanels === 7, `free-mode settings tab index mismatch: ${JSON.stringify(freeTabCheck)}`);
        console.log('  OK reg-check: free-mode settings panel + slider stay synced via immutable data-cc-orig-tab-index');

        // G7: Free-mode settings_sidebar keeps default tabs detached in .cc-settings-tabs-float
        const sbFreeLayout = clone(DEFAULT_LAYOUT);
        sbFreeLayout.elements.settings.find((x) => x.id === 'settings_sidebar').layout = { mode: 'free', x: 1, y: 8, w: 14, h: 80, z: 4 };
        await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: sbFreeLayout, pageId: 'settings', settingsCategory: 'accounts' })})`);
        const sbCheck = await cdp.eval(`(() => ({
            floatCount: document.querySelectorAll('.panel.settings .cc-settings-tabs-float > .tab-btn-css').length,
            insideSidebar: document.querySelectorAll('.panel.settings .tabs-settings-btn > .tab-btn-css').length,
        }))()`);
        assert(sbCheck.floatCount >= 5 && sbCheck.insideSidebar === 0, `free-mode settings_sidebar dragged default tabs: ${JSON.stringify(sbCheck)}`);
        console.log('  OK reg-check: free-mode settings_sidebar keeps default tabs detached');

        // G8: Dropdown label_i18n localization + Escape resets aria-expanded
        const ddLayout = clone(DEFAULT_LAYOUT);
        ddLayout.default_language = 'fr';
        ddLayout.elements.home.push({
            id: 'dd_test', type: 'dropdown', label: 'Links', protected: false, hideable: true, visible: true, text: 'Menu',
            layout: { mode: 'free', x: 20, y: 20, w: 12, h: 7, z: 25, order: 99, align: 'center' },
            style: {},
            content: {
                menu_dir: 'down',
                menu_items: [{ id: 'm1', label: 'Site', label_i18n: { en: 'Website', fr: 'Site Web' }, icon: 'globe', icon_url: '', action_type: 'url', action_target: 'https://example.com' }],
            },
        });
        await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: ddLayout, pageId: 'home', editLang: 'fr' })})`);
        const ddCheck = await cdp.eval(`(() => {
            const btn = document.querySelector('[data-cc-id="dd_test"] > button');
            const itemTxt = document.querySelector('[data-cc-id="dd_test"] .cc-dropdown-item span:not(.cc-svg-ico)')?.textContent;
            btn?.click();
            const expAfterOpen = btn?.getAttribute('aria-expanded');
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
            const expAfterEsc = btn?.getAttribute('aria-expanded');
            return { itemTxt, expAfterOpen, expAfterEsc };
        })()`);
        assert(ddCheck.itemTxt === 'Site Web' && ddCheck.expAfterOpen === 'true' && ddCheck.expAfterEsc === 'false', `dropdown i18n/aria check failed: ${JSON.stringify(ddCheck)}`);
        console.log('  OK reg-check: dropdown label_i18n & Escape aria-expanded reset verified');

        // G9: Settings language icon defaults to white on dark background
        await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: clone(DEFAULT_LAYOUT), pageId: 'settings', settingsCategory: 'lang' })})`);
        const langIconCheck = await cdp.eval(`(() => {
            const wrap = document.querySelector('#lang-selector-card .cc-lang-ico-wrap .cc-svg-ico');
            const svg = wrap ? wrap.querySelector('svg') : null;
            return {
                found: Boolean(svg),
                color: wrap ? getComputedStyle(wrap).color : '',
            };
        })()`);
        assert(langIconCheck.found && langIconCheck.color === 'rgb(255, 255, 255)', `lang icon should default to white: ${JSON.stringify(langIconCheck)}`);
        console.log('  OK reg-check: settings language icon defaults to white');

        // G10: Custom page with hidden header & freely customizable standalone Back button + extended Lucide icon
        const pageLayout = clone(DEFAULT_LAYOUT);
        pageLayout.default_language = 'fr';
        pageLayout.custom_pages = [{
            id: 'page_custom_1',
            title: 'Infos',
            icon: 'swords',
            order: 0,
            bg_color: '',
            bg_image: '',
            show_header: false,
            show_title: false,
            header_layout: { mode: 'default', x: 2, y: 6.4, w: 96, h: 8, z: 10 },
            header_style: {},
            back_button: {
                visible: true,
                text: 'Retour Accueil',
                text_i18n: {},
                icon: 'arrow-big-left',
                icon_url: '',
                icon_mode: 'both',
                tooltip: 'Aller à l\'accueil',
                tooltip_i18n: {},
                layout: { mode: 'free', x: 6, y: 8, w: 16, h: 6, z: 30 },
                style: { bg: '#00bd7a', color: '#ffffff', radius: 10 },
            },
            elements: [],
        }];
        const pHiddenRes = await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: pageLayout, pageId: 'page_custom_1', editLang: 'fr' })})`);
        const pageHiddenCheck = await cdp.eval(`(() => {
            const panel = document.querySelector('.cc-static-page-panel[data-cc-page-id="page_custom_1"]');
            const header = panel?.querySelector('.cc-static-page-header');
            const back = panel?.querySelector('.cc-static-page-back');
            const backSvg = back?.querySelector('.cc-svg-ico svg');
            return {
                hasHeader: Boolean(header),
                hasBack: Boolean(back),
                backText: back?.querySelector('span:not(.cc-svg-ico)')?.textContent || '',
                backHasSvg: Boolean(backSvg),
                backFree: Boolean(back?.classList.contains('cc-layout-free-el')),
                backTitle: back?.getAttribute('title') || '',
            };
        })()`);
        assert(!pageHiddenCheck.hasHeader && pageHiddenCheck.hasBack && pageHiddenCheck.backText === 'Retour Accueil' && pageHiddenCheck.backHasSvg && pageHiddenCheck.backFree, `custom page hidden header check failed: ${JSON.stringify(pageHiddenCheck)}`);
        assert(pHiddenRes.rects.__page_back__?.visible && !pHiddenRes.rects.__page_header__, `custom page hidden header rect check failed: ${JSON.stringify(pHiddenRes.rects)}`);
        fs.writeFileSync(path.join(artifactsDir, 'custom_page_no_header_1280.png'), await cdp.screenshot());
        console.log('  OK reg-check: custom page header removed & standalone customizable Back button with Lucide icon');

        // G11: Custom page with visible customizable header is measured properly
        const pageVisLayout = clone(pageLayout);
        pageVisLayout.custom_pages[0].show_header = true;
        pageVisLayout.custom_pages[0].show_title = true;
        pageVisLayout.custom_pages[0].back_button.layout = { mode: 'default', x: 84, y: 6, w: 12, h: 5, z: 20 };
        const pVisRes = await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: pageVisLayout, pageId: 'page_custom_1', editLang: 'fr' })})`);
        assert(pVisRes.rects.__page_header__?.visible && pVisRes.rects.__page_back__?.visible, `custom page visible header rects missing: ${JSON.stringify(pVisRes.rects)}`);
        console.log('  OK reg-check: custom page header & back button measured 1:1');

        // G12: home_navbar stays pixel-exact 72px matching .sidebar at 980x552, 1280x720, and 1920x1080
        for (const [vw, vh] of [[980, 552], [1280, 720], [1920, 1080]]) {
            await cdp.setViewport(vw, vh);
            const navLayout = clone(DEFAULT_LAYOUT);
            await cdp.eval(`window.__ccPreview.render(${JSON.stringify({ layout: navLayout, pageId: 'home' })})`);
            const dims = await cdp.eval(`(() => {
                const nb = document.querySelector('[data-cc-id="home_navbar"]');
                const sb = document.querySelector('.panel.home .sidebar');
                const nbR = nb ? nb.getBoundingClientRect() : null;
                const sbR = sb ? sb.getBoundingClientRect() : null;
                const kids = Array.from(document.querySelectorAll('.panel.home .sidebar .play-btn, .panel.home .sidebar .instance-selector-btn, .panel.home .sidebar .settings-btn, .panel.home .sidebar .player-role-badge, .panel.home .sidebar .player-money-badge'));
                const overflow = kids.some((k) => {
                    const kr = k.getBoundingClientRect();
                    return kr.width > 0 && nbR && (kr.right > nbR.right + 1 || kr.left < nbR.left - 1);
                });
                return { nbW: nbR?.width || 0, sbW: sbR?.width || 0, nbTop: nbR?.top || 0, overflow };
            })()`);
            assert(Math.abs(dims.nbW - dims.sbW) <= 1 && dims.nbW >= 70 && dims.nbW <= 74 && Math.abs(dims.nbTop - 26) <= 1 && !dims.overflow, `home_navbar responsive mismatch at ${vw}x${vh}: ${JSON.stringify(dims)}`);
        }
        console.log('  OK reg-check: home_navbar stays pixel-exact 72px across 980x552, 1280x720, and 1920x1080');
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
