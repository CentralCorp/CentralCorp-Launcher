/**
 * Safe runtime renderer for CentralCorp Canva-like UI Builder layouts.
 * Zero innerHTML: all custom pages and elements are constructed with DOM APIs + textContent.
 * Protects essential launcher controls and preserves the exact default layout when mode === 'default'.
 */
'use strict';

const FONT_STACKS = {
    Poppins: "'Poppins', system-ui, sans-serif",
    Inter: "'Inter', system-ui, sans-serif",
    'Roboto Mono': "'Roboto Mono', monospace",
    Outfit: "'Outfit', system-ui, sans-serif",
    'Space Grotesk': "'Space Grotesk', system-ui, sans-serif",
    'Plus Jakarta Sans': "'Plus Jakarta Sans', system-ui, sans-serif",
    Montserrat: "'Montserrat', system-ui, sans-serif",
    'System UI': 'system-ui, -apple-system, sans-serif',
};

const ICON_EMOJI = {
    home: '⌂',
    info: 'i',
    book: '▤',
    star: '★',
    gift: '◈',
    shield: '⬡',
    globe: '◎',
    video: '▶',
    image: '▣',
    heart: '♥',
    trophy: '◆',
    calendar: '▦',
    megaphone: '◉',
    users: '⊕',
    compass: '◈',
    sparkles: '✦',
    'file-text': '≡',
    link: '↗',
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
    login_header: '.login-header',
    login_azuriom_form: '#azuriom-auth-section',
    login_button: '#login-btn',
    login_microsoft_section: '#microsoft-auth-section',
};

const NON_HIDEABLE_IDS = new Set([
    'instance_selector',
    'play_button',
    'settings_button',
    'login_azuriom_form',
    'login_button',
    'login_microsoft_section',
]);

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

function clamp(val, min, max) {
    const num = Number(val);
    if (!Number.isFinite(num)) return min;
    return Math.max(min, Math.min(max, num));
}

function applySafeStyle(node, style = {}, theme = {}) {
    if (!node || !style) return;
    if (style.bg) node.style.background = style.bg;
    if (style.color) node.style.color = style.color;
    if (style.border_color) node.style.borderColor = style.border_color;
    if (Number(style.border_width) > 0) {
        node.style.borderWidth = `${clamp(style.border_width, 0, 12)}px`;
        node.style.borderStyle = 'solid';
    }
    if (style.radius !== null && style.radius !== undefined) {
        node.style.borderRadius = `${clamp(style.radius, 0, 64)}px`;
    }
    if (style.font_family && FONT_STACKS[style.font_family]) {
        node.style.fontFamily = FONT_STACKS[style.font_family];
    }
    if (style.font_size !== null && style.font_size !== undefined) {
        node.style.fontSize = `${clamp(style.font_size, 10, 72)}px`;
    }
    if (style.font_weight) node.style.fontWeight = String(style.font_weight);
    if (style.opacity !== null && style.opacity !== undefined) {
        node.style.opacity = String(clamp(style.opacity, 0.1, 1));
    }
    if (style.padding !== null && style.padding !== undefined) {
        node.style.padding = `${clamp(style.padding, 0, 64)}px`;
    }
    const blur = style.blur !== null && style.blur !== undefined ? style.blur : theme.glass_blur;
    if (blur !== null && blur !== undefined) {
        node.style.backdropFilter = `blur(${clamp(blur, 0, 32)}px)`;
    }
    if (style.shadow && Object.prototype.hasOwnProperty.call(SHADOW_MAP, style.shadow)) {
        node.style.boxShadow = SHADOW_MAP[style.shadow];
    }
}

function hexToRgba(hex, alpha) {
    if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return null;
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function applyTheme(theme = {}) {
    const root = document.documentElement;
    if (theme.accent_color && /^#[0-9a-fA-F]{6}$/.test(theme.accent_color)) {
        root.style.setProperty('--accent-color', theme.accent_color);
        const glow = hexToRgba(theme.accent_color, 0.4);
        const subtle = hexToRgba(theme.accent_color, 0.15);
        const borderAccent = hexToRgba(theme.accent_color, 0.3);
        if (glow) root.style.setProperty('--accent-color-glow', glow);
        if (subtle) root.style.setProperty('--accent-color-subtle', subtle);
        if (borderAccent) root.style.setProperty('--border-accent', borderAccent);
    }
    if (theme.bg_color) root.style.setProperty('--bg-primary', theme.bg_color);
    if (theme.card_bg) root.style.setProperty('--bg-card', theme.card_bg);
    if (theme.card_border) root.style.setProperty('--border-subtle', theme.card_border);
    if (theme.text_primary) root.style.setProperty('--text-primary', theme.text_primary);
    if (theme.text_secondary) root.style.setProperty('--text-secondary', theme.text_secondary);
    if (theme.border_radius !== undefined) root.style.setProperty('--radius-md', `${clamp(theme.border_radius, 0, 48)}px`);
    if (theme.glass_blur !== undefined) root.style.setProperty('--cc-glass-blur', `${clamp(theme.glass_blur, 0, 32)}px`);
    if (theme.sidebar_width !== undefined) root.style.setProperty('--cc-sidebar-width', `${clamp(theme.sidebar_width, 56, 120)}px`);
    if (theme.font_family && FONT_STACKS[theme.font_family]) {
        document.body.style.fontFamily = FONT_STACKS[theme.font_family];
    }

    const sidebar = document.querySelector('.sidebar');
    if (sidebar) {
        if (theme.sidebar_width) sidebar.style.width = `${clamp(theme.sidebar_width, 56, 120)}px`;
        if (theme.sidebar_bg) sidebar.style.background = theme.sidebar_bg;
    }

    document.body.classList.toggle('cc-sidebar-right', theme.sidebar_position === 'right');

    const bgUrl = safeHttpUrl(theme.bg_image || '');
    if (bgUrl) {
        const opacity = clamp(theme.bg_overlay_opacity ?? 0.4, 0, 0.95);
        document.body.style.background = `linear-gradient(rgba(0,0,0,${opacity}), rgba(0,0,0,${opacity})), url("${bgUrl}") #0e1015 no-repeat center center fixed`;
        document.body.style.backgroundSize = 'cover';
    }
}

function buildCustomElementNode(item, theme, handlers) {
    const node = document.createElement('div');
    node.className = `cc-custom-el cc-custom-el-${item.type}`;
    node.dataset.ccId = item.id;

    const l = item.layout || {};
    if (l.mode === 'free') {
        node.style.position = 'absolute';
        node.style.left = `${clamp(l.x, 0, 95)}%`;
        node.style.top = `${clamp(l.y, 0, 95)}%`;
        node.style.width = `${clamp(l.w, 5, 100)}%`;
        node.style.height = `${clamp(l.h, 3, 100)}%`;
        node.style.zIndex = String(clamp(l.z || 10, 1, 100));
    }

    if (l.align) {
        node.style.textAlign = l.align;
        node.style.alignItems = l.align === 'left' ? 'flex-start' : l.align === 'right' ? 'flex-end' : 'center';
    }

    applySafeStyle(node, item.style || {}, theme);

    const content = item.content || {};

    if (item.type === 'text') {
        const p = document.createElement('div');
        p.className = 'cc-custom-el-body';
        p.textContent = item.text || '';
        node.appendChild(p);
    } else if (item.type === 'card') {
        if (item.text) {
            const title = document.createElement('h3');
            title.className = 'cc-custom-el-title';
            title.textContent = item.text;
            node.appendChild(title);
        }
        if (content.subtitle) {
            const sub = document.createElement('p');
            sub.className = 'cc-custom-el-subtitle';
            sub.textContent = content.subtitle;
            node.appendChild(sub);
        }
        if (content.body) {
            const body = document.createElement('p');
            body.className = 'cc-custom-el-body';
            body.textContent = content.body;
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
        node.style.padding = '0';
        node.style.background = 'transparent';
        node.style.border = '0';
        node.style.backdropFilter = 'none';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cc-custom-el-btn';
        btn.textContent = item.text || item.label || 'Ouvrir';
        if (item.style?.bg) btn.style.background = item.style.bg;
        if (item.style?.color) btn.style.color = item.style.color;
        if (item.style?.radius !== null && item.style?.radius !== undefined) {
            btn.style.borderRadius = `${clamp(item.style.radius, 0, 64)}px`;
        }
        btn.addEventListener('click', () => {
            if (content.action_type === 'home') {
                handlers.openPage('home');
            } else if (content.action_type === 'page' && content.action_target) {
                handlers.openPage(content.action_target);
            } else if (content.action_type === 'url') {
                const target = safeHttpUrl(content.action_target || '');
                if (target && handlers.openExternalUrl) {
                    handlers.openExternalUrl(target);
                }
            }
        });
        node.appendChild(btn);
    } else if (item.type === 'divider') {
        const line = document.createElement('div');
        line.className = 'cc-custom-el-divider-line';
        if (item.style?.color) line.style.background = item.style.color;
        node.appendChild(line);
    }

    return node;
}

function applySystemElements(items, selectorMap, theme, customLayerHost, handlers) {
    if (!Array.isArray(items)) return;

    items.forEach((item) => {
        if (!item || typeof item !== 'object') return;

        if (item.type !== 'system') {
            if (item.visible === false || !customLayerHost) return;
            const node = buildCustomElementNode(item, theme, handlers);
            if (node) customLayerHost.appendChild(node);
            return;
        }

        const selector = selectorMap[item.id];
        if (!selector) return;
        const target = document.querySelector(selector);
        if (!target) return;

        // Protect non-hideable controls
        if (NON_HIDEABLE_IDS.has(item.id) || item.visible !== false) {
            target.style.removeProperty('display');
        } else if (item.hideable) {
            target.style.display = 'none';
        }

        // Custom text overrides for buttons/headers
        if (item.text) {
            if (item.id === 'play_button' || item.id === 'login_button') {
                target.textContent = item.text;
            } else if (item.id === 'login_header') {
                const titleEl = target.querySelector('#login-title');
                if (titleEl) titleEl.textContent = item.text;
            } else if (item.id === 'login_microsoft_section') {
                const msText = target.querySelector('#microsoft-login-text');
                if (msText) msText.textContent = item.text;
            } else if (item.id === 'settings_button') {
                target.title = item.text;
            }
        }

        applySafeStyle(target, item.style || {}, theme);

        // Only move system element out of normal layout if explicitly switched to free mode
        const l = item.layout || {};
        if (l.mode === 'free') {
            target.classList.add('cc-layout-free-el');
            target.style.left = `${clamp(l.x, 0, 95)}%`;
            target.style.top = `${clamp(l.y, 0, 95)}%`;
            target.style.width = `${clamp(l.w, 5, 100)}%`;
            target.style.height = `${clamp(l.h, 3, 100)}%`;
            target.style.zIndex = String(clamp(l.z || 20, 1, 100));
        } else {
            target.classList.remove('cc-layout-free-el');
        }
    });
}

function buildCustomPages(customPages, theme, handlers) {
    document.querySelectorAll('.cc-static-page-panel, .cc-custom-nav-group').forEach((n) => n.remove());

    if (!Array.isArray(customPages) || customPages.length === 0) return;

    const sidebarMiddle = document.querySelector('.sidebar-middle');
    const panelsHost = document.querySelector('.panels');
    if (!panelsHost) return;

    const navGroup = document.createElement('div');
    navGroup.className = 'cc-custom-nav-group';

    customPages.forEach((page) => {
        if (!page || !page.id) return;

        // Sidebar button
        const navBtn = document.createElement('button');
        navBtn.type = 'button';
        navBtn.className = 'cc-custom-nav-btn';
        navBtn.title = page.title || 'Page';
        navBtn.dataset.ccPageId = page.id;
        navBtn.textContent = ICON_EMOJI[page.icon] || '≡';
        navBtn.addEventListener('click', () => handlers.openPage(page.id));
        navGroup.appendChild(navBtn);

        // Static page panel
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

        const header = document.createElement('div');
        header.className = 'cc-static-page-header';
        const title = document.createElement('h2');
        title.className = 'cc-static-page-title';
        title.textContent = page.title || 'Page';
        const backBtn = document.createElement('button');
        backBtn.type = 'button';
        backBtn.className = 'cc-static-page-back';
        backBtn.textContent = '← Accueil';
        backBtn.addEventListener('click', () => handlers.openPage('home'));
        header.appendChild(title);
        header.appendChild(backBtn);
        panel.appendChild(header);

        const elements = Array.isArray(page.elements) ? page.elements.filter((i) => i && i.visible !== false) : [];
        const hasFree = elements.some((i) => i.layout?.mode === 'free');
        const body = document.createElement('div');
        body.className = hasFree ? 'cc-static-page-canvas' : 'cc-static-page-flow';

        elements.forEach((item) => {
            const node = buildCustomElementNode(item, theme, handlers);
            if (node) body.appendChild(node);
        });

        panel.appendChild(body);
        panelsHost.appendChild(panel);
    });

    if (sidebarMiddle) {
        sidebarMiddle.appendChild(navGroup);
    }
}

export function applyUiLayout(config, { openExternalUrl } = {}) {
    const layout = config && config.ui_layout;
    if (!layout || typeof layout !== 'object' || layout.version !== 1) return;

    const theme = layout.theme || {};
    applyTheme(theme);

    const openPage = (pageId) => {
        const homePanel = document.querySelector('.panel.home');
        const customPanels = document.querySelectorAll('.cc-static-page-panel');
        const navBtns = document.querySelectorAll('.cc-custom-nav-btn');

        if (pageId === 'home') {
            customPanels.forEach((p) => p.classList.remove('active'));
            navBtns.forEach((b) => b.classList.remove('active'));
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
        if (found && homePanel) {
            homePanel.classList.remove('active');
        }
    };

    const handlers = { openExternalUrl, openPage };

    // Remove previous custom overlay layers before re-applying
    document.querySelectorAll('.cc-custom-layer').forEach((n) => n.remove());

    const homeHost = document.querySelector('.panel.home .home-content');
    let homeLayer = null;
    if (homeHost && Array.isArray(layout.elements?.home) && layout.elements.home.some((i) => i && i.type !== 'system')) {
        homeLayer = document.createElement('div');
        homeLayer.className = 'cc-custom-layer';
        homeHost.appendChild(homeLayer);
    }

    const loginHost = document.querySelector('.panel.login .login-content');
    let loginLayer = null;
    if (loginHost && Array.isArray(layout.elements?.login) && layout.elements.login.some((i) => i && i.type !== 'system')) {
        loginLayer = document.createElement('div');
        loginLayer.className = 'cc-custom-layer';
        loginHost.appendChild(loginLayer);
    }

    applySystemElements(layout.elements?.home, HOME_SELECTOR_MAP, theme, homeLayer, handlers);
    applySystemElements(layout.elements?.login, LOGIN_SELECTOR_MAP, theme, loginLayer, handlers);
    buildCustomPages(layout.custom_pages, theme, handlers);
}
