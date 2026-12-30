/**
 * @author Luuxis
 * Licensed under CC BY-NC 4.0
 * https://creativecommons.org/licenses/by-nc/4.0/
 *
 * Edited by CentralCorp Team
 */
'use strict';

import { getAnonymizedLogs, setKnownSensitiveValues } from '../utils/log-anonymizer.js';

import {
    config as configUtil,
    database,
    changePanel,
    escapeHtml,
    addAccount,
    accountSelect,
    headplayer,
    normalizeAccount,
    ensureFreshMicrosoftAccount,
    isInstanceModded,
    resolveInstanceRam,
    getActiveInstance,
    resolveModsUrlForInstance,
    setOptionalModPreference,
    deleteAccountOptionalModPreferences,
    syncOptionalModsForAccount,
    Slider,
    showLoadingOverlay,
    hideLoadingOverlay,
    getSavedLanguagePreference,
    getEffectiveLang,
    getSystemLang,
    setLauncherLanguage,
    t,
} from '../utils.js';
import {
    getLauncherMeta,
    resolveGameRoot,
    getSystemMemory,
    authAzuriomLogout,
    toggleOptionalMod,
    uploadPlayerSkin,
    setMicrosoftCape,
    setCloseBehavior,
    submitPlayerLog,
} from '../utils/tauri-bridge.js';
import { appendSafeRichText } from '../utils/ui-layout.js';
import {
    MinecraftSkinViewer3D,
    resolveAccountSkinSources,
    resolveAccountAvatarUrl,
    getActiveMicrosoftCape,
    renderMinecraftCapePreviewDataUrl,
    invalidateSkinCache,
} from '../utils/skin-renderer.js';

function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const res = String(reader.result || '');
            const idx = res.indexOf(',');
            resolve(idx !== -1 ? res.slice(idx + 1) : res);
        };
        reader.onerror = (err) => reject(err);
        reader.readAsDataURL(file);
    });
}

class Settings {
    static id = 'settings';

    async init(config) {
        this.config = config;
        const [meta, db] = await Promise.all([getLauncherMeta(), new database().init()]);
        this.meta = meta;
        this.database = db;
        this.skinViewer3D = null;
        this.selectedSlimModel = false;
        this._isPanelActive = false;
        this._ramDirty = true;
        this._modsDirty = true;
        this._skinDirty = true;

        await this.initSettingsDefault();
        this.initTab();
        this.initAccount();
        await this.initLauncherSettings();
        this.initSkinStudioControls();
        this.initSkinDropzone();
        await this.updateModsTabVisibility();

        // Lazy hydration: RAM, Optional Mods, and 3D Skin Studio only run when Settings is opened
        window.addEventListener('panel-changed', (e) => {
            const activePanel = e.detail?.panel;
            if (activePanel === 'settings') {
                this._isPanelActive = true;
                this.refreshDirtySections();
                this.updateViewerAnimationState();
            } else {
                this._isPanelActive = false;
                if (this.skinViewer3D) {
                    this.skinViewer3D.stop();
                }
            }
        });

        window.addEventListener('instance-changed', async () => {
            this._ramDirty = true;
            this._modsDirty = true;
            await this.updateModsTabVisibility();
            if (this._isPanelActive) {
                this.refreshDirtySections();
            }
        });

        window.addEventListener('instance-launched-closed', () => {
            this._modsDirty = true;
            if (this._isPanelActive) {
                this.refreshDirtySections();
            }
        });

        window.addEventListener('account-changed', () => {
            this._skinDirty = true;
            this._modsDirty = true;
            if (this._isPanelActive) {
                this.refreshDirtySections();
            }
        });
    }

    async refreshDirtySections() {
        const tasks = [];
        if (this._ramDirty) {
            this._ramDirty = false;
            tasks.push(this.initRam());
        }
        if (this._modsDirty) {
            this._modsDirty = false;
            tasks.push(this.initOptionalMods());
        }
        if (this._skinDirty) {
            this._skinDirty = false;
            tasks.push(this.initPreviewSkin());
        }
        if (tasks.length) {
            await Promise.all(tasks);
        }
    }

    async updateModsTabVisibility() {
        const modsTabBtn = document.getElementById('mods-tab');
        if (!modsTabBtn) return;

        if (modsTabBtn.dataset.ccUserHidden === '1') {
            modsTabBtn.style.removeProperty('display');
            modsTabBtn.classList.add('cc-user-hidden');
            modsTabBtn.style.visibility = 'hidden';
            modsTabBtn.style.pointerEvents = 'none';
            modsTabBtn.setAttribute('aria-hidden', 'true');
            modsTabBtn.tabIndex = -1;
            if (modsTabBtn.classList.contains('active-tab-btn')) {
                document.querySelector('.default-tab-btn')?.click();
            }
            return;
        }

        const inst = await getActiveInstance(this.config, this.database);
        const modded = isInstanceModded(inst, this.config);
        modsTabBtn.style.display = modded ? '' : 'none';

        if (!modded && modsTabBtn.classList.contains('active-tab-btn')) {
            document.querySelector('.default-tab-btn')?.click();
        }
    }

    async getSelectedAccount() {
        const selectedUuid = (await this.database.get('1234', 'accounts-selected'))?.value?.selected;
        if (!selectedUuid) return null;
        const rec = await this.database.get(selectedUuid, 'accounts');
        return rec?.value ? normalizeAccount(rec.value) : null;
    }

    // -----------------------------------------------------------------------
    // Unified 3D Skin + Cape Studio (Microsoft + Azuriom skin-api)
    // -----------------------------------------------------------------------

    initSkinStudioControls() {
        const classicBtn = document.getElementById('skinModelClassicBtn');
        const slimBtn = document.getElementById('skinModelSlimBtn');
        const rotateHint = document.getElementById('skinRotateHint');
        const capesTitle = document.getElementById('capesSectionTitle');

        if (classicBtn) classicBtn.textContent = t('skin_model_classic');
        if (slimBtn) slimBtn.textContent = t('skin_model_slim');
        if (rotateHint) rotateHint.textContent = t('skin_drag_rotate');
        if (capesTitle) {
            capesTitle.innerHTML = `<i class="fas fa-award"></i><span>${escapeHtml(t('official_capes'))}</span>`;
        }

        if (classicBtn && slimBtn) {
            classicBtn.addEventListener('click', () => this.selectSkinModel(false));
            slimBtn.addEventListener('click', () => this.selectSkinModel(true));
        }

        const canvas = document.getElementById('skin3dCanvas');
        if (canvas && !this.skinViewer3D) {
            this.skinViewer3D = new MinecraftSkinViewer3D(canvas);
        }
    }

    selectSkinModel(slim) {
        this.selectedSlimModel = Boolean(slim);
        const classicBtn = document.getElementById('skinModelClassicBtn');
        const slimBtn = document.getElementById('skinModelSlimBtn');
        if (classicBtn) classicBtn.classList.toggle('active', !this.selectedSlimModel);
        if (slimBtn) slimBtn.classList.toggle('active', this.selectedSlimModel);
        if (this.skinViewer3D) {
            this.skinViewer3D.setSlim(this.selectedSlimModel);
        }
    }

    showSkinStatus(text, isError = false) {
        const el = document.getElementById('skinStatusMsg');
        if (!el) return;
        el.style.color = isError ? '#ef4444' : 'var(--accent-color, #00bd7a)';
        el.textContent = text;
        if (text) {
            clearTimeout(this._skinMsgTimer);
            this._skinMsgTimer = setTimeout(() => {
                el.textContent = '';
            }, 3500);
        }
    }

    initSkinDropzone() {
        const dropzone = document.getElementById('skinDropzone');
        const fileInput = document.getElementById('fileInput');
        if (!dropzone || !fileInput) return;

        dropzone.addEventListener('click', () => {
            fileInput.click();
        });

        fileInput.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (file) {
                await this.handleSkinFile(file);
                fileInput.value = '';
            }
        });

        dropzone.addEventListener('dragenter', (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropzone.classList.add('drag-over');
        });

        dropzone.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropzone.classList.add('drag-over');
        });

        dropzone.addEventListener('dragleave', (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropzone.classList.remove('drag-over');
        });

        dropzone.addEventListener('drop', async (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropzone.classList.remove('drag-over');

            const files = e.dataTransfer.files;
            if (files.length > 0) {
                await this.handleSkinFile(files[0]);
            }
        });
    }

    async handleSkinFile(file) {
        if (!file) return;

        const isPngMime = file.type === 'image/png';
        const isPngExt = !file.type && /\.png$/i.test(file.name || '');
        if (!isPngMime && !isPngExt) {
            this.showSkinStatus(t('error_png_required'), true);
            return;
        }

        const objectUrl = URL.createObjectURL(file);
        const img = new Image();
        img.onload = async () => {
            URL.revokeObjectURL(objectUrl);
            const validSize = img.width === 64 && (img.height === 64 || img.height === 32);
            if (!validSize) {
                this.showSkinStatus(t('error_skin_size'), true);
                return;
            }

            const dropzone = document.getElementById('skinDropzone');
            if (dropzone) dropzone.classList.add('upload-success');
            await this.processSkinChange(file);
            setTimeout(() => {
                if (dropzone) dropzone.classList.remove('upload-success');
            }, 2000);
        };
        img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            this.showSkinStatus(t('error_png_required'), true);
        };
        img.src = objectUrl;
    }

    async processSkinChange(file) {
        let account = await this.getSelectedAccount();
        if (!account) return;

        const isMicrosoft = account.meta?.type === 'Microsoft';
        if (!isMicrosoft && this.config?.skin_api === false) {
            this.showSkinStatus(t('unavailable'), true);
            return;
        }

        try {
            if (isMicrosoft) {
                account = await ensureFreshMicrosoftAccount(
                    account,
                    this.config,
                    this.meta,
                    this.database
                );
            }

            const [pngBase64, azauth, panelBaseUrl] = await Promise.all([
                fileToBase64(file),
                configUtil.getAzAuthUrl(this.config),
                this.meta.env !== 'azuriom' ? configUtil.getPanelBaseUrl() : Promise.resolve(null),
            ]);

            const updatedRaw = await uploadPlayerSkin({
                account,
                base_url: azauth || null,
                panel_base_url: panelBaseUrl,
                png_base64: pngBase64,
                slim: this.selectedSlimModel,
            });

            const updated = normalizeAccount(updatedRaw);
            invalidateSkinCache(updated);
            await this.database.update(updated, 'accounts');
            await addAccount(updated);
            await headplayer(updated);
            await this.initPreviewSkin();
            this.showSkinStatus(t('skin_updated'), false);
        } catch (err) {
            console.error('Skin upload failed:', err);
            this.showSkinStatus(String(err?.message || err || t('error_occurred')), true);
        }
    }

    async initPreviewSkin() {
        const account = await this.getSelectedAccount();
        if (!account) return;

        const title = document.querySelector('.player-skin-title');
        const skinTabBtn = document.getElementById('skin-tab');
        const msWrap = document.getElementById('msSkinViewerWrap');
        const fallbackWrap = document.getElementById('skin2dFallbackWrap');
        const fallbackImg = document.getElementById('skin2dFallbackImg');
        const uploadContainer = document.getElementById('skinUploadContainer');
        const capesSection = document.getElementById('capesSection');

        if (title) {
            title.dataset.ccPlayerName = account.name || '';
            const skinTitleEl = this.config?.ui_layout?.elements?.settings?.find((e) => e.id === 'settings_skin_title');
            const hasCustomTitle = Boolean(skinTitleEl?.text || (skinTitleEl?.text_i18n && Object.keys(skinTitleEl.text_i18n).length));
            if (!hasCustomTitle) {
                title.textContent = `${t('skin_of')} ${account.name}`;
            }
        }

        const isMicrosoft = account.meta?.type === 'Microsoft';
        const azSkinApiAllowed = this.config?.skin_api !== false;

        if (skinTabBtn && !skinTabBtn.classList.contains('cc-has-custom-content')) {
            skinTabBtn.innerHTML = `<i class="fas fa-tshirt"></i><span>${escapeHtml(isMicrosoft ? t('skin_and_capes') : t('skin'))}</span>`;
        }

        // Respect `skin_api` option for Azuriom accounts while keeping Mojang upload enabled for Microsoft
        if (uploadContainer) {
            uploadContainer.style.display = isMicrosoft || azSkinApiAllowed ? '' : 'none';
        }

        const azauth = !isMicrosoft && azSkinApiAllowed
            ? await configUtil.getAzAuthUrl(this.config)
            : '';
        const skinInfo = resolveAccountSkinSources(account, azauth);

        if (isMicrosoft) {
            if (fallbackWrap) fallbackWrap.style.display = 'none';
            if (msWrap) msWrap.style.display = 'flex';
            if (capesSection) capesSection.style.display = 'block';

            const activeCape = getActiveMicrosoftCape(account);
            this.selectSkinModel(skinInfo.slim);

            if (this.skinViewer3D) {
                await this.skinViewer3D.setSkin(skinInfo.primaryUrl, skinInfo.slim, {
                    allowProceduralFallback: true,
                });
                await this.skinViewer3D.setCape(activeCape?.url || null);
                this.updateViewerAnimationState();
            }

            await this.renderCapesStrip(account);
            return;
        }

        // Azuriom account: render interactive 3D studio when full 64x64/64x32 skin exists,
        // or gracefully fall back to crisp 2D avatar card when no custom skin is uploaded yet.
        if (capesSection) capesSection.style.display = 'none';
        if (this.skinViewer3D) {
            await this.skinViewer3D.setCape(null);
        }

        let rendered3D = false;
        if (this.skinViewer3D && skinInfo.primaryUrl) {
            this.selectSkinModel(skinInfo.slim);
            rendered3D = await this.skinViewer3D.setSkin(skinInfo.primaryUrl, skinInfo.slim, {
                fallbackUrls: skinInfo.fallbackUrls,
                allowProceduralFallback: false,
            });
        }

        if (rendered3D) {
            if (fallbackWrap) fallbackWrap.style.display = 'none';
            if (msWrap) msWrap.style.display = 'flex';
            this.updateViewerAnimationState();
        } else {
            if (this.skinViewer3D) this.skinViewer3D.stop();
            if (msWrap) msWrap.style.display = 'none';
            if (fallbackWrap && fallbackImg) {
                const avatarUrl = await resolveAccountAvatarUrl(account, azauth);
                fallbackImg.alt = account.name || '';
                fallbackImg.onerror = () => {
                    if (!fallbackImg.src.endsWith('setve.png')) {
                        fallbackImg.src = './assets/images/default/setve.png';
                    }
                };
                fallbackImg.src = avatarUrl;
                fallbackWrap.style.display = 'flex';
            }
        }
    }

    async renderCapesStrip(account) {
        const strip = document.getElementById('capesStrip');
        if (!strip) return;
        strip.innerHTML = '';

        const capes = Array.isArray(account?.profile?.capes) ? account.profile.capes : [];
        const activeCape = getActiveMicrosoftCape(account);

        // 1. "No cape" card
        const noneCard = document.createElement('div');
        noneCard.className = `cape-card${!activeCape ? ' active' : ''}`;
        noneCard.innerHTML = `
            <div class="cape-card-preview"><i class="fas fa-ban"></i></div>
            <div class="cape-card-label">${escapeHtml(t('no_cape'))}</div>
        `;
        noneCard.addEventListener('click', () => this.applyMicrosoftCape(account, null));
        strip.appendChild(noneCard);

        // 2. Owned official capes
        for (const cape of capes) {
            const isEquipped = activeCape && activeCape.id === cape.id;
            const card = document.createElement('div');
            card.className = `cape-card${isEquipped ? ' active' : ''}`;
            card.title = cape.alias || 'Cape';
            card.innerHTML = `
                <img class="cape-card-preview" alt="${escapeHtml(cape.alias || 'Cape')}" decoding="async" />
                <div class="cape-card-label">${escapeHtml(cape.alias || 'Cape')}</div>
            `;

            const previewImg = card.querySelector('img');
            if (cape.url) {
                renderMinecraftCapePreviewDataUrl(cape.url)
                    .then((dataUrl) => {
                        previewImg.src = dataUrl;
                    })
                    .catch(() => {
                        previewImg.src = cape.url;
                    });
            }

            card.addEventListener('click', () => this.applyMicrosoftCape(account, cape.id));
            strip.appendChild(card);
        }
    }

    async applyMicrosoftCape(account, capeIdOrNull) {
        try {
            const freshAccount = await ensureFreshMicrosoftAccount(
                account,
                this.config,
                this.meta,
                this.database
            );
            const updatedProfile = await setMicrosoftCape(freshAccount.access_token, capeIdOrNull);
            const updatedAccount = normalizeAccount({
                ...freshAccount,
                profile: updatedProfile,
            });
            await this.database.update(updatedAccount, 'accounts');

            const activeCape = getActiveMicrosoftCape(updatedAccount);
            if (this.skinViewer3D) {
                await this.skinViewer3D.setCape(activeCape?.url || null);
            }
            await this.renderCapesStrip(updatedAccount);
            this.showSkinStatus(t('cape_updated'), false);
        } catch (err) {
            console.error('Failed to change cape:', err);
            this.showSkinStatus(String(err?.message || err || t('error_occurred')), true);
        }
    }

    updateViewerAnimationState() {
        if (!this.skinViewer3D) return;
        const skinTabBtn = document.getElementById('skin-tab');
        const msWrap = document.getElementById('msSkinViewerWrap');
        const viewerContainer = document.getElementById('skinViewerContainer') || msWrap?.closest('.skin-renderer-settings');
        const isUserHidden = Boolean(
            (msWrap && msWrap.dataset.ccUserHidden === '1') ||
            (viewerContainer && viewerContainer.dataset.ccUserHidden === '1') ||
            (msWrap && msWrap.closest('[data-cc-user-hidden="1"]'))
        );
        const isSkinTabActive = Boolean(
            this._isPanelActive &&
                !isUserHidden &&
                skinTabBtn &&
                skinTabBtn.classList.contains('active-tab-btn') &&
                msWrap &&
                msWrap.style.display !== 'none'
        );
        if (isSkinTabActive) {
            this.skinViewer3D.start();
        } else {
            this.skinViewer3D.stop();
        }
    }

    // -----------------------------------------------------------------------
    // Accounts Management (Dual-Auth AZauth + Microsoft)
    // -----------------------------------------------------------------------

    initAccount() {
        document.querySelector('.accounts').addEventListener('click', async (e) => {
            const deleteBtn = e.target.closest('.account-delete');
            const accountCard = e.target.closest('.account');
            if (!accountCard) return;

            const targetUuid = accountCard.id;
            const selectedRec = await this.database.get('1234', 'accounts-selected');
            const currentSelectedUuid = selectedRec?.value?.selected;

            if (deleteBtn) {
                e.stopPropagation();
                const storedRec = await this.database.get(targetUuid, 'accounts');
                const storedAcc = storedRec?.value ? normalizeAccount(storedRec.value) : null;

                // Best-effort Azuriom token revocation on logout
                if (storedAcc && storedAcc.meta?.type === 'AZauth' && storedAcc.access_token) {
                    const azauth = await configUtil.getAzAuthUrl(this.config);
                    if (azauth) {
                        authAzuriomLogout(azauth, storedAcc.access_token).catch(() => {});
                    }
                }

                await this.database.delete(targetUuid, 'accounts');
                await deleteAccountOptionalModPreferences(
                    this.database,
                    storedAcc || targetUuid,
                    this.config
                );
                accountCard.remove();

                const remaining = await this.database.getAll('accounts');
                if (!remaining.length) {
                    if (this.skinViewer3D) this.skinViewer3D.stop();
                    await this.database.update({ uuid: '1234' }, 'accounts-selected');
                    const cancelLogin = document.querySelector('.cancel-login');
                    if (cancelLogin) cancelLogin.style.display = 'none';
                    const loginContent = document.querySelector('.panel.login .login-content');
                    if (loginContent) loginContent.classList.remove('cc-subcard-active');
                    const mailEl = document.querySelector('.mail');
                    const passEl = document.querySelector('.password');
                    const a2fEl = document.querySelector('.input-a2f');
                    const infoEl = document.querySelector('.info-login');
                    if (mailEl) mailEl.value = '';
                    if (passEl) passEl.value = '';
                    if (a2fEl) a2fEl.value = '';
                    if (infoEl) infoEl.textContent = '';
                    changePanel('login');
                    return;
                }

                if (targetUuid === currentSelectedUuid) {
                    const nextAcc = normalizeAccount(remaining[0]?.value);
                    if (nextAcc?.uuid) {
                        await this.database.update({ uuid: '1234', selected: nextAcc.uuid }, 'accounts-selected');
                        await accountSelect(nextAcc.uuid, nextAcc);
                        window.dispatchEvent(new CustomEvent('account-changed', { detail: { account: nextAcc } }));
                    }
                }
                return;
            }

            if (targetUuid !== currentSelectedUuid) {
                showLoadingOverlay();
                try {
                    const accRec = await this.database.get(targetUuid, 'accounts');
                    const acc = normalizeAccount(accRec?.value);
                    await this.database.update({ uuid: '1234', selected: targetUuid }, 'accounts-selected');
                    await accountSelect(targetUuid, acc);
                    window.dispatchEvent(new CustomEvent('account-changed', { detail: { account: acc } }));
                } finally {
                    hideLoadingOverlay();
                }
            }
        });

        document.querySelector('.add-account').addEventListener('click', () => {
            if (this.skinViewer3D) this.skinViewer3D.stop();
            const cancelBtn = document.querySelector('.cancel-login');
            if (cancelBtn) cancelBtn.style.display = 'inline-block';
            changePanel('login');
        });
    }

    // -----------------------------------------------------------------------
    // System Memory & Per-Instance RAM Slider
    // -----------------------------------------------------------------------

    async initRam() {
        const [inst, mem] = await Promise.all([
            getActiveInstance(this.config, this.database),
            getSystemMemory().catch((err) => {
                console.warn('Fallback RAM metrics:', err);
                return { total_gb: 8, free_gb: 4 };
            }),
        ]);

        const totalMem = mem?.total_gb > 0 ? mem.total_gb : 8;
        const freeMem = mem?.free_gb >= 0 ? mem.free_gb : 4;
        this._totalMem = totalMem;
        this._freeMem = freeMem;
        const unit = t('ram_unit') !== 'ram_unit' ? t('ram_unit') : 'GB';

        const ramTitle = document.getElementById('ram-title');
        if (ramTitle) {
            const ramTitleEl = this.config?.ui_layout?.elements?.settings?.find((e) => e.id === 'settings_ram_title');
            const hasCustomTitle = Boolean(ramTitleEl?.text || (ramTitleEl?.text_i18n && Object.keys(ramTitleEl.text_i18n).length));
            if (!hasCustomTitle) {
                const multiCount = Array.isArray(this.config?.instances) ? this.config.instances.length : 1;
                ramTitle.textContent =
                    multiCount > 1 && inst?.name
                        ? `${t('ram_settings')} — ${inst.name}`
                        : t('ram_settings');
            }
        }

        document.getElementById('total-ram').textContent = `${totalMem} ${unit} RAM`;
        document.getElementById('free-ram').textContent = `${freeMem} ${unit} ${t('free_ram')}`;

        const resolved = await resolveInstanceRam(inst, this.config, this.database, totalMem);
        this._ramMin = resolved.ramMin;
        this._ramMax = resolved.ramMax;
        const sliderDiv = document.querySelector('.memory-slider');
        if (!sliderDiv) return;

        sliderDiv.setAttribute('min', String(resolved.minBound));
        sliderDiv.setAttribute('max', String(resolved.maxBound));

        const slider = new Slider('.memory-slider', resolved.ramMin, resolved.ramMax);

        const minSpan = document.querySelector('.slider-touch-left span');
        const maxSpan = document.querySelector('.slider-touch-right span');

        if (minSpan) minSpan.setAttribute('value', `${resolved.ramMin} ${unit}`);
        if (maxSpan) maxSpan.setAttribute('value', `${resolved.ramMax} ${unit}`);

        slider.on('change', (min, max) => {
            this._ramMin = min;
            this._ramMax = max;
            const curUnit = t('ram_unit') !== 'ram_unit' ? t('ram_unit') : 'GB';
            if (minSpan) minSpan.setAttribute('value', `${min} ${curUnit}`);
            if (maxSpan) maxSpan.setAttribute('value', `${max} ${curUnit}`);
            this.database.update(
                {
                    uuid: resolved.ramKey,
                    ramMin: String(min),
                    ramMax: String(max),
                },
                'ram'
            );
        });
    }

    // -----------------------------------------------------------------------
    // Optional Mods (Account + Instance-Scoped via Tauri Rust Commands)
    // -----------------------------------------------------------------------

    getModsUrlForInstance(instance) {
        return resolveModsUrlForInstance(instance, this.meta);
    }

    async initOptionalMods() {
        const modsListElement = document.getElementById('mods-list');
        const modsTitleElement = document.getElementById('mods-title');
        if (!modsListElement) return;

        const seq = (this._modsRenderSeq = (this._modsRenderSeq || 0) + 1);
        modsListElement.innerHTML = '';

        const [inst, account] = await Promise.all([
            getActiveInstance(this.config, this.database),
            this.getSelectedAccount(),
        ]);
        if (seq !== this._modsRenderSeq) return;

        if (!isInstanceModded(inst, this.config)) {
            await this.updateModsTabVisibility();
            return;
        }

        const slug = inst?.slug || 'default';
        if (modsTitleElement) {
            const modsTitleEl = this.config?.ui_layout?.elements?.settings?.find((e) => e.id === 'settings_mods_title');
            const hasCustomTitle = Boolean(modsTitleEl?.text || (modsTitleEl?.text_i18n && Object.keys(modsTitleEl.text_i18n).length));
            if (!hasCustomTitle) {
                const multiCount = Array.isArray(this.config?.instances) ? this.config.instances.length : 1;
                modsTitleElement.textContent =
                    multiCount > 1 && inst?.name
                        ? `${t('optional_mods')} — ${inst.name}`
                        : t('optional_mods');
            }
        }

        const gameRoot = resolveGameRoot(this.meta, this.config.dataDirectory);
        const modsUrl = this.getModsUrlForInstance(inst);

        try {
            const mods = await syncOptionalModsForAccount({
                db: this.database,
                cfg: this.config,
                meta: this.meta,
                account,
                instance: inst,
                modsUrl,
                throwOnFetchError: true,
            });
            if (seq !== this._modsRenderSeq) return;

            if (!Array.isArray(mods) || mods.length === 0) {
                const emptyDiv = document.createElement('div');
                emptyDiv.innerHTML = `
                    <div class="mods-container-empty">
                        <h2>${escapeHtml(t('no_optional_mods'))}</h2>
                    </div>`;
                modsListElement.appendChild(emptyDiv);
                return;
            }

            const fragment = document.createDocumentFragment();
            for (const mod of mods) {
                const modElement = document.createElement('div');
                const safeId = `opt-mod-${slug}-${mod.file}`;

                if (mod.info_missing) {
                    modElement.innerHTML = `
                        <div class="mods-container">
                            <h2>${escapeHtml(t('mod_info_missing_admin').replace('${mod}', mod.file))}</h2>
                            <div class="switch">
                                <label class="switch-label">
                                    <input type="checkbox" id="${escapeHtml(safeId)}" name="mod" ${mod.enabled ? 'checked' : ''}>
                                    <span class="slider round"></span>
                                </label>
                            </div>
                        </div>
                        <hr>`;
                } else {
                    const modName = mod.name || mod.file;
                    const modDescription = mod.description || t('no_mod_description');
                    const isRecommended = Boolean(mod.recommanded || mod.recommended);
                    const safeIcon =
                        mod.icon && /^https?:\/\//i.test(String(mod.icon).trim())
                            ? String(mod.icon).trim()
                            : null;

                    modElement.innerHTML = `
                        <div class="mods-container">
                            ${safeIcon ? `<img src="${escapeHtml(safeIcon)}" class="mods-icon" alt="${escapeHtml(modName)} logo" loading="lazy" decoding="async">` : ''}
                            <div class="mods-container-text">
                                <div class="mods-container-name">
                                    <h2>${escapeHtml(modName)}</h2>
                                    <div class="mods-recommanded" style="display: ${isRecommended ? 'block' : 'none'};">${escapeHtml(t('recommended'))}</div>
                                </div>
                                <div class="mod-description">${escapeHtml(modDescription)}</div>
                            </div>
                            <div class="switch">
                                <label class="switch-label">
                                    <input type="checkbox" id="${escapeHtml(safeId)}" name="mod" ${mod.enabled ? 'checked' : ''}>
                                    <span class="slider round"></span>
                                </label>
                            </div>
                        </div>
                        <hr>`;
                }

                const iconImg = modElement.querySelector('img.mods-icon');
                if (iconImg) {
                    iconImg.onerror = () => {
                        iconImg.remove();
                    };
                }

                const checkbox = modElement.querySelector('input[type="checkbox"]');
                checkbox.addEventListener('change', async (e) => {
                    const desired = e.target.checked;
                    checkbox.disabled = true;
                    try {
                        await toggleOptionalMod(gameRoot, slug, mod.file, desired);
                        const activeAccount = (await this.getSelectedAccount()) || account;
                        await setOptionalModPreference({
                            db: this.database,
                            cfg: this.config,
                            account: activeAccount,
                            instanceSlug: slug,
                            modFile: mod.file,
                            enabled: desired,
                        });
                    } catch (err) {
                        console.error('Failed to toggle mod:', err);
                        e.target.checked = !desired;
                    } finally {
                        checkbox.disabled = false;
                    }
                });

                fragment.appendChild(modElement);
            }
            modsListElement.appendChild(fragment);
        } catch (err) {
            if (seq !== this._modsRenderSeq) return;
            console.warn('Could not load optional mods:', err);
            this.displayEmptyModsMessage(modsListElement);
        }
    }

    displayEmptyModsMessage(modsListElement) {
        const modElement = document.createElement('div');
        modElement.innerHTML = `
            <div class="mods-container-empty">
                <h2>${escapeHtml(t('optional_mods_not_downloaded'))}</h2>
            </div>`;
        modsListElement.appendChild(modElement);
    }

    // -----------------------------------------------------------------------
    // Launcher Close Behavior & Tabs
    // -----------------------------------------------------------------------

    async initLauncherSettings() {
        const launcherDatabase = (await this.database.get('1234', 'launcher'))?.value;
        const settingsLauncher = {
            uuid: '1234',
            launcher: {
                close: launcherDatabase?.launcher?.close || 'close-launcher',
            },
        };

        setCloseBehavior(settingsLauncher.launcher.close).catch(() => {});

        const closeLauncher = document.getElementById('launcher-close');
        const closeAll = document.getElementById('launcher-close-all');
        const openLauncher = document.getElementById('launcher-open');

        if (settingsLauncher.launcher.close === 'close-launcher') {
            closeLauncher.checked = true;
        } else if (settingsLauncher.launcher.close === 'close-all') {
            closeAll.checked = true;
        } else if (settingsLauncher.launcher.close === 'open-launcher') {
            openLauncher.checked = true;
        }

        const applyChoice = (choice) => {
            closeLauncher.checked = choice === 'close-launcher';
            closeAll.checked = choice === 'close-all';
            openLauncher.checked = choice === 'open-launcher';
            settingsLauncher.launcher.close = choice;
            this.database.update(settingsLauncher, 'launcher');
            setCloseBehavior(choice).catch(() => {});
        };

        closeLauncher.addEventListener('change', () => applyChoice('close-launcher'));
        closeAll.addEventListener('change', () => applyChoice('close-all'));
        openLauncher.addEventListener('change', () => applyChoice('open-launcher'));
    }

    initTab() {
        const tabBtns = Array.from(document.querySelectorAll('.tab-btn'));
        const tabContents = Array.from(document.querySelectorAll('.tabs-settings-content'));
        const tabPairs = tabBtns
            .filter((btn) => !btn.classList.contains('save-tabs-btn'))
            .map((btn, idx) => ({ btn, content: tabContents[idx] || null }));

        tabPairs.forEach(({ btn, content }) => {
            btn.addEventListener('click', () => {
                tabPairs.forEach((p) => {
                    if (p.content) p.content.classList.remove('active-tab-content');
                    p.btn.classList.remove('active-tab-btn');
                });
                if (content) content.classList.add('active-tab-content');
                btn.classList.add('active-tab-btn');
                this.updateViewerAnimationState();
            });
        });

        document.querySelector('.save-tabs-btn').addEventListener('click', async () => {
            if (this.skinViewer3D) this.skinViewer3D.stop();
            showLoadingOverlay();
            try {
                const langSelect = document.getElementById('language-select');
                if (langSelect && langSelect.value) {
                    const curSaved = String(getSavedLanguagePreference() || 'auto').trim().toLowerCase();
                    if (langSelect.value.toLowerCase() !== curSaved || this._langChangePromise) {
                        if (this._langChangePromise) await this._langChangePromise;
                        if (langSelect.value.toLowerCase() !== String(getSavedLanguagePreference() || 'auto').trim().toLowerCase()) {
                            await setLauncherLanguage(langSelect.value, this.config);
                        }
                    }
                }
                document.querySelector('.default-tab-btn')?.click();
                changePanel('home');
            } finally {
                hideLoadingOverlay();
            }
        });

        this.refreshLocalizedTexts();
        this.initLanguageSelector();
        this.initLogsTab();
    }

    refreshAccountBadges() {
        document.querySelectorAll('#accounts-list .account').forEach((card) => {
            const badge = card.querySelector('.account-provider-badge');
            if (!badge) return;
            const isMs = badge.classList.contains('microsoft') || badge.classList.contains('badge-ms') || card.dataset.accountType === 'microsoft';
            badge.textContent = isMs ? t('account_type_microsoft') : t('account_type_azuriom');
        });
    }

    refreshOptionalModsLocalized() {
        if (this.activeInstance && isInstanceModded(this.activeInstance, this.config)) {
            this.initOptionalMods(this.activeInstance).catch(() => {});
        }
    }

    refreshLocalizedTexts() {
        const setHtml = (id, iconCls, label) => {
            const node = document.getElementById(id);
            if (node && !node.classList.contains('cc-has-custom-content')) {
                node.innerHTML = `<i class="${iconCls}"></i><span>${escapeHtml(label)}</span>`;
            }
        };
        setHtml('accounts-tab', 'fas fa-user', t('accounts'));
        setHtml('ram-tab', 'fab fa-java', t('ram_settings'));
        setHtml('launch-tab', 'fas fa-rocket', t('launcher_loading'));
        setHtml('mods-tab', 'fas fa-puzzle-piece', t('optional_mods'));
        setHtml('skin-tab', 'fas fa-tshirt', t('skin'));
        setHtml('lang-tab', 'fas fa-globe', t('language'));
        setHtml('logs-tab', 'fas fa-file-alt', t('logs'));
        setHtml('save-tab', 'fas fa-save', t('save'));

        const addAccBtn = document.getElementById('add-account-btn');
        if (addAccBtn && !addAccBtn.classList.contains('cc-has-custom-content')) {
            addAccBtn.innerHTML = `<i class="fas fa-plus"></i> <span>${escapeHtml(t('add_account'))}</span>`;
        }
        const multiCount = Array.isArray(this.config?.instances) ? this.config.instances.length : 1;
        const instName = this.activeInstance?.name || '';
        const ramTitle = document.getElementById('ram-title');
        if (ramTitle) {
            ramTitle.textContent = multiCount > 1 && instName ? `${t('ram_settings')} — ${instName}` : t('ram_settings');
        }
        const ramInfo = document.getElementById('ram-info');
        if (ramInfo) appendSafeRichText(ramInfo, t('ram_detailed_info'));
        const unit = t('ram_unit') !== 'ram_unit' ? t('ram_unit') : 'GB';
        const totalRam = document.getElementById('total-ram');
        if (totalRam) {
            totalRam.textContent = this._totalMem > 0 ? `${this._totalMem} ${unit} RAM` : t('total_ram');
        }
        const freeRam = document.getElementById('free-ram');
        if (freeRam) {
            freeRam.textContent = this._freeMem >= 0 ? `${this._freeMem} ${unit} ${t('free_ram')}` : t('free_ram');
        }
        const minSpan = document.querySelector('.slider-touch-left span');
        const maxSpan = document.querySelector('.slider-touch-right span');
        if (minSpan) minSpan.setAttribute('value', `${this._ramMin !== undefined ? this._ramMin : 0} ${unit}`);
        if (maxSpan) maxSpan.setAttribute('value', `${this._ramMax !== undefined ? this._ramMax : 0} ${unit}`);

        const launchTitle = document.getElementById('launch-title');
        if (launchTitle) launchTitle.textContent = t('launcher_loading');
        const closeLauncherText = document.getElementById('close-launcher-text');
        if (closeLauncherText) closeLauncherText.textContent = t('close_launcher');
        const closeAllText = document.getElementById('close-all-text');
        if (closeAllText) closeAllText.textContent = t('close_all');
        const openLauncherText = document.getElementById('open-launcher-text');
        if (openLauncherText) openLauncherText.textContent = t('open_launcher');
        const modsTitle = document.getElementById('mods-title');
        if (modsTitle) {
            modsTitle.textContent = multiCount > 1 && instName ? `${t('optional_mods')} — ${instName}` : t('optional_mods');
        }
        const modsInfo = document.getElementById('mods-info');
        if (modsInfo) appendSafeRichText(modsInfo, t('mods_detailed_info'));
        const skinTitle = document.getElementById('skin-title');
        if (skinTitle && !skinTitle.dataset.ccPlayerName) skinTitle.textContent = t('skin');
        else if (skinTitle && skinTitle.dataset.ccPlayerName) {
            skinTitle.textContent = `${t('skin_of')} ${skinTitle.dataset.ccPlayerName}`;
        }
        const langTitle = document.getElementById('lang-title');
        if (langTitle) langTitle.textContent = t('language');
        const langInfo = document.getElementById('lang-info');
        if (langInfo) langInfo.textContent = t('language_desc');
        const langSelect = document.getElementById('language-select');
        if (langSelect) langSelect.setAttribute('aria-label', t('language'));

        const autoOpt = document.querySelector('#language-select option[value="auto"]');
        if (autoOpt) {
            const layoutDef = String(this.config?.ui_layout?.default_language || 'auto').trim().toLowerCase();
            const effectiveAuto = (layoutDef && layoutDef !== 'auto' ? layoutDef : getSystemLang()).toUpperCase();
            autoOpt.textContent = `Auto (${effectiveAuto})`;
        }

        const classicBtn = document.getElementById('skinModelClassicBtn');
        const slimBtn = document.getElementById('skinModelSlimBtn');
        const rotateHint = document.getElementById('skinRotateHint');
        const capesTitle = document.getElementById('capesSectionTitle');
        if (classicBtn) classicBtn.textContent = t('skin_model_classic');
        if (slimBtn) slimBtn.textContent = t('skin_model_slim');
        if (rotateHint) rotateHint.textContent = t('skin_drag_rotate');
        if (capesTitle) capesTitle.innerHTML = `<i class="fas fa-award"></i><span>${escapeHtml(t('official_capes'))}</span>`;

        const dropzoneText = document.getElementById('dropzone-text');
        if (dropzoneText) dropzoneText.textContent = t('dropzone_drag');
        const dropzoneSubtext = document.querySelector('.dropzone-subtext');
        if (dropzoneSubtext) dropzoneSubtext.textContent = t('dropzone_click');
        const dropzoneReq = document.querySelector('.dropzone-requirements');
        if (dropzoneReq) dropzoneReq.textContent = t('dropzone_requirements');
        const dropzoneHoverSpan = document.querySelector('.dropzone-hover-state span');
        if (dropzoneHoverSpan) dropzoneHoverSpan.textContent = t('dropzone_drop');

        const logsTitle = document.getElementById('logs-title');
        if (logsTitle && !logsTitle.classList.contains('cc-has-custom-content')) {
            logsTitle.textContent = t('logs_title');
        }
        const logsInfo = document.getElementById('logs-info');
        if (logsInfo && !logsInfo.classList.contains('cc-has-custom-content')) {
            logsInfo.textContent = t('logs_info');
        }
        setHtml('logs-refresh-btn', 'fas fa-sync-alt', t('logs_refresh'));
        setHtml('logs-send-btn', 'fas fa-paper-plane', t('logs_send'));
        const logsCopyBtn = document.getElementById('logs-copy-btn');
        if (logsCopyBtn) logsCopyBtn.textContent = t('logs_copy_id');
        const logsReportLabel = document.getElementById('logs-report-label');
        if (logsReportLabel && !logsReportLabel.dataset.ccError) {
            logsReportLabel.textContent = t('logs_sent');
        }
    }

    initLanguageSelector() {
        const select = document.getElementById('language-select');
        if (!select || select.dataset.ccBound === '1') return;
        select.dataset.ccBound = '1';

        const builtin = [
            { code: 'fr', name: 'Français' },
            { code: 'en', name: 'English' },
            { code: 'es', name: 'Español' },
            { code: 'de', name: 'Deutsch' },
            { code: 'ru', name: 'Русский' },
        ];
        const layoutLangs = Array.isArray(this.config?.ui_layout?.languages) && this.config.ui_layout.languages.length
            ? this.config.ui_layout.languages
            : builtin;

        const seen = new Set();
        select.innerHTML = '';

        const autoOpt = document.createElement('option');
        autoOpt.value = 'auto';
        const layoutDef = String(this.config?.ui_layout?.default_language || 'auto').trim().toLowerCase();
        const effectiveAuto = (layoutDef && layoutDef !== 'auto' ? layoutDef : getSystemLang()).toUpperCase();
        autoOpt.textContent = `Auto (${effectiveAuto})`;
        select.appendChild(autoOpt);

        layoutLangs.forEach((l) => {
            if (!l || !l.code) return;
            const code = String(l.code).toLowerCase();
            if (seen.has(code)) return;
            seen.add(code);
            const opt = document.createElement('option');
            opt.value = code;
            opt.textContent = l.name || code.toUpperCase();
            select.appendChild(opt);
        });

        const currentPref = String(getSavedLanguagePreference() || 'auto').trim().toLowerCase();
        const basePref = currentPref.split(/[-_]/)[0];
        if (currentPref === 'auto' || seen.has(currentPref)) {
            select.value = currentPref;
        } else if (basePref && seen.has(basePref)) {
            select.value = basePref;
        } else {
            const eff = String(getEffectiveLang(this.config) || 'auto').toLowerCase();
            const effBase = eff.split(/[-_]/)[0];
            select.value = seen.has(eff) ? eff : (seen.has(effBase) ? effBase : 'auto');
        }

        select.addEventListener('change', async () => {
            const p = setLauncherLanguage(select.value, this.config);
            this._langChangePromise = p;
            try {
                await p;
            } finally {
                if (this._langChangePromise === p) this._langChangePromise = null;
            }
        });
    }

    async refreshLogsViewer() {
        const viewer = document.getElementById('logs-viewer');
        if (!viewer) return;
        try {
            const accounts = (await this.database?.getAll('accounts')) || [];
            const secrets = [];
            accounts.forEach((entry) => {
                const acc = entry?.value ?? entry;
                if (acc?.name) secrets.push(String(acc.name));
                if (acc?.uuid) secrets.push(String(acc.uuid));
                if (acc?.access_token) secrets.push(String(acc.access_token));
                if (acc?.client_token) secrets.push(String(acc.client_token));
                if (acc?.refresh_token) secrets.push(String(acc.refresh_token));
                if (acc?.xbox?.xuid) secrets.push(String(acc.xbox.xuid));
                if (acc?.xbox?.gamertag) secrets.push(String(acc.xbox.gamertag));
            });
            setKnownSensitiveValues(secrets);
        } catch (_) {}
        const text = getAnonymizedLogs();
        viewer.textContent = text || t('logs_empty');
        viewer.scrollTop = viewer.scrollHeight;
    }

    initLogsTab() {
        const logsTabBtn = document.getElementById('logs-tab');
        const refreshBtn = document.getElementById('logs-refresh-btn');
        const sendBtn = document.getElementById('logs-send-btn');
        const copyBtn = document.getElementById('logs-copy-btn');
        const reportBox = document.getElementById('logs-report-id');
        const reportLabel = document.getElementById('logs-report-label');
        const reportCode = document.getElementById('logs-report-code');

        if (logsTabBtn && logsTabBtn.dataset.ccLogsBound !== '1') {
            logsTabBtn.dataset.ccLogsBound = '1';
            logsTabBtn.addEventListener('click', () => {
                this.refreshLogsViewer().catch(() => {});
            });
        }

        if (refreshBtn && refreshBtn.dataset.ccBound !== '1') {
            refreshBtn.dataset.ccBound = '1';
            refreshBtn.addEventListener('click', () => {
                this.refreshLogsViewer().catch(() => {});
            });
        }

        if (copyBtn && copyBtn.dataset.ccBound !== '1') {
            copyBtn.dataset.ccBound = '1';
            copyBtn.addEventListener('click', async () => {
                const code = (reportCode?.textContent || '').trim();
                if (!code) return;
                try {
                    await navigator.clipboard.writeText(code);
                    copyBtn.textContent = t('logs_copied');
                    setTimeout(() => { copyBtn.textContent = t('logs_copy_id'); }, 1600);
                } catch (_) {}
            });
        }

        if (sendBtn && sendBtn.dataset.ccBound !== '1') {
            sendBtn.dataset.ccBound = '1';
            sendBtn.addEventListener('click', async () => {
                await this.refreshLogsViewer();
                const content = getAnonymizedLogs();
                if (!content.trim()) {
                    if (reportBox && reportLabel && reportCode) {
                        reportBox.style.display = 'flex';
                        reportBox.classList.add('is-error');
                        reportLabel.dataset.ccError = '1';
                        reportLabel.textContent = t('logs_empty');
                        reportCode.textContent = '';
                        if (copyBtn) copyBtn.style.display = 'none';
                    }
                    return;
                }

                const origHtml = sendBtn.innerHTML;
                sendBtn.disabled = true;
                sendBtn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> <span>${escapeHtml(t('logs_sending'))}</span>`;
                try {
                    const meta = this.meta || (await configUtil.getLauncherMeta?.()) || {};
                    const resolvedBase = (await configUtil.getPanelBaseUrl?.()) || meta.settings_url || '';
                    const base = String(resolvedBase).replace(/\/+$/, '');
                    const activeInst = this.activeInstance || null;
                    const payload = {
                        content,
                        source: 'combined',
                        instance_slug: activeInst?.slug || null,
                        launcher_version: meta.version || null,
                        mc_version: activeInst?.game_version || activeInst?.minecraft_version || null,
                        loader: activeInst?.loader?.type || activeInst?.loader || null,
                        os: navigator.platform || null,
                    };

                    const data = await submitPlayerLog(payload, base);
                    if (!data || !data.report_id) {
                        throw new Error(data?.message || t('logs_error'));
                    }
                    if (reportBox && reportLabel && reportCode) {
                        reportBox.style.display = 'flex';
                        reportBox.classList.remove('is-error');
                        delete reportLabel.dataset.ccError;
                        reportLabel.textContent = t('logs_sent');
                        reportCode.textContent = data.report_id;
                        reportCode.style.display = '';
                        if (copyBtn) copyBtn.style.display = '';
                    }
                } catch (err) {
                    if (reportBox && reportLabel && reportCode) {
                        reportBox.style.display = 'flex';
                        reportBox.classList.add('is-error');
                        reportLabel.dataset.ccError = '1';
                        reportLabel.textContent = (typeof err === 'string' ? err : err?.message) || t('logs_error');
                        reportCode.textContent = '';
                        reportCode.style.display = 'none';
                        if (copyBtn) copyBtn.style.display = 'none';
                    }
                } finally {
                    sendBtn.disabled = false;
                    sendBtn.innerHTML = origHtml;
                }
            });
        }
    }

    async initSettingsDefault() {
        const defaultInst =
            (this.config?.instances || []).find((i) => i.is_default) ||
            (this.config?.instances || [])[0];

        const defaults = [
            ['accounts-selected', { uuid: '1234' }],
            ['java-path', { uuid: '1234', path: false }],
            ['java-args', { uuid: '1234', args: [] }],
            ['launcher', { uuid: '1234', launcher: { close: 'close-launcher' } }],
            ['profile', { uuid: '1234', selectedInstance: defaultInst?.slug || null }],
            ['screen', { uuid: '1234', screen: { width: '<auto>', height: '<auto>' } }],
        ];

        await Promise.all(
            defaults.map(async ([storeName, initialValue]) => {
                const existing = await this.database.get('1234', storeName);
                if (!existing) {
                    await this.database.add(initialValue, storeName);
                }
            })
        );
    }
}

export default Settings;