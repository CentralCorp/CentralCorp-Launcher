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
    "none", "a-arrow-down", "a-arrow-up", "a-large-small", "activity", "ad", "air-vent", "airplay", "alarm-clock", "alarm-clock-check",
    "alarm-clock-minus", "alarm-clock-off", "alarm-clock-plus", "alarm-smoke", "alert-circle", "alert-triangle", "align-center-horizontal", "align-center-vertical", "align-end-horizontal", "align-end-vertical",
    "align-horizontal-distribute-center", "align-horizontal-distribute-end", "align-horizontal-distribute-start", "align-horizontal-justify-center", "align-horizontal-justify-end", "align-horizontal-justify-start", "align-horizontal-space-around", "align-horizontal-space-between", "align-start-horizontal", "align-start-vertical",
    "align-vertical-distribute-center", "align-vertical-distribute-end", "align-vertical-distribute-start", "align-vertical-justify-center", "align-vertical-justify-end", "align-vertical-justify-start", "align-vertical-space-around", "align-vertical-space-between", "ambulance", "ampersand",
    "ampersands", "amphora", "anchor", "angle", "antenna", "anvil", "aperture", "app-window", "app-window-mac", "app-window-mac-minus",
    "app-window-mac-plus", "app-window-mac-x", "app-window-minus", "app-window-plus", "app-window-x", "apple", "archive", "archive-arrow-down", "archive-arrow-up", "archive-x",
    "armchair", "armenian-dram", "arrow-big-down", "arrow-big-down-dash", "arrow-big-left", "arrow-big-left-dash", "arrow-big-right", "arrow-big-right-dash", "arrow-big-up", "arrow-big-up-dash",
    "arrow-down", "arrow-down-0-1", "arrow-down-1-0", "arrow-down-a-z", "arrow-down-from-line", "arrow-down-left", "arrow-down-narrow-wide", "arrow-down-right", "arrow-down-to-dot", "arrow-down-to-line",
    "arrow-down-up", "arrow-down-wide-narrow", "arrow-down-z-a", "arrow-left", "arrow-left-from-line", "arrow-left-right", "arrow-left-to-line", "arrow-right", "arrow-right-from-line", "arrow-right-left",
    "arrow-right-to-line", "arrow-up", "arrow-up-0-1", "arrow-up-1-0", "arrow-up-a-z", "arrow-up-down", "arrow-up-from-dot", "arrow-up-from-line", "arrow-up-left", "arrow-up-narrow-wide",
    "arrow-up-right", "arrow-up-to-line", "arrow-up-wide-narrow", "arrow-up-z-a", "arrows-from-axis-dashed-horizontal", "arrows-from-axis-dashed-vertical", "arrows-from-axis-horizontal", "arrows-from-axis-vertical", "arrows-to-axis-dashed-horizontal", "arrows-to-axis-dashed-vertical",
    "arrows-to-axis-horizontal", "arrows-to-axis-vertical", "arrows-up-from-line", "asterisk", "asterism", "astroid", "at-sign", "atom", "audio-lines", "audio-lines-off",
    "audio-lines-x", "audio-waveform", "avocado", "award", "axe", "axis-3d", "azerbaijani-manat", "baby", "backpack", "bacon",
    "badge", "badge-cent", "badge-check", "badge-dollar-sign", "badge-euro", "badge-exclamation-point", "badge-indian-rupee", "badge-info", "badge-japanese-yen", "badge-minus",
    "badge-off", "badge-percent", "badge-plus", "badge-pound-sterling", "badge-question-mark", "badge-russian-ruble", "badge-swiss-franc", "badge-turkish-lira", "badge-x", "baggage-claim",
    "balcony", "ball-wave", "balloon", "ban", "banana", "bandage", "bangladeshi-taka", "banknote", "banknote-arrow-down", "banknote-arrow-up",
    "banknote-check", "banknote-x", "barcode", "barrel", "baseball", "baseline", "basketball", "bath", "battery", "battery-charging",
    "battery-exclamation-point", "battery-full", "battery-low", "battery-medium", "battery-plus", "beach-ball", "beaker", "bean", "bean-off", "bed",
    "bed-double", "bed-single", "beef", "beef-off", "beer", "beer-off", "belarusian-ruble", "bell", "bell-check", "bell-dot",
    "bell-electric", "bell-minus", "bell-off", "bell-plus", "bell-ring", "between-horizontal-end", "between-horizontal-start", "between-vertical-end", "between-vertical-start", "biceps-flexed",
    "big-wave", "binary", "binoculars", "biohazard", "bird", "birdhouse", "bitcoin", "blend", "blender", "blinds",
    "blocks", "bluetooth", "bluetooth-connected", "bluetooth-off", "bluetooth-searching", "bolt", "bomb", "bone", "bone-fracture", "book",
    "book-a", "book-audio", "book-bookmark", "book-check", "book-copy", "book-dashed", "book-down", "book-exclamation-point", "book-headphones", "book-heart",
    "book-image", "book-key", "book-lock", "book-minus", "book-open", "book-open-check", "book-open-text", "book-plus", "book-search", "book-text",
    "book-type", "book-up", "book-up-2", "book-user", "book-x", "bookmark", "bookmark-check", "bookmark-minus", "bookmark-off", "bookmark-plus",
    "bookmark-x", "boom-box", "bot", "bot-check", "bot-message-square", "bot-minus", "bot-off", "bot-plus", "bot-x", "bottle-wine",
    "bow-arrow", "bowl-chopsticks", "bowling", "box", "box-dashed", "boxes", "boxes-linked", "boxing-glove", "braces", "braces-sigma",
    "brackets", "brain", "brain-circuit", "brain-cog", "brain-off", "brick-wall", "brick-wall-fire", "brick-wall-shield", "bridge", "briefcase",
    "briefcase-business", "briefcase-conveyor-belt", "briefcase-medical", "briefcase-plus", "bring-to-front", "broccoli", "broom", "broom-sparkles", "brush", "brush-cleaning",
    "bubbles", "bug", "bug-off", "bug-play", "bug-stop", "bug-x", "building", "building-complex", "building-complex-plus", "bus",
    "bus-front", "cable", "cable-car", "cake", "cake-slice", "calculator", "calendar", "calendar-1", "calendar-arrow-down", "calendar-arrow-left",
    "calendar-arrow-right", "calendar-arrow-up", "calendar-check", "calendar-check-2", "calendar-chevrons-left", "calendar-chevrons-right", "calendar-clock", "calendar-cog", "calendar-day-first", "calendar-day-last",
    "calendar-days", "calendar-dot", "calendar-fold", "calendar-heart", "calendar-minus", "calendar-minus-2", "calendar-off", "calendar-plus", "calendar-plus-2", "calendar-range",
    "calendar-rss", "calendar-search", "calendar-sync", "calendar-x", "calendar-x-2", "calendars", "camcorder", "camcorder-off", "camera", "camera-off",
    "can", "can-soda", "candy", "candy-cane", "candy-off", "cannabis", "cannabis-off", "cap", "captions", "captions-off",
    "car", "car-battery", "car-front", "car-plug", "car-taxi-front", "car-zap", "caravan", "card-sim", "carets-from-axis-dashed-horizontal", "carets-from-axis-dashed-vertical",
    "carets-from-axis-horizontal", "carets-from-axis-vertical", "carets-to-axis-dashed-horizontal", "carets-to-axis-dashed-vertical", "carets-to-axis-horizontal", "carets-to-axis-vertical", "carrot", "carton", "carton-off", "case-lower",
    "case-sensitive", "case-upper", "cassette-tape", "cast", "castle", "cat", "cctv", "cctv-off", "certificate", "chart-area",
    "chart-bar", "chart-bar-big", "chart-bar-decreasing", "chart-bar-increasing", "chart-bar-stacked", "chart-bell-curve", "chart-candlestick", "chart-column", "chart-column-big", "chart-column-decreasing",
    "chart-column-increasing", "chart-column-stacked", "chart-gantt", "chart-line", "chart-network", "chart-no-axes-column", "chart-no-axes-column-decreasing", "chart-no-axes-column-increasing", "chart-no-axes-combined", "chart-no-axes-gantt",
    "chart-pie", "chart-quadrant", "chart-radar", "chart-scatter", "chart-spline", "check", "check-check", "check-circle", "check-line", "cheese",
    "chef-hat", "cherry", "chess-bishop", "chess-king", "chess-knight", "chess-pawn", "chess-queen", "chess-rook", "chevron-down", "chevron-first",
    "chevron-last", "chevron-left", "chevron-right", "chevron-up", "chevrons-down", "chevrons-down-up", "chevrons-down-up-offset", "chevrons-from-axis-dashed-horizontal", "chevrons-from-axis-dashed-vertical", "chevrons-from-axis-horizontal",
    "chevrons-from-axis-vertical", "chevrons-left", "chevrons-left-right", "chevrons-left-right-ellipsis", "chevrons-right", "chevrons-right-left", "chevrons-right-left-offset", "chevrons-to-axis-dashed-horizontal", "chevrons-to-axis-dashed-vertical", "chevrons-to-axis-horizontal",
    "chevrons-to-axis-vertical", "chevrons-up", "chevrons-up-down", "chocolate-bar", "church", "cigarette", "cigarette-off", "cinema", "circle", "circle-arrow-down",
    "circle-arrow-down-left-exit", "circle-arrow-down-right-exit", "circle-arrow-left", "circle-arrow-right", "circle-arrow-up", "circle-arrow-up-left-exit", "circle-arrow-up-right-exit", "circle-bounce", "circle-check", "circle-check-big",
    "circle-chevron-down", "circle-chevron-left", "circle-chevron-right", "circle-chevron-up", "circle-chevrons-down", "circle-chevrons-left", "circle-chevrons-right", "circle-chevrons-up", "circle-dashed", "circle-dashed-check",
    "circle-divide", "circle-dollar-sign", "circle-dollar-sign-off", "circle-dot", "circle-dot-dashed", "circle-ellipsis", "circle-equal", "circle-euro", "circle-exclamation-point", "circle-fading-arrow-up",
    "circle-fading-check", "circle-fading-play", "circle-fading-plus", "circle-gauge", "circle-letter-a", "circle-letter-b", "circle-letter-c", "circle-letter-d", "circle-letter-e", "circle-letter-f",
    "circle-letter-g", "circle-letter-h", "circle-letter-i", "circle-letter-j", "circle-letter-k", "circle-letter-l", "circle-letter-m", "circle-letter-n", "circle-letter-o", "circle-letter-p",
    "circle-letter-p-off", "circle-letter-q", "circle-letter-r", "circle-letter-s", "circle-letter-t", "circle-letter-u", "circle-letter-v", "circle-letter-w", "circle-letter-x", "circle-letter-y",
    "circle-letter-z", "circle-list", "circle-minus", "circle-off", "circle-pause", "circle-percent", "circle-person-arms-spread", "circle-pile", "circle-play", "circle-plus",
    "circle-pound-sterling", "circle-power", "circle-question-mark", "circle-slash", "circle-slash-2", "circle-small", "circle-small-off", "circle-speed-lines", "circle-star", "circle-stop",
    "circle-user", "circle-user-round", "circle-x", "circles-small", "circuit-board", "citrus", "clapperboard", "clef-alto", "clef-bass", "clef-treble",
    "clipboard", "clipboard-check", "clipboard-clock", "clipboard-copy", "clipboard-list", "clipboard-minus", "clipboard-paste", "clipboard-pen", "clipboard-pen-line", "clipboard-plus",
    "clipboard-type", "clipboard-x", "clock", "clock-1", "clock-10", "clock-11", "clock-12", "clock-2", "clock-3", "clock-4",
    "clock-5", "clock-6", "clock-7", "clock-8", "clock-9", "clock-arrow-down", "clock-arrow-left", "clock-arrow-right", "clock-arrow-up", "clock-check",
    "clock-exclamation-point", "clock-fading", "clock-plus", "clock-x", "closed-caption", "cloud", "cloud-backup", "cloud-check", "cloud-cog", "cloud-download",
    "cloud-drizzle", "cloud-exclamation-point", "cloud-fog", "cloud-hail", "cloud-lightning", "cloud-moon", "cloud-moon-rain", "cloud-off", "cloud-rain", "cloud-rain-wind",
    "cloud-snow", "cloud-sun", "cloud-sun-rain", "cloud-sync", "cloud-upload", "cloudy", "clover", "club", "code", "code-xml",
    "coffee", "cog", "coins", "columns-2", "columns-2-plus-left", "columns-2-plus-right", "columns-3", "columns-3-cog", "columns-4", "combine",
    "command", "compass", "component", "computer", "concierge-bell", "cone", "construction", "contact", "contact-round", "container",
    "contrast", "cookie", "cooking-pot", "copy", "copy-check", "copy-minus", "copy-plus", "copy-slash", "copy-x", "copyleft",
    "corner-down-left", "corner-down-right", "corner-left-down", "corner-left-up", "corner-right-down", "corner-right-up", "corner-up-left", "corner-up-right", "cpu", "cpu-ai",
    "creative-commons", "credit-card", "credit-card-check", "credit-card-minus", "credit-card-plus", "credit-card-reader", "credit-card-x", "croissant", "crop", "cross",
    "crosshair", "crown", "cuboid", "cup-soda", "cupcake", "currency", "cylinder", "dam", "database", "database-arrow-down",
    "database-arrow-up", "database-backup", "database-check", "database-cog", "database-minus", "database-plus", "database-search", "database-x", "database-zap", "decimals-arrow-left",
    "decimals-arrow-right", "delete", "dessert", "diagram-flow-horizontal", "diagram-flow-vertical", "diagram-sankey", "diameter", "diamond", "diamond-minus", "diamond-percent",
    "diamond-plus", "dice", "dice-1", "dice-2", "dice-3", "dice-4", "dice-5", "dice-6", "dices", "diff",
    "disc", "disc-2", "disc-3", "disc-album", "discord", "display-port", "divide", "dna", "dna-off", "dock",
    "dog", "doghouse", "dollar-sign", "dome", "donut", "door-closed", "door-closed-cog", "door-closed-locked", "door-closed-package", "door-open",
    "door-stairwell", "dot", "download", "drafting-compass", "drama", "drill", "drone", "droplet", "droplet-off", "droplets",
    "drum", "drumstick", "duck", "dumbbell", "ear", "ear-off", "earbuds", "earbuds-off", "earth", "earth-lock",
    "eclipse", "edit", "egg", "egg-crack", "egg-fried", "egg-off", "eighth-note", "eighth-notes", "eject", "elevator",
    "ellipse", "ellipsis", "ellipsis-vertical", "emirati-dirham", "engine", "equal", "equal-approximately", "equal-approximately-not", "equal-not", "eraser",
    "ethernet-port", "euro", "ev-charger", "exclamation-mark", "expand", "external-link", "eye", "eye-closed", "eye-dashed", "eye-off",
    "face-angry", "face-expressionless", "face-grinning", "face-neutral", "face-slightly-frowning", "face-slightly-smiling", "face-slightly-smiling-plus", "factory", "fan", "fast-forward",
    "faucet", "feather", "fence", "ferris-wheel", "file", "file-archive", "file-axis-3d", "file-badge", "file-box", "file-braces",
    "file-braces-corner", "file-chart-column", "file-chart-column-increasing", "file-chart-line", "file-chart-pie", "file-check", "file-check-corner", "file-clock", "file-code", "file-code-corner",
    "file-cog", "file-database", "file-diff", "file-digit", "file-down", "file-exclamation-point", "file-headphone", "file-heart", "file-image", "file-input",
    "file-key", "file-lock", "file-minus", "file-minus-corner", "file-music", "file-output", "file-pen", "file-pen-line", "file-play", "file-plus",
    "file-plus-corner", "file-question-mark", "file-scan", "file-search", "file-search-corner", "file-signal", "file-sliders", "file-spreadsheet", "file-stack", "file-symlink",
    "file-terminal", "file-text", "file-text-sparkles", "file-type", "file-type-corner", "file-up", "file-user", "file-video-camera", "file-volume", "file-x",
    "file-x-corner", "files", "film", "fingerprint-pattern", "fire-extinguisher", "fish", "fish-off", "fish-symbol", "fishing-hook", "fishing-rod",
    "flag", "flag-off", "flag-triangle-left", "flag-triangle-right", "flame", "flame-kindling", "flashlight", "flashlight-off", "flask-conical", "flask-conical-off",
    "flask-round", "flower", "flower-2", "focus", "folder", "folder-archive", "folder-bookmark", "folder-box", "folder-check", "folder-clock",
    "folder-closed", "folder-code", "folder-cog", "folder-dot", "folder-down", "folder-git", "folder-git-2", "folder-heart", "folder-input", "folder-kanban",
    "folder-key", "folder-lock", "folder-minus", "folder-network", "folder-open", "folder-open-dot", "folder-output", "folder-pen", "folder-plus", "folder-plus-corner",
    "folder-root", "folder-search", "folder-search-2", "folder-symlink", "folder-sync", "folder-tree", "folder-up", "folder-user", "folder-users", "folder-x",
    "folders", "football", "football-helmet", "footprints", "forklift", "form", "forward", "frame", "fuel", "fullscreen",
    "funnel", "funnel-plus", "funnel-x", "galaxy", "gallery-horizontal", "gallery-horizontal-end", "gallery-thumbnails", "gallery-vertical", "gallery-vertical-end", "gamepad",
    "gamepad-2", "gamepad-directional", "gap-horizontal", "gap-vertical", "gauge", "gavel", "gem", "georgian-lari", "germ", "germ-off",
    "ghost", "gift", "git-branch", "git-branch-minus", "git-branch-plus", "git-commit-horizontal", "git-commit-vertical", "git-compare", "git-compare-arrows", "git-fork",
    "git-graph", "git-merge", "git-merge-conflict", "git-pull-request", "git-pull-request-arrow", "git-pull-request-closed", "git-pull-request-create", "git-pull-request-create-arrow", "git-pull-request-draft", "github",
    "glass-water", "glasses", "globe", "globe-ban", "globe-check", "globe-clock", "globe-code", "globe-lock", "globe-off", "globe-plus",
    "globe-x", "goal", "golf-ball", "gpu", "graduation-cap", "grape", "graph-hub", "graph-path", "graph-ring", "graph-star",
    "grid", "grid-2x2", "grid-2x2-check", "grid-2x2-plus", "grid-2x2-x", "grid-3x2", "grid-3x3", "grid-3x3-off", "grid-lines", "grid-lines-horizontal",
    "grid-lines-vertical", "grip", "grip-horizontal", "grip-vertical", "groceries", "group", "guitar", "guitar-electric", "half-note", "ham",
    "hamburger", "hammer", "hammer-ball-peen", "hand", "hand-coins", "hand-fist", "hand-grab", "hand-heart", "hand-helping", "hand-metal",
    "hand-platter", "hand-truck", "handbag", "handle-bottom-right", "hands-folded", "handshake", "hard-drive", "hard-drive-download", "hard-drive-upload", "hard-hat",
    "hash", "hat-glasses", "haze", "hd", "hdmi-port", "heading-1", "heading-2", "heading-3", "heading-4", "heading-5",
    "heading-6", "headphone-off", "headphones", "headset", "heart", "heart-crack", "heart-handshake", "heart-minus", "heart-off", "heart-plus",
    "heart-pulse", "heart-x", "heater", "helicopter", "help-circle", "hexagon", "highlighter", "hiking-stick", "hockey-stick", "hole",
    "home", "hop", "hop-off", "hospital", "hot-air-balloon", "hotel", "hourglass", "hourglass-cog", "house", "house-arrow-left",
    "house-arrow-right", "house-cog", "house-crack-ground", "house-heart", "house-plug", "house-plus", "house-plus-center", "house-wifi", "houses", "ice-cream-bowl",
    "ice-cream-cone", "ice-skate", "id-card", "id-card-lanyard", "image", "image-down", "image-exclamation-point", "image-minus", "image-off", "image-play",
    "image-plus", "image-sparkles", "image-up", "image-upscale", "images", "import", "inbox", "indian-rupee", "infinity", "info",
    "inspection-panel", "italic", "iteration-ccw", "iteration-cw", "iv-bag", "jacket", "japanese-yen", "joystick", "kanban", "kayak",
    "kazakh-tenge", "key", "key-round", "key-square", "keyboard", "keyboard-music", "keyboard-off", "lambda", "lamp", "lamp-ceiling",
    "lamp-desk", "lamp-floor", "lamp-wall-down", "lamp-wall-up", "land-plot", "landmark", "languages", "laptop", "laptop-minimal", "laptop-minimal-check",
    "laptop-minimal-off", "laptop-minimal-x", "laser", "lasso", "lasso-select", "layer-arrow-down", "layer-arrow-up", "layers", "layers-2", "layers-arrow-down",
    "layers-arrow-up", "layers-minus", "layers-plus", "layout", "layout-arrow-down", "layout-arrow-right", "layout-dashboard", "layout-freeform", "layout-grid", "layout-grid-circles",
    "layout-grid-plus", "layout-list", "layout-panel-left", "layout-panel-top", "layout-template", "leaf", "leafy-green", "leather", "leather-off", "lectern",
    "lens", "lens-concave", "lens-convex", "letter-a", "letter-b", "letter-c", "letter-d", "letter-e", "letter-f", "letter-g",
    "letter-h", "letter-i", "letter-j", "letter-k", "letter-l", "letter-m", "letter-n", "letter-o", "letter-p", "letter-q",
    "letter-r", "letter-s", "letter-spacing", "letter-t", "letter-u", "letter-v", "letter-w", "letter-x", "letter-y", "letter-z",
    "letters", "library", "library-big", "life-buoy", "ligature", "lightbulb", "lightbulb-off", "lighthouse", "line-dot-bottom-vertical", "line-dot-left-horizontal",
    "line-dot-right-horizontal", "line-dot-top-vertical", "line-height", "line-squiggle", "line-style", "link", "link-broken", "link-horizontal", "link-horizontal-broken", "link-horizontal-off",
    "link-interlocked", "link-off", "list", "list-check", "list-checks", "list-chevrons-down-up", "list-chevrons-up-down", "list-clock", "list-collapse", "list-end",
    "list-filter", "list-filter-plus", "list-indent-decrease", "list-indent-increase", "list-minus", "list-music", "list-ordered", "list-plus", "list-restart", "list-sort-ascending",
    "list-sort-descending", "list-start", "list-todo", "list-tree", "list-video", "list-x", "list-x-corner", "loader", "loader-circle", "loader-pinwheel",
    "locate", "locate-fixed", "locate-off", "lock", "lock-keyhole", "lock-keyhole-open", "lock-open", "log-in", "log-out", "login",
    "logs", "lollipop", "luggage", "magnet", "mail", "mail-badge", "mail-check", "mail-clock", "mail-dot", "mail-exclamation-point",
    "mail-minus", "mail-open", "mail-pen", "mail-plus", "mail-question-mark", "mail-search", "mail-send", "mail-x", "mailbox", "mails",
    "mango", "map", "map-minus", "map-pin", "map-pin-check", "map-pin-check-inside", "map-pin-house", "map-pin-minus", "map-pin-minus-inside", "map-pin-off",
    "map-pin-pen", "map-pin-plus", "map-pin-plus-inside", "map-pin-search", "map-pin-x", "map-pin-x-inside", "map-pinned", "map-plus", "margin", "margin-bottom",
    "margin-horizontal", "margin-left", "margin-right", "margin-top", "margin-vertical", "mars", "mars-stroke", "martini", "maximize", "maximize-2",
    "medal", "megaphone", "megaphone-off", "memory-stick", "menu", "merge", "message-circle", "message-circle-check", "message-circle-code", "message-circle-dashed",
    "message-circle-dashed-check", "message-circle-exclamation-point", "message-circle-heart", "message-circle-more", "message-circle-off", "message-circle-plus", "message-circle-question-mark", "message-circle-reply", "message-circle-text", "message-circle-x",
    "message-square", "message-square-check", "message-square-code", "message-square-dashed", "message-square-diff", "message-square-dot", "message-square-exclamation-point", "message-square-heart", "message-square-lock", "message-square-more",
    "message-square-off", "message-square-plus", "message-square-quote", "message-square-reply", "message-square-share", "message-square-text", "message-square-x", "messages-circle", "messages-square", "metronome",
    "mic", "mic-audio-lines", "mic-off", "mic-signal", "mic-vocal", "microchip", "microscope", "microsoft", "microwave", "midi-port",
    "milestone", "milk", "milk-off", "minimize", "minimize-2", "minus", "mirror-rectangular", "mirror-round", "monitor", "monitor-activity",
    "monitor-check", "monitor-cloud", "monitor-cog", "monitor-dot", "monitor-down", "monitor-off", "monitor-pause", "monitor-pc", "monitor-play", "monitor-smartphone",
    "monitor-speaker", "monitor-stop", "monitor-up", "monitor-x", "moon", "moon-star", "mop", "mop-sparkles", "moped", "mosque",
    "motorbike", "mound-shovel", "mountain", "mountain-snow", "mouse", "mouse-left", "mouse-off", "mouse-pointer", "mouse-pointer-2", "mouse-pointer-2-off",
    "mouse-pointer-ban", "mouse-pointer-click", "mouse-right", "mouth", "mouth-off", "move", "move-3d", "move-diagonal", "move-diagonal-2", "move-down",
    "move-down-left", "move-down-right", "move-horizontal", "move-left", "move-right", "move-up", "move-up-left", "move-up-right", "move-vertical", "music",
    "navigation", "navigation-off", "navigation-vertical", "navigation-vertical-off", "nepali-rupee", "network", "newspaper", "nfc", "nigerian-naira", "non-binary",
    "notebook", "notebook-dot", "notebook-pen", "notebook-tabs", "notebook-text", "notepad-text", "notepad-text-dashed", "numbers", "nut", "nut-off",
    "octagon", "octagon-exclamation-point", "octagon-minus", "octagon-pause", "octagon-x", "omega", "opacity", "option", "orbit", "origami",
    "package", "package-2", "package-arrow-bend-up-left", "package-check", "package-minus", "package-open", "package-pen", "package-plus", "package-question-mark", "package-search",
    "package-x", "paint-bucket", "paint-gun", "paint-roller", "paintbrush", "paintbrush-vertical", "palette", "panda", "panel-bottom", "panel-bottom-close",
    "panel-bottom-dashed", "panel-bottom-open", "panel-left", "panel-left-close", "panel-left-dashed", "panel-left-open", "panel-left-right-dashed", "panel-right", "panel-right-close", "panel-right-dashed",
    "panel-right-open", "panel-top", "panel-top-bottom-dashed", "panel-top-close", "panel-top-dashed", "panel-top-open", "panels-left-bottom", "panels-right-bottom", "panels-top-left", "paper-bag",
    "paperclip", "parallelogram", "parasol", "parentheses", "park", "parking-meter", "party-popper", "pause", "paw-print", "pc-case",
    "pen", "pen-line", "pen-off", "pen-tool", "pencil", "pencil-line", "pencil-off", "pencil-ruler", "pencil-sparkles", "pentagon",
    "percent", "perfume-bottle", "person", "person-arms-spread", "person-cycling", "person-ellipse", "person-height", "person-running", "person-sitting", "person-swimming",
    "person-walking", "person-walking-cane", "person-walking-stick", "person-wheelchair", "person-wheelchair-mobility", "persons-holding-hands", "phi", "philippine-peso", "phone", "phone-call",
    "phone-forwarded", "phone-incoming", "phone-log", "phone-missed", "phone-off", "phone-outgoing", "pi", "piano", "pickaxe", "picture-in-picture",
    "picture-in-picture-2", "piggy-bank", "pilcrow", "pilcrow-left", "pilcrow-right", "pill", "pill-bottle", "pin", "pin-off", "pipette",
    "pizza", "plane", "plane-landing", "plane-off", "plane-takeoff", "plant-pot", "play", "play-off", "playing-card", "playing-cards",
    "playing-cards-fan", "plug", "plug-2", "plug-zap", "plus", "plus-circle", "pocket-knife", "podium", "pointer", "pointer-off",
    "popcorn", "popsicle", "pound-sterling", "power", "power-off", "presentation", "printer", "printer-3d", "printer-check", "printer-x",
    "projector", "proportions", "puzzle", "pyramid", "qr-code", "question-mark", "quote", "rabbit", "radar", "radiation",
    "radical", "radio", "radio-off", "radio-receiver", "radio-tower", "radius", "rainbow", "rat", "ratio", "receipt",
    "receipt-cent", "receipt-euro", "receipt-indian-rupee", "receipt-japanese-yen", "receipt-pound-sterling", "receipt-russian-ruble", "receipt-swiss-franc", "receipt-text", "receipt-turkish-lira", "rectangle-circle",
    "rectangle-ellipsis", "rectangle-goggles", "rectangle-horizontal", "rectangle-horizontal-play", "rectangle-horizontal-plus", "rectangle-vertical", "rectangle-vertical-arrow-down", "recycle", "redo", "redo-2",
    "redo-dot", "refresh", "refresh-ccw", "refresh-ccw-dot", "refresh-cw", "refresh-cw-off", "refrigerator", "regex", "remove-formatting", "repeat",
    "repeat-1", "repeat-2", "repeat-off", "replace", "replace-all", "reply", "reply-all", "restore", "rewind", "ribbon",
    "road", "robot-arm", "robot-vacuum", "rocket", "rocking-chair", "roller-coaster", "rose", "rotate-3d", "rotate-ccw", "rotate-ccw-clock",
    "rotate-ccw-key", "rotate-ccw-square", "rotate-cw", "rotate-cw-clock", "rotate-cw-fading-clock", "rotate-cw-square", "route", "route-arrow-right", "route-off", "router",
    "rows-2", "rows-2-plus-bottom", "rows-2-plus-top", "rows-3", "rows-4", "rss", "rugby-ball", "ruler", "ruler-dimension-line", "russian-ruble",
    "sailboat", "salad", "sandwich", "satellite", "satellite-dish", "saudi-riyal", "save", "save-all", "save-check", "save-off",
    "save-pen", "save-plus", "scale", "scale-3d", "scaling", "scan", "scan-barcode", "scan-box", "scan-eye", "scan-face",
    "scan-heart", "scan-line", "scan-qr-code", "scan-search", "scan-square", "scan-text", "school", "scissors", "scissors-line-dashed", "scooter",
    "scratch-blocks", "screen-share", "screen-share-off", "screw", "screwdriver", "scroll", "scroll-text", "search", "search-check", "search-code",
    "search-exclamation-point", "search-plus", "search-slash", "search-sparkles", "search-x", "section", "send", "send-horizontal", "send-to-back", "separator-horizontal",
    "separator-vertical", "server", "server-cog", "server-crash", "server-nas", "server-off", "server-plus", "settings", "settings-2", "shapes",
    "share", "share-2", "sheet", "shell", "shelving-unit", "shield", "shield-arrow-right-enter", "shield-ban", "shield-check", "shield-cog",
    "shield-cog-corner", "shield-ellipsis", "shield-exclamation-point", "shield-half", "shield-house", "shield-keyhole", "shield-lock", "shield-minus", "shield-off", "shield-plus",
    "shield-question-mark", "shield-user", "shield-x", "ship", "ship-cargo", "ship-wheel", "shirt", "shopping-bag", "shopping-basket", "shopping-cart",
    "shopping-cart-minus", "shopping-cart-plus", "shovel", "shower-head", "shredder", "shrimp", "shrimp-off", "shrink", "shrub", "shuffle",
    "shuttlecock", "sigma", "signal", "signal-high", "signal-low", "signal-medium", "signal-zero", "signature", "signpost", "signpost-big",
    "siren", "siren-off", "sixteenth-notes", "skip-back", "skip-forward", "skull", "slash", "slice", "sliders", "sliders-horizontal",
    "sliders-vertical", "smartphone", "smartphone-charging", "smartphone-nfc", "smartphone-user-round", "smile", "snail", "snowflake", "soap-dispenser-droplet", "sofa",
    "solar-panel", "soup", "space", "spade", "sparkle", "sparkles", "speaker", "speech", "spell-check", "spell-check-2",
    "spline", "spline-pointer", "split", "spool", "sport-shoe", "spotlight", "spray-can", "sprout", "square", "square-activity",
    "square-arrow-down", "square-arrow-down-enter", "square-arrow-down-exit", "square-arrow-down-left", "square-arrow-down-left-enter", "square-arrow-down-left-exit", "square-arrow-down-right", "square-arrow-down-right-enter", "square-arrow-down-right-exit", "square-arrow-left",
    "square-arrow-left-enter", "square-arrow-left-exit", "square-arrow-right", "square-arrow-right-enter", "square-arrow-right-exit", "square-arrow-up", "square-arrow-up-enter", "square-arrow-up-exit", "square-arrow-up-left", "square-arrow-up-left-enter",
    "square-arrow-up-left-exit", "square-arrow-up-right", "square-arrow-up-right-enter", "square-arrow-up-right-exit", "square-asterisk", "square-axis-dashed-horizontal", "square-axis-dashed-vertical", "square-axis-horizontal", "square-axis-vertical", "square-bookmark",
    "square-bottom-dashed-scissors", "square-chart-gantt", "square-check", "square-check-big", "square-chevron-down", "square-chevron-left", "square-chevron-right", "square-chevron-up", "square-chevrons-down", "square-chevrons-left",
    "square-chevrons-right", "square-chevrons-up", "square-code", "square-dashed", "square-dashed-bottom", "square-dashed-bottom-code", "square-dashed-kanban", "square-dashed-mouse-pointer", "square-dashed-plus", "square-dashed-search",
    "square-dashed-text", "square-dashed-top-solid", "square-dashed-x", "square-dashed-x-corner", "square-dimensions", "square-divide", "square-dot", "square-equal", "square-exclamation-point", "square-function",
    "square-kanban", "square-kanban-plus", "square-letter-a", "square-letter-b", "square-letter-c", "square-letter-d", "square-letter-e", "square-letter-f", "square-letter-g", "square-letter-h",
    "square-letter-i", "square-letter-j", "square-letter-k", "square-letter-l", "square-letter-m", "square-letter-n", "square-letter-o", "square-letter-p", "square-letter-p-off", "square-letter-q",
    "square-letter-r", "square-letter-s", "square-letter-t", "square-letter-u", "square-letter-v", "square-letter-w", "square-letter-x", "square-letter-y", "square-letter-z", "square-library",
    "square-list", "square-menu", "square-minus", "square-mouse-pointer", "square-off", "square-padding", "square-padding-bottom", "square-padding-horizontal", "square-padding-left", "square-padding-right",
    "square-padding-top", "square-padding-vertical", "square-pause", "square-pen", "square-percent", "square-pi", "square-pilcrow", "square-play", "square-plus", "square-plus-corner",
    "square-power", "square-radical", "square-round-corner", "square-scissors", "square-sigma", "square-slash", "square-sparkles", "square-square", "square-stack", "square-star",
    "square-stop", "square-terminal", "square-text", "square-text-align-bottom-center", "square-text-align-bottom-left", "square-text-align-bottom-right", "square-text-align-middle-center", "square-text-align-middle-left", "square-text-align-middle-right", "square-text-align-top-center",
    "square-text-align-top-left", "square-text-align-top-right", "square-user", "square-user-round", "square-x", "squares-exclude", "squares-intersect", "squares-subtract", "squares-unite", "squircle",
    "squircle-dashed", "squirrel", "stairs-arrow-down-left", "stairs-arrow-up-right", "stamp", "star", "star-check", "star-half", "star-minus", "star-off",
    "star-plus", "star-x", "steering-wheel", "step-back", "step-forward", "stethoscope", "sticker", "sticky-note", "sticky-note-check", "sticky-note-minus",
    "sticky-note-off", "sticky-note-plus", "sticky-note-x", "sticky-notes", "stone", "store", "stretch-horizontal", "stretch-vertical", "strikethrough", "stroke-line-cap-butt",
    "stroke-line-cap-round", "stroke-line-cap-square", "stroke-line-join-bevel", "stroke-line-join-miter", "stroke-line-join-round", "stroke-width", "subscript", "summary", "sun", "sun-dim",
    "sun-medium", "sun-moon", "sun-snow", "sunrise", "sunset", "superscript", "swatch-book", "swiss-franc", "switch-camera", "sword",
    "swords", "syringe", "table", "table-2", "table-cells-merge", "table-cells-split", "table-columns-split", "table-dictionary", "table-of-contents", "table-properties",
    "table-rows-split", "table-tennis", "tablet", "tablet-smartphone", "tablets", "tag", "tag-cog", "tag-plus", "tag-x", "tags",
    "tally-1", "tally-2", "tally-3", "tally-4", "tally-5", "tangent", "target", "telescope", "tennis-ball", "tent",
    "tent-tree", "terminal", "test-tube", "test-tube-diagonal", "test-tubes", "text-align-center", "text-align-end", "text-align-justify", "text-align-justify-center", "text-align-justify-end",
    "text-align-justify-start", "text-align-start", "text-cursor", "text-cursor-input", "text-initial", "text-pen", "text-quote", "text-search", "text-wrap", "theater",
    "thermometer", "thermometer-snowflake", "thermometer-sun", "thumbs-down", "thumbs-up", "tic-tac-toe", "ticket", "ticket-check", "ticket-minus", "ticket-percent",
    "ticket-plus", "ticket-slash", "ticket-x", "tickets", "tickets-plane", "timeline", "timer", "timer-off", "timer-reset", "toggle-left",
    "toggle-right", "toilet", "tombstone", "tool-case", "toolbox", "toothbrush", "toothbrush-sparkles", "tornado", "torus", "touchpad",
    "touchpad-off", "towel-rack", "tower-control", "toy-brick", "tractor", "traffic-cone", "trailer", "train-front", "train-front-tunnel", "train-high-speed",
    "train-track", "tram-front", "transgender", "trash", "trash-leaf", "trash-off", "tree-deciduous", "tree-palm", "tree-pine", "trees",
    "trending-down", "trending-up", "trending-up-down", "triangle", "triangle-dashed", "triangle-exclamation-point", "triangle-right", "trophy", "trowel", "truck",
    "truck-electric", "tshirt", "tube-lotion", "turkish-lira", "turntable", "turtle", "tv", "tv-minimal", "tv-minimal-play", "twitch",
    "type", "type-outline", "umbrella", "umbrella-off", "underline", "undo", "undo-2", "undo-dot", "ungroup", "university",
    "unlock", "unplug", "upload", "usb", "usb-c-port", "user", "user-check", "user-clock", "user-cog", "user-exclamation-point",
    "user-group", "user-key", "user-lock", "user-minus", "user-pen", "user-plus", "user-question-mark", "user-round", "user-round-arrow-left", "user-round-check",
    "user-round-clock", "user-round-cog", "user-round-exclamation-point", "user-round-group", "user-round-key", "user-round-minus", "user-round-pen", "user-round-plus", "user-round-question-mark", "user-round-search",
    "user-round-shield", "user-round-star", "user-round-stethoscope", "user-round-x", "user-search", "user-shield", "user-star", "user-x", "users", "users-collaboration",
    "users-round", "users-round-collaboration", "utensils", "utensils-crossed", "utility-pole", "van", "variable", "vault", "vector-polygon", "vector-square",
    "vegan", "venetian-mask", "venus", "venus-and-mars", "vibrate", "vibrate-off", "video", "video-off", "videotape", "view",
    "virus", "virus-off", "voicemail", "volcano", "volleyball", "volume", "volume-1", "volume-2", "volume-off", "volume-x",
    "vote", "wallet", "wallet-cards", "wallet-minimal", "wallpaper", "wand", "wand-sparkles", "wardrobe", "warehouse", "warehouse-waves",
    "washing-machine", "watch", "waves-arrow-down", "waves-arrow-up", "waves-horizontal", "waves-ladder", "waves-vertical", "waypoints", "webcam", "webcam-off",
    "webhook", "webhook-off", "weight", "weight-tilde", "wheat", "wheat-off", "whistle", "whole-word", "wifi", "wifi-cog",
    "wifi-high", "wifi-lock", "wifi-low", "wifi-off", "wifi-pen", "wifi-sync", "wifi-zero", "wind", "wind-arrow-down", "wind-arrow-up",
    "wine", "wine-off", "workflow", "worm", "wrench", "wrench-off", "x", "x-circle", "x-line-top", "youtube",
    "zap", "zap-off", "zodiac-aquarius", "zodiac-aries", "zodiac-cancer", "zodiac-capricorn", "zodiac-gemini", "zodiac-leo", "zodiac-libra", "zodiac-ophiuchus",
    "zodiac-pisces", "zodiac-sagittarius", "zodiac-scorpio", "zodiac-taurus", "zodiac-virgo", "zoom-in", "zoom-out",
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
    ("settings_logs_tab", true),
    ("settings_logs_title", true),
    ("settings_logs_info", true),
    ("settings_logs_viewer", true),
    ("settings_logs_refresh_btn", true),
    ("settings_logs_send_btn", true),
    ("settings_logs_report_id", true),
    ("settings_logs_panel", true),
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

fn sanitize_back_button(input: Option<&Map<String, Value>>) -> Value {
    let icon = input
        .and_then(|m| m.get("icon"))
        .and_then(|v| v.as_str())
        .filter(|i| *i == "" || ALLOWED_ICONS.contains(i))
        .unwrap_or("arrow-left");
    let icon_mode = input
        .and_then(|m| m.get("icon_mode"))
        .and_then(|v| v.as_str())
        .filter(|m| matches!(*m, "default" | "icon" | "text" | "both"))
        .unwrap_or("both");
    let layout_raw = input.and_then(|m| m.get("layout")).and_then(|v| v.as_object());
    let style_raw = input.and_then(|m| m.get("style")).and_then(|v| v.as_object());

    json!({
        "visible": input.and_then(|m| m.get("visible")).and_then(|v| v.as_bool()).unwrap_or(true),
        "text": sanitize_plain_text(input.and_then(|m| m.get("text")).and_then(|v| v.as_str()).unwrap_or(""), 80),
        "text_i18n": sanitize_i18n_map(input.and_then(|m| m.get("text_i18n")).and_then(|v| v.as_object()), 80),
        "icon": icon,
        "icon_url": sanitize_url(input.and_then(|m| m.get("icon_url"))),
        "icon_mode": icon_mode,
        "tooltip": sanitize_plain_text(input.and_then(|m| m.get("tooltip")).and_then(|v| v.as_str()).unwrap_or(""), 140),
        "tooltip_i18n": sanitize_i18n_map(input.and_then(|m| m.get("tooltip_i18n")).and_then(|v| v.as_object()), 140),
        "layout": sanitize_layout(layout_raw, true),
        "style": sanitize_style(style_raw),
    })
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
            "show_header": map.get("show_header").and_then(|v| v.as_bool()).unwrap_or(true),
            "show_title": map.get("show_title").and_then(|v| v.as_bool()).unwrap_or(true),
            "header_layout": sanitize_layout(map.get("header_layout").and_then(|v| v.as_object()), true),
            "header_style": sanitize_style(map.get("header_style").and_then(|v| v.as_object())),
            "back_button": sanitize_back_button(map.get("back_button").and_then(|v| v.as_object())),
            "elements": sanitize_page_elements(map.get("elements").and_then(|v| v.as_array()), &[], false),
        }));
    }

    pages
}

fn sanitize_parent_id(raw: Option<&Value>) -> String {
    let s = raw.and_then(|v| v.as_str()).unwrap_or("").trim();
    if s.is_empty() {
        return String::new();
    }
    if s == "none" {
        return "none".to_string();
    }
    sanitize_id(s)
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
        "parent_id": sanitize_parent_id(input.and_then(|m| m.get("parent_id"))),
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

    #[test]
    fn test_page_header_back_button_parent_id_and_lucide_icons() {
        let payload = json!({
            "version": 1,
            "theme": {},
            "elements": {
                "home": [
                    {
                        "id": "custom_btn",
                        "type": "button",
                        "label": "Custom",
                        "layout": { "mode": "free", "x": 10.0, "y": 10.0, "w": 15.0, "h": 6.0, "parent_id": "nav_bar" },
                        "content": { "icon": "gamepad-2", "icon_mode": "both", "action_type": "page", "action_target": "p1" }
                    },
                    {
                        "id": "unlinked_btn",
                        "type": "button",
                        "label": "Unlinked",
                        "layout": { "mode": "free", "x": 20.0, "y": 20.0, "w": 15.0, "h": 6.0, "parent_id": "none" },
                        "content": { "icon": "arrow-big-left", "icon_mode": "icon", "action_type": "home", "action_target": "home" }
                    }
                ],
                "login": [],
                "settings": []
            },
            "custom_pages": [
                {
                    "id": "p1",
                    "title": "Rules",
                    "icon": "swords",
                    "show_header": false,
                    "show_title": false,
                    "header_layout": { "mode": "free", "x": 4.0, "y": 6.0, "w": 90.0, "h": 9.0, "z": 12 },
                    "header_style": { "bg": "#112233", "radius": 10 },
                    "back_button": {
                        "visible": true,
                        "text": "Retour",
                        "text_i18n": { "en": "Back Home" },
                        "icon": "arrow-big-left",
                        "icon_mode": "both",
                        "layout": { "mode": "free", "x": 5.0, "y": 7.0, "w": 14.0, "h": 6.0, "z": 25 },
                        "style": { "bg": "#00bd7a", "color": "#ffffff" }
                    },
                    "elements": []
                }
            ]
        });

        let clean = sanitize_optional(Some(&payload)).expect("valid payload");
        let home = clean["elements"]["home"].as_array().unwrap();
        let cb = home.iter().find(|e| e["id"] == "custom_btn").unwrap();
        assert_eq!(cb["layout"]["parent_id"], "nav_bar");
        assert_eq!(cb["content"]["icon"], "gamepad-2");
        let ub = home.iter().find(|e| e["id"] == "unlinked_btn").unwrap();
        assert_eq!(ub["layout"]["parent_id"], "none");
        assert_eq!(ub["content"]["icon"], "arrow-big-left");

        let p1 = &clean["custom_pages"][0];
        assert_eq!(p1["icon"], "swords");
        assert_eq!(p1["show_header"], false);
        assert_eq!(p1["show_title"], false);
        assert_eq!(p1["header_layout"]["mode"], "free");
        assert_eq!(p1["header_style"]["bg"], "#112233");
        assert_eq!(p1["back_button"]["visible"], true);
        assert_eq!(p1["back_button"]["text"], "Retour");
        assert_eq!(p1["back_button"]["text_i18n"]["en"], "Back Home");
        assert_eq!(p1["back_button"]["icon"], "arrow-big-left");
        assert_eq!(p1["back_button"]["layout"]["mode"], "free");
        assert_eq!(p1["back_button"]["style"]["bg"], "#00bd7a");
    }
}
