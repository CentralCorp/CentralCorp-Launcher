<p align="center">
  <img src="https://centralcorp.github.io/img/minecraft_title.png" alt="CentralCorp Minecraft Launcher logo" width="760">
</p>

# CentralCorp Launcher

**CentralCorp Launcher** is a fast, modern, and fully customizable **Minecraft: Java Edition** desktop launcher built with **Tauri v2** and **Rust**. It connects to either the self-hosted **CentralCorp Panel v2** or the **CentralCorp Azuriom Plugin** to synchronize instances, mod loaders, mods, themes, security policies, and updates — all without rebuilding the launcher for routine changes.

<p align="center">
  <a href="https://github.com/CentralCorp/CentralCorp-Launcher/releases"><img src="https://img.shields.io/github/v/release/CentralCorp/CentralCorp-Launcher?include_prereleases&label=release" alt="Latest release"></a>
  <a href="https://github.com/CentralCorp/CentralCorp-Launcher/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/CentralCorp/CentralCorp-Launcher/ci.yml?branch=v2-opti&label=build" alt="Build status"></a>
  <a href="https://centralcorp.github.io/en/"><img src="https://img.shields.io/badge/docs-centralcorp.github.io-0ea5e9.svg" alt="Documentation"></a>
  <a href="https://discord.gg/VCmNXHvf77"><img src="https://img.shields.io/badge/Discord-Join%20Server-5865F2.svg?logo=discord&logoColor=white" alt="Discord"></a>
  <a href="LICENSE.md"><img src="https://img.shields.io/badge/license-PolyForm%20Noncommercial%201.0.0-3451b2.svg" alt="License"></a>
</p>

<p align="center">
  <strong><a href="https://centralcorp.github.io/en/">Documentation</a></strong> ·
  <strong><a href="https://centralcorp.github.io/en/install/prerequis">Installation Guide</a></strong> ·
  <strong><a href="https://centralcorp.github.io/en/preview">Live Preview</a></strong> ·
  <strong><a href="https://discord.gg/VCmNXHvf77">Discord Support</a></strong>
</p>

![CentralCorp Launcher home screen](https://centralcorp.github.io/img/v2/en/launcher-home.webp)

---

## Features

- **Native Performance (Tauri v2 + Rust)** — Lightweight footprint, async concurrent downloads, and SHA-1 integrity verification powered by [`minecraft-rust-core`](https://github.com/CentralCorp/minecraft-rust-core).
- **Cross-Platform Builds** — Automated GitHub Actions builds for **Windows** (`x64` / `ARM64` — `.exe` & `.msi`), **macOS** (`x64` Intel / `ARM64` Apple Silicon — `.dmg`), and **Linux** (`x64` / `ARM64` — `.AppImage` & `.deb`).
- **Multi-Instance & All Major Loaders** — Fully isolated game directories with shared asset/library/JRE caches. Supports **Vanilla**, **Forge**, **Fabric**, **LegacyFabric** (MC ≤ `1.13.2`), **NeoForge**, and **Quilt**.
- **Azuriom, Microsoft & Hybrid Auth** — Supports Azuriom AzAuth (including 2FA), official Microsoft Entra ID / Xbox Live / Game Pass OAuth2, or dual **Hybrid** mode with multi-account switching.
- **Anti-Spoof Security ([Auth-Guard](https://github.com/CentralCorp/centralcorp-auth-guard))** — Ephemeral Ed25519 single-use tickets, loopback IPC renewal for seamless reconnects, and Hybrid-mode Microsoft username collision detection right at login.
- **No-Code UI Studio Themes** — Dynamically renders layouts, custom buttons, dropdowns, Lucide icons, Google Fonts, hover/active states, backgrounds per role, and static custom pages directly from your panel or plugin.
- **3D Skin & Cape Manager** — Interactive 3D skin preview, Classic/Slim switching, PNG drag-and-drop upload, and official Microsoft cape selection.
- **Optional Mods & Automatic Java** — One-click optional mod toggles per instance plus automatic Mojang / Azul Zulu Java runtime resolution.
- **Anonymized Support Logs** — Built-in **Settings → Logs** viewer that redacts tokens, UUIDs, usernames, IPs, emails, and paths, with one-click upload generating a unique support ID (`CC-XXXX-XXXX`).
- **Discord Rich Presence & Auto-Updater** — Dynamic RPC per instance with `{instance}` placeholders, plus built-in GitHub Release update checks.
- **5 Languages Built In** — Instant live switching between **English**, **French**, **Spanish**, **German**, and **Russian**.

## Preview

| Hybrid Login | Anonymized Logs & Support ID |
| --- | --- |
| ![CentralCorp Launcher hybrid login](https://centralcorp.github.io/img/v2/en/launcher-login.webp) | ![CentralCorp Launcher logs tab](https://centralcorp.github.io/img/v2/en/launcher-logs.webp) |

| Multi-Account Management | 3D Skin & Capes | Optional Mods |
| --- | --- | --- |
| ![Accounts](https://centralcorp.github.io/img/v2/en/launcher-accounts.webp) | ![3D Skin](https://centralcorp.github.io/img/v2/en/launcher-skin.webp) | ![Optional Mods](https://centralcorp.github.io/img/v2/en/launcher-mods.webp) |

## Installation & Documentation

Everything you need to fork, brand, connect, and automatically build your launcher is available step by step in our documentation:

- **[Complete Installation Guide](https://centralcorp.github.io/en/install/prerequis)** — prerequisites, GitHub fork, branding, panel/plugin setup, and GitHub Actions compilation.
- **[UI Studio Guide](https://centralcorp.github.io/en/features/ui-studio)** — customize every screen without writing code.
- **[Auth-Guard Server Security](https://centralcorp.github.io/en/features/auth-guard)** — enforce official launcher usage and prevent username spoofing.
- **[Discord Community & Support](https://discord.gg/VCmNXHvf77)** — get help, share themes, and follow releases.

### Local Development

```bash
# Requires Node.js 20/22 LTS, Rust stable toolchain, and ../minecraft-rust-core
npm install
npm run dev
```

## CentralCorp Ecosystem

| Project | Description |
| --- | --- |
| **[CentralCorp Launcher](https://github.com/CentralCorp/CentralCorp-Launcher)** | Desktop player application (Tauri v2 + Rust) |
| **[minecraft-rust-core](https://github.com/CentralCorp/minecraft-rust-core)** | Async Rust launch, download, loader & auth engine |
| **[CentralCorp Panel v2](https://github.com/CentralCorp/centralpanel-v2)** | Free self-hosted Laravel 11 web administration panel |
| **[Azuriom Panel Plugin](https://market.azuriom.com/resources/163)** | Native Azuriom 1.1+ plugin *(available on Azuriom Market)* |
| **[CentralCorp Auth-Guard](https://github.com/CentralCorp/centralcorp-auth-guard)** | Anti-bypass mods & plugins (`1.7.10`–`26.x`) |
| **[CentralCorp Installer](https://github.com/CentralCorp/Installer)** | Automated Vue.js + PHP web panel installer |
| **[Documentation](https://centralcorp.github.io/en/)** | Multilingual guides & tutorials (EN/FR/ES/DE/RU) |

## License

CentralCorp Launcher is distributed under the **[PolyForm Noncommercial License 1.0.0](LICENSE.md)** with a separate **[Game Server Additional Permission](ADDITIONAL-PERMISSIONS.md)** granted by CentralCorp:

- ✅ Allowed: operating a free-to-access Minecraft / game server, even with a store, paid ranks, cosmetics, or donations.
- ✅ Allowed: distributing the compiled launcher free of charge to players of that server.
- ❌ Forbidden: selling, reselling, renting, directly monetizing, or offering as a paid SaaS the software or any fork/derivative version.
