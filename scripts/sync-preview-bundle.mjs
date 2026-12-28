#!/usr/bin/env node
/**
 * Synchronizes the exact Launcher frontend files into the Panel & Azuriom Plugin preview bundles.
 * Single Source of Truth: never hand-edit files inside assets/launcher-preview/.
 *
 * Usage:
 *   node scripts/sync-preview-bundle.mjs          # syncs both centralpanel-v2 and centralcorp-panel-plugin
 *   node scripts/sync-preview-bundle.mjs --check  # verifies both targets match byte-for-byte (CI gate)
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const launcherRoot = path.resolve(__dirname, '..');
const centralCorpRoot = path.resolve(launcherRoot, '..');
const checkOnly = process.argv.includes('--check');

const FILES_TO_COPY = [
    // Preview shell & runtime
    ['preview/index.html', 'index.html'],
    ['preview/preview-runtime.js', 'preview-runtime.js'],
    // Exact Launcher HTML panel templates
    ['src/panels/home.html', 'panels/home.html'],
    ['src/panels/login.html', 'panels/login.html'],
    ['src/panels/settings.html', 'panels/settings.html'],
    // Exact Launcher runtime layout renderer
    ['src/assets/js/utils/lucide-icons.js', 'assets/js/utils/lucide-icons.js'],
    ['src/assets/js/utils/ui-layout.js', 'assets/js/utils/ui-layout.js'],
    // Exact Launcher stylesheets
    ['src/assets/css/font.css', 'assets/css/font.css'],
    ['src/assets/css/icons-fa.css', 'assets/css/icons-fa.css'],
    ['src/assets/css/launcher.css', 'assets/css/launcher.css'],
    ['src/assets/css/ui-layout.css', 'assets/css/ui-layout.css'],
    ['src/assets/css/panels/home.css', 'assets/css/panels/home.css'],
    ['src/assets/css/panels/login.css', 'assets/css/panels/login.css'],
    ['src/assets/css/panels/settings.css', 'assets/css/panels/settings.css'],
    // Exact Launcher bundled fonts
    ['src/assets/fonts/Icons.woff2', 'assets/fonts/Icons.woff2'],
    ['src/assets/fonts/Poppins-Regular.woff2', 'assets/fonts/Poppins-Regular.woff2'],
    ['src/assets/fonts/Poppins-Bold.woff2', 'assets/fonts/Poppins-Bold.woff2'],
    // Exact Launcher images used by UI
    ['src/assets/images/icon.png', 'assets/images/icon.png'],
    ['src/assets/images/logo/microsoft.svg', 'assets/images/logo/microsoft.svg'],
    ['src/assets/images/default/setve.png', 'assets/images/default/setve.png'],
    ['src/assets/images/background/light.jpg', 'assets/images/background/light.jpg'],
    // Exact Launcher translations
    ['src/assets/translations/de.json', 'assets/translations/de.json'],
    ['src/assets/translations/en.json', 'assets/translations/en.json'],
    ['src/assets/translations/es.json', 'assets/translations/es.json'],
    ['src/assets/translations/fr.json', 'assets/translations/fr.json'],
    ['src/assets/translations/ru.json', 'assets/translations/ru.json'],
];

const TARGETS = [
    path.join(centralCorpRoot, 'centralpanel-v2', 'public', 'assets', 'launcher-preview'),
    path.join(centralCorpRoot, 'centralcorp-panel-plugin', 'assets', 'launcher-preview'),
];

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

const manifest = { version: '', files: {} };
const rawBuffers = new Map();
const hashAcc = crypto.createHash('sha256');
for (const [srcRel, dstRel] of FILES_TO_COPY) {
    const srcPath = path.join(launcherRoot, srcRel);
    if (!fs.existsSync(srcPath)) {
        console.error(`ERROR: Missing source file: ${srcPath}`);
        process.exit(1);
    }
    const buf = fs.readFileSync(srcPath);
    rawBuffers.set(dstRel, buf);
    const fh = sha256(buf);
    manifest.files[dstRel] = fh;
    hashAcc.update(`${dstRel}:${fh}\n`);
}
const bundleVer = hashAcc.digest('hex').slice(0, 12);
manifest.version = bundleVer;

const sourceBuffers = new Map();
for (const [dstRel, rawBuf] of rawBuffers.entries()) {
    let outBuf = rawBuf;
    if (dstRel === 'index.html') {
        const html = rawBuf.toString('utf8')
            .replace(/href="(assets\/css\/[^"?]+\.css)"/g, `href="$1?v=${bundleVer}"`)
            .replace(/src="(preview-runtime\.js)"/g, `src="$1?v=${bundleVer}"`);
        outBuf = Buffer.from(html, 'utf8');
    } else if (dstRel === 'preview-runtime.js') {
        const js = rawBuf.toString('utf8')
            .replace(/from '\.\/assets\/js\/utils\/ui-layout\.js'/g, `from './assets/js/utils/ui-layout.js?v=${bundleVer}'`)
            .replace(/fetch\('\.\/panels\/(home|login|settings)\.html'\)/g, `fetch('./panels/$1.html?v=${bundleVer}')`)
            .replace(/fetch\(`\.\/assets\/translations\/\$\{fileLang\}\.json`\)/g, `fetch(\`./assets/translations/\${fileLang}.json?v=${bundleVer}\`)`);
        outBuf = Buffer.from(js, 'utf8');
    } else if (dstRel === 'assets/js/utils/ui-layout.js') {
        const js = rawBuf.toString('utf8')
            .replace(/from '\.\/lucide-icons\.js'/g, `from './lucide-icons.js?v=${bundleVer}'`);
        outBuf = Buffer.from(js, 'utf8');
    } else if (dstRel === 'assets/css/launcher.css') {
        const css = rawBuf.toString('utf8')
            .replace(/@import "([^"?]+\.css)";/g, `@import "$1?v=${bundleVer}";`);
        outBuf = Buffer.from(css, 'utf8');
    }
    sourceBuffers.set(dstRel, outBuf);
}
const manifestBuf = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

let failed = false;
for (const targetRoot of TARGETS) {
    if (!fs.existsSync(path.dirname(targetRoot))) {
        console.log(`SKIP (repo not present): ${targetRoot}`);
        continue;
    }

    if (checkOnly) {
        for (const [dstRel, expectedBuf] of sourceBuffers.entries()) {
            const dstPath = path.join(targetRoot, dstRel);
            if (!fs.existsSync(dstPath)) {
                console.error(`MISSING: ${dstPath}`);
                failed = true;
                continue;
            }
            const actualBuf = fs.readFileSync(dstPath);
            if (!actualBuf.equals(expectedBuf)) {
                console.error(`DRIFT: ${dstPath} does not match ${launcherRoot}`);
                failed = true;
            }
        }
        const mPath = path.join(targetRoot, 'manifest.json');
        if (!fs.existsSync(mPath) || !fs.readFileSync(mPath).equals(manifestBuf)) {
            console.error(`DRIFT: ${mPath}`);
            failed = true;
        }
    } else {
        for (const [dstRel, buf] of sourceBuffers.entries()) {
            const dstPath = path.join(targetRoot, dstRel);
            fs.mkdirSync(path.dirname(dstPath), { recursive: true });
            fs.writeFileSync(dstPath, buf);
        }
        fs.writeFileSync(path.join(targetRoot, 'manifest.json'), manifestBuf);
        console.log(`SYNCED ${sourceBuffers.size} files -> ${targetRoot}`);
    }
}

if (failed) {
    console.error('Preview bundle is out of sync! Run: node CentralCorp/CentralCorp-Launcher/scripts/sync-preview-bundle.mjs');
    process.exit(1);
}
if (checkOnly) {
    console.log('PREVIEW BUNDLE CHECK OK (all files match Launcher source byte-for-byte)');
}
