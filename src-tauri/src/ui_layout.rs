use serde_json::{json, Map, Value};
use url::Url;

pub const MAX_JSON_BYTES: usize = 524_288; // 512 KB
pub const MAX_CUSTOM_PAGES: usize = 10;
pub const MAX_ELEMENTS_PER_PAGE: usize = 40;
pub const MAX_TEXT_LENGTH: usize = 4000;
pub const MAX_LABEL_LENGTH: usize = 120;
pub const MAX_URL_LENGTH: usize = 1000;
pub const MAX_MENU_ITEMS: usize = 15;
pub const MAX_LANGUAGES: usize = 20;
pub const MAX_STRING_OVERRIDES: usize = 120;

const ALLOWED_FONTS: &[&str] = &[
    "Poppins",
    "Inter",
    "Roboto",
    "Roboto Mono",
    "Outfit",
    "Space Grotesk",
    "Plus Jakarta Sans",
    "Montserrat",
    "Open Sans",
    "Lato",
    "Nunito",
    "Raleway",
    "Sora",
    "Syne",
    "DM Sans",
    "Urbanist",
    "Manrope",
    "Lexend",
    "Rubik",
    "Work Sans",
    "Ubuntu",
    "Fira Code",
    "JetBrains Mono",
    "Orbitron",
    "Oxanium",
    "Rajdhani",
    "Playfair Display",
    "Merriweather",
    "Bebas Neue",
    "System UI",
];

const ALLOWED_SIDEBAR_POSITIONS: &[&str] = &["left", "right", "top", "bottom", "none"];

const ALLOWED_ICONS: &[&str] = &[
    "none",
    "play",
    "settings",
    "layers",
    "user",
    "login",
    "microsoft",
    "home",
    "info",
    "book",
    "star",
    "gift",
    "shield",
    "globe",
    "video",
    "image",
    "heart",
    "trophy",
    "calendar",
    "megaphone",
    "users",
    "compass",
    "sparkles",
    "file-text",
    "link",
    "menu",
    "chevron-down",
    "discord",
    "shopping-cart",
    "wallet",
    "map",
    "help-circle",
    "download",
    "external-link",
    "sword",
    "pickaxe",
    "crown",
    "bell",
    "lock",
    "mail",
    "terminal",
    "folder",
    "refresh",
    "save",
    "tshirt",
    "minus",
    "x-circle",
    "restore",
    "upload",
    "cloud-upload",
    "trash",
    "edit",
    "plus",
    "plus-circle",
    "check",
    "check-circle",
    "x",
    "alert-triangle",
    "alert-circle",
    "ban",
    "eye",
    "eye-off",
    "key",
    "unlock",
    "log-out",
    "search",
    "sliders",
    "palette",
    "brush",
    "wand",
    "zap",
    "flame",
    "snowflake",
    "sun",
    "moon",
    "music",
    "headphones",
    "mic",
    "volume",
    "camera",
    "monitor",
    "smartphone",
    "laptop",
    "cpu",
    "hard-drive",
    "database",
    "wifi",
    "server",
    "package",
    "box",
    "archive",
    "bookmark",
    "flag",
    "tag",
    "award",
    "gem",
    "coins",
    "rocket",
    "gamepad",
    "dice",
    "target",
    "smile",
    "message-circle",
    "share",
    "copy",
    "clock",
    "hourglass",
    "power",
    "pause",
    "chevron-up",
    "chevron-left",
    "chevron-right",
    "arrow-left",
    "arrow-right",
    "arrow-up",
    "arrow-down",
    "list",
    "grid",
    "layout",
    "youtube",
    "twitch",
    "github",
];

const ALLOWED_ICON_MODES: &[&str] = &["default", "icon", "text", "both"];
const ALLOWED_DROPDOWN_DIRS: &[&str] = &["auto", "down", "up", "left", "right"];
const ALLOWED_CUSTOM_TYPES: &[&str] = &["text", "image", "video", "button", "dropdown", "advert", "backdrop", "card", "divider"];
const ALLOWED_WEIGHTS: &[&str] = &["", "400", "500", "600", "700", "800"];
const ALLOWED_ALIGNS: &[&str] = &["left", "center", "right"];
const ALLOWED_SHADOWS: &[&str] = &["", "none", "soft", "strong", "glow"];

const PROTECTED_HOME_IDS: &[(&str, bool)] = &[
    ("player_avatar", true),
    ("player_role", true),
    ("player_money", true),
    ("instance_selector", false),
    ("play_button", false),
    ("settings_button", false),
    ("news_section", true),
    ("maintenance_notice", true),
    ("server_status", true),
];

const PROTECTED_LOGIN_IDS: &[(&str, bool)] = &[
    ("login_card", false),
    ("login_header", true),
    ("login_info", true),
    ("login_azuriom_form", false),
    ("login_username_field", false),
    ("login_password_field", false),
    ("login_button", false),
    ("login_auth_divider", true),
    ("login_microsoft_desc", true),
    ("login_microsoft_section", false),
    ("login_forgot_link", false),
    ("login_register_link", false),
    ("login_cancel_btn", false),
];

const PROTECTED_SETTINGS_IDS: &[(&str, bool)] = &[
    ("settings_sidebar", true),
    ("settings_accounts_tab", false),
    ("settings_ram_tab", true),
    ("settings_launch_tab", true),
    ("settings_mods_tab", true),
    ("settings_skin_tab", true),
    ("settings_lang_tab", false),
    ("settings_save_tab", false),
    ("settings_add_account_btn", true),
    ("settings_accounts_panel", true),
    ("settings_ram_title", true),
    ("settings_ram_info", true),
    ("settings_ram_slider", true),
    ("settings_ram_stats", true),
    ("settings_ram_panel", true),
    ("settings_launch_title", true),
    ("settings_launch_options", true),
    ("settings_launch_close", true),
    ("settings_launch_close_all", true),
    ("settings_launch_open", true),
    ("settings_launch_panel", true),
    ("settings_mods_title", true),
    ("settings_mods_info", true),
    ("settings_mods_list", true),
    ("settings_mods_panel", true),
    ("settings_skin_title", true),
    ("settings_skin_viewer", true),
    ("settings_skin_dropzone", true),
    ("settings_capes_section", true),
    ("settings_skin_panel", true),
    ("settings_lang_title", true),
    ("settings_lang_selector", false),
    ("settings_lang_panel", false),
];

/// Defense-in-depth sanitizer for `ui_layout` received from the panel or Azuriom plugin.
/// Rejects unsafe URLs, strips HTML angle brackets, enforces allowlists, clamps numeric bounds,
/// and prevents deletion of protected essential launcher elements.
pub fn sanitize_optional(input: Option<&Value>) -> Option<Value> {
    let raw = input?;
    if !raw.is_object() {
        return None;
    }

    let serialized_len = serde_json::to_string(raw).map(|s| s.len()).unwrap_or(usize::MAX);
    if serialized_len > MAX_JSON_BYTES {
        return None;
    }

    let obj = raw.as_object()?;
    let version = obj.get("version").and_then(|v| v.as_i64()).unwrap_or(1);
    if version != 1 {
        return None;
    }

    let preset_name = sanitize_plain_text(
        obj.get("preset_name").and_then(|v| v.as_str()).unwrap_or("CentralCorp"),
        MAX_LABEL_LENGTH,
    );

    let languages = sanitize_languages(obj.get("languages").and_then(|v| v.as_array()));
    let default_language = obj
        .get("default_language")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_ascii_lowercase())
        .map(|s| {
            if s == "auto" {
                "auto".to_string()
            } else {
                let code = sanitize_lang_code(&s);
                if code.is_empty() { "auto".to_string() } else { code }
            }
        })
        .unwrap_or_else(|| "auto".to_string());
    let launcher_strings = sanitize_launcher_strings(obj.get("launcher_strings").and_then(|v| v.as_object()));

    let theme = sanitize_theme(obj.get("theme").and_then(|v| v.as_object()));

    let elements_obj = obj.get("elements").and_then(|v| v.as_object());
    let home = sanitize_page_elements(
        elements_obj.and_then(|e| e.get("home")).and_then(|v| v.as_array()),
        PROTECTED_HOME_IDS,
        true,
    );
    let login = sanitize_page_elements(
        elements_obj.and_then(|e| e.get("login")).and_then(|v| v.as_array()),
        PROTECTED_LOGIN_IDS,
        true,
    );
    let settings = sanitize_page_elements(
        elements_obj.and_then(|e| e.get("settings")).and_then(|v| v.as_array()),
        PROTECTED_SETTINGS_IDS,
        true,
    );

    let custom_pages = sanitize_custom_pages(obj.get("custom_pages").and_then(|v| v.as_array()));
    let explicit_nav = obj.get("explicit_nav").and_then(|v| v.as_bool()).unwrap_or(false);

    Some(json!({
        "version": 1,
        "preset_name": preset_name,
        "default_language": default_language,
        "languages": languages,
        "launcher_strings": launcher_strings,
        "theme": theme,
        "elements": {
            "home": home,
            "login": login,
            "settings": settings,
        },
        "custom_pages": custom_pages,
        "explicit_nav": explicit_nav,
    }))
}

fn sanitize_theme(input: Option<&Map<String, Value>>) -> Value {
    let font = input
        .and_then(|m| m.get("font_family"))
        .and_then(|v| v.as_str())
        .filter(|f| ALLOWED_FONTS.contains(f))
        .unwrap_or("Poppins");

    let sidebar_position = input
        .and_then(|m| m.get("sidebar_position"))
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| ALLOWED_SIDEBAR_POSITIONS.contains(&s.as_str()))
        .unwrap_or_else(|| "left".to_string());

    let splash = sanitize_plain_text(
        input.and_then(|m| m.get("splash")).and_then(|v| v.as_str()).unwrap_or(""),
        255,
    );
    let splash_i18n = sanitize_i18n_map(input.and_then(|m| m.get("splash_i18n")).and_then(|v| v.as_object()), 255);
    let splash_author = sanitize_plain_text(
        input.and_then(|m| m.get("splash_author")).and_then(|v| v.as_str()).unwrap_or(""),
        120,
    );
    let splash_author_i18n = sanitize_i18n_map(input.and_then(|m| m.get("splash_author_i18n")).and_then(|v| v.as_object()), 120);

    json!({
        "accent_color": sanitize_color(input.and_then(|m| m.get("accent_color")), "#00bd7a"),
        "bg_color": sanitize_color(input.and_then(|m| m.get("bg_color")), "#0e1015"),
        "bg_image": sanitize_url(input.and_then(|m| m.get("bg_image"))),
        "bg_overlay_opacity": clamp_f64(input.and_then(|m| m.get("bg_overlay_opacity")), 0.0, 0.95, 0.4),
        "card_bg": sanitize_color(input.and_then(|m| m.get("card_bg")), "rgba(18, 20, 28, 0.78)"),
        "card_border": sanitize_color(input.and_then(|m| m.get("card_border")), "rgba(255, 255, 255, 0.1)"),
        "text_primary": sanitize_color(input.and_then(|m| m.get("text_primary")), "#f0f0f2"),
        "text_secondary": sanitize_color(input.and_then(|m| m.get("text_secondary")), "#a0a6b5"),
        "font_family": font,
        "custom_font": sanitize_font_name(input.and_then(|m| m.get("custom_font"))),
        "border_radius": clamp_i64(input.and_then(|m| m.get("border_radius")), 0, 48, 12),
        "glass_blur": clamp_i64(input.and_then(|m| m.get("glass_blur")), 0, 32, 14),
        "sidebar_bg": sanitize_color(input.and_then(|m| m.get("sidebar_bg")), "rgba(14, 16, 22, 0.82)"),
        "sidebar_width": clamp_i64(input.and_then(|m| m.get("sidebar_width")), 48, 140, 72),
        "sidebar_position": sidebar_position,
        "splash": splash,
        "splash_i18n": splash_i18n,
        "splash_author": splash_author,
        "splash_author_i18n": splash_author_i18n,
    })
}

fn sanitize_page_elements(
    incoming: Option<&Vec<Value>>,
    protected_defs: &[(&str, bool)],
    allow_system: bool,
) -> Vec<Value> {
    let mut out = Vec::new();
    let mut seen = std::collections::HashSet::new();
    let mut custom_count = 0usize;

    if let Some(items) = incoming {
        for item in items {
            let Some(map) = item.as_object() else { continue };
            let id = sanitize_id(map.get("id").and_then(|v| v.as_str()).unwrap_or(""));
            if id.is_empty() || seen.contains(&id) {
                continue;
            }

            if allow_system {
                if let Some(&(_, hideable)) = protected_defs.iter().find(|(pid, _)| *pid == id) {
                    seen.insert(id.clone());
                    let visible = if hideable {
                        map.get("visible").and_then(|v| v.as_bool()).unwrap_or(true)
                    } else {
                        true
                    };
                    out.push(json!({
                        "id": id,
                        "type": "system",
                        "label": sanitize_plain_text(map.get("label").and_then(|v| v.as_str()).unwrap_or(&id), MAX_LABEL_LENGTH),
                        "protected": true,
                        "hideable": hideable,
                        "visible": visible,
                        "text": sanitize_plain_text(map.get("text").and_then(|v| v.as_str()).unwrap_or(""), MAX_LABEL_LENGTH),
                        "text_i18n": sanitize_i18n_map(map.get("text_i18n").and_then(|v| v.as_object()), MAX_LABEL_LENGTH),
                        "layout": sanitize_layout(map.get("layout").and_then(|v| v.as_object()), true),
                        "style": sanitize_style(map.get("style").and_then(|v| v.as_object())),
                        "content": sanitize_content(map.get("content").and_then(|v| v.as_object()), "system"),
                    }));
                    continue;
                }
            }

            if custom_count >= MAX_ELEMENTS_PER_PAGE {
                continue;
            }

            let elem_type = map
                .get("type")
                .and_then(|v| v.as_str())
                .map(|s| s.trim().to_ascii_lowercase())
                .unwrap_or_default();

            if !ALLOWED_CUSTOM_TYPES.contains(&elem_type.as_str()) {
                continue;
            }

            seen.insert(id.clone());
            custom_count += 1;
            out.push(json!({
                "id": id,
                "type": elem_type,
                "label": sanitize_plain_text(map.get("label").and_then(|v| v.as_str()).unwrap_or(&elem_type), MAX_LABEL_LENGTH),
                "protected": false,
                "hideable": true,
                "visible": map.get("visible").and_then(|v| v.as_bool()).unwrap_or(true),
                "text": sanitize_plain_text(map.get("text").and_then(|v| v.as_str()).unwrap_or(""), MAX_TEXT_LENGTH),
                "text_i18n": sanitize_i18n_map(map.get("text_i18n").and_then(|v| v.as_object()), MAX_TEXT_LENGTH),
                "layout": sanitize_layout(map.get("layout").and_then(|v| v.as_object()), allow_system),
                "style": sanitize_style(map.get("style").and_then(|v| v.as_object())),
                "content": sanitize_content(map.get("content").and_then(|v| v.as_object()), &elem_type),
            }));
        }
    }

    if allow_system {
        for &(pid, hideable) in protected_defs {
            if !seen.contains(pid) {
                out.push(json!({
                    "id": pid,
                    "type": "system",
                    "label": pid,
                    "protected": true,
                    "hideable": hideable,
                    "visible": true,
                    "text": "",
                    "text_i18n": json!({}),
                    "layout": sanitize_layout(None, true),
                    "style": sanitize_style(None),
                    "content": sanitize_content(None, "system"),
                }));
            }
        }
    }

    out
}

fn sanitize_custom_pages(incoming: Option<&Vec<Value>>) -> Vec<Value> {
    let Some(items) = incoming else {
        return Vec::new();
    };

    let mut pages = Vec::new();
    let mut seen = std::collections::HashSet::new();

    for item in items {
        if pages.len() >= MAX_CUSTOM_PAGES {
            break;
        }
        let Some(map) = item.as_object() else { continue };
        let id = sanitize_id(map.get("id").and_then(|v| v.as_str()).unwrap_or(""));
        if id.is_empty() || matches!(id.as_str(), "home" | "login" | "settings") || seen.contains(&id) {
            continue;
        }
        seen.insert(id.clone());

        let icon = map
            .get("icon")
            .and_then(|v| v.as_str())
            .filter(|i| ALLOWED_ICONS.contains(i))
            .unwrap_or("file-text");

        let title = sanitize_plain_text(map.get("title").and_then(|v| v.as_str()).unwrap_or("Page"), 60);

        pages.push(json!({
            "id": id,
            "title": if title.is_empty() { "Page".to_string() } else { title },
            "title_i18n": sanitize_i18n_map(map.get("title_i18n").and_then(|v| v.as_object()), 60),
            "icon": icon,
            "order": clamp_i64(map.get("order"), 0, 99, pages.len() as i64),
            "bg_color": sanitize_color(map.get("bg_color"), ""),
            "bg_image": sanitize_url(map.get("bg_image")),
            "elements": sanitize_page_elements(map.get("elements").and_then(|v| v.as_array()), &[], false),
        }));
    }

    pages
}

fn sanitize_layout(input: Option<&Map<String, Value>>, is_system: bool) -> Value {
    let default_mode = if is_system { "default" } else { "flow" };
    let mode = match input.and_then(|m| m.get("mode")).and_then(|v| v.as_str()) {
        Some("free") => "free",
        Some("flow") if !is_system => "flow",
        Some("default") if is_system => "default",
        _ => default_mode,
    };

    let align = input
        .and_then(|m| m.get("align"))
        .and_then(|v| v.as_str())
        .filter(|a| ALLOWED_ALIGNS.contains(a))
        .unwrap_or("left");

    json!({
        "mode": mode,
        "x": clamp_f64(input.and_then(|m| m.get("x")), 0.0, 97.5, 10.0),
        "y": clamp_f64(input.and_then(|m| m.get("y")), 0.0, 97.0, 10.0),
        "w": clamp_f64(input.and_then(|m| m.get("w")), 2.5, 100.0, 30.0),
        "h": clamp_f64(input.and_then(|m| m.get("h")), 3.0, 100.0, 15.0),
        "z": clamp_i64(input.and_then(|m| m.get("z")), 1, 100, 5),
        "order": clamp_i64(input.and_then(|m| m.get("order")), 0, 200, 0),
        "align": align,
    })
}

fn sanitize_style(input: Option<&Map<String, Value>>) -> Value {
    let font = input
        .and_then(|m| m.get("font_family"))
        .and_then(|v| v.as_str())
        .filter(|f| *f == "" || ALLOWED_FONTS.contains(f))
        .unwrap_or("");
    let weight = input
        .and_then(|m| m.get("font_weight"))
        .and_then(|v| v.as_str())
        .filter(|w| ALLOWED_WEIGHTS.contains(w))
        .unwrap_or("");
    let shadow = input
        .and_then(|m| m.get("shadow"))
        .and_then(|v| v.as_str())
        .filter(|s| ALLOWED_SHADOWS.contains(s))
        .unwrap_or("");

    let radius = input
        .and_then(|m| m.get("radius"))
        .and_then(|v| v.as_i64())
        .map(|v| v.clamp(0, 64));
    let font_size = input
        .and_then(|m| m.get("font_size"))
        .and_then(|v| v.as_i64())
        .map(|v| v.clamp(10, 72));
    let padding = input
        .and_then(|m| m.get("padding"))
        .and_then(|v| v.as_i64())
        .map(|v| v.clamp(0, 64));
    let blur = input
        .and_then(|m| m.get("blur"))
        .and_then(|v| v.as_i64())
        .map(|v| v.clamp(0, 32));

    let hover_shadow = input
        .and_then(|m| m.get("hover_shadow"))
        .and_then(|v| v.as_str())
        .filter(|s| ALLOWED_SHADOWS.contains(s))
        .unwrap_or("");
    let active_shadow = input
        .and_then(|m| m.get("active_shadow"))
        .and_then(|v| v.as_str())
        .filter(|s| ALLOWED_SHADOWS.contains(s))
        .unwrap_or("");
    let icon_size = input
        .and_then(|m| m.get("icon_size"))
        .and_then(|v| v.as_i64())
        .map(|v| v.clamp(10, 64));

    json!({
        "bg": sanitize_color(input.and_then(|m| m.get("bg")), ""),
        "color": sanitize_color(input.and_then(|m| m.get("color")), ""),
        "border_color": sanitize_color(input.and_then(|m| m.get("border_color")), ""),
        "border_width": clamp_i64(input.and_then(|m| m.get("border_width")), 0, 12, 0),
        "radius": radius,
        "font_family": font,
        "font_size": font_size,
        "font_weight": weight,
        "opacity": clamp_f64(input.and_then(|m| m.get("opacity")), 0.1, 1.0, 1.0),
        "padding": padding,
        "blur": blur,
        "shadow": shadow,
        "hover_bg": sanitize_color(input.and_then(|m| m.get("hover_bg")), ""),
        "hover_color": sanitize_color(input.and_then(|m| m.get("hover_color")), ""),
        "hover_border_color": sanitize_color(input.and_then(|m| m.get("hover_border_color")), ""),
        "hover_shadow": hover_shadow,
        "active_bg": sanitize_color(input.and_then(|m| m.get("active_bg")), ""),
        "active_color": sanitize_color(input.and_then(|m| m.get("active_color")), ""),
        "active_border_color": sanitize_color(input.and_then(|m| m.get("active_border_color")), ""),
        "active_shadow": active_shadow,
        "placeholder_color": sanitize_color(input.and_then(|m| m.get("placeholder_color")), ""),
        "icon_color": sanitize_color(input.and_then(|m| m.get("icon_color")), ""),
        "icon_size": icon_size,
        "custom_font": sanitize_font_name(input.and_then(|m| m.get("custom_font"))),
    })
}

fn sanitize_font_name(value: Option<&Value>) -> String {
    let raw = match value.and_then(|v| v.as_str()) {
        Some(s) => s,
        None => return String::new(),
    };
    let clean: String = raw
        .split_whitespace()
        .collect::<Vec<&str>>()
        .join(" ");
    if clean.len() < 2 || clean.len() > 48 {
        return String::new();
    }
    if clean.chars().all(|c| c.is_ascii_alphanumeric() || c == ' ') {
        clean
    } else {
        String::new()
    }
}

fn sanitize_account_card(input: &Map<String, Value>) -> Value {
    let del_icon = input
        .get("delete_icon")
        .and_then(|v| v.as_str())
        .filter(|i| *i == "" || ALLOWED_ICONS.contains(i))
        .unwrap_or("");
    let card_radius = input
        .get("card_radius")
        .and_then(|v| v.as_i64())
        .map(|v| v.clamp(0, 48));

    json!({
        "show_avatar": input.get("show_avatar").and_then(|v| v.as_bool()).unwrap_or(true),
        "show_name": input.get("show_name").and_then(|v| v.as_bool()).unwrap_or(true),
        "show_uuid": input.get("show_uuid").and_then(|v| v.as_bool()).unwrap_or(true),
        "show_badge": input.get("show_badge").and_then(|v| v.as_bool()).unwrap_or(true),
        "show_delete": input.get("show_delete").and_then(|v| v.as_bool()).unwrap_or(true),
        "avatar_size": clamp_i64(input.get("avatar_size"), 24, 72, 50),
        "avatar_radius": clamp_i64(input.get("avatar_radius"), 0, 36, 10),
        "card_bg": sanitize_color(input.get("card_bg"), ""),
        "card_border": sanitize_color(input.get("card_border"), ""),
        "card_radius": card_radius,
        "card_height": clamp_i64(input.get("card_height"), 52, 120, 80),
        "gap": clamp_i64(input.get("gap"), 4, 32, 12),
        "name_color": sanitize_color(input.get("name_color"), ""),
        "uuid_color": sanitize_color(input.get("uuid_color"), ""),
        "delete_bg": sanitize_color(input.get("delete_bg"), ""),
        "delete_border": sanitize_color(input.get("delete_border"), ""),
        "delete_color": sanitize_color(input.get("delete_color"), ""),
        "delete_icon": del_icon,
        "delete_icon_url": sanitize_url(input.get("delete_icon_url")),
        "badge_az_bg": sanitize_color(input.get("badge_az_bg"), ""),
        "badge_az_color": sanitize_color(input.get("badge_az_color"), ""),
        "badge_ms_bg": sanitize_color(input.get("badge_ms_bg"), ""),
        "badge_ms_color": sanitize_color(input.get("badge_ms_color"), ""),
    })
}

fn sanitize_content(input: Option<&Map<String, Value>>, elem_type: &str) -> Value {
    let mut url = sanitize_url(input.and_then(|m| m.get("url")));
    let mut video_kind = match input.and_then(|m| m.get("video_kind")).and_then(|v| v.as_str()) {
        Some("direct") => "direct",
        _ => "youtube",
    };

    if elem_type == "video" && !url.is_empty() {
        if let Some(yt_id) = extract_youtube_id(&url) {
            video_kind = "youtube";
            url = format!("https://www.youtube.com/watch?v={yt_id}");
        } else {
            let lower = url.to_ascii_lowercase();
            let path_part = lower.split('?').next().unwrap_or(&lower);
            if path_part.ends_with(".mp4") || path_part.ends_with(".webm") || path_part.ends_with(".ogg") {
                video_kind = "direct";
            } else {
                url.clear();
            }
        }
    }

    let action_type = match input.and_then(|m| m.get("action_type")).and_then(|v| v.as_str()) {
        Some("page") => "page",
        Some("home") => "home",
        _ => "url",
    };

    let action_target = match action_type {
        "url" => sanitize_url(input.and_then(|m| m.get("action_target"))),
        "page" => sanitize_id(
            input
                .and_then(|m| m.get("action_target"))
                .and_then(|v| v.as_str())
                .unwrap_or(""),
        ),
        _ => "home".to_string(),
    };

    let object_fit = match input.and_then(|m| m.get("object_fit")).and_then(|v| v.as_str()) {
        Some("contain") => "contain",
        _ => "cover",
    };

    let icon = input
        .and_then(|m| m.get("icon"))
        .and_then(|v| v.as_str())
        .filter(|i| *i == "" || ALLOWED_ICONS.contains(i))
        .unwrap_or("");
    let icon_url = sanitize_url(input.and_then(|m| m.get("icon_url")));
    let icon_mode = input
        .and_then(|m| m.get("icon_mode"))
        .and_then(|v| v.as_str())
        .filter(|m| ALLOWED_ICON_MODES.contains(m))
        .unwrap_or("default");
    let menu_dir = input
        .and_then(|m| m.get("menu_dir"))
        .and_then(|v| v.as_str())
        .filter(|d| ALLOWED_DROPDOWN_DIRS.contains(d))
        .unwrap_or("auto");
    let menu_items = if elem_type == "dropdown" {
        sanitize_menu_items(input.and_then(|m| m.get("menu_items")).and_then(|v| v.as_array()))
    } else {
        Vec::new()
    };

    let tooltip = sanitize_plain_text(
        input.and_then(|m| m.get("tooltip")).and_then(|v| v.as_str()).unwrap_or(""),
        200,
    );
    let scroll = input
        .and_then(|m| m.get("scroll"))
        .and_then(|v| v.as_bool())
        .unwrap_or(true);
    let scroll_speed = clamp_i64(input.and_then(|m| m.get("scroll_speed")), 5, 60, 18);
    let popover = input
        .and_then(|m| m.get("popover"))
        .and_then(|v| v.as_object())
        .map(sanitize_popover);
    let account_card = input
        .and_then(|m| m.get("account_card"))
        .and_then(|v| v.as_object())
        .map(sanitize_account_card);

    json!({
        "subtitle": sanitize_plain_text(input.and_then(|m| m.get("subtitle")).and_then(|v| v.as_str()).unwrap_or(""), 300),
        "subtitle_i18n": sanitize_i18n_map(input.and_then(|m| m.get("subtitle_i18n")).and_then(|v| v.as_object()), 300),
        "body": sanitize_plain_text(input.and_then(|m| m.get("body")).and_then(|v| v.as_str()).unwrap_or(""), MAX_TEXT_LENGTH),
        "body_i18n": sanitize_i18n_map(input.and_then(|m| m.get("body_i18n")).and_then(|v| v.as_object()), MAX_TEXT_LENGTH),
        "url": url,
        "alt": sanitize_plain_text(input.and_then(|m| m.get("alt")).and_then(|v| v.as_str()).unwrap_or(""), 200),
        "object_fit": object_fit,
        "video_kind": video_kind,
        "action_type": action_type,
        "action_target": action_target,
        "icon": icon,
        "icon_url": icon_url,
        "icon_mode": icon_mode,
        "tooltip": tooltip,
        "tooltip_i18n": sanitize_i18n_map(input.and_then(|m| m.get("tooltip_i18n")).and_then(|v| v.as_object()), 200),
        "placeholder": sanitize_plain_text(input.and_then(|m| m.get("placeholder")).and_then(|v| v.as_str()).unwrap_or(""), 120),
        "placeholder_i18n": sanitize_i18n_map(input.and_then(|m| m.get("placeholder_i18n")).and_then(|v| v.as_object()), 120),
        "scroll": scroll,
        "scroll_speed": scroll_speed,
        "menu_dir": menu_dir,
        "menu_items": menu_items,
        "popover": popover,
        "account_card": account_card,
    })
}

fn sanitize_popover(input: &Map<String, Value>) -> Value {
    let radius = input
        .get("radius")
        .and_then(|v| v.as_i64())
        .map(|v| v.clamp(0, 32));
    json!({
        "header_text": sanitize_plain_text(input.get("header_text").and_then(|v| v.as_str()).unwrap_or(""), 80),
        "header_text_i18n": sanitize_i18n_map(input.get("header_text_i18n").and_then(|v| v.as_object()), 80),
        "width": clamp_i64(input.get("width"), 200, 460, 290),
        "bg": sanitize_color(input.get("bg"), ""),
        "border_color": sanitize_color(input.get("border_color"), ""),
        "radius": radius,
        "card_bg": sanitize_color(input.get("card_bg"), ""),
        "card_border": sanitize_color(input.get("card_border"), ""),
        "active_bg": sanitize_color(input.get("active_bg"), ""),
        "active_border": sanitize_color(input.get("active_border"), ""),
        "icon_bg": sanitize_color(input.get("icon_bg"), ""),
        "pill_bg": sanitize_color(input.get("pill_bg"), ""),
        "pill_color": sanitize_color(input.get("pill_color"), ""),
        "dot_color": sanitize_color(input.get("dot_color"), ""),
        "title_color": sanitize_color(input.get("title_color"), ""),
        "show_header": input.get("show_header").and_then(|v| v.as_bool()).unwrap_or(true),
        "show_icon": input.get("show_icon").and_then(|v| v.as_bool()).unwrap_or(true),
        "show_desc": input.get("show_desc").and_then(|v| v.as_bool()).unwrap_or(true),
        "show_version": input.get("show_version").and_then(|v| v.as_bool()).unwrap_or(true),
        "show_loader": input.get("show_loader").and_then(|v| v.as_bool()).unwrap_or(true),
        "show_dot": input.get("show_dot").and_then(|v| v.as_bool()).unwrap_or(true),
    })
}

fn default_languages() -> Vec<Value> {
    vec![
        json!({ "code": "fr", "name": "Français" }),
        json!({ "code": "en", "name": "English" }),
        json!({ "code": "es", "name": "Español" }),
        json!({ "code": "de", "name": "Deutsch" }),
        json!({ "code": "ru", "name": "Русский" }),
    ]
}

fn sanitize_lang_code(raw: &str) -> String {
    let clean = raw.trim().replace('_', "-").to_ascii_lowercase();
    let bytes = clean.as_bytes();
    if bytes.len() == 2 && bytes.iter().all(|b| b.is_ascii_lowercase()) {
        return clean;
    }
    if bytes.len() == 5
        && bytes[0..2].iter().all(|b| b.is_ascii_lowercase())
        && bytes[2] == b'-'
        && bytes[3..5].iter().all(|b| b.is_ascii_lowercase())
    {
        return clean;
    }
    String::new()
}

fn sanitize_languages(incoming: Option<&Vec<Value>>) -> Vec<Value> {
    let Some(items) = incoming else {
        return default_languages();
    };
    let mut out = Vec::new();
    let mut seen = std::collections::HashSet::new();
    for raw in items {
        if out.len() >= MAX_LANGUAGES {
            break;
        }
        let Some(map) = raw.as_object() else { continue };
        let code = sanitize_lang_code(map.get("code").and_then(|v| v.as_str()).unwrap_or(""));
        if code.is_empty() || seen.contains(&code) {
            continue;
        }
        seen.insert(code.clone());
        let name_raw = sanitize_plain_text(map.get("name").and_then(|v| v.as_str()).unwrap_or(""), 40);
        let name = if name_raw.is_empty() { code.to_ascii_uppercase() } else { name_raw };
        out.push(json!({ "code": code, "name": name }));
    }
    if out.is_empty() { default_languages() } else { out }
}

fn sanitize_i18n_map(incoming: Option<&Map<String, Value>>, max_len: usize) -> Value {
    let Some(map) = incoming else {
        return json!({});
    };
    let mut out = Map::new();
    for (k, v) in map {
        if out.len() >= MAX_LANGUAGES {
            break;
        }
        let code = sanitize_lang_code(k);
        if code.is_empty() {
            continue;
        }
        if let Some(s) = v.as_str() {
            let clean = sanitize_plain_text(s, max_len);
            if !clean.is_empty() {
                out.insert(code, Value::String(clean));
            }
        }
    }
    Value::Object(out)
}

fn sanitize_launcher_strings(incoming: Option<&Map<String, Value>>) -> Value {
    let Some(map) = incoming else {
        return json!({});
    };
    let mut out = Map::new();
    for (lang_key, entries_val) in map {
        if out.len() >= MAX_LANGUAGES {
            break;
        }
        let code = sanitize_lang_code(lang_key);
        let Some(entries) = entries_val.as_object() else { continue };
        if code.is_empty() {
            continue;
        }
        let mut clean_entries = Map::new();
        for (str_key, val) in entries {
            if clean_entries.len() >= MAX_STRING_OVERRIDES {
                break;
            }
            let sk = sanitize_id(str_key);
            if let Some(s) = val.as_str() {
                let text = sanitize_plain_text(s, 300);
                if !sk.is_empty() && !text.is_empty() {
                    clean_entries.insert(sk, Value::String(text));
                }
            }
        }
        if !clean_entries.is_empty() {
            out.insert(code, Value::Object(clean_entries));
        }
    }
    Value::Object(out)
}

fn sanitize_menu_items(incoming: Option<&Vec<Value>>) -> Vec<Value> {
    let Some(items) = incoming else {
        return Vec::new();
    };
    let mut out = Vec::new();
    let mut seen = std::collections::HashSet::new();
    for raw in items {
        if out.len() >= MAX_MENU_ITEMS {
            break;
        }
        let Some(map) = raw.as_object() else { continue };
        let mut id = sanitize_id(map.get("id").and_then(|v| v.as_str()).unwrap_or(""));
        if id.is_empty() || seen.contains(&id) {
            id = format!("mi_{}", out.len() + 1);
            while seen.contains(&id) {
                id.push_str("_x");
            }
        }
        seen.insert(id.clone());

        let label_raw = sanitize_plain_text(map.get("label").and_then(|v| v.as_str()).unwrap_or("Lien"), 80);
        let label = if label_raw.is_empty() { "Lien".to_string() } else { label_raw };
        let label_i18n = sanitize_i18n_map(map.get("label_i18n").and_then(|v| v.as_object()), 80);
        let icon = map
            .get("icon")
            .and_then(|v| v.as_str())
            .filter(|i| *i == "" || ALLOWED_ICONS.contains(i))
            .unwrap_or("");
        let icon_url = sanitize_url(map.get("icon_url"));

        let action_type = match map.get("action_type").and_then(|v| v.as_str()) {
            Some("page") => "page",
            Some("home") => "home",
            _ => "url",
        };
        let action_target = match action_type {
            "url" => sanitize_url(map.get("action_target")),
            "page" => sanitize_id(map.get("action_target").and_then(|v| v.as_str()).unwrap_or("")),
            _ => "home".to_string(),
        };

        out.push(json!({
            "id": id,
            "label": label,
            "label_i18n": label_i18n,
            "icon": icon,
            "icon_url": icon_url,
            "action_type": action_type,
            "action_target": action_target,
        }));
    }
    out
}

fn sanitize_id(raw: &str) -> String {
    raw.trim()
        .to_ascii_lowercase()
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '_' || c == '-' {
                c
            } else {
                '_'
            }
        })
        .collect::<String>()
        .trim_matches(|c| c == '_' || c == '-')
        .chars()
        .take(64)
        .collect()
}

fn sanitize_plain_text(raw: &str, max_len: usize) -> String {
    let cleaned = raw.replace('\0', "");
    // Strip HTML tags cleanly (e.g. "<b>bold</b>" -> "bold") without mangling standalone "<" comparisons.
    let mut out = String::with_capacity(cleaned.len());
    let chars: Vec<char> = cleaned.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        if chars[i] == '<' {
            let next = chars.get(i + 1).copied();
            let looks_like_tag = matches!(next, Some(c) if c.is_ascii_alphabetic() || c == '/' || c == '!' || c == '?');
            if looks_like_tag {
                if let Some(rel_end) = chars[i + 1..].iter().position(|&c| c == '>') {
                    i += rel_end + 2;
                    continue;
                }
            }
        }
        out.push(chars[i]);
        i += 1;
    }
    out.trim().chars().take(max_len).collect()
}

fn sanitize_color(val: Option<&Value>, fallback: &str) -> String {
    let Some(raw) = val.and_then(|v| v.as_str()) else {
        return fallback.to_string();
    };
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    if let Some(hex) = trimmed.strip_prefix('#') {
        if matches!(hex.len(), 3 | 6 | 8) && hex.chars().all(|c| c.is_ascii_hexdigit()) {
            return trimmed.to_ascii_lowercase();
        }
    }
    let lower = trimmed.to_ascii_lowercase();
    if (lower.starts_with("rgb(") || lower.starts_with("rgba("))
        && lower.ends_with(')')
        && lower
            .chars()
            .all(|c| c.is_ascii_digit() || "rgba(),. ".contains(c))
    {
        return trimmed.to_string();
    }
    fallback.to_string()
}

pub fn sanitize_url(val: Option<&Value>) -> String {
    let Some(raw) = val.and_then(|v| v.as_str()) else {
        return String::new();
    };
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > MAX_URL_LENGTH {
        return String::new();
    }
    if trimmed
        .chars()
        .any(|c| c.is_control() || matches!(c, '"' | '\'' | '<' | '>' | '`' | '\\' | '(' | ')'))
    {
        return String::new();
    }
    let Ok(parsed) = Url::parse(trimmed) else {
        return String::new();
    };
    if !matches!(parsed.scheme(), "http" | "https") || parsed.host_str().is_none() {
        return String::new();
    }
    trimmed.to_string()
}

fn extract_youtube_id(raw: &str) -> Option<String> {
    let parsed = Url::parse(raw).ok()?;
    let host = parsed.host_str()?.to_ascii_lowercase();
    let candidate = if host == "youtu.be" {
        parsed
            .path()
            .trim_start_matches('/')
            .split('/')
            .next()
            .unwrap_or("")
            .to_string()
    } else if host.contains("youtube.com") || host.contains("youtube-nocookie.com") {
        if let Some(v) = parsed.query_pairs().find(|(k, _)| k == "v").map(|(_, v)| v.to_string()) {
            v
        } else if let Some(rest) = parsed.path().strip_prefix("/shorts/") {
            rest.split('/').next().unwrap_or("").to_string()
        } else if let Some(rest) = parsed.path().strip_prefix("/embed/") {
            rest.split('/').next().unwrap_or("").to_string()
        } else {
            return None;
        }
    } else {
        return None;
    };

    if candidate.len() == 11
        && candidate
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
    {
        Some(candidate)
    } else {
        None
    }
}

fn clamp_f64(val: Option<&Value>, min: f64, max: f64, fallback: f64) -> f64 {
    let n = val.and_then(|v| v.as_f64()).unwrap_or(fallback);
    if !n.is_finite() {
        return fallback;
    }
    (n.clamp(min, max) * 100.0).round() / 100.0
}

fn clamp_i64(val: Option<&Value>, min: i64, max: i64, fallback: i64) -> i64 {
    val.and_then(|v| v.as_i64())
        .or_else(|| val.and_then(|v| v.as_f64()).map(|f| f.round() as i64))
        .unwrap_or(fallback)
        .clamp(min, max)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sanitize_ui_layout_blocks_xss_and_protects_elements() {
        let dirty = json!({
            "version": 1,
            "preset_name": "<script>alert(1)</script>Mon Preset",
            "theme": {
                "accent_color": "javascript:alert(1)",
                "font_family": "EvilFont",
                "bg_image": "javascript:alert(1)",
                "sidebar_position": "right"
            },
            "elements": {
                "home": [
                    {
                        "id": "play_button",
                        "type": "system",
                        "visible": false,
                        "text": "<b>JOUER</b>",
                        "layout": { "mode": "free", "x": 999, "y": -50, "w": 2, "h": 200 }
                    },
                    {
                        "id": "bad_script",
                        "type": "script",
                        "text": "alert(1)"
                    }
                ],
                "login": []
            },
            "custom_pages": [
                {
                    "id": "home",
                    "title": "Override forbidden",
                    "icon": "book",
                    "elements": []
                },
                {
                    "id": "rules",
                    "title": "Règles",
                    "icon": "invalid_icon",
                    "elements": [
                        {
                            "id": "vid_bad",
                            "type": "video",
                            "content": { "url": "https://evil.example/embed.html" }
                        },
                        {
                            "id": "vid_yt",
                            "type": "video",
                            "content": { "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ" }
                        }
                    ]
                }
            ]
        });

        let clean = sanitize_optional(Some(&dirty)).expect("layout should be valid");
        assert_eq!(clean["theme"]["accent_color"], "#00bd7a");
        assert_eq!(clean["theme"]["font_family"], "Poppins");
        assert_eq!(clean["theme"]["bg_image"], "");
        assert_eq!(clean["theme"]["sidebar_position"], "right");

        let home = clean["elements"]["home"].as_array().unwrap();
        let play = home.iter().find(|e| e["id"] == "play_button").unwrap();
        assert_eq!(play["visible"], true, "non-hideable play button stays visible");
        assert_eq!(play["layout"]["x"], 97.5);
        assert_eq!(play["layout"]["y"], 0.0);
        assert_eq!(play["layout"]["w"], 2.5);
        assert_eq!(play["layout"]["h"], 100.0);
        assert!(!home.iter().any(|e| e["id"] == "bad_script"));
        assert!(home.iter().any(|e| e["id"] == "settings_button"));

        let pages = clean["custom_pages"].as_array().unwrap();
        assert_eq!(pages.len(), 1);
        assert_eq!(pages[0]["id"], "rules");
        assert_eq!(pages[0]["icon"], "file-text");
        assert_eq!(pages[0]["elements"][0]["content"]["url"], "");
        assert_eq!(pages[0]["elements"][1]["content"]["url"], "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
        assert_eq!(pages[0]["elements"][1]["content"]["video_kind"], "youtube");
    }

    #[test]
    fn test_sanitize_ui_layout_icons_dropdown_and_no_sidebar() {
        let payload = json!({
            "version": 1,
            "explicit_nav": true,
            "preset_name": "Free Studio",
            "theme": {
                "sidebar_position": "none",
                "sidebar_width": 64
            },
            "elements": {
                "home": [
                    {
                        "id": "play_button",
                        "type": "system",
                        "text": "Jouer",
                        "content": {
                            "icon": "rocket_invalid",
                            "icon_url": "javascript:alert(1)",
                            "icon_mode": "both"
                        },
                        "layout": { "mode": "free", "x": 45.0, "y": 50.0, "w": 10.0, "h": 7.0 }
                    },
                    {
                        "id": "menu_links",
                        "type": "dropdown",
                        "label": "Liens",
                        "text": "Liens",
                        "content": {
                            "icon": "menu",
                            "icon_mode": "both",
                            "menu_dir": "up",
                            "menu_items": [
                                { "id": "ok", "label": "Site", "icon": "globe", "action_type": "url", "action_target": "https://example.com" },
                                { "id": "xss", "label": "<b>Bad</b>", "icon": "bad", "action_type": "url", "action_target": "javascript:alert(1)" }
                            ]
                        },
                        "layout": { "mode": "free", "x": 10.0, "y": 80.0, "w": 12.0, "h": 7.0 }
                    }
                ],
                "login": []
            },
            "custom_pages": []
        });

        let clean = sanitize_optional(Some(&payload)).expect("valid payload");
        assert_eq!(clean["explicit_nav"], true);
        assert_eq!(clean["theme"]["sidebar_position"], "none");
        let home = clean["elements"]["home"].as_array().unwrap();
        let play = home.iter().find(|e| e["id"] == "play_button").unwrap();
        assert_eq!(play["content"]["icon"], "");
        assert_eq!(play["content"]["icon_url"], "");
        assert_eq!(play["content"]["icon_mode"], "both");

        let menu = home.iter().find(|e| e["id"] == "menu_links").unwrap();
        assert_eq!(menu["type"], "dropdown");
        assert_eq!(menu["content"]["menu_dir"], "up");
        let items = menu["content"]["menu_items"].as_array().unwrap();
        assert_eq!(items.len(), 2);
        assert_eq!(items[0]["action_target"], "https://example.com");
        assert_eq!(items[1]["label"], "Bad");
        assert_eq!(items[1]["icon"], "");
        assert_eq!(items[1]["action_target"], "");
    }

    #[test]
    fn test_sanitize_ui_layout_v3_settings_advert_popover_tooltip_splash() {
        let payload = json!({
            "version": 1,
            "explicit_nav": true,
            "preset_name": "Studio v3",
            "theme": {
                "splash": "<b>Bienvenue</b>",
                "splash_author": "CentralCorp"
            },
            "elements": {
                "home": [
                    {
                        "id": "instance_selector",
                        "type": "system",
                        "content": {
                            "tooltip": "<b>Choisir</b>",
                            "popover": {
                                "header_text": "Serveurs",
                                "width": 999,
                                "bg": "javascript:alert(1)",
                                "card_bg": "#111827",
                                "show_desc": false
                            }
                        }
                    },
                    {
                        "id": "adv_1",
                        "type": "advert",
                        "text": "Événement ce soir !",
                        "content": {
                            "scroll": true,
                            "scroll_speed": 2,
                            "tooltip": "Annonce"
                        },
                        "layout": { "mode": "free", "x": 6.0, "y": 90.0, "w": 92.0, "h": 5.0 }
                    }
                ],
                "login": [],
                "settings": [
                    {
                        "id": "settings_save_tab",
                        "type": "system",
                        "visible": false,
                        "content": {
                            "icon": "save",
                            "icon_mode": "both",
                            "tooltip": "Sauvegarder"
                        }
                    },
                    {
                        "id": "settings_mods_tab",
                        "type": "system",
                        "visible": false
                    }
                ]
            },
            "custom_pages": []
        });

        let clean = sanitize_optional(Some(&payload)).expect("valid v3 payload");
        assert_eq!(clean["theme"]["splash"], "Bienvenue");
        assert_eq!(clean["theme"]["splash_author"], "CentralCorp");

        let home = clean["elements"]["home"].as_array().unwrap();
        let inst = home.iter().find(|e| e["id"] == "instance_selector").unwrap();
        assert_eq!(inst["content"]["tooltip"], "Choisir");
        assert_eq!(inst["content"]["popover"]["header_text"], "Serveurs");
        assert_eq!(inst["content"]["popover"]["width"], 460);
        assert_eq!(inst["content"]["popover"]["bg"], "");
        assert_eq!(inst["content"]["popover"]["card_bg"], "#111827");
        assert_eq!(inst["content"]["popover"]["show_desc"], false);

        let adv = home.iter().find(|e| e["id"] == "adv_1").unwrap();
        assert_eq!(adv["type"], "advert");
        assert_eq!(adv["content"]["scroll"], true);
        assert_eq!(adv["content"]["scroll_speed"], 5);
        assert_eq!(adv["content"]["tooltip"], "Annonce");

        assert!(!home.iter().any(|e| e["id"] == "advert_banner"));
        assert!(!home.iter().any(|e| e["id"] == "video_widget"));

        let settings = clean["elements"]["settings"].as_array().unwrap();
        let save_tab = settings.iter().find(|e| e["id"] == "settings_save_tab").unwrap();
        assert_eq!(save_tab["visible"], true, "settings_save_tab is non-hideable");
        assert_eq!(save_tab["content"]["icon"], "save");
        assert_eq!(save_tab["content"]["tooltip"], "Sauvegarder");

        let mods_tab = settings.iter().find(|e| e["id"] == "settings_mods_tab").unwrap();
        assert_eq!(mods_tab["visible"], false, "settings_mods_tab is hideable");
        assert!(settings.iter().any(|e| e["id"] == "settings_accounts_panel"));
    }

    #[test]
    fn test_sanitize_ui_layout_v4_backdrop_languages_settings_login() {
        let payload = json!({
            "version": 1,
            "explicit_nav": true,
            "preset_name": "Studio v4",
            "default_language": "fr_FR",
            "languages": [
                { "code": "fr", "name": "Français" },
                { "code": "jp", "name": "<b>日本語</b>" },
                { "code": "invalid!!", "name": "Bad" }
            ],
            "launcher_strings": {
                "fr": { "play": "Jouer !", "bad key!": "x" },
                "jp": { "play": "<script>x</script>プレイ" }
            },
            "theme": {
                "bg_image": "https://cdn.example.com/bg.png",
                "splash": "Bienvenue",
                "splash_i18n": { "en": "Welcome", "jp": "ようこそ" },
                "splash_author_i18n": { "en": "<b>Admin</b>" }
            },
            "elements": {
                "home": [
                    {
                        "id": "custom_nav_bg",
                        "type": "backdrop",
                        "label": "Custom Navbar",
                        "layout": { "mode": "free", "x": 2.0, "y": 4.0, "w": 8.0, "h": 90.0, "z": 2 }
                    }
                ],
                "login": [
                    {
                        "id": "login_forgot_link",
                        "type": "system",
                        "visible": false,
                        "text": "Mot de passe ?",
                        "text_i18n": { "en": "Forgot?" }
                    },
                    {
                        "id": "login_register_link",
                        "type": "system",
                        "visible": false,
                        "text_i18n": { "en": "No account?" }
                    }
                ],
                "settings": [
                    {
                        "id": "settings_lang_tab",
                        "type": "system",
                        "visible": false
                    },
                    {
                        "id": "settings_lang_selector",
                        "type": "system",
                        "visible": false
                    },
                    {
                        "id": "settings_lang_panel",
                        "type": "system",
                        "visible": false
                    }
                ]
            },
            "custom_pages": []
        });

        let clean = sanitize_optional(Some(&payload)).expect("valid v4 payload");
        assert_eq!(clean["default_language"], "fr-fr");
        let langs = clean["languages"].as_array().unwrap();
        assert!(langs.iter().any(|l| l["code"] == "fr"));
        assert!(langs.iter().any(|l| l["code"] == "jp" && l["name"] == "日本語"));
        assert_eq!(clean["launcher_strings"]["fr"]["play"], "Jouer !");
        assert_eq!(clean["launcher_strings"]["jp"]["play"], "xプレイ");
        assert_eq!(clean["theme"]["bg_image"], "https://cdn.example.com/bg.png");
        assert_eq!(clean["theme"]["splash_i18n"]["en"], "Welcome");
        assert_eq!(clean["theme"]["splash_author_i18n"]["en"], "Admin");
        assert_eq!(sanitize_plain_text("RAM < 4 GB", 64), "RAM < 4 GB");

        let home = clean["elements"]["home"].as_array().unwrap();
        assert!(home.iter().any(|e| e["id"] == "custom_nav_bg" && e["type"] == "backdrop"));
        assert!(!home.iter().any(|e| e["id"] == "home_navbar"), "deleted home_navbar must not be re-inserted");

        let login = clean["elements"]["login"].as_array().unwrap();
        let forgot = login.iter().find(|e| e["id"] == "login_forgot_link").unwrap();
        assert_eq!(forgot["visible"], true, "login_forgot_link is mandatory");
        assert_eq!(forgot["text_i18n"]["en"], "Forgot?");
        let reg = login.iter().find(|e| e["id"] == "login_register_link").unwrap();
        assert_eq!(reg["visible"], true, "login_register_link is mandatory");
        assert_eq!(reg["text_i18n"]["en"], "No account?");
        let cancel = login.iter().find(|e| e["id"] == "login_cancel_btn").unwrap();
        assert_eq!(cancel["visible"], true, "login_cancel_btn is mandatory");

        let settings = clean["elements"]["settings"].as_array().unwrap();
        for id in ["settings_lang_tab", "settings_lang_selector", "settings_lang_panel"] {
            let el = settings.iter().find(|e| e["id"] == id).unwrap();
            assert_eq!(el["visible"], true, "{id} must stay visible");
        }
        assert!(settings.iter().any(|e| e["id"] == "settings_skin_viewer"));
    }
}
