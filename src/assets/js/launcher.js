/**
 * @author Luuxis
 * Licensed under CC BY-NC 4.0
 * https://creativecommons.org/licenses/by-nc/4.0/
 *
 * Edited by CentralCorp Team
 */
'use strict';

import {
    config,
    logger,
    changePanel,
    database,
    addAccount,
    accountSelect,
    initTranslations,
    applyAccentColor,
    normalizeAccount,
    isPermanentAzuriomAuthError,
    getActiveInstance,
    updatePlayerWidgets,
    updatePlayButtonState,
    resolveBackgroundUrl,
    buildDiscordRpcPayload,
    deleteAccountOptionalModPreferences,
    t,
} from './utils.js';
import {
    getLauncherMeta,
    minimizeWindow,
    toggleMaximizeWindow,
    closeWindow,
    authAzuriomVerify,
    authMicrosoftRefresh,
    checkMicrosoftUsernameExists,
    syncMicrosoftPanel,
    setCloseBehavior,
    setDiscordRpc,
    openExternalUrl,
} from './utils/tauri-bridge.js';
import { applyUiLayout } from './utils/ui-layout.js';
import Login from './panels/login.js';
import Home from './panels/home.js';
import Settings from './panels/settings.js';

class Launcher {
    async init() {
        this.initLog();
        console.log('Initializing Launcher...');
        this.initFrame();

        // Run translations, metadata, shared IndexedDB, and memoized bootstrap config concurrently
        const [, meta, db, cfg] = await Promise.all([
            initTranslations().then(() => {
                const preloadTitle = document.getElementById('preload-title');
                if (preloadTitle) preloadTitle.textContent = t('loading');
            }),
            getLauncherMeta(),
            new database().init(),
            config.GetConfig(),
        ]);

        this.meta = meta;
        this.database = db;
        this.config = cfg;
        applyAccentColor(this.config);

        // Kick off news retrieval asynchronously (0 HTTP calls when included_news was cached on Splash)
        this.newsPromise = config.GetNews();

        const [activeInstance, launcherRec] = await Promise.all([
            getActiveInstance(this.config, this.database),
            this.database.get('1234', 'launcher'),
        ]);
        this.activeInstance = activeInstance;

        const savedCloseBehavior = launcherRec?.value?.launcher?.close || 'close-launcher';
        setCloseBehavior(savedCloseBehavior).catch(() => {});

        await initTranslations(null, this.config?.ui_layout || null);
        await this.createPanels(Login, Home, Settings);
        applyUiLayout(this.config, { openExternalUrl });
        window.addEventListener('language-changed', async () => {
            const activeCustomPanel = document.querySelector('.cc-static-page-panel.active');
            const activeCustomPageId = activeCustomPanel?.dataset?.ccPageId || '';
            document.querySelectorAll('[data-cc-default-text]').forEach((n) => {
                delete n.dataset.ccDefaultText;
            });
            document.querySelectorAll('.cc-has-custom-content').forEach((n) => {
                n.classList.remove('cc-has-custom-content');
            });
            this.panelInstances?.settings?.refreshLocalizedTexts?.();
            this.panelInstances?.home?.setStaticTexts?.();
            this.panelInstances?.home?.renderInstanceSelector?.();
            this.panelInstances?.home?.renderNews?.();
            this.panelInstances?.home?.renderStatusServer?.();
            this.panelInstances?.login?.setStaticTexts?.();
            this.panelInstances?.login?.configureAuthMode?.();
            this.panelInstances?.login?.refreshMaintenanceBanner?.(true);
            const azUrl = await config.getAzAuthUrl(this.config).catch(() => this.config?.azauth || '');
            this.panelInstances?.login?.setupExternalLinks?.(azUrl || this.config?.azauth || '');
            applyUiLayout(this.config, { openExternalUrl });
            if (activeCustomPageId) {
                const rebuilt = document.querySelector(`.cc-static-page-panel[data-cc-page-id="${CSS.escape(activeCustomPageId)}"]`);
                if (rebuilt) {
                    document.querySelectorAll('.panel.home, .cc-static-page-panel').forEach((p) => p.classList.remove('active'));
                    rebuilt.classList.add('active');
                }
            }
            this.panelInstances?.settings?.updateModsTabVisibility?.();
            this.panelInstances?.settings?.refreshAccountBadges?.();
            this.panelInstances?.settings?.refreshOptionalModsLocalized?.();
            const account = await this.getSelectedAccount().catch(() => null);
            updatePlayerWidgets(account, this.config);
            updatePlayButtonState(account, this.activeInstance, this.config);
            this.panelInstances?.home?.initAdvert?.();
            this.panelInstances?.settings?.initPreviewSkin?.(account);
            this._currentBgUrl = null;
            this.updateBackground(account);
        });
        this.bindStateEvents();
        await this.getAccounts();
        this.initDiscordRPC();
    }

    initLog() {
        new logger('Launcher', '#7289da');
    }

    initDiscordRPC() {
        this.updateDiscordRPC(this.activeInstance, { playing: false });
    }

    updateDiscordRPC(instance = this.activeInstance, { playing = false } = {}) {
        const rpcPayload = buildDiscordRpcPayload(this.config, instance, { playing });
        if (!rpcPayload) return;

        const serialized = JSON.stringify(rpcPayload);
        if (this._lastRpcPayload === serialized) {
            return;
        }
        this._lastRpcPayload = serialized;

        setDiscordRpc(rpcPayload).catch((err) => {
            this._lastRpcPayload = null;
            console.warn('Discord RPC unavailable:', err);
        });
    }

    initFrame() {
        const frame = document.querySelector('.frame');
        const dragbar = document.querySelector('.dragbar');
        if (frame) frame.classList.add('hide');
        if (dragbar) dragbar.classList.add('hide');

        const minimize = document.querySelector('#minimize');
        if (minimize) {
            minimize.addEventListener('click', () => {
                minimizeWindow();
            });
        }

        const maximize = document.querySelector('#maximize');
        if (maximize) {
            maximize.addEventListener('click', async () => {
                const isMax = await toggleMaximizeWindow();
                maximize.classList.toggle('icon-maximize', !isMax);
                maximize.classList.toggle('icon-restore-down', Boolean(isMax));
            });
        }

        const close = document.querySelector('#close');
        if (close) {
            close.addEventListener('click', () => {
                closeWindow();
            });
        }
    }

    async createPanels(...panels) {
        const panelsElem = document.querySelector('.panels');
        this.panelInstances = {};

        // Fetch all panel HTML templates concurrently
        const templates = await Promise.all(
            panels.map(async (PanelClass) => {
                const res = await fetch(`./panels/${PanelClass.id}.html`);
                const html = await res.text();
                return { PanelClass, html };
            })
        );

        for (const { PanelClass, html } of templates) {
            const div = document.createElement('div');
            div.classList.add('panel', PanelClass.id);
            div.innerHTML = html;
            panelsElem.appendChild(div);
            this.panelInstances[PanelClass.id] = new PanelClass();
        }

        // Initialize all panels concurrently (heavy work inside Home/Settings is non-blocking/lazy)
        await Promise.all(
            panels.map((PanelClass) =>
                this.panelInstances[PanelClass.id].init(this.config, this.newsPromise)
            )
        );
    }

    bindStateEvents() {
        window.addEventListener('instance-changed', async (e) => {
            this.activeInstance =
                e.detail?.instance || (await getActiveInstance(this.config, this.database));
            this.updateDiscordRPC(this.activeInstance, { playing: false });
            const account = await this.getSelectedAccount();
            if (account) {
                updatePlayButtonState(account, this.activeInstance, this.config);
                this.updateBackground(account);
            }
        });

        window.addEventListener('instance-launch-started', (e) => {
            const launchedInstance = e.detail?.instance || this.activeInstance;
            this.updateDiscordRPC(launchedInstance, { playing: true });
        });

        window.addEventListener('instance-launched-closed', () => {
            this.updateDiscordRPC(this.activeInstance, { playing: false });
        });

        window.addEventListener('account-changed', async (e) => {
            const account = e.detail?.account || (await this.getSelectedAccount());
            if (account) {
                this.activeInstance = await getActiveInstance(this.config, this.database);
                updatePlayerWidgets(account, this.config);
                updatePlayButtonState(account, this.activeInstance, this.config);
                this.updateBackground(account);
            }
        });
    }

    async getSelectedAccount() {
        const selectedUuid = (await this.database.get('1234', 'accounts-selected'))?.value?.selected;
        if (!selectedUuid) return null;
        const rec = await this.database.get(selectedUuid, 'accounts');
        return rec?.value ? normalizeAccount(rec.value) : null;
    }

    async verifySingleStoredAccount(stored, azauthUrl, panelBaseUrl) {
        if (stored.meta?.type === 'Microsoft') {
            const nowSec = Math.floor(Date.now() / 1000);
            const hasFreshToken = Number(stored.expires_at || 0) > nowSec + 300;

            if (hasFreshToken) {
                // Skip full 5-step Microsoft OAuth refresh when token is still valid (> 5 min left);
                // only sync Panel player info (role, points, ban, maintenance_bypass) if in Panel mode.
                if (!panelBaseUrl) {
                    return { status: 'valid', account: stored, changed: false };
                }
                try {
                    const syncedRaw = await syncMicrosoftPanel(stored, panelBaseUrl);
                    const synced = normalizeAccount(syncedRaw);
                    if (synced.user_info?.banned) {
                        return { status: 'remove', uuid: stored.uuid };
                    }
                    return { status: 'valid', account: synced, changed: true };
                } catch (err) {
                    const msg = String(err?.message || err || '').toLowerCase();
                    if (msg.includes('user_banned')) {
                        return { status: 'remove', uuid: stored.uuid };
                    }
                    return { status: 'valid', account: stored, changed: false };
                }
            }

            console.log(`Refreshing expiring Microsoft account ${stored.name}...`);
            try {
                const refreshedRaw = await authMicrosoftRefresh(
                    stored,
                    this.config.client_id || null,
                    panelBaseUrl
                );
                const refreshed = normalizeAccount(refreshedRaw);
                if (refreshed.user_info?.banned) {
                    return { status: 'remove', uuid: stored.uuid };
                }
                return { status: 'valid', account: refreshed, changed: true };
            } catch (err) {
                const msg = String(err?.message || err || '').toLowerCase();
                console.error(`[Microsoft Account] ${stored.uuid}: ${msg}`);
                if (
                    msg.includes('user_banned') ||
                    msg.includes('invalid_grant') ||
                    msg.includes('unauthorized')
                ) {
                    return { status: 'remove', uuid: stored.uuid };
                }
                return { status: 'valid', account: stored, changed: false };
            }
        }

        // Azuriom (`AZauth`) account
        if (!azauthUrl) {
            return { status: 'valid', account: stored, changed: false };
        }

        try {
            const verifiedRaw = await authAzuriomVerify(azauthUrl, stored.access_token);
            const verified = normalizeAccount(verifiedRaw);

            if (verified.user_info?.banned) {
                return { status: 'remove', uuid: stored.uuid };
            }

            if (this.config.email_verified && !verified.user_info?.verified) {
                return { status: 'unverified_email', uuid: stored.uuid };
            }

            const authMode = String(this.config?.auth_mode || '').toLowerCase();
            const isCollisionGuardActive = (ag) => ag
                && ag.enabled === true
                && String(ag.mode || 'strict').toLowerCase() !== 'off'
                && ag.block_azuriom_microsoft_username_collision !== false;
            const instancesList = Array.isArray(this.config?.instances) ? this.config.instances : [];
            const collisionGuardOn = isCollisionGuardActive(this.config?.auth_guard)
                || isCollisionGuardActive(this.activeInstance?.auth_guard)
                || instancesList.some((inst) => isCollisionGuardActive(inst?.auth_guard));
            if (authMode === 'both' && collisionGuardOn && verified.name) {
                try {
                    const takenByMicrosoft = await checkMicrosoftUsernameExists(verified.name);
                    if (takenByMicrosoft) {
                        return { status: 'username_reserved_microsoft', uuid: stored.uuid };
                    }
                } catch (checkErr) {
                    console.warn('Microsoft username collision check on startup failed (fail-open):', checkErr);
                }
            }

            // Preserve locally cached custom skin variant/base64 if verify response has empty skins
            if (
                (!verified.profile?.skins || verified.profile.skins.length === 0) &&
                stored.profile?.skins?.length
            ) {
                verified.profile = {
                    ...(verified.profile || { id: verified.uuid, name: verified.name, capes: [] }),
                    skins: stored.profile.skins,
                };
            }

            return { status: 'valid', account: verified, changed: true };
        } catch (err) {
            console.warn(`[AZauth Account] ${stored.uuid}:`, err);
            if (isPermanentAzuriomAuthError(err)) {
                return { status: 'remove', uuid: stored.uuid };
            }
            // Transient network/timeout/5xx error: never delete the player's saved account!
            return { status: 'valid', account: stored, changed: false };
        }
    }

    async getAccounts() {
        const [azauthUrl, panelBaseUrl, accounts, selectedRec] = await Promise.all([
            config.getAzAuthUrl(this.config),
            this.meta.env !== 'azuriom' ? config.getPanelBaseUrl() : Promise.resolve(null),
            this.database.getAll('accounts'),
            this.database.get('1234', 'accounts-selected'),
        ]);
        const selectedAccount = selectedRec?.value?.selected || null;

        if (!accounts.length) {
            changePanel('login');
            this.hidePreloader();
            return;
        }

        const storedAccounts = accounts
            .map((entry) => normalizeAccount(entry?.value))
            .filter(Boolean);

        // Verify all stored accounts concurrently instead of sequentially
        const settled = await Promise.allSettled(
            storedAccounts.map((stored) =>
                this.verifySingleStoredAccount(stored, azauthUrl, panelBaseUrl)
            )
        );

        const validAccounts = [];
        let sawUnverifiedEmail = false;
        let sawUsernameReserved = false;

        for (let i = 0; i < settled.length; i++) {
            const item = settled[i];
            const fallbackStored = storedAccounts[i];
            if (item.status !== 'fulfilled' || !item.value) {
                validAccounts.push(fallbackStored);
                continue;
            }

            const res = item.value;
            if (
                res.status === 'remove'
                || res.status === 'unverified_email'
                || res.status === 'username_reserved_microsoft'
            ) {
                if (res.status === 'unverified_email') {
                    sawUnverifiedEmail = true;
                } else if (res.status === 'username_reserved_microsoft') {
                    sawUsernameReserved = true;
                }
                await this.database.delete(res.uuid, 'accounts');
                await deleteAccountOptionalModPreferences(
                    this.database,
                    fallbackStored || res.uuid,
                    this.config
                ).catch(() => {});
                if (res.uuid === selectedAccount) {
                    await this.database.update({ uuid: '1234' }, 'accounts-selected');
                }
                continue;
            }

            if (res.changed) {
                await this.database.update(res.account, 'accounts');
            }
            validAccounts.push(res.account);
        }

        if (!validAccounts.length) {
            changePanel('login');
            if (sawUnverifiedEmail && this.panelInstances?.login?.showEmailVerificationCard) {
                this.panelInstances.login.showEmailVerificationCard();
            } else if (sawUsernameReserved) {
                const infoEl = document.querySelector('.info-login');
                if (infoEl) infoEl.textContent = t('auth_guard_username_reserved_microsoft');
            }
            this.hidePreloader();
            return;
        }

        await Promise.all(validAccounts.map((acc) => addAccount(acc)));

        let activeAcc =
            validAccounts.find((a) => a.uuid === selectedAccount) || validAccounts[0];
        if (activeAcc.uuid !== selectedAccount) {
            await this.database.update({ uuid: '1234', selected: activeAcc.uuid }, 'accounts-selected');
        }
        await accountSelect(activeAcc.uuid, activeAcc);

        await this.refreshDataAndShowHome(activeAcc);
    }

    hidePreloader() {
        const preloader = document.querySelector('.preload-content');
        if (preloader) {
            preloader.classList.add('fade-out');
            setTimeout(() => {
                preloader.style.display = 'none';
            }, 350);
        }
    }

    async refreshDataAndShowHome(accountOverride = null) {
        const account = accountOverride || (await this.getSelectedAccount());
        if (!account) {
            changePanel('login');
            this.hidePreloader();
            return;
        }

        this.activeInstance = await getActiveInstance(this.config, this.database);
        updatePlayerWidgets(account, this.config);
        updatePlayButtonState(account, this.activeInstance, this.config);

        if (this.panelInstances?.home) {
            // Non-blocking refresh: renders instance selector & server icon immediately, pings server async
            this.panelInstances.home.refreshInstanceView();
        }

        // Briefly warm remote custom role/instance background (capped at 450ms so Home never stalls)
        const bgUrl = resolveBackgroundUrl(account, this.activeInstance, this.config);
        if (/^https?:\/\//i.test(bgUrl)) {
            await Promise.race([
                this.preloadBackgroundUrl(bgUrl),
                new Promise((resolve) => setTimeout(resolve, 450)),
            ]);
        }

        this.updateBackground(account);
        changePanel('home');
        this.hidePreloader();
    }

    preloadBackgroundUrl(url) {
        return new Promise((resolve) => {
            const img = new Image();
            img.onload = () => resolve();
            img.onerror = () => resolve();
            img.src = url;
        });
    }

    updateBackground(account) {
        const theme = this.config?.ui_layout?.theme || {};
        const finalBgUrl = resolveBackgroundUrl(account, this.activeInstance, this.config);
        const overlayOpacity = Number.isFinite(Number(theme.bg_overlay_opacity))
            ? Math.max(0, Math.min(0.95, Number(theme.bg_overlay_opacity)))
            : 0.4;
        const bgColor = (typeof theme.bg_color === 'string' && theme.bg_color.trim())
            ? theme.bg_color.trim()
            : '#0e1015';

        try {
            localStorage.setItem('cc_last_theme', JSON.stringify({
                accent_color: theme.accent_color || this.config?.accent_color || '#00bd7a',
            }));
        } catch (_) {
            // Ignore storage errors
        }

        const safeBgUrl = String(finalBgUrl || '').replace(/["\\()\r\n]/g, '');
        const bgValue = `linear-gradient(rgba(0, 0, 0, ${overlayOpacity}), rgba(0, 0, 0, ${overlayOpacity})), url("${safeBgUrl}")`;
        if (this._currentBgUrl === finalBgUrl && this._currentBgOverlay === overlayOpacity && this._currentBgColor === bgColor) {
            return;
        }
        this._currentBgUrl = finalBgUrl;
        this._currentBgOverlay = overlayOpacity;
        this._currentBgColor = bgColor;

        if (!document.getElementById('bg-transition-overlay')) {
            const overlay = document.createElement('div');
            overlay.id = 'bg-transition-overlay';
            overlay.style.cssText = `
                position: fixed; inset: 0; width: 100%; height: 100%;
                z-index: -1; opacity: 0; transition: opacity 0.45s ease;
                background-repeat: no-repeat; background-size: cover;
                background-position: center center; pointer-events: none;
            `;
            document.body.appendChild(overlay);
        }

        const overlay = document.getElementById('bg-transition-overlay');
        overlay.style.backgroundImage = bgValue;

        requestAnimationFrame(() => {
            overlay.style.opacity = '1';
        });

        clearTimeout(this._bgSwapTimer);
        this._bgSwapTimer = setTimeout(() => {
            document.body.style.backgroundColor = bgColor;
            document.body.style.backgroundImage = bgValue;
            document.body.style.backgroundRepeat = 'no-repeat';
            document.body.style.backgroundPosition = 'center center';
            document.body.style.backgroundSize = 'cover';
            document.body.style.backgroundAttachment = 'fixed';
            overlay.style.opacity = '0';
        }, 480);
    }
}

new Launcher().init();
