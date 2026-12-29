/**
 * @author Luuxis
 * Licensed under CC BY-NC 4.0
 * https://creativecommons.org/licenses/by-nc/4.0/
 *
 * Edited by CentralCorp Team
 */
'use strict';

import {
    config as configUtil,
    database,
    changePanel,
    addAccount,
    accountSelect,
    normalizeAccount,
    stripHtmlToText,
    showLoadingOverlay,
    hideLoadingOverlay,
    t,
} from '../utils.js';
import {
    getLauncherMeta,
    authAzuriomLogin,
    authMicrosoftLogin,
    checkMicrosoftUsernameExists,
    openExternalUrl,
} from '../utils/tauri-bridge.js';

class Login {
    static id = 'login';

    async init(config) {
        this.config = config;
        const [meta, db] = await Promise.all([getLauncherMeta(), new database().init()]);
        this.meta = meta;
        this.database = db;
        this.setStaticTexts();
        this.configureAuthMode();
        await this.setupAuthHandlers();
        this.refreshMaintenanceBanner();

        window.addEventListener('panel-changed', (e) => {
            if (e.detail?.panel === 'login') {
                this.refreshMaintenanceBanner();
            }
        });
    }

    setStaticTexts() {
        document.getElementById('login-title').textContent = t('connect');
        document.getElementById('cancel-login-btn').textContent = t('cancel');
        document.getElementById('a2f-label').textContent = t('2fa_enabled');
        document.getElementById('a2f-login-btn').textContent = t('login_btn');
        document.getElementById('cancel-a2f-btn').textContent = t('cancel');
        document.getElementById('email-verify-label').textContent = t('verify_email');
        document.getElementById('cancel-email-btn').textContent = t('cancel');
        document.getElementById('username-label').textContent = t('username');
        document.getElementById('password-label').textContent = t('password');
        document.getElementById('login-btn').textContent = t('login_btn');
        document.getElementById('password-reset-link').textContent = t('forgot_password');
        document.getElementById('new-user-link').textContent = t('no_account');
        document.getElementById('auth-divider-text').textContent = t('or_divider');
        document.getElementById('microsoft-auth-desc').textContent = t('microsoft_auth_subtitle');
    }

    refreshMaintenanceBanner(force = false) {
        const elements = this.getElements();
        if (!elements.infoLogin) return;
        const canReplace = force && elements.infoLogin.dataset.ccIsDefaultMaint === '1';
        if (this.config?.maintenance && (!elements.infoLogin.textContent.trim() || canReplace)) {
            const customMsg = stripHtmlToText(this.config.maintenance_message);
            elements.infoLogin.textContent = customMsg || t('maintenance_active');
            elements.infoLogin.dataset.ccIsDefaultMaint = customMsg ? '0' : '1';
        }
    }

    getAuthMode() {
        const raw = String(this.config?.auth_mode || '').toLowerCase();
        if (raw === 'microsoft' || raw === 'both' || raw === 'azuriom') {
            return raw;
        }
        return 'azuriom';
    }

    configureAuthMode() {
        const mode = this.getAuthMode();
        const cardMain = document.querySelector('.login-card-main');
        const azSection = document.getElementById('azuriom-auth-section');
        const divider = document.getElementById('auth-divider');
        const msSection = document.getElementById('microsoft-auth-section');
        const msDesc = document.getElementById('microsoft-auth-desc');
        const msBtn = document.getElementById('microsoft-login-btn');
        const msBtnText = document.getElementById('microsoft-login-text');
        const headerIcon = document.getElementById('login-header-icon');
        const heroMsLogo = document.getElementById('login-ms-hero-logo');

        if (cardMain) {
            cardMain.classList.remove('mode-microsoft', 'mode-hybrid', 'mode-azuriom');
            cardMain.classList.add(
                mode === 'microsoft'
                    ? 'mode-microsoft'
                    : mode === 'both'
                        ? 'mode-hybrid'
                        : 'mode-azuriom'
            );
            cardMain.dataset.authMode = mode;
        }

        if (mode === 'microsoft') {
            azSection.style.display = 'none';
            divider.style.display = 'none';
            msSection.style.display = 'flex';
            if (msDesc) msDesc.style.display = 'block';
            if (msBtn) msBtn.classList.add('primary-ms');
            if (msBtnText) msBtnText.textContent = t('microsoft_login');
            if (headerIcon) headerIcon.style.display = 'none';
            if (heroMsLogo) heroMsLogo.style.display = 'block';
        } else if (mode === 'both') {
            azSection.style.display = 'flex';
            divider.style.display = 'flex';
            msSection.style.display = 'flex';
            if (msDesc) msDesc.style.display = 'none';
            if (msBtn) msBtn.classList.remove('primary-ms');
            if (msBtnText) msBtnText.textContent = t('continue_with_microsoft');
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
        // Keep free-mode reparented login controls strictly scoped to the active auth mode
        const uGroup = document.getElementById('login-username-group');
        const pGroup = document.getElementById('login-password-group');
        const lBtn = document.getElementById('login-btn');
        [uGroup, pGroup, lBtn].forEach((n) => {
            if (!n) return;
            if (mode === 'microsoft') {
                n.style.display = 'none';
            } else if (n.dataset.ccUserHidden !== '1') {
                n.style.removeProperty('display');
            }
        });
    }

    getElements() {
        return {
            mailInput: document.querySelector('.Mail'),
            passwordInput: document.querySelector('.Password'),
            cancelLoginBtn: document.querySelector('.cancel-login'),
            infoLogin: document.querySelector('.info-login'),
            loginBtn: document.querySelector('.login-btn'),
            msLoginBtn: document.getElementById('microsoft-login-btn'),
            loginBtn2f: document.querySelector('.login-btn-2f'),
            a2finput: document.querySelector('.a2f'),
            infoLogin2f: document.querySelector('.info-login-2f'),
            cancel2f: document.querySelector('.cancel-2f'),
            infoLoginEmail: document.querySelector('.info-login-email'),
            cancelEmail: document.querySelector('.cancel-email'),
        };
    }

    async setupAuthHandlers() {
        const elements = this.getElements();
        const azauth = await configUtil.getAzAuthUrl(this.config);

        const fallbackUrl = azauth || (await configUtil.getPanelBaseUrl(this.config).catch(() => '')) || '';
        this.setupExternalLinks(fallbackUrl);

        elements.cancelLoginBtn.addEventListener('click', () => {
            elements.cancelLoginBtn.style.display = 'none';
            changePanel('settings');
        });
        elements.cancel2f.addEventListener('click', () => this.resetLoginForm(elements));
        elements.cancelEmail.addEventListener('click', () => this.resetLoginForm(elements));

        // Azuriom 2FA submit (with double-submit guard)
        const submit2fa = async () => {
            if (elements.loginBtn2f.disabled) return;
            if (!elements.a2finput.value.trim()) {
                elements.infoLogin2f.textContent = t('enter_2fa_code');
                return;
            }
            elements.loginBtn2f.disabled = true;
            elements.a2finput.disabled = true;
            elements.infoLogin2f.textContent = t('connecting');
            try {
                await this.handleAzuriomLogin(elements, azauth, elements.a2finput.value.trim());
            } finally {
                elements.loginBtn2f.disabled = false;
                elements.a2finput.disabled = false;
            }
        };
        elements.loginBtn2f.addEventListener('click', submit2fa);
        elements.a2finput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') submit2fa();
        });

        // Azuriom credentials submit
        const submitAzuriom = async () => {
            if (elements.loginBtn.disabled) return;
            this.setFormDisabled(elements, true);
            elements.infoLogin.textContent = t('connecting');

            if (!elements.mailInput.value.trim()) {
                elements.infoLogin.textContent = t('enter_username');
                this.setFormDisabled(elements, false);
                return;
            }

            if (!elements.passwordInput.value) {
                elements.infoLogin.textContent = t('enter_password');
                this.setFormDisabled(elements, false);
                return;
            }

            await this.handleAzuriomLogin(elements, azauth);
        };
        elements.loginBtn.addEventListener('click', submitAzuriom);
        elements.mailInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') submitAzuriom();
        });
        elements.passwordInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') submitAzuriom();
        });

        // Microsoft OAuth2 submit
        if (elements.msLoginBtn) {
            elements.msLoginBtn.addEventListener('click', async () => {
                await this.handleMicrosoftLogin(elements);
            });
        }
    }

    setupExternalLinks(azauth) {
        const base = String(azauth || '').trim().replace(/\/+$/, '');
        if (base || !this._newUserUrl) {
            this._newUserUrl = this.config?.register_url || (base ? `${base}/user/register` : '');
        }
        if (base || !this._passwordResetUrl) {
            this._passwordResetUrl = this.config?.password_reset_url || (base ? `${base}/user/password/reset` : '');
        }
        const linksWrap = document.getElementById('login-links');
        if (linksWrap) linksWrap.style.display = 'flex';

        const newUserEl = document.querySelector('.new-user');
        if (newUserEl) {
            newUserEl.textContent = t('no_account');
            newUserEl.style.display = '';
            if (newUserEl.dataset.ccBound !== '1') {
                newUserEl.dataset.ccBound = '1';
                newUserEl.addEventListener('click', (e) => {
                    e.preventDefault();
                    if (this._newUserUrl) openExternalUrl(this._newUserUrl);
                });
            }
        }

        const pwdResetEl = document.querySelector('.password-reset');
        if (pwdResetEl) {
            pwdResetEl.textContent = t('forgot_password');
            pwdResetEl.style.display = '';
            if (pwdResetEl.dataset.ccBound !== '1') {
                pwdResetEl.dataset.ccBound = '1';
                pwdResetEl.addEventListener('click', (e) => {
                    e.preventDefault();
                    if (this._passwordResetUrl) openExternalUrl(this._passwordResetUrl);
                });
            }
        }
    }

    setFormDisabled(elements, disabled) {
        if (elements.loginBtn) elements.loginBtn.disabled = disabled;
        if (elements.msLoginBtn) elements.msLoginBtn.disabled = disabled;
        if (elements.mailInput) elements.mailInput.disabled = disabled;
        if (elements.passwordInput) elements.passwordInput.disabled = disabled;
    }

    toggleLoginCards(cardType) {
        const loginCardMain = document.querySelector('.login-card-main');
        const a2fCard = document.querySelector('.a2f-card');
        const emailVerifyCard = document.querySelector('.email-verify-card');
        const loginContent = document.querySelector('.panel.login .login-content');

        if (loginCardMain) loginCardMain.style.display = cardType === 'default' ? 'block' : 'none';
        if (a2fCard) a2fCard.style.display = cardType === 'a2f' ? 'block' : 'none';
        if (emailVerifyCard) emailVerifyCard.style.display = cardType === 'email' ? 'block' : 'none';
        // Hide free-mode reparented main login elements while 2FA / Email cards are active
        if (loginContent) {
            loginContent.classList.toggle('cc-subcard-active', cardType !== 'default');
        }
    }

    showEmailVerificationCard() {
        const elements = this.getElements();
        this.toggleLoginCards('email');
        if (elements.infoLoginEmail) {
            elements.infoLoginEmail.textContent = t('verify_email');
        }
        if (elements.cancelEmail) {
            elements.cancelEmail.disabled = false;
        }
        this.setFormDisabled(elements, false);
    }

    resetLoginForm(elements) {
        this.toggleLoginCards('default');
        elements.infoLogin.textContent = '';
        elements.infoLogin2f.textContent = '';
        if (elements.infoLoginEmail) elements.infoLoginEmail.textContent = '';
        elements.mailInput.value = '';
        elements.passwordInput.value = '';
        elements.a2finput.value = '';
        this.setFormDisabled(elements, false);
        this.refreshMaintenanceBanner();
    }

    mapAuthError(errMsg) {
        const lower = String(errMsg || '').toLowerCase();
        if (lower.includes('user_banned') || lower.includes('banned')) {
            return t('account_banned');
        }
        if (lower.includes('invalid_credentials') || lower.includes('invalid credentials')) {
            return t('invalid_credentials');
        }
        if (lower.includes('invalid_2fa') || lower.includes('2fa')) {
            return t('invalid_2fa_code');
        }
        if (lower.includes('2148916233') || lower.includes('no_xbox_account')) {
            return t('ms_no_xbox_account');
        }
        if (lower.includes('2148916238') || lower.includes('child')) {
            return t('ms_child_account');
        }
        if (lower.includes('ownership') || lower.includes('no_minecraft') || lower.includes('does not own')) {
            return t('ms_no_minecraft_ownership');
        }
        return t('connection_error');
    }

    async handleAzuriomLogin(elements, azauth, a2fCode = null) {
        try {
            const result = await authAzuriomLogin(
                azauth,
                elements.mailInput.value.trim(),
                elements.passwordInput.value,
                a2fCode
            );

            // AzAuthLoginResult: { status: "requires_2fa" | "requires2fa" } or { status: "success", account: {...} }
            const status = String(result?.status || '').toLowerCase();
            if (status === 'requires_2fa' || status === 'requires2fa' || result?.A2F === true) {
                this.toggleLoginCards('a2f');
                elements.a2finput.value = '';
                elements.infoLogin2f.textContent = '';
                elements.cancel2f.disabled = false;
                elements.a2finput.focus();
                return;
            }

            const rawAccount = result?.account || result;
            const account = normalizeAccount(rawAccount);

            if (account.user_info?.banned) {
                const msg = t('account_banned');
                if (a2fCode) {
                    elements.infoLogin2f.textContent = msg;
                } else {
                    elements.infoLogin.textContent = msg;
                }
                this.setFormDisabled(elements, false);
                return;
            }

            // Enforced after BOTH direct login AND 2FA completion
            if (this.config.email_verified && !account.user_info?.verified) {
                this.showEmailVerificationCard();
                return;
            }

            // Early UX check in hybrid mode (backend Auth-Guard strictly re-verifies on ticket issuance)
            const authMode = String(this.config?.auth_mode || '').toLowerCase();
            const isCollisionGuardActive = (ag) => ag
                && ag.enabled === true
                && String(ag.mode || 'strict').toLowerCase() !== 'off'
                && ag.block_azuriom_microsoft_username_collision !== false;
            const instancesList = Array.isArray(this.config?.instances) ? this.config.instances : [];
            const collisionGuardOn = isCollisionGuardActive(this.config?.auth_guard)
                || isCollisionGuardActive(this.activeInstance?.auth_guard)
                || instancesList.some((inst) => isCollisionGuardActive(inst?.auth_guard));
            if (authMode === 'both' && collisionGuardOn && account.name) {
                try {
                    const takenByMicrosoft = await checkMicrosoftUsernameExists(account.name);
                    if (takenByMicrosoft) {
                        const msg = t('auth_guard_username_reserved_microsoft');
                        if (a2fCode) {
                            elements.infoLogin2f.textContent = msg;
                        } else {
                            elements.infoLogin.textContent = msg;
                        }
                        this.setFormDisabled(elements, false);
                        return;
                    }
                } catch (checkErr) {
                    console.warn('Microsoft username collision pre-check failed (fail-open):', checkErr);
                }
            }

            await this.saveAccount(account);
            this.resetLoginForm(elements);
            elements.cancelLoginBtn.style.display = 'none';
        } catch (err) {
            console.error('Azuriom login error:', err);
            const friendly = this.mapAuthError(err?.message || err);
            if (a2fCode) {
                elements.infoLogin2f.textContent = friendly;
            } else {
                elements.infoLogin.textContent = friendly;
            }
            this.setFormDisabled(elements, false);
        }
    }

    async handleMicrosoftLogin(elements) {
        this.setFormDisabled(elements, true);
        elements.infoLogin.textContent = t('connecting_microsoft');

        try {
            const panelBaseUrl = this.meta.env !== 'azuriom'
                ? await configUtil.getPanelBaseUrl()
                : null;
            const rawAccount = await authMicrosoftLogin(
                this.config.client_id || null,
                panelBaseUrl
            );

            // Null means user closed the OAuth2 popup window
            if (!rawAccount) {
                elements.infoLogin.textContent = t('login_cancelled');
                this.setFormDisabled(elements, false);
                return;
            }

            const account = normalizeAccount(rawAccount);
            if (account.user_info?.banned) {
                elements.infoLogin.textContent = t('account_banned');
                this.setFormDisabled(elements, false);
                return;
            }

            await this.saveAccount(account);
            this.resetLoginForm(elements);
            elements.cancelLoginBtn.style.display = 'none';
        } catch (err) {
            console.error('Microsoft login error:', err);
            elements.infoLogin.textContent = this.mapAuthError(err?.message || err);
            this.setFormDisabled(elements, false);
        }
    }

    async saveAccount(account) {
        showLoadingOverlay();
        try {
            await this.database.update(account, 'accounts');
            await this.database.update({ uuid: '1234', selected: account.uuid }, 'accounts-selected');
            await addAccount(account);
            await accountSelect(account.uuid, account);

            window.dispatchEvent(new CustomEvent('account-changed', { detail: { account } }));
            changePanel('home');
        } finally {
            hideLoadingOverlay();
        }
    }
}

export default Login;
