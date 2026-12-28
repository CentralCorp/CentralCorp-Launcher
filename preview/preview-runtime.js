/**
 * Real-DOM Launcher Preview Runtime (Single Source of Truth for UI Studio & CI Parity Tests)
 * - Loads the exact Launcher HTML templates (panels/home|login|settings.html)
 * - Applies the exact Launcher CSS + bundled Poppins/Icons fonts + real translations
 * - Executes the exact runtime applyUiLayout() from assets/js/utils/ui-layout.js
 * - Zero Tauri IPC, zero external HTTP, zero innerHTML for user/preset data
 */
'use strict';

import { applyUiLayout, appendSafeRichText } from './assets/js/utils/ui-layout.js';

const SUPPORTED_LANGS = ['fr', 'en', 'es', 'de', 'ru'];

const SELECTOR_MAPS = {
    home: {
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
    },
    login: {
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
    },
    settings: {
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
    },
};

const SETTINGS_CAT_INDEX = {
    accounts: 0,
    ram: 1,
    launch: 2,
    mods: 3,
    skin: 4,
    lang: 5,
    logs: 6,
};

const SETTINGS_CAT_MAP = {
    settings_add_account_btn: 'accounts',
    settings_accounts_panel: 'accounts',
    settings_ram_title: 'ram',
    settings_ram_info: 'ram',
    settings_ram_slider: 'ram',
    settings_ram_stats: 'ram',
    settings_ram_panel: 'ram',
    settings_launch_title: 'launch',
    settings_launch_options: 'launch',
    settings_launch_close: 'launch',
    settings_launch_close_all: 'launch',
    settings_launch_open: 'launch',
    settings_launch_panel: 'launch',
    settings_mods_title: 'mods',
    settings_mods_info: 'mods',
    settings_mods_list: 'mods',
    settings_mods_panel: 'mods',
    settings_skin_title: 'skin',
    settings_skin_viewer: 'skin',
    settings_skin_dropzone: 'skin',
    settings_capes_section: 'skin',
    settings_skin_panel: 'skin',
    settings_lang_title: 'lang',
    settings_lang_selector: 'lang',
    settings_lang_panel: 'lang',
    settings_logs_title: 'logs',
    settings_logs_info: 'logs',
    settings_logs_viewer: 'logs',
    settings_logs_refresh_btn: 'logs',
    settings_logs_send_btn: 'logs',
    settings_logs_report_id: 'logs',
    settings_logs_panel: 'logs',
};

const translationCache = new Map();
let originalTemplates = {};
let mounted = false;
let currentState = {
    layout: null,
    pageId: 'home',
    authMode: 'azuriom',
    settingsCategory: 'accounts',
    previewPopover: false,
    editLang: '',
    showMaintenance: true,
    showLoginCancel: true,
    loginMessage: '',
    previewDropdownId: null,
};
let activeStrings = {};
let activeLang = 'fr';
let rafMeasurePending = false;

function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
        if (v === null || v === undefined || v === false) continue;
        if (k === 'className') node.className = String(v);
        else if (k === 'textContent') node.textContent = String(v);
        else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
        else node.setAttribute(k, v === true ? '' : String(v));
    }
    for (const c of children) {
        if (c === null || c === undefined || c === false) continue;
        node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return node;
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

function pickLang(layout, editLang) {
    if (editLang && typeof editLang === 'string' && editLang.trim()) {
        return editLang.trim().toLowerCase();
    }
    const def = String(layout?.default_language || 'auto').trim().toLowerCase();
    if (def && def !== 'auto') return def;
    const nav = String((Array.isArray(navigator.languages) && navigator.languages[0]) || navigator.language || 'en').toLowerCase();
    return nav.split('-')[0] || 'en';
}

async function loadTranslations(lang, layout) {
    const raw = String(lang || 'en').toLowerCase();
    const short = raw.split('-')[0];
    const fileLang = SUPPORTED_LANGS.includes(short) ? short : 'en';
    if (!translationCache.has(fileLang)) {
        try {
            const res = await fetch(`./assets/translations/${fileLang}.json`);
            translationCache.set(fileLang, res.ok ? await res.json() : {});
        } catch {
            translationCache.set(fileLang, {});
        }
    }
    let merged = { ...(translationCache.get(fileLang) || {}) };
    const customStrings = layout?.launcher_strings;
    if (customStrings && typeof customStrings === 'object') {
        if (customStrings[short] && typeof customStrings[short] === 'object') {
            merged = { ...merged, ...customStrings[short] };
        }
        if (customStrings[raw] && typeof customStrings[raw] === 'object') {
            merged = { ...merged, ...customStrings[raw] };
        }
    }
    activeLang = raw;
    activeStrings = merged;
    try {
        localStorage.setItem('cc_lang', raw);
    } catch {
        // ignore sandbox storage restrictions
    }
    return merged;
}

function t(key) {
    return Object.prototype.hasOwnProperty.call(activeStrings, key) ? activeStrings[key] : key;
}

function resetPanelsDom() {
    const host = document.querySelector('.panels');
    if (!host) return;
    host.textContent = '';
    for (const id of ['login', 'home', 'settings']) {
        const panel = el('div', { className: `panel ${id}` });
        // Templates are static trusted files bundled verbatim from CentralCorp-Launcher/src/panels/
        const parser = new DOMParser();
        const parsed = parser.parseFromString(originalTemplates[id] || '', 'text/html');
        Array.from(parsed.body.childNodes).forEach((child) => panel.appendChild(document.importNode(child, true)));
        host.appendChild(panel);
    }
}

function hydrateHomeMock(state) {
    const head = document.querySelector('.panel.home .player-head');
    if (head) {
        head.style.backgroundImage = 'url("./assets/images/default/setve.png")';
        head.style.backgroundSize = 'cover';
        head.style.backgroundPosition = 'center';
    }
    const role = document.querySelector('.panel.home .player-role');
    if (role) {
        role.style.display = '';
        role.textContent = 'Admin';
        role.style.color = state.layout?.theme?.accent_color || '#00bd7a';
        role.style.borderColor = state.layout?.theme?.accent_color || '#00bd7a';
    }
    const money = document.querySelector('.panel.home .player-monnaie');
    if (money) {
        money.style.display = '';
        money.textContent = '1,250 pts';
    }

    const instBtn = document.getElementById('instance-selector-btn');
    if (instBtn) instBtn.title = t('instances');

    const newsList = document.querySelector('.panel.home .news-list');
    if (newsList) {
        newsList.textContent = '';
        const isFr = activeLang.startsWith('fr');
        newsList.appendChild(el('div', { className: 'news-item' }, [
            el('div', { className: 'news-header' }, [
                el('div', { className: 'header-text' }, [
                    el('div', { className: 'title', textContent: isFr ? 'Actualités du serveur' : 'Server news' }),
                ]),
                el('div', { className: 'date' }, [
                    el('div', { className: 'day', textContent: '24' }),
                    el('div', { className: 'month', textContent: isFr ? 'DÉC' : 'DEC' }),
                ]),
            ]),
            el('div', { className: 'news-content' }, [
                el('div', { className: 'bbWrapper' }, [
                    el('div', { textContent: isFr ? 'Aperçu fidèle des actualités affichées dynamiquement dans le launcher.' : 'Exact preview of news dynamically displayed in the launcher.' }),
                ]),
            ]),
        ]));
    }

    const maint = document.getElementById('maintenance-notice');
    const maintText = document.getElementById('maintenance-notice-text');
    if (maint && maintText) {
        if (state.showMaintenance) {
            maint.classList.add('is-active');
            maint.style.visibility = 'visible';
            maint.setAttribute('aria-hidden', 'false');
            maintText.textContent = t('maintenance_active') !== 'maintenance_active' ? t('maintenance_active') : 'Maintenance';
        } else {
            maint.classList.remove('is-active');
            maint.style.visibility = 'hidden';
            maint.setAttribute('aria-hidden', 'true');
            maintText.textContent = '';
        }
    }

    const srvImg = document.querySelector('.panel.home .server-img');
    if (srvImg) {
        srvImg.src = './assets/images/icon.png';
        srvImg.alt = 'Server';
    }
    const srvName = document.getElementById('server-name');
    if (srvName) srvName.textContent = 'Main Server';
    const srvDesc = document.getElementById('server-desc');
    if (srvDesc) srvDesc.textContent = activeLang.startsWith('fr') ? 'En ligne' : 'Online';
    const players = document.getElementById('players-connected');
    if (players) players.textContent = '12';
    const onlineDot = document.querySelector('.panel.home .online');
    if (onlineDot) onlineDot.classList.remove('off');

    const ytb = document.querySelector('.panel.home .ytb-container');
    if (ytb) ytb.style.display = 'none';

    const popover = document.getElementById('instance-popover');
    const popHeader = document.getElementById('instance-popover-header');
    const popList = document.getElementById('instance-popover-list');
    if (popHeader) popHeader.textContent = t('select_instance');
    if (popList) {
        popList.textContent = '';
        const mkInst = (name, desc, ver, loader, active) => {
            const NS = 'http://www.w3.org/2000/svg';
            const svg = document.createElementNS(NS, 'svg');
            svg.setAttribute('viewBox', '0 0 24 24');
            svg.setAttribute('fill', 'none');
            svg.setAttribute('stroke', 'currentColor');
            svg.setAttribute('stroke-width', '2');
            svg.setAttribute('stroke-linecap', 'round');
            svg.setAttribute('stroke-linejoin', 'round');
            const p1 = document.createElementNS(NS, 'polygon');
            p1.setAttribute('points', '12 2 2 7 12 12 22 7 12 2');
            const p2 = document.createElementNS(NS, 'polyline');
            p2.setAttribute('points', '2 17 12 22 22 17');
            const p3 = document.createElementNS(NS, 'polyline');
            p3.setAttribute('points', '2 12 12 17 22 12');
            svg.append(p1, p2, p3);
            return el('div', { className: `instance-card${active ? ' active' : ''}` }, [
                el('div', { className: 'instance-card-icon-wrap' }, [svg]),
                el('div', { className: 'instance-card-body' }, [
                    el('div', { className: 'instance-card-title', textContent: name }),
                    el('div', { className: 'instance-card-desc', textContent: desc }),
                    el('div', { className: 'instance-card-badges' }, [
                        el('span', { className: 'instance-meta-pill version', textContent: ver }),
                        el('span', { className: 'instance-meta-pill loader', textContent: loader }),
                    ]),
                ]),
                el('span', { className: 'instance-card-check' }),
            ]);
        };
        popList.appendChild(mkInst('Instance Principale', 'Modded survival', '1.20.1', 'Forge', true));
        popList.appendChild(mkInst('Vanilla', '1.21.4', '1.21.4', 'Vanilla', false));
    }
    if (popover) {
        popover.classList.toggle('open', Boolean(state.previewPopover && state.pageId === 'home'));
    }
}

function hydrateLoginMock(state) {
    const mode = ['azuriom', 'microsoft', 'both'].includes(state.authMode) ? state.authMode : 'azuriom';
    const cardMain = document.querySelector('.panel.login .login-card-main');
    const azSection = document.getElementById('azuriom-auth-section');
    const divider = document.getElementById('auth-divider');
    const msSection = document.getElementById('microsoft-auth-section');
    const msDesc = document.getElementById('microsoft-auth-desc');
    const msBtn = document.getElementById('microsoft-login-btn');
    const msBtnText = document.getElementById('microsoft-login-text');
    const headerIcon = document.getElementById('login-header-icon');
    const heroMsLogo = document.getElementById('login-ms-hero-logo');
    const infoLogin = document.getElementById('info-login');
    const cancelBtn = document.getElementById('cancel-login-btn');

    document.getElementById('login-title').textContent = t('connect');
    document.getElementById('username-label').textContent = t('username');
    document.getElementById('password-label').textContent = t('password');
    document.getElementById('login-btn').textContent = t('login_btn');
    document.getElementById('password-reset-link').textContent = t('forgot_password');
    document.getElementById('new-user-link').textContent = t('no_account');
    document.getElementById('auth-divider-text').textContent = t('or_divider');
    if (msDesc) msDesc.textContent = t('microsoft_auth_subtitle');
    if (cancelBtn) {
        cancelBtn.textContent = t('cancel');
        cancelBtn.style.display = state.showLoginCancel !== false ? 'inline-block' : 'none';
    }
    if (infoLogin) {
        infoLogin.textContent = state.loginMessage || '';
    }

    if (cardMain) {
        cardMain.classList.remove('mode-microsoft', 'mode-hybrid', 'mode-azuriom');
        cardMain.classList.add(mode === 'microsoft' ? 'mode-microsoft' : mode === 'both' ? 'mode-hybrid' : 'mode-azuriom');
        cardMain.dataset.authMode = mode;
    }

    if (mode === 'microsoft') {
        azSection.style.display = 'none';
        divider.style.display = 'none';
        msSection.style.display = 'flex';
        msDesc.style.display = 'block';
        msBtn.classList.add('primary-ms');
        msBtnText.textContent = t('microsoft_login');
        if (headerIcon) headerIcon.style.display = 'none';
        if (heroMsLogo) heroMsLogo.style.display = 'block';
    } else if (mode === 'both') {
        azSection.style.display = 'flex';
        divider.style.display = 'flex';
        msSection.style.display = 'flex';
        msDesc.style.display = 'none';
        msBtn.classList.remove('primary-ms');
        msBtnText.textContent = t('continue_with_microsoft');
        if (headerIcon) headerIcon.style.display = '';
        if (heroMsLogo) heroMsLogo.style.display = 'none';
    } else {
        azSection.style.display = 'flex';
        divider.style.display = 'none';
        msSection.style.display = 'none';
        if (msDesc) msDesc.style.display = 'none';
        if (headerIcon) headerIcon.style.display = '';
        if (heroMsLogo) heroMsLogo.style.display = 'none';
    }
}

function hydrateSettingsMock(state) {
    const tabMap = [
        ['accounts-tab', 'fas fa-user', t('accounts')],
        ['ram-tab', 'fas fa-terminal', t('ram_settings')],
        ['launch-tab', 'fas fa-play', t('launcher_loading')],
        ['mods-tab', 'fas fa-layer-group', t('optional_mods')],
        ['skin-tab', 'fas fa-tshirt', t('skin')],
        ['lang-tab', 'fas fa-globe', t('language')],
        ['logs-tab', 'fas fa-file-alt', t('logs')],
        ['save-tab', 'fas fa-save', t('save')],
    ];
    for (const [id, iconCls, label] of tabMap) {
        const btn = document.getElementById(id);
        if (!btn) continue;
        btn.textContent = '';
        btn.appendChild(el('i', { className: iconCls }));
        btn.appendChild(el('span', { textContent: label }));
    }

    const addAccBtn = document.getElementById('add-account-btn');
    if (addAccBtn) {
        addAccBtn.textContent = '';
        addAccBtn.appendChild(el('i', { className: 'fas fa-plus' }));
        addAccBtn.appendChild(document.createTextNode(' '));
        addAccBtn.appendChild(el('span', { textContent: t('add_account') }));
    }

    const accountsHost = document.querySelector('.panel.settings .accounts');
    if (accountsHost) {
        accountsHost.textContent = '';
        accountsHost.appendChild(el('div', { className: 'account active-account', id: 'preview-acc-1' }, [
            el('img', { className: 'account-image', src: './assets/images/default/setve.png', alt: 'Riptiaz' }),
            el('div', { className: 'account-info-col' }, [
                el('div', { className: 'account-name', textContent: 'Riptiaz' }),
                el('div', { className: 'account-uuid' }, [
                    el('span', { className: 'account-provider-badge az', textContent: t('account_type_azuriom') }),
                    document.createTextNode(' '),
                    el('span', { className: 'account-uuid-text', textContent: 'bc3f5da2-2869-4c8f-a18e-6b25f7361655' }),
                ]),
            ]),
            el('div', { className: 'account-delete' }, [
                el('div', { className: 'icon-account-delete icon-account-delete-btn' }),
            ]),
        ]));
    }

    const unit = t('ram_unit') !== 'ram_unit' ? t('ram_unit') : 'GB';
    const ramTitle = document.getElementById('ram-title');
    if (ramTitle) ramTitle.textContent = t('ram_settings');
    const ramInfo = document.getElementById('ram-info');
    if (ramInfo) appendSafeRichText(ramInfo, t('ram_detailed_info'));
    const slider = document.querySelector('.panel.settings .memory-slider');
    if (slider) {
        const left = slider.querySelector('.slider-touch-left');
        const right = slider.querySelector('.slider-touch-right');
        const line = slider.querySelector('.slider-line > span');
        if (left) {
            left.style.left = '12%';
            const sp = left.querySelector('span');
            if (sp) sp.setAttribute('value', `2 ${unit}`);
        }
        if (right) {
            right.style.left = '48%';
            const sp = right.querySelector('span');
            if (sp) sp.setAttribute('value', `4 ${unit}`);
        }
        if (line) {
            line.style.marginLeft = '12%';
            line.style.width = '36%';
        }
    }
    const totalRam = document.getElementById('total-ram');
    if (totalRam) totalRam.textContent = `16 ${unit} RAM`;
    const freeRam = document.getElementById('free-ram');
    if (freeRam) freeRam.textContent = `6.5 ${unit} ${t('free_ram')}`;

    const launchTitle = document.getElementById('launch-title');
    if (launchTitle) launchTitle.textContent = t('launcher_loading');
    const closeCb = document.getElementById('launcher-close');
    if (closeCb) closeCb.checked = true;
    const closeTip = document.getElementById('close-launcher-text');
    if (closeTip) closeTip.textContent = t('close_launcher');
    const closeAllTip = document.getElementById('close-all-text');
    if (closeAllTip) closeAllTip.textContent = t('close_all');
    const openTip = document.getElementById('open-launcher-text');
    if (openTip) openTip.textContent = t('open_launcher');

    const modsTitle = document.getElementById('mods-title');
    if (modsTitle) modsTitle.textContent = t('optional_mods');
    const modsInfo = document.getElementById('mods-info');
    if (modsInfo) appendSafeRichText(modsInfo, t('mods_detailed_info'));
    const modsList = document.getElementById('mods-list');
    if (modsList) {
        modsList.textContent = '';
        const mkMod = (name, desc, rec, on) => el('div', {}, [
            el('div', { className: 'mods-container' }, [
                el('div', { className: 'mods-container-text' }, [
                    el('div', { className: 'mods-container-name' }, [
                        el('h2', { textContent: name }),
                        rec ? el('div', { className: 'mods-recommanded', textContent: t('recommended') }) : null,
                    ]),
                    el('div', { className: 'mod-description', textContent: desc }),
                ]),
                el('div', { className: 'switch' }, [
                    el('label', { className: 'switch-label' }, [
                        el('input', { type: 'checkbox', checked: on }),
                        el('span', { className: 'slider round' }),
                    ]),
                ]),
            ]),
            el('hr'),
        ]);
        modsList.appendChild(mkMod('Sodium', 'High-performance rendering optimization mod.', true, true));
        modsList.appendChild(mkMod('Xaero\'s Minimap', 'Lightweight in-game minimap and waypoints.', false, false));
    }

    const skinTitle = document.getElementById('skin-title');
    if (skinTitle) skinTitle.textContent = t('skin');
    const fallbackWrap = document.getElementById('skin2dFallbackWrap');
    const fallbackImg = document.getElementById('skin2dFallbackImg');
    if (fallbackWrap && fallbackImg) {
        fallbackWrap.style.display = 'flex';
        fallbackImg.src = './assets/images/default/setve.png';
    }
    const dzText = document.getElementById('dropzone-text');
    if (dzText) dzText.textContent = t('dropzone_drag');
    const dzSub = document.querySelector('.panel.settings .dropzone-subtext');
    if (dzSub) dzSub.textContent = t('dropzone_click');
    const dzReq = document.querySelector('.panel.settings .dropzone-requirements');
    if (dzReq) dzReq.textContent = t('dropzone_requirements');
    const capesSection = document.getElementById('capesSection');
    const capesTitle = document.getElementById('capesSectionTitle');
    const capesStrip = document.getElementById('capesStrip');
    if (capesSection && capesTitle && capesStrip) {
        capesSection.style.display = 'block';
        capesTitle.textContent = `${t('official_capes')} (Microsoft)`;
        capesStrip.textContent = '';
        capesStrip.appendChild(el('div', { className: 'cape-card active' }, [
            el('div', { className: 'cape-card-preview' }, [el('i', { className: 'fas fa-ban' })]),
            el('div', { className: 'cape-card-label', textContent: t('no_cape') }),
        ]));
        capesStrip.appendChild(el('div', { className: 'cape-card' }, [
            el('div', { className: 'cape-card-preview', style: { display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', opacity: '0.8' }, textContent: 'Migrator' }),
            el('div', { className: 'cape-card-label', textContent: 'Migrator' }),
        ]));
    }

    const langTitle = document.getElementById('lang-title');
    if (langTitle) langTitle.textContent = t('language');
    const langInfo = document.getElementById('lang-info');
    if (langInfo) langInfo.textContent = t('language_desc');
    const langSel = document.getElementById('language-select');
    const logsTitle = document.getElementById('logs-title');
    if (logsTitle) logsTitle.textContent = t('logs_title');
    const logsInfo = document.getElementById('logs-info');
    if (logsInfo) logsInfo.textContent = t('logs_info');
    const logsRefreshBtn = document.getElementById('logs-refresh-btn');
    if (logsRefreshBtn) {
        logsRefreshBtn.textContent = '';
        logsRefreshBtn.appendChild(el('i', { className: 'fas fa-sync-alt' }));
        logsRefreshBtn.appendChild(document.createTextNode(' '));
        logsRefreshBtn.appendChild(el('span', { textContent: t('logs_refresh') }));
    }
    const logsSendBtn = document.getElementById('logs-send-btn');
    if (logsSendBtn) {
        logsSendBtn.textContent = '';
        logsSendBtn.appendChild(el('i', { className: 'fas fa-paper-plane' }));
        logsSendBtn.appendChild(document.createTextNode(' '));
        logsSendBtn.appendChild(el('span', { textContent: t('logs_send') }));
    }
    const logsViewer = document.getElementById('logs-viewer');
    if (logsViewer && !logsViewer.textContent.trim()) {
        logsViewer.textContent = '[12:00:01] [LAUNCHER] Starting instance...\n[12:00:03] [MC] Setting user: ***\n[12:00:04] [MC] Loaded session UUID=***';
    }
    const logsRep = document.getElementById('logs-report-id');
    const logsLabel = document.getElementById('logs-report-label');
    const logsCode = document.getElementById('logs-report-code');
    const logsCopy = document.getElementById('logs-copy-btn');
    if (logsLabel) logsLabel.textContent = t('logs_sent');
    if (logsCopy) logsCopy.textContent = t('logs_copy_id');
    if (logsRep && logsCode) {
        logsRep.style.display = 'flex';
        logsCode.textContent = 'CC-8F3K-92M1';
    }
    if (langSel) {
        langSel.textContent = '';
        langSel.appendChild(el('option', { value: 'auto', textContent: `Auto (${activeLang.toUpperCase()})` }));
    }

    // Activate selected Settings category tab + panel
    const cat = Object.prototype.hasOwnProperty.call(SETTINGS_CAT_INDEX, state.settingsCategory)
        ? state.settingsCategory
        : 'accounts';
    const catIdx = SETTINGS_CAT_INDEX[cat];
    const tabBtns = document.querySelectorAll('.panel.settings .tab-btn');
    tabBtns.forEach((b) => b.classList.toggle('active-tab-btn', b.id === `${cat}-tab`));
    const tabPanels = document.querySelectorAll('.panel.settings .tabs-settings-content');
    tabPanels.forEach((p, idx) => {
        if (!p.dataset.ccOrigTabIndex) p.dataset.ccOrigTabIndex = String(idx);
        p.classList.toggle('active-tab-content', idx === catIdx);
    });
}

function measureAndReport() {
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const pageId = currentState.pageId || 'home';
    const rects = {};
    const issues = [];

    const checkNode = (id, node, isCustom = false) => {
        if (!node) return;
        const cs = getComputedStyle(node);
        const r = node.getBoundingClientRect();
        const isVis = cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0.5 && r.height > 0.5;
        const isOverflowY = isVis && node.scrollHeight > node.clientHeight + 2 && (cs.overflowY === 'auto' || cs.overflowY === 'scroll');
        const isOverflowX = isVis && node.scrollWidth > node.clientWidth + 2 && (cs.overflowX === 'auto' || cs.overflowX === 'scroll');
        let truncated = false;
        let lines = 1;
        if (isVis && id.startsWith('settings_') && id.endsWith('_tab')) {
            const sp = node.querySelector('span:not(.cc-svg-ico)');
            if (sp) {
                truncated = sp.scrollWidth > sp.clientWidth + 1;
                lines = sp.getClientRects().length;
            }
        }
        rects[id] = {
            x: (r.left / vw) * 100,
            y: (r.top / vh) * 100,
            w: (r.width / vw) * 100,
            h: (r.height / vh) * 100,
            px: { x: Math.round(r.left * 10) / 10, y: Math.round(r.top * 10) / 10, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 },
            visible: isVis,
            userHidden: node.dataset.ccUserHidden === '1',
            overflowX: isOverflowX,
            overflowY: isOverflowY,
            truncated,
            lines,
            isCustom,
        };
        if (isOverflowY) issues.push({ id, type: 'scrollbar-y', detail: `${node.scrollHeight}/${node.clientHeight}px` });
        if (truncated) issues.push({ id, type: 'truncated', detail: id });
    };

    const isCustomPage = pageId !== 'home' && pageId !== 'login' && pageId !== 'settings';
    if (isCustomPage) {
        const panel = document.querySelector(`.cc-static-page-panel[data-cc-page-id="${CSS.escape(pageId)}"]`);
        if (panel) {
            panel.querySelectorAll('[data-cc-id]').forEach((node) => {
                checkNode(node.dataset.ccId, node, true);
            });
        }
    } else {
        const map = SELECTOR_MAPS[pageId] || {};
        for (const [id, spec] of Object.entries(map)) {
            if (pageId === 'settings') {
                const cat = SETTINGS_CAT_MAP[id];
                if (cat && cat !== currentState.settingsCategory) continue;
            }
            const node = resolveTargetNode(spec, id);
            checkNode(id, node, false);
        }
        const activePanel = document.querySelector(`.panel.${pageId}`);
        if (activePanel) {
            activePanel.querySelectorAll('[data-cc-id]').forEach((node) => {
                checkNode(node.dataset.ccId, node, true);
            });
        }
        if (pageId === 'login') {
            const card = document.querySelector('.panel.login .login-card-main');
            if (card && card.scrollHeight > card.clientHeight + 2) {
                issues.push({ id: 'login_card', type: 'scrollbar-y', detail: `${card.scrollHeight}/${card.clientHeight}px` });
            }
        }
    }

    const payload = { pageId, rects, issues, vw, vh, lang: activeLang, ready: true };
    if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'cc-preview:rects', payload }, window.location.origin);
    }
    return payload;
}

function scheduleMeasure() {
    if (rafMeasurePending) return;
    rafMeasurePending = true;
    requestAnimationFrame(() => {
        rafMeasurePending = false;
        measureAndReport();
    });
}

async function render(nextState = {}) {
    currentState = { ...currentState, ...nextState };
    if (!mounted) await mount();

    const layout = currentState.layout || { version: 1, theme: {}, elements: { home: [], login: [], settings: [] }, custom_pages: [] };
    const lang = pickLang(layout, currentState.editLang);
    await loadTranslations(lang, layout);

    resetPanelsDom();
    document.body.className = 'cc-preview-readonly';
    document.body.removeAttribute('style');

    hydrateHomeMock(currentState);
    hydrateLoginMock(currentState);
    hydrateSettingsMock(currentState);

    const isCustomPage = currentState.pageId !== 'home' && currentState.pageId !== 'login' && currentState.pageId !== 'settings';
    document.querySelectorAll('.panel').forEach((p) => {
        p.classList.toggle('active', p.classList.contains(isCustomPage ? 'home' : currentState.pageId));
    });

    // Apply the EXACT Launcher layout engine
    applyUiLayout({
        auth_mode: currentState.authMode || 'azuriom',
        ui_layout: layout,
    });

    // Activate custom static page if selected
    if (isCustomPage) {
        document.querySelectorAll('.cc-static-page-panel').forEach((p) => {
            p.classList.toggle('active', p.dataset.ccPageId === currentState.pageId);
        });
        const homePanel = document.querySelector('.panel.home');
        if (homePanel) homePanel.classList.remove('active');
    }

    // Open previewed dropdown menu if selected in Studio
    if (currentState.previewDropdownId) {
        const ddNode = document.querySelector(`[data-cc-id="${CSS.escape(currentState.previewDropdownId)}"]`);
        const menu = ddNode?.querySelector('.cc-dropdown-menu');
        if (menu) menu.classList.add('open');
    }

    if (document.fonts && document.fonts.ready) {
        try {
            await document.fonts.ready;
        } catch {
            // ignore
        }
    }
    return measureAndReport();
}

function insertDragPlaceholder(node) {
    if (!node || !node.parentNode || node.dataset.ccHasPh === '1') return;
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
    node.parentNode.insertBefore(ph, node);
    node.dataset.ccHasPh = '1';
}

function clampVal(v, min, max) {
    const n = Number(v);
    if (!Number.isFinite(n)) return min;
    return Math.min(max, Math.max(min, n));
}

function patchElementRect({ id, layout }) {
    if (!id || !layout) return;
    const pageId = currentState.pageId || 'home';
    let target = document.querySelector(`[data-cc-id="${CSS.escape(id)}"]`);
    if (!target && SELECTOR_MAPS[pageId] && SELECTOR_MAPS[pageId][id]) {
        target = resolveTargetNode(SELECTOR_MAPS[pageId][id], id);
    }
    if (!target) return;
    if (pageId === 'home') {
        const host = document.querySelector('.panel.home .home-content');
        if (host && target.parentNode !== host && !target.classList.contains('cc-custom-el')) {
            host.appendChild(target);
        }
    } else if (pageId === 'login') {
        if (id !== 'login_card') {
            const host = document.querySelector('.panel.login .login-content');
            if (host && target.parentNode !== host && !target.classList.contains('cc-custom-el')) {
                insertDragPlaceholder(target);
                host.appendChild(target);
            }
            const cardMain = document.querySelector('.panel.login .login-card-main');
            if (cardMain) cardMain.classList.add('cc-login-card-detached');
        }
    } else if (pageId === 'settings' && !target.classList.contains('cc-custom-el')) {
        const settingsContent = document.querySelector('.panel.settings .settings-content');
        if (settingsContent) {
            if (id === 'settings_sidebar') {
                let floatRail = settingsContent.querySelector('.cc-settings-tabs-float');
                if (!floatRail) {
                    floatRail = document.createElement('div');
                    floatRail.className = 'cc-settings-tabs-float';
                    settingsContent.appendChild(floatRail);
                }
                Array.from(target.querySelectorAll(':scope > .tab-btn-css')).forEach((btn) => {
                    if (!btn.classList.contains('cc-layout-free-el')) {
                        floatRail.appendChild(btn);
                    }
                });
            } else if (id.endsWith('_panel')) {
                if (target.parentNode !== settingsContent) settingsContent.appendChild(target);
            } else {
                const panels = Array.from(settingsContent.querySelectorAll('.tabs-settings-content'));
                panels.forEach((p, idx) => {
                    if (!p.dataset.ccOrigTabIndex) p.dataset.ccOrigTabIndex = String(idx);
                });
                const tabAncestor = target.closest('.tabs-settings-content');
                if (tabAncestor) {
                    const tabIdx = Number(tabAncestor.dataset.ccOrigTabIndex ?? -1);
                    if (tabIdx >= 0) {
                        let layer = settingsContent.querySelector(`.cc-settings-free-layer[data-cc-tab-index="${tabIdx}"]`);
                        if (!layer) {
                            layer = document.createElement('div');
                            layer.className = 'cc-settings-free-layer active';
                            layer.dataset.ccTabIndex = String(tabIdx);
                            settingsContent.appendChild(layer);
                        }
                        layer.classList.add('active');
                        if (target.parentNode !== layer) {
                            if (id.startsWith('settings_launch_')) insertDragPlaceholder(target);
                            layer.appendChild(target);
                        }
                    }
                } else if (target.closest('.tabs-settings-btn, .cc-settings-tabs-float')) {
                    settingsContent.appendChild(target);
                }
            }
        }
    } else if (pageId !== 'home' && pageId !== 'login' && pageId !== 'settings' && id === '__page_back__') {
        const panel = document.querySelector(`.cc-static-page-panel[data-cc-page-id="${CSS.escape(pageId)}"]`);
        if (panel && target.parentNode !== panel) {
            panel.appendChild(target);
        }
    }
    target.classList.add('cc-layout-free-el');
    target.style.left = `${clampVal(layout.x, 0, 97.5)}%`;
    target.style.top = `${clampVal(layout.y, 0, 97.0)}%`;
    target.style.width = `${clampVal(layout.w, 2.5, 100)}%`;
    target.style.height = `${clampVal(layout.h, 3.0, 100)}%`;
    if (layout.z !== undefined && layout.z !== null) {
        target.style.zIndex = (id === 'settings_sidebar' || id === 'login_card')
            ? String(clampVal(layout.z || 4, 1, 10))
            : String(clampVal(layout.z || 22, 1, 100));
    }
    scheduleMeasure();
}

async function mount() {
    if (mounted) return;
    const [homeHtml, loginHtml, settingsHtml] = await Promise.all([
        fetch('./panels/home.html').then((r) => r.text()),
        fetch('./panels/login.html').then((r) => r.text()),
        fetch('./panels/settings.html').then((r) => r.text()),
    ]);
    originalTemplates = { home: homeHtml, login: loginHtml, settings: settingsHtml };
    mounted = true;
}

window.addEventListener('message', (ev) => {
    if (ev.origin !== window.location.origin) return;
    const msg = ev.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'cc-preview:render') {
        render(msg.payload || {}).catch((err) => console.error('Preview render failed:', err));
    } else if (msg.type === 'cc-preview:patch') {
        patchElementRect(msg.payload || {});
    } else if (msg.type === 'cc-preview:measure') {
        measureAndReport();
    }
});

window.addEventListener('resize', () => scheduleMeasure());

// Expose clean read-only helper for automated Playwright / headless Chrome parity tests
window.__ccPreview = {
    render,
    measure: measureAndReport,
    patchElementRect,
    getState: () => ({ ...currentState, lang: activeLang }),
};

// Notify parent Studio immediately once ready
mount().then(() => {
    if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'cc-preview:ready' }, window.location.origin);
    }
});
