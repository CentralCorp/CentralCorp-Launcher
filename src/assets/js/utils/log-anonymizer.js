/**
 * CentralCorp Launcher — Client-side log ring buffer & strict anonymizer.
 * Captures launcher console logs + Minecraft stdout/stderr lines in memory
 * and strips UUIDs, tokens, emails, usernames, local paths, and IPs before display or upload.
 */

const MAX_LINES = 1500;
const MAX_BYTES = 350000;

const entries = [];
let knownSecrets = new Set();

export function setKnownSensitiveValues(values = []) {
    const next = new Set();
    for (const v of values) {
        if (typeof v !== 'string') continue;
        const clean = v.trim();
        if (clean.length >= 3) {
            next.add(clean);
        }
    }
    knownSecrets = next;
}

export function pushLog(source, rawMessage) {
    const msg = formatArg(rawMessage);
    if (!msg) return;
    const now = new Date();
    const ts = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    const src = source === 'minecraft' ? 'MC' : 'LAUNCHER';
    entries.push(`[${ts}] [${src}] ${msg}`);
    while (entries.length > MAX_LINES) {
        entries.shift();
    }
}

export function pushLogArgs(source, args) {
    const parts = [];
    for (const a of args) {
        const s = formatArg(a);
        if (s) parts.push(s);
    }
    if (parts.length) {
        pushLog(source, parts.join(' '));
    }
}

function formatArg(val) {
    if (val == null) return '';
    if (typeof val === 'string') return val.replace(/\r?\n$/, '');
    if (val instanceof Error) return val.stack || val.message || String(val);
    if (typeof val === 'object') {
        try {
            return JSON.stringify(val);
        } catch (_) {
            return String(val);
        }
    }
    return String(val);
}

export function anonymizeLogText(input) {
    let text = String(input || '');
    if (!text) return '';

    // Known active player names / UUIDs / tokens from runtime state
    for (const secret of knownSecrets) {
        if (!secret || secret.length < 3) continue;
        text = text.split(secret).join('***');
    }

    // Authorization / Bearer / API key headers
    text = text.replace(/(Authorization\s*:\s*(?:Bearer|Basic|Token)\s+)[^\s\r\n"]+/gi, '$1***');
    text = text.replace(/((?:x-api-key|api[-_]?key)\s*[:=]\s*["']?)[^\s\r\n"',}]+/gi, '$1***');

    // JWT tokens
    text = text.replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '***');

    // CentralCorp Auth-Guard tickets & prefixed API tokens
    text = text.replace(/\bccag1\.[A-Za-z0-9._-]+/g, '***');
    text = text.replace(/\b(?:cc_ag_|ccag_srv_|cc_pat_)[A-Za-z0-9._-]+/g, '***');

    // bcrypt hashes ($2a$, $2b$, $2y$)
    text = text.replace(/\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}/g, '***');

    // CLI flags & key=value credentials
    text = text.replace(/(--(?:accessToken|refreshToken|clientToken|clientId|userProperties|xuid|uuid|username|sessionId|session|password|token)\s+)(?:"[^"]*"|\S+)/gi, '$1***');
    text = text.replace(/\b(access_?token|refresh_?token|id_?token|client_?secret|auth_?token|session_?id|password|passwd|secret)\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s\r\n&,;}\]]+)/gi, '$1=***');

    // URL query parameters containing tokens / OAuth codes
    text = text.replace(/([?&](?:token|access_token|refresh_token|id_token|code|auth|session|session_id|ticket|key|api_key)=)[^&\s\r\n"'#)]+/gi, '$1***');

    // JSON sensitive fields
    text = text.replace(/("(?:accessToken|refreshToken|access_token|refresh_token|id_token|clientToken|token|password|secret|apiKey|api_key|uuid|xuid|username|playerName|email|sessionId|session)"\s*:\s*)"[^"]*"/gi, '$1"***"');

    // Common Minecraft login lines
    text = text.replace(/(Setting user:\s*)[^\s\r\n,]+/gi, '$1***');
    text = text.replace(/(Logged in as\s+)[^\s\r\n,(]+/gi, '$1***');
    text = text.replace(/(\[user[:=]\s*)[^\]\r\n]+(\])/gi, '$1***$2');
    text = text.replace(/(\b(?:player|username|user)\s*[:=]\s*["']?)([A-Za-z0-9_]{3,16})/gi, '$1***');

    // Standard UUIDs (8-4-4-4-12) and labeled 32-hex UUIDs
    text = text.replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '***');
    text = text.replace(/(\buuid\s*[:=]\s*["']?)[0-9a-f]{32}\b/gi, '$1***');

    // Email addresses
    text = text.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '***');

    // Local home directories (Windows / macOS / Linux)
    text = text.replace(/([A-Za-z]:\\Users\\)[^\\/\r\n"']+/g, '$1***');
    text = text.replace(/(\/(?:home|Users)\/)[^/\s\r\n"']+/g, '$1***');

    // IPv4-mapped IPv6 and IPv6 addresses (keep loopback ::1 and unspecified ::)
    text = text.replace(
        /(?<![A-Za-z0-9:])(?:(?:[0-9a-fA-F]{1,4}:){1,4}:(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)|::(?:[fF]{4}:)?(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d))(?![\d.])/g,
        (ip) => (ip === '::ffff:127.0.0.1' || ip === '::127.0.0.1' ? ip : '***')
    );
    text = text.replace(
        /(?<![A-Za-z0-9:])(?:(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|(?:[0-9a-fA-F]{1,4}:){1,7}:|(?:[0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|(?:[0-9a-fA-F]{1,4}:){1,5}(?::[0-9a-fA-F]{1,4}){1,2}|(?:[0-9a-fA-F]{1,4}:){1,4}(?::[0-9a-fA-F]{1,4}){1,3}|(?:[0-9a-fA-F]{1,4}:){1,3}(?::[0-9a-fA-F]{1,4}){1,4}|(?:[0-9a-fA-F]{1,4}:){1,2}(?::[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:(?::[0-9a-fA-F]{1,4}){1,6}|:(?::[0-9a-fA-F]{1,4}){1,7})(?![A-Za-z0-9:]|\.\d)/g,
        (ip) => (ip === '::1' || ip === '::' ? ip : '***')
    );

    // Public/LAN IPv4 addresses (keep 127.0.0.1 and 0.0.0.0)
    text = text.replace(/(?<![\d.])((?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\d.])/g, (ip) => {
        return ip === '127.0.0.1' || ip === '0.0.0.0' ? ip : '***';
    });

    return text;
}

export function getAnonymizedLogs() {
    let raw = entries.join('\n');
    if (raw.length > MAX_BYTES) {
        raw = raw.slice(raw.length - MAX_BYTES);
    }
    return anonymizeLogText(raw);
}

export function hasLogs() {
    return entries.length > 0;
}

export function clearLogs() {
    entries.length = 0;
}
