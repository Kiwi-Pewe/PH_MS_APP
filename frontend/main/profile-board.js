// ==================================================================
// profile-board.js - 32-column snap grid, collision, and tile paint.
// Identity tiles sit on the Guilded seam with CSS, not shared cells.
// ==================================================================

const PROFILE_COLS = 32;
const PROFILE_ROW_H = 36;
const PROFILE_GAP = 0;
let profileBoardScale = 1;

function profileCellSize() {
  return PROFILE_ROW_H;
}

function isServerWidgetBoard() {
  return !!(typeof isServerCustomSectionsOpen !== "undefined" && isServerCustomSectionsOpen && typeof serverCustomSelected !== "undefined" && serverCustomSelected && serverCustomSelected.kind === "custom");
}

function isServerCustomLiveView() {
  return !!(typeof serverCustomViewId !== "undefined" && serverCustomViewId && !(typeof isServerCustomSectionsOpen !== "undefined" && isServerCustomSectionsOpen));
}

function isServerWidgetPaint() {
  return isServerWidgetBoard() || isServerCustomLiveView();
}

function profileBoardIsEditing() {
  if (isServerWidgetBoard()) {
    if (typeof currentServerCustomPage === "function" && typeof canEditServerCustomSection === "function") {
      return canEditServerCustomSection(currentServerCustomPage());
    }
    return true;
  }
  return !!(typeof profileEditing !== "undefined" && profileEditing && typeof profileIsOwn !== "undefined" && profileIsOwn);
}

function profileBoardHosts() {
  if (isServerWidgetBoard()) {
    return {
      scroll: document.getElementById("server-custom-board-scroll"),
      fit: document.getElementById("server-custom-board-fit"),
      board: document.getElementById("server-custom-board")
    };
  }
  if (isServerCustomLiveView()) {
    return {
      scroll: document.getElementById("server-custom-view-scroll"),
      fit: document.getElementById("server-custom-view-fit"),
      board: document.getElementById("server-custom-view-board")
    };
  }
  return {
    scroll: document.getElementById("profile-board-scroll"),
    fit: document.getElementById("profile-board-fit"),
    board: document.getElementById("profile-board")
  };
}

function profileBoardElement() {
  return profileBoardHosts().board;
}

function profileBoardPad() {
  const board = profileBoardElement();
  if (!board) return { x: 40, y: 16 };
  const styles = window.getComputedStyle(board);
  return {
    x: (parseFloat(styles.paddingLeft) || 0) + (parseFloat(styles.paddingRight) || 0),
    y: parseFloat(styles.paddingTop) || 0
  };
}

function syncProfileBoardScale() {
  const hosts = profileBoardHosts();
  const scroll = hosts.scroll;
  const fit = hosts.fit;
  const board = hosts.board;
  if (!scroll || !board) return;
  if (board.classList.contains("is-mini-profile-page")) {
    board.style.transform = "none";
    board.style.left = "";
    board.style.position = "";
    profileBoardScale = 1;
    if (fit) {
      fit.style.width = "";
      fit.style.height = "";
      fit.style.overflow = "";
      fit.style.marginLeft = "";
    }
    return;
  }
  board.style.position = "";
  board.style.left = "";
  board.style.padding = "";
  if (typeof applyProfileBoardDisplayGrid === "function") applyProfileBoardDisplayGrid(board);
  else {
    board.style.gridTemplateColumns = "";
    board.style.width = "";
  }
  const pad = profileBoardPad();
  const cols = typeof profileBoardDisplayCols === "function" ? profileBoardDisplayCols() : PROFILE_COLS;
  const designW = cols * PROFILE_ROW_H + pad.x;
  board.style.transform = "none";
  const designH = Math.max(board.offsetHeight, 1);
  const availW = Math.max(1, scroll.clientWidth);
  profileBoardScale = availW / designW;
  board.style.transformOrigin = "top left";
  board.style.transform = "scale(" + profileBoardScale + ")";
  if (fit) {
    fit.style.width = Math.round(designW * profileBoardScale) + "px";
    fit.style.height = Math.round(designH * profileBoardScale) + "px";
    fit.style.overflow = "";
    fit.style.marginLeft = "";
  }
}

function bindProfileBoardScale() {
  const scroll = profileBoardHosts().scroll;
  if (!scroll || scroll.dataset.scaleBound === "1") return;
  scroll.dataset.scaleBound = "1";
  if (typeof ResizeObserver === "undefined") {
    window.addEventListener("resize", () => syncProfileBoardScale());
    return;
  }
  const observer = new ResizeObserver(() => syncProfileBoardScale());
  observer.observe(scroll);
}
// Kiwi lists min/max as (Height, Width). Fields below are minH/minW, maxH/maxW.
const PROFILE_TILE_TYPES = {
  banner: { w: 32, h: 3, minW: 6, minH: 3, maxW: 32, maxH: 5, label: "Banner" },
  avatar: { w: 4, h: 4, minW: 2, minH: 2, maxW: 4, maxH: 4, label: "Avatar" },
  display_name: { w: 5, h: 2, minW: 3, minH: 2, maxW: 5, maxH: 8, label: "Display name" },
  member_since: { w: 6, h: 2, minW: 4, minH: 2, maxW: 10, maxH: 3, label: "Member since" },
  friends: { w: 6, h: 11, minW: 4, minH: 11, maxW: 6, maxH: 15, label: "Friends" },
  header: { w: 16, h: 2, minW: 4, minH: 1, maxW: 32, maxH: 3, label: "Header" },
  body: { w: 14, h: 4, minW: 6, minH: 2, maxW: 32, maxH: 12, label: "Body" },
  footnote: { w: 12, h: 1, minW: 4, minH: 1, maxW: 32, maxH: 3, label: "Footnote" },
  list: { w: 10, h: 6, minW: 6, minH: 3, maxW: 20, maxH: 16, label: "List" },
  spoiler: { w: 10, h: 3, minW: 6, minH: 2, maxW: 20, maxH: 10, label: "Spoiler" },
  divider: { w: 32, h: 1, minW: 1, minH: 1, maxW: 32, maxH: 24, label: "Divider" },
  rail: { w: 8, h: 1, minW: 1, minH: 1, maxW: 8, maxH: 8, label: "Rail" },
  link_tree: { w: 8, h: 10, minW: 5, minH: 6, maxW: 8, maxH: 12, label: "Link Tree" },
  button: { w: 8, h: 2, minW: 4, minH: 1, maxW: 16, maxH: 3, label: "Button" },
  details: { w: 6, h: 2, minW: 5, minH: 2, maxW: 6, maxH: 3, label: "Local Time" },
  local_time: { w: 6, h: 2, minW: 5, minH: 2, maxW: 6, maxH: 3, label: "Local Time" },
  icon: { w: 3, h: 3, minW: 2, minH: 2, maxW: 6, maxH: 6, label: "Icon" },
  clock: { w: 6, h: 3, minW: 4, minH: 2, maxW: 12, maxH: 5, label: "Clock" },
  image: { w: 10, h: 6, minW: 4, minH: 3, maxW: 32, maxH: 32, label: "Image" },
  video: { w: 12, h: 7, minW: 8, minH: 4, maxW: 24, maxH: 16, label: "Video" },
  music: { w: 10, h: 4, minW: 6, minH: 3, maxW: 10, maxH: 4, label: "Music" },
  embed: { w: 12, h: 7, minW: 8, minH: 5, maxW: 20, maxH: 12, label: "Embed" },
  gallery: { w: 6, h: 6, minW: 3, minH: 3, maxW: 9, maxH: 9, label: "Gallery" },
  comments: { w: 12, h: 10, minW: 8, minH: 6, maxW: 24, maxH: 18, label: "Comments" },
  display_server: { w: 10, h: 8, minW: 6, minH: 4, maxW: 16, maxH: 18, label: "Display Server" },
  chat_room: { w: 14, h: 12, minW: 10, minH: 8, maxW: 24, maxH: 20, label: "Chat Room" },
  phone: { w: 14, h: 12, minW: 10, minH: 8, maxW: 24, maxH: 20, label: "Phone" },
  posts: { w: 14, h: 12, minW: 10, minH: 8, maxW: 24, maxH: 20, label: "Posts" },
  steam_profile: { w: 12, h: 7, minW: 8, minH: 5, maxW: 12, maxH: 7, label: "Profile" },
  steam_playing_now: { w: 10, h: 4, minW: 7, minH: 4, maxW: 10, maxH: 6, label: "Playing Now" },
  steam_recently_played: { w: 12, h: 8, minW: 7, minH: 6, maxW: 16, maxH: 16, label: "Recently Played" },
  steam_library: { w: 12, h: 8, minW: 7, minH: 6, maxW: 16, maxH: 16, label: "Library" },
  steam_achievements: { w: 12, h: 8, minW: 7, minH: 6, maxW: 18, maxH: 13, label: "Achievements" },
  steam_badges: { w: 12, h: 8, minW: 7, minH: 6, maxW: 18, maxH: 13, label: "Badges" },
  youtube_channel: { w: 12, h: 7, minW: 8, minH: 5, maxW: 12, maxH: 10, label: "User Profile" },
  youtube_video: { w: 16, h: 12, minW: 12, minH: 10, maxW: 24, maxH: 16, label: "Video" },
  youtube_uploads: { w: 10, h: 8, minW: 10, minH: 5, maxW: 10, maxH: 16, label: "Uploads" },
  youtube_live_now: { w: 16, h: 12, minW: 12, minH: 10, maxW: 24, maxH: 16, label: "Live Now" },
  youtube_playlists: { w: 10, h: 8, minW: 10, minH: 5, maxW: 10, maxH: 16, label: "Playlists" },
  youtube_liked: { w: 10, h: 8, minW: 10, minH: 5, maxW: 10, maxH: 16, label: "Liked videos" },
  youtube_subscriptions: { w: 6, h: 11, minW: 4, minH: 11, maxW: 6, maxH: 15, label: "Subscriptions" },
  youtube_comments: { w: 12, h: 10, minW: 8, minH: 6, maxW: 24, maxH: 18, label: "Comments" },
  youtube_live_chat: { w: 12, h: 10, minW: 8, minH: 6, maxW: 24, maxH: 18, label: "Live chat" },
  youtube_super_chat: { w: 12, h: 8, minW: 7, minH: 6, maxW: 16, maxH: 16, label: "Super Chat" },
  youtube_memberships: { w: 6, h: 11, minW: 4, minH: 11, maxW: 8, maxH: 15, label: "Memberships" },
  frame: { label: "Frame", w: 12, h: 8, minW: 1, minH: 1, maxW: 32, maxH: 81 },
  meter: { label: "Meter", w: 10, h: 3, minW: 6, minH: 1, maxW: 24, maxH: 4 }
};

const DISPLAY_SERVER_MAX = 20;

const PROFILE_PLACEHOLDERS = {
  color_block: { label: "Color block", w: 8, h: 4, minW: 2, minH: 2, maxW: 32, maxH: 12 },
  gif: { label: "GIF", w: 8, h: 6, minW: 4, minH: 3, maxW: 16, maxH: 12 },
  achievements: { label: "Achievements", w: 12, h: 5, minW: 8, minH: 3, maxW: 24, maxH: 12 },
  recently_played: { label: "Recently played", w: 10, h: 4, minW: 6, minH: 3, maxW: 20, maxH: 10 },
  favorite_game: { label: "Favorite game", w: 10, h: 5, minW: 6, minH: 3, maxW: 20, maxH: 10 },
  currently_playing: { label: "Currently playing", w: 10, h: 4, minW: 6, minH: 3, maxW: 20, maxH: 10 },
  want_to_play: { label: "Want to play", w: 10, h: 5, minW: 6, minH: 3, maxW: 20, maxH: 12 },
  games_played: { label: "Games played", w: 12, h: 5, minW: 8, minH: 3, maxW: 24, maxH: 12 },
  game_stats: { label: "Game stats", w: 10, h: 5, minW: 6, minH: 3, maxW: 16, maxH: 10 },
  library: { label: "Library", w: 12, h: 6, minW: 8, minH: 4, maxW: 24, maxH: 14 },
  review: { label: "Review", w: 10, h: 5, minW: 6, minH: 3, maxW: 16, maxH: 10 }
};

Object.keys(PROFILE_PLACEHOLDERS).forEach(type => {
  PROFILE_TILE_TYPES[type] = Object.assign({ placeholder: true }, PROFILE_PLACEHOLDERS[type]);
});

const PROFILE_LINK_PLATFORMS = [
  "YouTube", "Twitch", "Steam", "Discord", "X", "Instagram", "TikTok",
  "GitHub", "Spotify", "Reddit", "Roblox", "Battle.net", "PlayStation",
  "Patreon", "Bluesky", "Crunchyroll", "eBay", "Other"
];

function profileNamedTimezoneRows() {
  if (typeof SERVER_TIMEZONE_OPTIONS !== "undefined" && SERVER_TIMEZONE_OPTIONS.length) {
    return SERVER_TIMEZONE_OPTIONS;
  }
  return [["UTC", "UTC", "UTC"]];
}

function profileZoneOffsetMinutes(zone, at) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23"
    }).formatToParts(at);
    const map = {};
    parts.forEach((part) => { map[part.type] = part.value; });
    const asUtc = Date.UTC(
      Number(map.year),
      Number(map.month) - 1,
      Number(map.day),
      Number(map.hour),
      Number(map.minute),
      Number(map.second)
    );
    return (asUtc - at.getTime()) / 60000;
  } catch (e) {
    return null;
  }
}

function profileClosestNamedTimezone(zone) {
  const want = String(zone || "").trim();
  const rows = profileNamedTimezoneRows();
  if (!want) return "UTC";
  if (typeof serverTimezoneMatch === "function") {
    const match = serverTimezoneMatch(want);
    if (match) return match.value;
  }
  const direct = rows.find((row) => row[1] === want);
  if (direct) return direct[1];
  const samples = [new Date("2026-01-15T12:00:00Z"), new Date("2026-07-15T12:00:00Z")];
  const source = samples.map((at) => profileZoneOffsetMinutes(want, at));
  if (source.some((value) => value == null)) return "UTC";
  let best = "UTC";
  let bestScore = Infinity;
  const sourceRegion = want.split("/")[0];
  rows.forEach((row) => {
    const id = row[1];
    const offsets = samples.map((at) => profileZoneOffsetMinutes(id, at));
    if (offsets.some((value) => value == null)) return;
    let score = 0;
    for (let i = 0; i < source.length; i++) score += Math.abs(source[i] - offsets[i]);
    const sameRegion = id.split("/")[0] === sourceRegion;
    const bestRegion = best.split("/")[0] === sourceRegion;
    if (score < bestScore || (score === bestScore && sameRegion && !bestRegion)) {
      bestScore = score;
      best = id;
    }
  });
  return best;
}

function profileNamedTimezone(zone) {
  return profileClosestNamedTimezone(zone);
}

function profileClockZoneName(zone) {
  const mapped = profileNamedTimezone(zone);
  if (typeof serverTimezoneLabel === "function") return serverTimezoneLabel(mapped);
  return String(mapped || "").replace(/_/g, " ");
}

function profileTileBounds(type, tile) {
  const meta = PROFILE_TILE_TYPES[type] || {};
  const bounds = {
    minW: meta.minW || 1,
    minH: meta.minH || 1,
    maxW: Math.min(meta.maxW || PROFILE_COLS, PROFILE_COLS),
    maxH: meta.maxH || 24,
    w: meta.w || 4,
    h: meta.h || 3
  };
  const orient = profileStripOrientation(type, tile && tile.props, tile && tile.w, tile && tile.h);
  if (orient === "horizontal") {
    bounds.minH = 1;
    bounds.maxH = 1;
    bounds.h = 1;
    if (type === "rail") {
      bounds.minW = 1;
      bounds.maxW = 8;
      bounds.w = Math.min(bounds.w, 8);
    } else {
      bounds.minW = 1;
      bounds.maxW = PROFILE_COLS;
    }
  } else if (type === "steam_recently_played" || type === "steam_library") {
    const extra = steamRecentMinSize(tile && tile.props);
    bounds.minW = extra.minW;
    bounds.minH = extra.minH;
    bounds.maxW = Math.min(16, PROFILE_COLS);
    bounds.maxH = 16;
    if (bounds.minW > bounds.maxW) bounds.minW = bounds.maxW;
    if (bounds.minH > bounds.maxH) bounds.minH = bounds.maxH;
  } else if (type === "steam_achievements" || type === "steam_badges") {
    const extra = type === "steam_badges" ? steamBadgeMinSize(tile && tile.props) : steamAchieveMinSize(tile && tile.props);
    bounds.minW = extra.minW;
    bounds.minH = extra.minH;
    bounds.maxW = Math.min(18, PROFILE_COLS);
    bounds.maxH = 13;
    if (bounds.minW > bounds.maxW) bounds.minW = bounds.maxW;
    if (bounds.minH > bounds.maxH) bounds.minH = bounds.maxH;
  } else if (orient === "vertical") {
    bounds.minW = 1;
    bounds.maxW = 1;
    bounds.w = 1;
    if (type === "rail") {
      bounds.minH = 1;
      bounds.maxH = 8;
      bounds.h = Math.min(bounds.h, 8);
    } else {
      bounds.minH = 1;
      bounds.maxH = 24;
    }
  }
  return bounds;
}

function clampProfileTileSize(type, w, h, originX, tile) {
  const b = profileTileBounds(type, tile || { type, w, h });
  const maxW = originX == null ? b.maxW : Math.min(b.maxW, PROFILE_COLS - originX);
  return {
    w: Math.max(b.minW, Math.min(maxW, w)),
    h: Math.max(b.minH, Math.min(b.maxH, h))
  };
}

function profileNewId(prefix) {
  return prefix + "_" + Math.random().toString(16).slice(2, 10);
}

function cloneProfileLayout(layout) {
  const files = {};
  const ident = layout && layout.identity;
  if (ident) {
    ["avatar", "banner"].forEach((kind) => {
      const media = ident[kind];
      if (media && (media._file || media._previewUrl)) {
        files[kind] = { _file: media._file, _previewUrl: media._previewUrl, _ownedPreview: media._ownedPreview };
      }
    });
  }
  const copy = JSON.parse(JSON.stringify(layout || { pages: [] }));
  copy.grid_cols = PROFILE_COLS;
  if (typeof ensureIdentityLayout === "function") ensureIdentityLayout(copy);
  Object.keys(files).forEach((kind) => {
    copy.identity[kind] = Object.assign({}, copy.identity[kind], files[kind]);
  });
  return copy;
}

function profilePageById(layout, pageId) {
  const pages = (layout && layout.pages) || [];
  return pages.find(page => page.id === pageId) || pages[0] || null;
}

function profileTilesOverlap(a, b) {
  return !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
}

function profileTileAllowsOverlap(tile) {
  return !!(tile && tile.allow_overlap);
}

function profileTileFullyInside(outer, inner) {
  if (!outer || !inner || outer.id === inner.id) return false;
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;
}

function profileFrameMembers(page, frame) {
  if (!frame || frame.type !== "frame") return [];
  return ((page && page.tiles) || []).filter(tile => profileTileFullyInside(frame, tile));
}

function profileFrameMovesContents(tile) {
  return !!(tile && tile.type === "frame" && tile.props && tile.props.group_drag);
}

function profileColliders(page, candidate, skipId) {
  return (page.tiles || []).filter(tile => {
    if (tile.id === skipId) return false;
    if (!profileTilesOverlap(tile, candidate)) return false;
    if (profileTileAllowsOverlap(candidate) || profileTileAllowsOverlap(tile)) return false;
    return true;
  });
}

function profileFits(tile) {
  if (tile.x < 0 || tile.y < 0 || tile.x + tile.w > PROFILE_COLS) return false;
  const b = profileTileBounds(tile.type, tile);
  return tile.w >= b.minW && tile.h >= b.minH && tile.w <= b.maxW && tile.h <= b.maxH;
}

function profileFirstFit(page, w, h, skipId) {
  const maxY = (page.tiles || []).reduce((n, tile) => Math.max(n, tile.y + tile.h), 0) + 8;
  for (let y = 0; y <= maxY; y++) {
    for (let x = 0; x <= PROFILE_COLS - w; x++) {
      const probe = { x, y, w, h };
      if (!profileColliders(page, probe, skipId).length) return { x, y };
    }
  }
  return { x: 0, y: maxY };
}

const PROFILE_TEXT_SIZES = [8, 9, 10, 11, 12, 14, 18, 24];

function defaultTextSize(type, prev) {
  if (prev && prev.text_size != null && PROFILE_TEXT_SIZES.indexOf(Number(prev.text_size)) >= 0) {
    return Number(prev.text_size);
  }
  const old = Number(prev && prev.text_scale);
  if (old === 1) return 12;
  if (old === 3) return 18;
  if (type === "header") return 18;
  if (type === "local_time" || type === "details" || type === "clock" || type === "display_name" || type === "member_since") return 18;
  if (type === "footnote") return 12;
  return 14;
}

const PROFILE_BORDER_STYLES = [
  { value: "solid", label: "Solid" },
  { value: "dashed", label: "Dashed" },
  { value: "dotted", label: "Dotted" },
  { value: "double", label: "Double" }
];

function clampProfileBorderWidth(value, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(10, Math.round(n)));
}

function profileBorderColor(value) {
  const raw = String(value || "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(raw) ? raw.toLowerCase() : "";
}

function clampProfileAngle(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 90;
  return Math.max(0, Math.min(360, Math.round(n)));
}

function clampProfilePercent(value, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function clampProfileSpan(value, fallback, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(max, Math.round(n)));
}

function clampProfileOffset(value, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(-24, Math.min(24, Math.round(n)));
}

function clampProfileLetter(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-8, Math.min(16, Math.round(n)));
}

function clampProfileLeading(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.max(1, Math.min(200, Math.round(n)));
}

function profileTextFont(value) {
  if (value === "serif") return "Georgia, \"Times New Roman\", serif";
  if (value === "mono") return "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  return "";
}

function profileMixColor(color, opacity) {
  const hex = profileBorderColor(color);
  const pct = clampProfilePercent(opacity, 100);
  const base = hex || "var(--panel-alt)";
  if (pct >= 100 && hex) return hex;
  if (pct >= 100) return base;
  return "color-mix(in srgb, " + base + " " + pct + "%, transparent)";
}

function profileGradientPaint(angle, colorA, colorB, offset, fade) {
  const stop = clampProfilePercent(offset, 50);
  const pct = clampProfilePercent(fade, 100);
  const soften = (color) => pct >= 100 ? color : "color-mix(in srgb, " + color + " " + pct + "%, transparent)";
  return "linear-gradient(" + clampProfileAngle(angle) + "deg, " + soften(colorA) + " 0%, " + soften(colorB) + " " + stop + "%)";
}

function defaultBorderChrome(type, row) {
  const prev = row || {};
  const fallbackW = (type === "avatar" || type === "banner") ? 3 : 1;
  const style = String(prev.border_style || "solid").toLowerCase();
  const known = PROFILE_BORDER_STYLES.some(item => item.value === style);
  return {
    border_width: clampProfileBorderWidth(prev.border_width, fallbackW),
    border_color: profileBorderColor(prev.border_color) || "#ffffff",
    border_style: known ? style : "solid",
    border_gradient: !!prev.border_gradient,
    border_color_2: profileBorderColor(prev.border_color_2) || "",
    border_angle: clampProfileAngle(prev.border_angle == null ? 90 : prev.border_angle),
    border_offset: clampProfilePercent(prev.border_offset, 50),
    border_gradient_opacity: clampProfilePercent(prev.border_gradient_opacity, 100)
  };
}

function defaultTextChrome(type, prev) {
  const row = prev || {};
  const card = type !== "header" && type !== "footnote" && type !== "avatar" && type !== "display_name" && type !== "banner" && type !== "divider" && type !== "rail" && type !== "icon";
  return Object.assign({
    text_size: defaultTextSize(type, row),
    text_align: row.text_align === "center" || row.text_align === "right" || row.text_align === "left" || row.text_align === "justify"
      ? row.text_align
      : (type === "display_name" ? "center" : "left"),
    text_color: profileBorderColor(row.text_color) || "",
    text_gradient: !!row.text_gradient,
    text_color_2: profileBorderColor(row.text_color_2) || "",
    text_angle: clampProfileAngle(row.text_angle == null ? 90 : row.text_angle),
    text_offset: clampProfilePercent(row.text_offset, 50),
    text_gradient_opacity: clampProfilePercent(row.text_gradient_opacity, 100),
    letter_spacing: clampProfileLetter(row.letter_spacing),
    line_spacing: clampProfileLeading(row.line_spacing),
    text_font: row.text_font === "serif" || row.text_font === "mono" ? row.text_font : "app",
    show_text_shadow: !!row.show_text_shadow,
    text_shadow_x: clampProfileOffset(row.text_shadow_x, 0),
    text_shadow_y: clampProfileOffset(row.text_shadow_y, 2),
    text_shadow_blur: clampProfileSpan(row.text_shadow_blur, 4, 40),
    text_shadow_color: profileBorderColor(row.text_shadow_color) || "#000000",
    text_shadow_opacity: clampProfilePercent(row.text_shadow_opacity, 40),
    show_text_outline: !!row.show_text_outline,
    text_outline_width: Math.max(1, Math.min(8, clampProfileSpan(row.text_outline_width, 2, 8))),
    text_outline_color: profileBorderColor(row.text_outline_color) || "#000000",
    text_outline_opacity: clampProfilePercent(row.text_outline_opacity, 100),
    show_background: row.show_background != null ? !!row.show_background : card,
    show_border: row.show_border != null ? !!row.show_border : false,
    bg_color: profileBorderColor(row.bg_color) || "",
    bg_opacity: clampProfilePercent(row.bg_opacity, 100),
    bg_gradient: !!row.bg_gradient,
    bg_color_2: profileBorderColor(row.bg_color_2) || "",
    bg_angle: clampProfileAngle(row.bg_angle == null ? 90 : row.bg_angle),
    bg_offset: clampProfilePercent(row.bg_offset, 50),
    bg_gradient_opacity: clampProfilePercent(row.bg_gradient_opacity, 100),
    radius: row.radius == null || row.radius === "" ? 10 : clampProfileSpan(row.radius, 10, 40),
    pad: clampProfileSpan(row.pad, 0, 32),
    show_frame: !!row.show_frame,
    frame_width: clampProfileBorderWidth(row.frame_width, 4),
    frame_color: profileBorderColor(row.frame_color) || "#ffffff",
    frame_gradient: !!row.frame_gradient,
    frame_color_2: profileBorderColor(row.frame_color_2) || "",
    frame_angle: clampProfileAngle(row.frame_angle == null ? 90 : row.frame_angle),
    frame_offset: clampProfilePercent(row.frame_offset, 50),
    frame_gradient_opacity: clampProfilePercent(row.frame_gradient_opacity, 100),
    show_shadow: !!row.show_shadow,
    shadow_x: clampProfileOffset(row.shadow_x, 0),
    shadow_y: clampProfileOffset(row.shadow_y, 4),
    shadow_blur: clampProfileSpan(row.shadow_blur, 12, 40),
    shadow_spread: clampProfileSpan(row.shadow_spread, 0, 24),
    shadow_color: profileBorderColor(row.shadow_color) || "#000000",
    shadow_opacity: clampProfilePercent(row.shadow_opacity, 35),
    shadow_inset: !!row.shadow_inset,
    spoiler: !!row.spoiler
  }, defaultBorderChrome(type, row));
}

function profileTitleSpec(type) {
  const meta = (typeof PROFILE_TILE_TYPES !== "undefined" && PROFILE_TILE_TYPES[type]) || {};
  const staff = type === "friends" && typeof isServerWidgetPaint === "function" && isServerWidgetPaint();
  const map = {
    frame: { skip: true },
    spoiler: { skip: true },
    video: { skip: true },
    music: { skip: true },
    body: { defaultOn: false, placeholder: "About" },
    bio: { defaultOn: true, fallback: "About" },
    comments: { defaultOn: true, fallback: "Comments" },
    display_server: { defaultOn: true, fallback: "Server List" },
    member_since: { defaultOn: true, fallback: (typeof isServerWidgetPaint === "function" && isServerWidgetPaint()) ? "Creation Date" : "Member since" },
    friends: { defaultOn: true, fallback: staff ? "Staff" : "Friends" },
    link_tree: { defaultOn: true, fallback: "Links" },
    chat_room: { defaultOn: true, fallback: "Chat rooms" },
    phone: { defaultOn: true, fallback: "Phone" },
    posts: { defaultOn: true, fallback: "Posts" },
    meter: { defaultOn: false, fallback: "Meter", placeholder: "Meter" },
    clock: { defaultOn: false, placeholder: "Title" },
    steam_profile: { defaultOn: false, fallback: "Steam profile", align: "center" },
    steam_playing_now: { defaultOn: false, fallback: "Currently playing" },
    steam_recently_played: { defaultOn: false, fallback: "Recently played" },
    steam_library: { defaultOn: false, fallback: "Library" },
    steam_achievements: { defaultOn: false, fallback: "Achievements" },
    steam_badges: { defaultOn: false, fallback: "Badges" },
    youtube_channel: { defaultOn: false, fallback: "YouTube", align: "center" },
    youtube_video: { defaultOn: false, fallback: "YouTube video" },
    youtube_uploads: { defaultOn: false, fallback: "Uploads" },
    youtube_live_now: { defaultOn: false, fallback: "Live Now" },
    youtube_playlists: { defaultOn: false, fallback: "Playlists" },
    youtube_liked: { defaultOn: false, fallback: "Liked videos" },
    youtube_subscriptions: { defaultOn: true, fallback: "Subscriptions" },
    youtube_comments: { defaultOn: false, fallback: "YouTube comments" },
    youtube_live_chat: { defaultOn: false, fallback: "Live chat" },
    youtube_super_chat: { defaultOn: false, fallback: "Super Chat" },
    youtube_memberships: { defaultOn: true, fallback: "Memberships" }
  };
  const spec = map[type] || { defaultOn: !!meta.placeholder, fallback: meta.placeholder ? (meta.label || "") : "" };
  if (!spec.placeholder) spec.placeholder = spec.fallback || meta.label || "Title";
  if (!spec.fallback && meta.label && spec.defaultOn) spec.fallback = meta.label;
  return spec;
}

function attachProfileTitle(type, prev, props) {
  if (!props) props = {};
  if (type === "frame" || type === "spoiler" || type === "video" || type === "music") return props;
  const spec = profileTitleSpec(type);
  const titleAlign = prev.title_align === "center" || prev.title_align === "right"
    ? prev.title_align
    : (spec.align === "center" || spec.align === "right" ? spec.align : "left");
  let show;
  if (prev.show_title == null) {
    show = !!(spec.defaultOn || (type === "clock" && String(prev.label || "").trim()));
  } else {
    show = !!prev.show_title;
  }
  let title = String(prev.title || "").trim();
  if (!title && prev.label) title = String(prev.label).trim();
  if (!title) title = spec.fallback || "";
  props.show_title = show;
  props.title = title;
  props.title_align = titleAlign;
  return props;
}

function mountProfileTitleBand(el, tile, fallback, defaultOn, defaultAlign) {
  if (!el) return false;
  const props = (tile && tile.props) || {};
  const show = props.show_title == null ? !!defaultOn : !!props.show_title;
  const text = String(props.title || "").trim() || String(props.label || "").trim() || (fallback || "");
  if (!show) {
    delete el.dataset.titleAlign;
    return false;
  }
  const editing = typeof profileEditing !== "undefined" && profileEditing && typeof profileIsOwn !== "undefined" && profileIsOwn;
  if (!text && !editing) {
    delete el.dataset.titleAlign;
    return false;
  }
  const align = props.title_align === "left" || props.title_align === "center" || props.title_align === "right"
    ? props.title_align
    : (defaultAlign === "center" || defaultAlign === "right" ? defaultAlign : "left");
  el.dataset.titleAlign = align;
  el.classList.add("has-title-band");
  const title = document.createElement("div");
  title.className = "profile-tile-head" + (text ? "" : " is-empty");
  title.textContent = text || "Title";
  el.insertBefore(title, el.firstChild);
  return true;
}

function finishProfileTitleBand(el, tile) {
  if (!el || !tile) return;
  if (tile.type === "frame" || tile.type === "spoiler" || tile.type === "video" || tile.type === "music") return;
  if (tile.type === "chat_room" || tile.type === "phone" || tile.type === "posts") return;
  if (el.classList.contains("has-title-band")) return;
  const spec = profileTitleSpec(tile.type);
  if (spec.skip) return;
  let defaultOn = !!spec.defaultOn;
  if (tile.type === "clock" && tile.props && String(tile.props.label || "").trim() && tile.props.show_title == null) defaultOn = true;
  const fallback = spec.fallback || spec.placeholder || ((PROFILE_TILE_TYPES[tile.type] || {}).label) || "";
  mountProfileTitleBand(el, tile, fallback, defaultOn, spec.align);
}

function defaultProfileTileProps(type, existing) {
  const prev = existing || {};
  return attachProfileTitle(type, prev, profileTilePropsBare(type, prev));
}

function profileTilePropsBare(type, prev) {
  prev = prev || {};
  const chrome = defaultTextChrome(type, prev);
  if (type === "bio") return Object.assign({ text: prev.text || "" }, chrome);
  if (type === "local_time" || type === "details") {
    const align = prev.text_align === "left" || prev.text_align === "right" || prev.text_align === "center" || prev.text_align === "justify"
      ? prev.text_align
      : "center";
    const format = prev.time_format === "24" || prev.time_format === "system" ? prev.time_format : "12";
    return Object.assign({}, chrome, {
      timezone: prev.timezone || (profileIsOwn ? profileTimezoneGuess() : "") || "",
      time_format: format,
      show_date: !!prev.show_date,
      month_style: prev.month_style === "name" ? "name" : "num",
      year_style: prev.year_style === "2" ? "2" : "full",
      text_align: align
    });
  }
  if (type === "banner") {
    return Object.assign({
      color: prev.color ? prev.color : "#1e6b8a",
      show_border: false
    }, defaultBorderChrome(type, prev));
  }
  if (type === "avatar") {
    return Object.assign({ show_border: false }, defaultBorderChrome(type, prev));
  }
  if (type === "display_name") {
    const align = prev.text_align === "left" || prev.text_align === "right" || prev.text_align === "center" || prev.text_align === "justify"
      ? prev.text_align
      : "center";
    return Object.assign({}, defaultTextChrome(type, prev), {
      show_status: !!prev.show_status,
      show_pronouns: !!prev.show_pronouns,
      show_aliases: prev.show_aliases !== false,
      text_align: align
    });
  }
  if (type === "header") return Object.assign({ text: prev.text || "", level: 1 }, chrome);
  if (type === "body") {
    const titleAlign = prev.title_align === "center" || prev.title_align === "right" ? prev.title_align : "left";
    return Object.assign({
      text: prev.text || "",
      show_title: !!prev.show_title,
      title: prev.title || "",
      title_align: titleAlign
    }, chrome);
  }
  if (type === "footnote") return Object.assign({ text: prev.text || "" }, chrome);
  if (type === "list") return Object.assign({ style: "bullet", items: Array.isArray(prev.items) ? prev.items.slice() : [] }, chrome);
  if (type === "spoiler") return Object.assign({ title: prev.title || "", text: prev.text || "", start_open: !!prev.start_open }, chrome);
  if (type === "divider") {
    return Object.assign({
      style: prev.style || "solid",
      orientation: prev.orientation === "vertical" ? "vertical" : "horizontal"
    }, chrome);
  }
  if (type === "rail") {
    const style = String(prev.style || "solid").toLowerCase();
    const known = PROFILE_BORDER_STYLES.some(item => item.value === style);
    return Object.assign({
      orientation: prev.orientation === "vertical" ? "vertical" : "horizontal",
      thickness: clampProfileBorderWidth(prev.thickness, 4),
      color: profileBorderColor(prev.color) || "#ffffff",
      style: known ? style : "solid"
    }, chrome);
  }
  if (type === "frame") {
    return Object.assign({}, chrome, { group_drag: !!prev.group_drag });
  }
  if (type === "meter") {
    const align = prev.title_align === "center" || prev.title_align === "right" ? prev.title_align : "left";
    const marks = Array.isArray(prev.milestones) ? prev.milestones.slice(0, 5).map(row => ({
      name: String((row && row.name) || "").trim().slice(0, 32),
      threshold: profileMeterNumber(row && row.threshold, 0)
    })) : [];
    return Object.assign({}, chrome, {
      show_title: !!prev.show_title,
      title: prev.title == null ? "Meter" : String(prev.title).slice(0, 48),
      title_align: align,
      current: profileMeterNumber(prev.current, 0),
      goal: profileMeterNumber(prev.goal, 100),
      milestones: marks
    });
  }
  if (type === "link_tree") {
    return Object.assign({
      links: Array.isArray(prev.links) ? prev.links.map(row => Object.assign({}, row)) : [],
      link_size: clampProfileLinkSize(prev.link_size)
    }, chrome);
  }
  if (type === "friends") {
    const roles = Array.isArray(prev.role_ids) ? prev.role_ids.map((id) => String(id)).filter(Boolean) : [];
    const mode = prev.mode === "selected" || prev.mode === "mutuals" ? prev.mode : "all";
    const ids = [];
    (Array.isArray(prev.friend_ids) ? prev.friend_ids : []).forEach((item) => {
      const n = Number(item);
      if (Number.isFinite(n) && n > 0 && ids.indexOf(n) < 0) ids.push(n);
    });
    return Object.assign({
      friend_size: clampProfileEntrySize(prev.friend_size),
      role_ids: roles,
      mode,
      friend_ids: ids.slice(0, 24)
    }, chrome);
  }
  if (type === "youtube_subscriptions") return Object.assign({ channel_size: clampProfileEntrySize(prev.channel_size) }, chrome);
  if (type === "featured_server") {
    return Object.assign({ server_id: String(prev.server_id || "").trim().toUpperCase() }, chrome);
  }
  if (type === "button") {
    const action = prev.action === "page" || prev.action === "friend" || prev.action === "create_post" ? prev.action : "link";
    return Object.assign({
      label: prev.label || "Button",
      action,
      url: prev.url || "",
      page_id: prev.page_id || ""
    }, chrome);
  }
  if (type === "icon") {
    return Object.assign({
      emoji: profileIconEmoji(prev.emoji),
      icon_size: clampProfileEntrySize(prev.icon_size)
    }, chrome);
  }
  if (type === "image") {
    return Object.assign({
      key: prev.key || "",
      url: prev.url || "",
      mime: prev.mime || "",
      size: prev.size || 0,
      name: prev.name || ""
    }, chrome);
  }
  if (type === "video") {
    return Object.assign({
      key: prev.key || "",
      url: prev.url || "",
      mime: prev.mime || "",
      size: prev.size || 0,
      name: prev.name || "",
      transparent_player: !!prev.transparent_player,
      show_player_when_paused: prev.show_player_when_paused == null ? true : !!prev.show_player_when_paused
    }, chrome);
  }
  if (type === "music") {
    return Object.assign({
      tracks: Array.isArray(prev.tracks) ? prev.tracks.map(row => Object.assign({}, row || {})) : []
    }, chrome);
  }
  if (type === "embed") {
    return Object.assign({
      url: prev.url || "",
      provider: prev.provider || "",
      embed_id: prev.embed_id || "",
      kind: prev.kind || ""
    }, chrome);
  }
  if (type === "gallery") {
    return Object.assign({
      items: Array.isArray(prev.items) ? prev.items.map(row => Object.assign({}, row || {})) : [],
      mode: prev.mode === "slideshow" ? "slideshow" : "manual",
      transition: prev.transition === "fade" ? "fade" : "cut",
      speed: typeof clampGallerySpeed === "function" ? clampGallerySpeed(prev.speed) : (Number(prev.speed) || 4),
      shuffle: !!prev.shuffle
    }, chrome);
  }
  if (type === "comments") {
    return Object.assign({
      friends_only: !!prev.friends_only,
      owner_can_post: !!prev.owner_can_post
    }, chrome);
  }
  if (type === "chat_room") {
    const mode = prev.mode === "profile" ? "profile" : "rooms";
    const titleAlign = prev.title_align === "center" || prev.title_align === "right" ? prev.title_align : "left";
    return Object.assign({
      title: String(prev.title || "").trim() || (mode === "profile" ? "Profile chat" : "Chat rooms"),
      mode,
      owner_rooms: !!prev.owner_rooms,
      show_title: prev.show_title == null ? true : !!prev.show_title,
      title_align: titleAlign
    }, chrome);
  }
  if (type === "phone") {
    const titleAlign = prev.title_align === "center" || prev.title_align === "right" ? prev.title_align : "left";
    return Object.assign({
      title: String(prev.title || "").trim() || "Phone",
      show_title: prev.show_title == null ? true : !!prev.show_title,
      title_align: titleAlign
    }, chrome);
  }
  if (type === "posts") {
    const feed = prev.feed === "following" || prev.feed === "timeline" ? prev.feed : "explore";
    const titleAlign = prev.title_align === "center" || prev.title_align === "right" ? prev.title_align : "left";
    return Object.assign({
      title: String(prev.title || "").trim() || "Posts",
      feed,
      search: String(prev.search || "").trim(),
      show_title: prev.show_title == null ? true : !!prev.show_title,
      title_align: titleAlign
    }, chrome);
  }
  if (type === "display_server") {
    const ids = [];
    const seen = {};
    const raw = Array.isArray(prev.server_ids) ? prev.server_ids.slice() : [];
    const one = String(prev.server_id || "").trim().toUpperCase();
    if (one) raw.unshift(one);
    raw.forEach((item) => {
      const code = String(item || "").trim().toUpperCase();
      if (!/^[234679ACDEFGHJKLMNPQRTUVWXYZ]{10}$/.test(code) || seen[code]) return;
      if (ids.length >= DISPLAY_SERVER_MAX) return;
      seen[code] = true;
      ids.push(code);
    });
    let mode = prev.mode === "featured" || prev.mode === "mutuals" ? prev.mode : "all";
    if (prev.mode !== "all" && prev.mode !== "featured" && prev.mode !== "mutuals") {
      mode = ids.length ? "featured" : "all";
    }
    return Object.assign({
      title: String(prev.title || "").trim() || "Server List",
      server_ids: ids,
      mode
    }, chrome);
  }
  if (type === "clock" || type === "countdown") {
    const mode = prev.mode === "countdown" || prev.mode === "timer" ? prev.mode : (type === "countdown" ? "countdown" : "world");
    const align = prev.text_align === "left" || prev.text_align === "right" || prev.text_align === "center" || prev.text_align === "justify"
      ? prev.text_align
      : "center";
    const format = prev.time_format === "24" || prev.time_format === "system" ? prev.time_format : "12";
    return Object.assign({}, chrome, {
      mode,
      timezone: profileNamedTimezone(prev.timezone || profileTimezoneGuess() || "UTC"),
      time_format: format,
      show_date: !!prev.show_date,
      show_zone: !!prev.show_zone,
      show_seconds: !!prev.show_seconds,
      month_style: prev.month_style === "name" ? "name" : "num",
      year_style: prev.year_style === "2" ? "2" : "full",
      label: prev.label || "",
      target_at: prev.target_at || "",
      start_at: prev.start_at || "",
      text_align: align
    });
  }
  return Object.assign({}, chrome);
}

function placeProfileTile(page, type) {
  const size = PROFILE_TILE_TYPES[type] || { w: 4, h: 3 };
  const spot = profileFirstFit(page, size.w, size.h);
  const tile = {
    id: profileNewId("tile"),
    type,
    x: spot.x,
    y: spot.y,
    w: size.w,
    h: size.h,
    allow_overlap: type === "frame",
    z_index: 0,
    props: defaultProfileTileProps(type)
  };
  page.tiles = (page.tiles || []).concat([tile]);
  return tile;
}

function resetProfileTile(tile) {
  const size = PROFILE_TILE_TYPES[tile.type] || { w: 4, h: 3 };
  tile.w = size.w;
  tile.h = size.h;
  tile.allow_overlap = tile.type === "frame";
  tile.z_index = 0;
  tile.props = defaultProfileTileProps(tile.type, tile.props);
  if (tile.x + tile.w > PROFILE_COLS) tile.x = Math.max(0, PROFILE_COLS - tile.w);
  const page = typeof currentProfilePage === "function" ? currentProfilePage() : profilePageById(profileDraft, profileActivePageId);
  if (page && profileColliders(page, tile, tile.id).length) {
    const spot = profileFirstFit(page, tile.w, tile.h, tile.id);
    tile.x = spot.x;
    tile.y = spot.y;
  }
}

function profileTileStyle(tile) {
  return {
    gridColumn: (tile.x + 1) + " / span " + tile.w,
    gridRow: (tile.y + 1) + " / span " + tile.h
  };
}

function applyProfileTileStyle(el, tile) {
  el.style.gridColumn = (tile.x + 1) + " / span " + tile.w;
  el.style.gridRow = (tile.y + 1) + " / span " + tile.h;
  el.classList.toggle("is-compact-row", Number(tile.h) === 1);
}

function profileUsesTextChrome(type) {
  return type === "header" || type === "body" || type === "footnote" || type === "list" || type === "spoiler" || type === "bio";
}

function profileHasTextFormat(type) {
  return profileUsesTextChrome(type) || type === "button" || type === "local_time" || type === "details" || type === "clock" || type === "comments" || type === "display_server" || type === "chat_room" || type === "phone" || type === "posts" || type === "display_name" || type === "meter" || type === "member_since" || type === "friends" || type === "link_tree" || type === "steam_profile" || type === "steam_playing_now" || type === "steam_recently_played" || type === "steam_library" || type === "steam_achievements" || type === "steam_badges" || type === "featured_server" || String(type || "").indexOf("youtube_") === 0;
}

function profileTextChrome(props, type) {
  return defaultTextChrome(type, props || {});
}

function profileTextFill(chrome) {
  const second = profileBorderColor(chrome.text_color_2);
  if (!chrome.text_gradient || !second) return "";
  const start = profileBorderColor(chrome.text_color) || "var(--text)";
  return profileGradientPaint(chrome.text_angle, start, second, chrome.text_offset, chrome.text_gradient_opacity);
}

function applyProfileTextPaint(el, chrome) {
  const look = chrome || {};
  el.dataset.textAlign = look.text_align || "left";
  el.style.setProperty("--profile-text-size", (look.text_size || 14) + "pt");
  const solid = profileBorderColor(look.text_color);
  const paint = profileTextFill(look);
  el.classList.toggle("has-text-color", !!solid && !paint);
  if (solid) el.style.setProperty("--profile-text-color", solid);
  else el.style.removeProperty("--profile-text-color");
  el.classList.toggle("has-text-gradient", !!paint);
  if (paint) el.style.setProperty("--profile-text-paint", paint);
  else el.style.removeProperty("--profile-text-paint");
  const font = profileTextFont(look.text_font);
  el.classList.toggle("has-text-font", !!font);
  if (font) el.style.setProperty("--profile-text-font", font);
  else el.style.removeProperty("--profile-text-font");
  const track = clampProfileLetter(look.letter_spacing);
  el.classList.toggle("has-text-track", track !== 0);
  if (track) el.style.setProperty("--profile-letter-spacing", track + "px");
  else el.style.removeProperty("--profile-letter-spacing");
  const leading = clampProfileLeading(look.line_spacing);
  el.classList.toggle("has-text-leading", leading > 0);
  if (leading) el.style.setProperty("--profile-line-height", (leading / 100).toFixed(2));
  else el.style.removeProperty("--profile-line-height");
  el.classList.toggle("has-text-shadow", !!look.show_text_shadow);
  if (look.show_text_shadow) {
    const color = profileMixColor(look.text_shadow_color || "#000000", look.text_shadow_opacity);
    el.style.setProperty("--profile-text-shadow", look.text_shadow_x + "px " + look.text_shadow_y + "px " + look.text_shadow_blur + "px " + color);
  } else {
    el.style.removeProperty("--profile-text-shadow");
  }
  el.classList.toggle("has-text-outline", !!look.show_text_outline);
  if (look.show_text_outline) {
    const color = profileMixColor(look.text_outline_color || "#000000", look.text_outline_opacity);
    const width = Math.max(1, Math.min(8, Number(look.text_outline_width) || 2));
    el.style.setProperty("--profile-text-outline-width", width + "px");
    el.style.setProperty("--profile-text-outline-color", color);
  } else {
    el.style.removeProperty("--profile-text-outline-width");
    el.style.removeProperty("--profile-text-outline-color");
  }
}

function mountSteamTitle(el, tile, label, fallback) {
  const spec = typeof profileTitleSpec === "function" ? profileTitleSpec(tile && tile.type) : { defaultOn: false, align: fallback };
  const fallbackAlign = fallback || spec.align || "left";
  mountProfileTitleBand(el, tile, label, spec.defaultOn, fallbackAlign);
}

function profileFillPaint(chrome) {
  if (!chrome.show_background) return "";
  const opacity = clampProfilePercent(chrome.bg_opacity, 100);
  const first = profileMixColor(chrome.bg_color, opacity);
  if (chrome.bg_gradient && profileBorderColor(chrome.bg_color_2)) {
    return profileGradientPaint(chrome.bg_angle, first, profileMixColor(chrome.bg_color_2, opacity), chrome.bg_offset, chrome.bg_gradient_opacity);
  }
  if (profileBorderColor(chrome.bg_color) || opacity < 100) return first;
  return "";
}

function clearProfileRings(el) {
  el.classList.remove("has-widget-border", "has-gradient-border", "has-widget-frame", "has-widget-pad");
  el.style.boxShadow = "";
  ["--profile-widget-border-width", "--profile-widget-border-color", "--profile-widget-border-style", "--profile-border-paint", "--profile-frame-width", "--profile-frame-paint", "--profile-pad"].forEach((name) => {
    el.style.removeProperty(name);
  });
}

function applyProfileRing(el, className, width, paint, widthVar, paintVar) {
  el.classList.add(className);
  el.style.setProperty(widthVar, width + "px");
  el.style.setProperty(paintVar, paint);
}

function applyProfileFramePaint(el, chrome) {
  el.classList.remove("has-widget-frame");
  if (!chrome.show_frame) return;
  const second = profileBorderColor(chrome.frame_color_2);
  const paint = chrome.frame_gradient && second
    ? profileGradientPaint(chrome.frame_angle, chrome.frame_color, second, chrome.frame_offset, chrome.frame_gradient_opacity)
    : chrome.frame_color;
  applyProfileRing(el, "has-widget-frame", chrome.frame_width, paint, "--profile-frame-width", "--profile-frame-paint");
}

function applyProfileShadowPaint(el, chrome) {
  if (!chrome.show_shadow) {
    el.style.boxShadow = "";
    return;
  }
  const color = profileMixColor(chrome.shadow_color || "#000000", chrome.shadow_opacity);
  const inset = chrome.shadow_inset ? "inset " : "";
  el.style.boxShadow = inset + chrome.shadow_x + "px " + chrome.shadow_y + "px " + chrome.shadow_blur + "px " + chrome.shadow_spread + "px " + color;
}

function applyProfileShapePaint(el, chrome, type) {
  if (type !== "avatar" && chrome.radius != null) el.style.borderRadius = chrome.radius + "px";
  const frameW = chrome.show_frame ? chrome.frame_width : 0;
  const pad = Math.max(clampProfileSpan(chrome.pad, 0, 32), frameW);
  if (pad > 0 && type !== "avatar") {
    el.classList.add("has-widget-pad");
    el.style.setProperty("--profile-pad", pad + "px");
  }
}

function applyProfileBorderPaint(el, chrome) {
  el.classList.remove("has-widget-border", "has-gradient-border");
  el.style.removeProperty("--profile-widget-border-width");
  el.style.removeProperty("--profile-widget-border-color");
  el.style.removeProperty("--profile-widget-border-style");
  el.style.removeProperty("--profile-border-paint");
  if (!chrome.show_border) return;
  const second = profileBorderColor(chrome.border_color_2);
  if (chrome.border_gradient && second) {
    applyProfileRing(
      el,
      "has-gradient-border",
      chrome.border_width,
      profileGradientPaint(chrome.border_angle, chrome.border_color, second, chrome.border_offset, chrome.border_gradient_opacity),
      "--profile-widget-border-width",
      "--profile-border-paint"
    );
    return;
  }
  el.classList.add("has-widget-border");
  el.style.setProperty("--profile-widget-border-width", chrome.border_width + "px");
  el.style.setProperty("--profile-widget-border-color", chrome.border_color);
  el.style.setProperty("--profile-widget-border-style", chrome.border_style);
}

function applyProfileWidgetSurface(el, tile) {
  if (tile.type === "avatar" || tile.type === "banner") return;
  const chrome = profileTextChrome(tile.props, tile.type);
  clearProfileRings(el);
  el.style.background = "";
  el.style.borderRadius = "";
  if (tile.type !== "display_name") {
    el.classList.toggle("is-clear", !chrome.show_background);
    el.classList.toggle("has-surface", !!chrome.show_background);
    const fill = profileFillPaint(chrome);
    if (fill) el.style.background = fill;
  }
  applyProfileBorderPaint(el, chrome);
  applyProfileFramePaint(el, chrome);
  applyProfileShadowPaint(el, chrome);
  applyProfileShapePaint(el, chrome, tile.type);
}

function mountProfileTextChrome(el, tile) {
  const chrome = profileTextChrome(tile.props, tile.type);
  el.classList.add("is-text-chrome");
  applyProfileTextPaint(el, chrome);
  applyProfileWidgetSurface(el, tile);
  const shell = document.createElement("div");
  shell.className = "profile-text-shell";
  if (tile.type === "body" && tile.props && tile.props.show_title) {
    const titleText = String(tile.props.title || "").trim();
    if (titleText || (profileEditing && profileIsOwn)) {
      el.classList.add("has-title-band");
      el.dataset.titleAlign = tile.props.title_align === "center" || tile.props.title_align === "right" ? tile.props.title_align : "left";
      const title = document.createElement("div");
      title.className = "profile-text-title" + (titleText ? "" : " is-empty");
      title.textContent = titleText || "Title";
      const rule = document.createElement("div");
      rule.className = "profile-text-rule";
      shell.appendChild(title);
      shell.appendChild(rule);
    }
  }
  const slot = document.createElement("div");
  slot.className = "profile-text-slot";
  shell.appendChild(slot);
  el.appendChild(shell);
  return slot;
}

function applyProfileTileBorder(el, tile, face) {
  const target = face || el;
  const chrome = profileTextChrome(tile.props, tile.type);
  clearProfileRings(target);
  const gradientBorder = !!(chrome.show_border && chrome.border_gradient && profileBorderColor(chrome.border_color_2));
  if (gradientBorder) {
    target.style.border = "none";
    applyProfileBorderPaint(target, chrome);
  } else if (chrome.show_border) {
    target.style.border = chrome.border_width + "px " + chrome.border_style + " " + chrome.border_color;
  } else {
    target.style.border = "";
  }
  applyProfileFramePaint(target, chrome);
  applyProfileShadowPaint(target, chrome);
  if (tile.type === "banner") applyProfileShapePaint(target, chrome, tile.type);
}

function profileOwnerStatus() {
  return (profileUser && profileUser.status) || "";
}

function profileOwnerPronouns() {
  return (profileUser && profileUser.pronouns) || "";
}

function profileOwnerAliases() {
  const names = (profileUser && profileUser.aliases) || [];
  const current = profileOwnerName();
  return names.filter(name => name && name !== current);
}

function profileOwnerMemberSince() {
  if (isServerWidgetPaint()) {
    const raw = currentServerData && currentServerData.created_at;
    if (!raw) return "";
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }
  const raw = profileUser && profileUser.member_since;
  if (!raw) return "";
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function profileOwnerName() {
  if (isServerWidgetPaint()) {
    const listed = (typeof serverList !== "undefined" ? serverList : []).find((row) => row && String(row.id) === String(currentServerId));
    return (listed && listed.name) || (currentServerData && currentServerData.name) || "Server";
  }
  if (!profileUser) return myDisplayName || myUsername || "—";
  return profileUser.display_name || profileUser.username || "—";
}

function profileOwnerHandle() {
  if (isServerWidgetPaint()) return "";
  if (!profileUser) return myUsername || "";
  return profileUser.username || "";
}

function clampProfileEntrySize(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 5;
  return Math.max(1, Math.min(10, Math.round(n)));
}

function clampProfileZIndex(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function profileTileZIndex(tile) {
  if (!tile) return 0;
  if (tile.z_index != null) return clampProfileZIndex(tile.z_index);
  return clampProfileZIndex(tile.props && tile.props.z_index);
}

function profileTilesForPaint(tiles) {
  const rows = (tiles || []).map((tile, index) => ({ tile, index }));
  const byStack = (a, b) => {
    const za = profileTileZIndex(a.tile);
    const zb = profileTileZIndex(b.tile);
    if (za !== zb) return za - zb;
    return a.index - b.index;
  };
  const frames = rows.filter(row => row.tile && row.tile.type === "frame").sort(byStack);
  const rest = rows.filter(row => !row.tile || row.tile.type !== "frame").sort(byStack);
  return frames.concat(rest);
}

function profileIconEmoji(value) {
  const text = String(value || "").trim();
  if (!text) return "⭐";
  if (typeof EMOJI_CHARS_DESC !== "undefined") {
    for (let i = 0; i < EMOJI_CHARS_DESC.length; i++) {
      const ch = EMOJI_CHARS_DESC[i];
      if (ch && text.indexOf(ch) !== -1) return ch;
    }
  }
  const chars = Array.from(text);
  return chars[0] || "⭐";
}

function applyProfileEntrySize(el, size, iconVar, textVar) {
  const n = clampProfileEntrySize(size);
  el.style.setProperty(iconVar, (14 + n * 2) + "px");
  el.style.setProperty(textVar, (10.5 + n * 0.7) + "px");
}

function clampProfileLinkSize(value) {
  return clampProfileEntrySize(value);
}

function applyProfileLinkSize(el, tile) {
  applyProfileEntrySize(el, tile.props && tile.props.link_size, "--profile-link-icon", "--profile-link-text");
}

function applyProfileFriendSize(el, tile) {
  applyProfileEntrySize(el, tile.props && tile.props.friend_size, "--profile-friend-icon", "--profile-friend-text");
}

function applyProfileSubSize(el, tile) {
  applyProfileEntrySize(el, tile.props && tile.props.channel_size, "--profile-friend-icon", "--profile-friend-text");
}

function applyProfileMemberSize(el, tile) {
  const n = clampProfileEntrySize(tile.props && tile.props.member_size);
  el.style.setProperty("--profile-friend-icon", (22 + n * 2) + "px");
  el.style.setProperty("--profile-friend-text", (10.5 + n * 0.7) + "px");
}

function applyProfileIconSize(el, tile) {
  const n = clampProfileEntrySize(tile.props && tile.props.icon_size);
  el.style.setProperty("--profile-icon-glyph", (20 + n * 8) + "px");
}

function profilePlatformLetter(name) {
  if (name === "Battle.net") return "Bn";
  if (name === "PlayStation") return "PS";
  if (name === "Crunchyroll") return "Cr";
  if (name === "GitHub") return "GH";
  if (name === "TikTok") return "TT";
  if (name === "Twitch") return "Tw";
  if (name === "Instagram") return "Ig";
  if (name === "Spotify") return "Sp";
  return (name || "?").slice(0, 1);
}

function profileLinkFaviconUrl(url) {
  const clean = profileCleanHttpUrl(url);
  if (!clean) return "";
  try {
    const host = new URL(clean).hostname;
    if (!host) return "";
    return "https://www.google.com/s2/favicons?sz=64&domain=" + encodeURIComponent(host);
  } catch (e) {
    return "";
  }
}

function paintProfileLinkFace(host, row) {
  if (!host) return;
  host.textContent = "";
  const letter = profilePlatformLetter(row && row.platform);
  const fav = profileLinkFaviconUrl(row && row.url);
  if (!fav) {
    host.textContent = letter;
    return;
  }
  const img = document.createElement("img");
  img.alt = "";
  img.referrerPolicy = "no-referrer";
  img.addEventListener("error", () => {
    img.remove();
    host.textContent = letter;
  });
  img.src = fav;
  host.appendChild(img);
}

function profileStripOrientation(type, props, w, h) {
  if (type !== "divider" && type !== "rail") return "";
  if (props && props.orientation === "vertical") return "vertical";
  if (props && props.orientation === "horizontal") return "horizontal";
  if (Number(w) === 1 && Number(h) > 1) return "vertical";
  return "horizontal";
}

function rotateProfileStrip(tile) {
  if (tile.type !== "divider" && tile.type !== "rail") return;
  tile.props = defaultProfileTileProps(tile.type, tile.props);
  const vertical = profileStripOrientation(tile.type, tile.props, tile.w, tile.h) === "vertical";
  const long = vertical ? tile.h : tile.w;
  tile.props.orientation = vertical ? "horizontal" : "vertical";
  if (tile.props.orientation === "vertical") {
    tile.w = 1;
    tile.h = long;
  } else {
    tile.h = 1;
    tile.w = long;
  }
  const size = clampProfileTileSize(tile.type, tile.w, tile.h, tile.x, tile);
  tile.w = size.w;
  tile.h = size.h;
  if (tile.x + tile.w > PROFILE_COLS) tile.x = Math.max(0, PROFILE_COLS - tile.w);
}

function paintProfileDivider(tile, el) {
  applyProfileWidgetSurface(el, tile);
  const vertical = profileStripOrientation(tile.type, tile.props, tile.w, tile.h) === "vertical";
  const style = (tile.props && tile.props.style) || "solid";
  const line = document.createElement("div");
  line.className = "profile-divider is-" + style + (vertical ? " is-vertical" : "");
  el.appendChild(line);
}

function paintProfileFrame(tile, el) {
  applyProfileWidgetSurface(el, tile);
}

function profileMeterNumber(value, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.max(0, Math.min(1000000000000, n));
  const rounded = Math.round(clamped * 100) / 100;
  return Math.abs(rounded - Math.round(rounded)) < 1e-9 ? Math.round(rounded) : rounded;
}

function profileMeterText(value) {
  return String(profileMeterNumber(value, 0));
}

function paintProfileMeter(tile, el) {
  const chrome = profileTextChrome(tile.props, "meter");
  el.classList.add("is-text-chrome");
  applyProfileTextPaint(el, chrome);
  applyProfileWidgetSurface(el, tile);
  const props = defaultProfileTileProps("meter", tile.props);
  el.classList.toggle("is-meter-named", Number(tile.h) >= 3);
  if (props.show_title) {
    const align = props.title_align === "center" || props.title_align === "right" ? props.title_align : "left";
    el.dataset.titleAlign = align;
    el.classList.add("has-title-band");
    const text = String(props.title || "").trim();
    if (text || (profileEditing && profileIsOwn)) {
      const title = document.createElement("div");
      title.className = "profile-tile-head profile-meter-title" + (text ? "" : " is-empty");
      title.textContent = text || "Title";
      const rule = document.createElement("div");
      rule.className = "profile-text-rule";
      el.appendChild(title);
      el.appendChild(rule);
    }
  } else {
    delete el.dataset.titleAlign;
  }
  const body = document.createElement("div");
  body.className = "profile-tile-body profile-meter-body";
  const track = document.createElement("div");
  track.className = "profile-meter-track";
  const goal = profileMeterNumber(props.goal, 0);
  const current = profileMeterNumber(props.current, 0);
  const ratio = goal > 0 ? Math.max(0, Math.min(1, current / goal)) : 0;
  const fill = document.createElement("div");
  fill.className = "profile-meter-fill";
  fill.style.width = (Math.round(ratio * 1000) / 10) + "%";
  track.appendChild(fill);
  if (goal > 0) {
    props.milestones.slice().sort((a, b) => a.threshold - b.threshold).forEach(mark => {
      const pos = Math.max(0, Math.min(1, mark.threshold / goal));
      const line = document.createElement("div");
      line.className = "profile-meter-mark";
      line.style.left = (Math.round(pos * 1000) / 10) + "%";
      const name = String(mark.name || "").trim();
      if (name) {
        line.title = name;
        const label = document.createElement("div");
        label.className = "profile-meter-mark-name";
        label.textContent = name;
        line.appendChild(label);
      }
      track.appendChild(line);
    });
  }
  const readout = document.createElement("div");
  readout.className = "profile-meter-readout";
  readout.textContent = profileMeterText(current) + " / " + profileMeterText(goal);
  body.appendChild(track);
  body.appendChild(readout);
  el.appendChild(body);
}

function paintProfileRail(tile, el) {
  applyProfileWidgetSurface(el, tile);
  const props = defaultProfileTileProps("rail", tile.props);
  const vertical = profileStripOrientation("rail", props, tile.w, tile.h) === "vertical";
  const bar = document.createElement("div");
  bar.className = "profile-rail is-" + (props.style || "solid") + (vertical ? " is-vertical" : " is-horizontal");
  bar.style.setProperty("--profile-rail-thickness", (props.thickness || 4) + "px");
  bar.style.setProperty("--profile-rail-color", props.color || "#ffffff");
  el.appendChild(bar);
}

function paintProfileLinkTree(tile, el) {
  applyProfileWidgetSurface(el, tile);
  applyProfileTextPaint(el, profileTextChrome(tile.props, tile.type));
  applyProfileLinkSize(el, tile);
  const body = document.createElement("div");
  body.className = "profile-tile-body";
  const links = Array.isArray(tile.props && tile.props.links) ? tile.props.links : [];
  if (!links.length) {
    const empty = document.createElement("div");
    empty.className = "settings-opt-desc";
    empty.textContent = profileEditing ? "Right-click, then Options, to add links." : "No links yet.";
    body.appendChild(empty);
  } else {
    links.forEach(row => {
      const item = document.createElement(profileEditing ? "div" : "a");
      item.className = "profile-link-row";
      if (!profileEditing) {
        item.href = row.url;
        item.target = "_blank";
        item.rel = "noopener noreferrer";
      }
      const icon = document.createElement("div");
      icon.className = "avatar-dot";
      paintProfileLinkFace(icon, row);
      const label = document.createElement("div");
      label.className = "profile-link-label";
      const site = row.platform || "Link";
      const who = (row.username || "").trim();
      label.textContent = who ? site + " | " + who : site;
      item.appendChild(icon);
      item.appendChild(label);
      body.appendChild(item);
    });
  }
  el.appendChild(body);
}

function profileCleanHttpUrl(value) {
  let text = String(value || "").trim();
  if (!text) return "";
  if (text.indexOf("://") < 0) text = "https://" + text;
  const lower = text.toLowerCase();
  if (lower.indexOf("https://") !== 0 && lower.indexOf("http://") !== 0) return "";
  if (/[\s<>"']/.test(text)) return "";
  return text;
}

function profileVisiblePages() {
  const layout = profileDraft || profileSavedLayout || { pages: [] };
  return (layout.pages || []).filter(page => page.visibility !== "owner" || profileIsOwn);
}

function profileSwitchPage(pageId) {
  const page = profileVisiblePages().find(row => row.id === pageId);
  if (!page) return;
  profileActivePageId = page.id;
  if (typeof renderProfilePages === "function") renderProfilePages();
  renderProfileBoard();
}

function profileButtonLabel(tile, relation) {
  const props = tile.props || {};
  const custom = String(props.label || "Button").trim() || "Button";
  if (props.action !== "friend") return custom;
  if (relation && relation.friend) return "Friends";
  if (relation && relation.pending_out) return "Pending";
  return custom;
}

function bindProfileButtonAction(btn, tile) {
  const props = tile.props || {};
  const preview = btn.closest(".profile-opt-preview");
  const editing = profileBoardIsEditing();
  if (preview || editing) {
    btn.disabled = true;
    return;
  }
  if (props.action === "link") {
    const url = profileCleanHttpUrl(props.url);
    if (!url) {
      btn.disabled = true;
      return;
    }
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      window.open(url, "_blank", "noopener,noreferrer");
    });
    return;
  }
  if (props.action === "page") {
    if (typeof runServerCustomPageTransfer === "function" && String(props.page_id || "").indexOf(":") >= 0) {
      const target = String(props.page_id || "");
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        runServerCustomPageTransfer(target);
      });
      return;
    }
    const page = profileVisiblePages().find(row => row.id === props.page_id);
    if (!page) {
      btn.disabled = true;
      return;
    }
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      profileSwitchPage(page.id);
    });
    return;
  }
  if (props.action === "friend") {
    if (profileIsOwn || !profileOwnerId) {
      btn.disabled = true;
      return;
    }
    btn.disabled = true;
    const run = async () => {
      if (typeof fetchRelationship !== "function") return;
      const relation = await fetchRelationship(profileOwnerId);
      btn.textContent = profileButtonLabel(tile, relation);
      if (relation.self || relation.friend || relation.pending_out || relation.blocked) {
        btn.disabled = true;
        return;
      }
      btn.disabled = false;
      btn.addEventListener("click", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        btn.disabled = true;
        const username = profileOwnerHandle();
        if (typeof addFriendFromContextMenu === "function" && username) {
          await addFriendFromContextMenu(username);
        }
        const next = typeof fetchRelationship === "function"
          ? await fetchRelationship(profileOwnerId)
          : {};
        btn.textContent = profileButtonLabel(tile, next);
        if (next.friend || next.pending_out || next.self) btn.disabled = true;
        else btn.disabled = false;
      });
    };
    run();
    return;
  }
  if (props.action === "create_post") {
    if (typeof openCommunityCompose !== "function") {
      btn.disabled = true;
      return;
    }
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      openCommunityCompose();
    });
  }
}

function paintProfileButton(tile, el) {
  const chrome = profileTextChrome(tile.props, tile.type);
  el.classList.add("is-text-chrome");
  applyProfileTextPaint(el, chrome);
  applyProfileWidgetSurface(el, tile);
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "profile-action-btn";
  btn.textContent = profileButtonLabel(tile, null);
  bindProfileButtonAction(btn, tile);
  el.appendChild(btn);
}

function profileTimezoneGuess() {
  try {
    return (Intl.DateTimeFormat().resolvedOptions() || {}).timeZone || "";
  } catch (e) {
    return "";
  }
}

function profileTimezoneValid(zone) {
  const name = String(zone || "").trim();
  if (!name) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: name }).format(new Date());
    return true;
  } catch (e) {
    return false;
  }
}

function profileTimezoneTime(zone, hour12) {
  if (!profileTimezoneValid(zone)) return "";
  try {
    return new Date().toLocaleTimeString(hour12 ? "en-US" : "en-GB", {
      timeZone: zone,
      hour: hour12 ? "numeric" : "2-digit",
      minute: "2-digit",
      hour12: !!hour12
    });
  } catch (e) {
    return "";
  }
}

function profileLocalTimeHour12(format) {
  if (format === "24") return false;
  if (format === "12") return true;
  try {
    const opts = new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions();
    if (opts.hourCycle === "h23" || opts.hourCycle === "h24") return false;
    if (opts.hourCycle === "h11" || opts.hourCycle === "h12") return true;
    return opts.hour12 !== false;
  } catch (e) {
    return true;
  }
}

const PROFILE_MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"];

function profileLocalDateText(zone, monthStyle, yearStyle) {
  if (!profileTimezoneValid(zone)) return "";
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      month: "numeric",
      day: "numeric",
      year: "numeric"
    }).formatToParts(new Date());
    const map = {};
    parts.forEach(part => { map[part.type] = part.value; });
    const monthNum = Number(map.month);
    const month = monthStyle === "name" ? (PROFILE_MONTH_NAMES[monthNum - 1] || map.month) : String(monthNum);
    const year = yearStyle === "2" ? String(map.year).slice(-2) : map.year;
    if (monthStyle === "name") return month + " " + map.day + ", " + year;
    return month + "/" + map.day + "/" + year;
  } catch (e) {
    return "";
  }
}

function profileLocalTimeZone(tile) {
  if (isServerWidgetPaint()) {
    const zone = String((currentServerData && currentServerData.timezone) || "").trim();
    if (profileTimezoneValid(zone)) return zone;
    return "America/New_York";
  }
  if (profileIsOwn) {
    const guess = profileTimezoneGuess();
    if (profileTimezoneValid(guess)) return guess;
  }
  return String((tile && tile.props && tile.props.timezone) || "").trim();
}

function stampOwnLocalTimeTimezone(layout) {
  if (!profileIsOwn || !layout) return;
  const zone = profileTimezoneGuess();
  if (!profileTimezoneValid(zone)) return;
  (layout.pages || []).forEach(page => {
    (page.tiles || []).forEach(tile => {
      if (tile.type === "details") tile.type = "local_time";
      if (tile.type !== "local_time") return;
      tile.props = defaultProfileTileProps("local_time", Object.assign({}, tile.props || {}, { timezone: zone }));
    });
  });
}

function stampClockNamedTimezones(layout) {
  if (!layout) return;
  (layout.pages || []).forEach((page) => {
    (page.tiles || []).forEach((tile) => {
      if (tile.type === "countdown") tile.type = "clock";
      if (tile.type !== "clock") return;
      const props = Object.assign({}, tile.props || {});
      if ((props.mode || "world") !== "world") {
        tile.props = props;
        return;
      }
      props.timezone = profileNamedTimezone(props.timezone || "UTC");
      tile.props = props;
    });
  });
}

let profileLocalTimeClock = 0;

function profilePad2(n) {
  return String(n).padStart(2, "0");
}

function profileDurationText(ms, ended, showSeconds) {
  if (ended && ms <= 0) return "Ended";
  const total = Math.max(0, Math.floor(Math.abs(ms) / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  let text = days > 0
    ? days + "d " + profilePad2(hours) + ":" + profilePad2(minutes)
    : profilePad2(hours) + ":" + profilePad2(minutes);
  if (showSeconds) text += ":" + profilePad2(seconds);
  return text;
}

function tickProfileInstrumentClocks() {
  document.querySelectorAll(".profile-clock-live").forEach(el => {
    const mode = el.dataset.mode;
    if (mode === "world") {
      const time = profileTimezoneTime(el.dataset.zone, profileLocalTimeHour12(el.dataset.format));
      if (time) el.textContent = time;
      return;
    }
    const at = Date.parse(el.dataset.at || "");
    if (!Number.isFinite(at)) return;
    const showSeconds = el.dataset.seconds === "1";
    if (mode === "countdown") el.textContent = profileDurationText(at - Date.now(), true, showSeconds);
    if (mode === "timer") el.textContent = profileDurationText(Date.now() - at, false, showSeconds);
  });
}

function tickProfileLocalTimeClocks() {
  document.querySelectorAll(".profile-local-clock[data-zone]").forEach(el => {
    const time = profileTimezoneTime(el.dataset.zone, profileLocalTimeHour12(el.dataset.format));
    if (time) el.textContent = time;
  });
  document.querySelectorAll(".profile-local-date[data-zone]").forEach(el => {
    const date = profileLocalDateText(el.dataset.zone, el.dataset.month, el.dataset.year);
    if (date) el.textContent = date;
  });
  tickProfileInstrumentClocks();
}

function syncProfileLocalTimeClock() {
  if (profileLocalTimeClock) {
    clearInterval(profileLocalTimeClock);
    profileLocalTimeClock = 0;
  }
  if (!document.querySelector(".profile-local-clock[data-zone], .profile-clock-live")) return;
  tickProfileLocalTimeClocks();
  profileLocalTimeClock = setInterval(tickProfileLocalTimeClocks, 1000);
}

function paintProfileLocalTime(tile, el) {
  const chrome = profileTextChrome(tile.props, tile.type);
  el.classList.add("is-text-chrome");
  applyProfileTextPaint(el, chrome);
  applyProfileWidgetSurface(el, tile);
  const body = document.createElement("div");
  body.className = "profile-tile-body";
  const zone = profileLocalTimeZone(tile);
  const props = tile.props || {};
  if (profileTimezoneValid(zone)) {
    const clock = document.createElement("div");
    clock.className = "profile-local-clock";
    clock.dataset.zone = zone;
    clock.dataset.format = props.time_format === "24" || props.time_format === "system" ? props.time_format : "12";
    clock.textContent = profileTimezoneTime(zone, profileLocalTimeHour12(clock.dataset.format));
    body.appendChild(clock);
    if (props.show_date) {
      const date = document.createElement("div");
      date.className = "profile-local-date";
      date.dataset.zone = zone;
      date.dataset.month = props.month_style === "name" ? "name" : "num";
      date.dataset.year = props.year_style === "2" ? "2" : "full";
      date.textContent = profileLocalDateText(zone, date.dataset.month, date.dataset.year);
      body.appendChild(date);
    }
  } else {
    const empty = document.createElement("div");
    empty.className = "profile-local-empty";
    empty.textContent = isServerWidgetPaint()
      ? "Time unavailable."
      : (profileIsOwn ? "Could not read your local time." : "Time unavailable.");
    body.appendChild(empty);
  }
  el.appendChild(body);
  syncProfileLocalTimeClock();
}

function paintProfileIcon(tile, el) {
  applyProfileWidgetSurface(el, tile);
  applyProfileIconSize(el, tile);
  const body = document.createElement("div");
  body.className = "profile-tile-body profile-icon-body";
  const glyph = document.createElement("div");
  glyph.className = "profile-icon-glyph";
  glyph.textContent = profileIconEmoji(tile.props && tile.props.emoji);
  body.appendChild(glyph);
  el.appendChild(body);
}

function profileImageSrc(props) {
  const row = props || {};
  const src = String(row.url || "").trim();
  return src;
}

function paintProfileImage(tile, el) {
  applyProfileWidgetSurface(el, tile);
  const src = profileImageSrc(tile.props);
  const name = String((tile.props && tile.props.name) || "Image");
  if (!src) {
    const empty = document.createElement("div");
    empty.className = "profile-image-empty";
    empty.textContent = profileEditing && profileIsOwn ? "Choose an image in Options." : "";
    el.appendChild(empty);
    return;
  }
  const img = document.createElement("img");
  img.className = "profile-tile-image";
  img.src = src;
  img.alt = name;
  img.draggable = false;
  el.appendChild(img);
}

function paintProfileMusic(tile, el) {
  applyProfileWidgetSurface(el, tile);
  if (typeof mountOneiraMusicPlayer !== "function") {
    const empty = document.createElement("div");
    empty.className = "profile-image-empty";
    empty.textContent = "Player is missing.";
    el.appendChild(empty);
    return;
  }
  const props = tile.props || {};
  const tracks = (Array.isArray(props.tracks) ? props.tracks : []).filter((row) => {
    if (!row || (row.source && row.source !== "file")) return false;
    return !!String(row.url || "").trim();
  });
  mountOneiraMusicPlayer(el, { tracks });
}

function paintProfileEmbed(tile, el) {
  applyProfileWidgetSurface(el, tile);
  if (typeof mountOneiraEmbed !== "function") {
    const empty = document.createElement("div");
    empty.className = "profile-image-empty";
    empty.textContent = "Embed is missing.";
    el.appendChild(empty);
    return;
  }
  mountOneiraEmbed(el, {
    url: String((tile.props && tile.props.url) || ""),
    editOverlay: !!(profileEditing && profileIsOwn)
  });
}

function paintProfileGallery(tile, el) {
  applyProfileWidgetSurface(el, tile);
  if (typeof mountOneiraGallery !== "function") {
    const empty = document.createElement("div");
    empty.className = "profile-image-empty";
    empty.textContent = "Gallery is missing.";
    el.appendChild(empty);
    return;
  }
  const props = tile.props || {};
  mountOneiraGallery(el, {
    items: Array.isArray(props.items) ? props.items : [],
    mode: props.mode,
    transition: props.transition,
    speed: props.speed,
    shuffle: props.shuffle,
    editHint: !!(profileEditing && profileIsOwn)
  });
}

function paintProfileComments(tile, el) {
  const chrome = typeof profileTextChrome === "function" ? profileTextChrome(tile.props, tile.type) : null;
  if (chrome) applyProfileTextPaint(el, chrome);
  applyProfileWidgetSurface(el, tile);
  if (typeof mountProfileComments !== "function") {
    const empty = document.createElement("div");
    empty.className = "profile-image-empty";
    empty.textContent = "Comments is missing.";
    el.appendChild(empty);
    return;
  }
  mountProfileComments(el, tile);
}

const profileServerCache = {};

function clearProfileServerCache() {
  Object.keys(profileServerCache).forEach(key => delete profileServerCache[key]);
}

function paintProfileServerRows(body, rows) {
  body.innerHTML = "";
  if (!rows.length) {
    const note = document.createElement("div");
    note.className = "settings-opt-desc";
    note.textContent = "No servers to show.";
    body.appendChild(note);
    return;
  }
  rows.forEach((server) => {
    const row = document.createElement("div");
    row.className = "profile-friend-row profile-server-row";
    const dot = document.createElement("div");
    dot.className = "avatar-dot";
    if (server.icon_url) {
      if (typeof bindAttentionGif === "function" && typeof isGifSrc === "function" && isGifSrc(server.icon_url)) {
        const img = document.createElement("img");
        img.alt = "";
        bindAttentionGif(img, {
          live: server.icon_url,
          still: typeof iconStillOf === "function" ? iconStillOf(server) : "",
          kind: "user",
          host: dot
        });
        dot.appendChild(img);
      } else {
        dot.style.backgroundImage = "url(" + JSON.stringify(server.icon_url) + ")";
        dot.style.backgroundSize = "cover";
        dot.style.backgroundPosition = "center";
      }
    } else {
      dot.textContent = typeof serverAvatarLetters === "function" ? serverAvatarLetters(server.name) : String(server.name || "?").slice(0, 2);
    }
    const name = document.createElement("div");
    name.className = "profile-friend-name";
    name.textContent = server.name || "Server";
    row.appendChild(dot);
    row.appendChild(name);
    row.addEventListener("click", (e) => {
      e.stopPropagation();
      if (profileEditing && profileIsOwn) return;
      if (body.closest(".is-opt-preview")) return;
      const mine = Array.isArray(serverList) && serverList.some((item) => item.id === server.id);
      if (!mine || typeof openServer !== "function") return;
      const icon = document.querySelector('.server-icon[data-server-id="' + server.id + '"]');
      if (!icon) return;
      openServer(server.id, icon);
    });
    body.appendChild(row);
  });
}

function displayServerIdOk(code) {
  return /^[234679ACDEFGHJKLMNPQRTUVWXYZ]{10}$/.test(String(code || ""));
}

function profileDisplayServerMode(tile) {
  const mode = tile && tile.props && tile.props.mode;
  if (mode === "featured" || mode === "mutuals") return mode;
  const ids = (tile && tile.props && tile.props.server_ids) || [];
  if (mode !== "all" && ids.length) return "featured";
  return "all";
}

function profileDisplayServers(tile) {
  const mode = profileDisplayServerMode(tile);
  if (mode === "mutuals") return typeof profileMutualServers !== "undefined" ? (profileMutualServers || []) : [];
  if (mode === "featured") {
    const byId = {};
    (typeof profileServers !== "undefined" ? profileServers : []).forEach((server) => {
      byId[String(server.id)] = server;
    });
    return ((tile && tile.props && tile.props.server_ids) || []).map((id) => byId[String(id)]).filter(Boolean);
  }
  return typeof profileServers !== "undefined" ? (profileServers || []) : [];
}

function paintProfileDisplayServer(tile, el) {
  const chrome = typeof profileTextChrome === "function" ? profileTextChrome(tile.props, tile.type) : null;
  if (chrome) applyProfileTextPaint(el, chrome);
  applyProfileWidgetSurface(el, tile);
  const body = document.createElement("div");
  body.className = "profile-tile-body";
  el.appendChild(body);
  const rows = profileDisplayServers(tile);
  if (!rows.length) {
    const empty = document.createElement("div");
    empty.className = "settings-opt-desc";
    const mode = profileDisplayServerMode(tile);
    empty.textContent = mode === "mutuals"
      ? "No mutual servers to show yet."
      : (mode === "featured" ? "No servers selected yet." : "No servers to show yet.");
    body.appendChild(empty);
    return;
  }
  paintProfileServerRows(body, rows);
}

function paintProfileVideo(tile, el) {
  applyProfileWidgetSurface(el, tile);
  if (typeof mountOneiraPlayer !== "function") {
    const empty = document.createElement("div");
    empty.className = "profile-image-empty";
    empty.textContent = "Player is missing.";
    el.appendChild(empty);
    return;
  }
  mountOneiraPlayer(el, {
    src: profileImageSrc(tile.props),
    name: String((tile.props && tile.props.name) || ""),
    stageIsDrag: !!(profileEditing && profileIsOwn),
    transparent: !!(tile.props && tile.props.transparent_player),
    showWhenPaused: !(tile.props && tile.props.show_player_when_paused === false)
  });
}

function paintProfileClock(tile, el) {
  const chrome = profileTextChrome(tile.props, "clock");
  el.classList.add("is-text-chrome");
  applyProfileTextPaint(el, chrome);
  applyProfileWidgetSurface(el, tile);
  const props = tile.props || {};
  const mode = props.mode === "countdown" || props.mode === "timer" ? props.mode : "world";
  const body = document.createElement("div");
  body.className = "profile-tile-body";
  const face = document.createElement("div");
  face.className = "profile-clock-live";
  face.dataset.mode = mode;
  if (mode === "world") {
    const zone = profileNamedTimezone(String(props.timezone || "").trim());
    if (profileTimezoneValid(zone)) {
      face.dataset.zone = zone;
      face.dataset.format = props.time_format === "24" || props.time_format === "system" ? props.time_format : "12";
      face.textContent = profileTimezoneTime(zone, profileLocalTimeHour12(face.dataset.format));
      body.appendChild(face);
      if (props.show_date) {
        const date = document.createElement("div");
        date.className = "profile-local-date";
        date.dataset.zone = zone;
        date.dataset.month = props.month_style === "name" ? "name" : "num";
        date.dataset.year = props.year_style === "2" ? "2" : "full";
        date.textContent = profileLocalDateText(zone, date.dataset.month, date.dataset.year);
        body.appendChild(date);
      }
      if (props.show_zone) {
        const zoneEl = document.createElement("div");
        zoneEl.className = "profile-clock-zone";
        zoneEl.textContent = profileClockZoneName(zone);
        body.appendChild(zoneEl);
      }
    } else {
      const empty = document.createElement("div");
      empty.className = "profile-local-empty";
      empty.textContent = "Pick a timezone in Options.";
      body.appendChild(empty);
    }
  } else if (mode === "countdown") {
    const at = Date.parse(props.target_at || "");
    if (Number.isFinite(at)) {
      face.dataset.at = props.target_at;
      face.dataset.seconds = props.show_seconds ? "1" : "0";
      face.textContent = profileDurationText(at - Date.now(), true, !!props.show_seconds);
      body.appendChild(face);
    } else {
      const empty = document.createElement("div");
      empty.className = "profile-local-empty";
      empty.textContent = "Set a date in Options.";
      body.appendChild(empty);
    }
  } else {
    const at = Date.parse(props.start_at || "");
    if (Number.isFinite(at)) {
      face.dataset.at = props.start_at;
      face.dataset.seconds = props.show_seconds ? "1" : "0";
      face.textContent = profileDurationText(Date.now() - at, false, !!props.show_seconds);
      body.appendChild(face);
    } else {
      const empty = document.createElement("div");
      empty.className = "profile-local-empty";
      empty.textContent = "Set a start time in Options.";
      body.appendChild(empty);
    }
  }
  el.appendChild(body);
  syncProfileLocalTimeClock();
}

function profileFriendsPeople(tile) {
  if (isServerWidgetPaint()) {
    return typeof serverCustomStaffPeople === "function" ? serverCustomStaffPeople(tile) : [];
  }
  if (tile && tile.live && Array.isArray(tile.live.people)) return tile.live.people;
  const mode = tile && tile.props && tile.props.mode === "selected"
    ? "selected"
    : (tile && tile.props && tile.props.mode === "mutuals" ? "mutuals" : "all");
  if (mode === "mutuals") return typeof profileMutuals !== "undefined" ? (profileMutuals || []) : [];
  if (mode === "selected") {
    const wanted = {};
    ((tile && tile.props && tile.props.friend_ids) || []).forEach((id) => { wanted[String(id)] = true; });
    return (typeof profileFriends !== "undefined" ? profileFriends : []).filter((person) => wanted[String(person.id)]);
  }
  return typeof profileFriends !== "undefined" ? (profileFriends || []) : [];
}

function paintProfileFriends(host, tile) {
  const people = profileFriendsPeople(tile);
  if (!people.length) {
    const empty = document.createElement("div");
    empty.className = "settings-opt-desc";
    const mode = tile && tile.props && tile.props.mode;
    empty.textContent = isServerWidgetPaint()
      ? "No staff to show yet."
      : (mode === "mutuals"
        ? "No mutuals to show yet."
        : (mode === "selected" ? "No friends selected yet." : "No friends to show yet."));
    host.appendChild(empty);
    return;
  }
  people.forEach(person => {
    const rail = typeof railPersonFrom === "function" ? railPersonFrom(person) : person;
    const shown = (rail && (rail.display_name || rail.username)) || "?";
    let row;
    if (typeof paintDmPersonCard === "function") {
      row = paintDmPersonCard(rail);
      row.classList.add("profile-friend-row");
      const who = row.querySelector(".who");
      if (who) who.classList.add("profile-friend-name");
    } else {
      row = document.createElement("div");
      row.className = "profile-friend-row";
      const dot = document.createElement("div");
      dot.className = "avatar-dot";
      if (typeof paintUserFace === "function") paintUserFace(dot, rail, { name: shown, userId: rail && rail.id });
      else dot.textContent = typeof avatarLetter === "function" ? avatarLetter(shown) : shown.slice(0, 1);
      const name = document.createElement("div");
      name.className = "profile-friend-name";
      name.textContent = shown;
      row.appendChild(dot);
      row.appendChild(name);
    }
    if (rail && rail.id != null) row.dataset.userId = String(rail.id);
    if (typeof rememberUserStatus === "function" && rail && rail.id != null) rememberUserStatus(rail.id, rail.status);
    if (!profileEditing && rail && rail.id) {
      row.classList.add("is-mini-profile-target");
      row.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (typeof openMiniProfile === "function") openMiniProfile(rail.id, row);
      });
      row.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (typeof showProfileContextMenu === "function") {
          showProfileContextMenu(e, rail.id, rail.username || rail.display_name, rail.id === myUserId);
        }
      });
    }
    host.appendChild(row);
  });
}

function profileTileIsText(type) {
  return type === "header" || type === "body" || type === "footnote" || type === "list" || type === "bio" || type === "spoiler";
}

function bindProfileTextField(area, tile, onValue) {
  area.addEventListener("pointerdown", (e) => {
    const host = area.closest(".profile-tile");
    if (host && host.classList.contains("is-typing")) e.stopPropagation();
  });
  area.addEventListener("blur", () => {
    setTimeout(() => {
      const host = area.closest(".profile-tile");
      if (!host) return;
      const active = document.activeElement;
      if (active && host.contains(active) && active.matches("textarea, input")) return;
      host.classList.remove("is-typing");
    }, 0);
  });
  area.addEventListener("keydown", (e) => {
    if (e.key === "Escape") area.blur();
    e.stopPropagation();
  });
  area.addEventListener("input", () => {
    tile.props = tile.props || {};
    onValue(area.value);
    if (typeof isServerWidgetBoard === "function" && isServerWidgetBoard()) {
      if (typeof markServerCustomDirty === "function") markServerCustomDirty();
    } else profileDirty = true;
  });
}

function armProfileTileTyping(el) {
  const area = el.querySelector("textarea, input");
  if (!area) return;
  el.classList.add("is-typing");
  area.focus();
  const len = area.value.length;
  if (typeof area.setSelectionRange === "function") area.setSelectionRange(len, len);
}

function paintProfileHeader(tile, el) {
  const level = Math.max(1, Math.min(3, Number((tile.props && tile.props.level) || 1)));
  const text = (tile.props && tile.props.text) || "";
  if (profileBoardIsEditing()) {
    const area = document.createElement("textarea");
    area.className = "profile-tile-header is-level-" + level;
    area.value = text;
    area.maxLength = 120;
    area.placeholder = "Header";
    area.rows = 1;
    bindProfileTextField(area, tile, (value) => { tile.props.text = value; });
    el.appendChild(area);
    return;
  }
  const node = document.createElement("div");
  node.className = "profile-tile-header is-level-" + level;
  node.textContent = text || "Header";
  if (!text) node.classList.add("is-empty");
  el.appendChild(node);
}

function paintProfileCopy(tile, el, kind) {
  const text = (tile.props && tile.props.text) || "";
  const max = kind === "footnote" ? 300 : (Number(tile.maxChars) > 0 ? Number(tile.maxChars) : 1000);
  const emptyLabel = kind === "footnote" ? "Footnote" : kind === "bio" ? "Write something about yourself." : "Write something.";
  if (profileBoardIsEditing()) {
    const area = document.createElement("textarea");
    area.className = kind === "footnote" ? "profile-tile-footnote" : "profile-tile-copy";
    area.value = text;
    area.maxLength = max;
    area.placeholder = emptyLabel;
    bindProfileTextField(area, tile, (value) => { tile.props.text = value; });
    el.appendChild(area);
    return;
  }
  const node = document.createElement("div");
  node.className = kind === "footnote" ? "profile-tile-footnote" : "profile-tile-copy";
  node.textContent = text || (kind === "bio" ? "No bio yet." : emptyLabel);
  if (!text) node.classList.add("is-empty");
  el.appendChild(node);
}

function paintProfileList(tile, el) {
  const items = Array.isArray(tile.props && tile.props.items) ? tile.props.items : [];
  const style = (tile.props && tile.props.style) === "number" ? "number" : "bullet";
  if (profileBoardIsEditing()) {
    const area = document.createElement("textarea");
    area.className = "profile-tile-list-edit";
    area.value = items.join("\n");
    area.placeholder = "One item per line";
    bindProfileTextField(area, tile, (value) => {
      tile.props.items = value.split("\n").slice(0, 20);
    });
    el.appendChild(area);
    return;
  }
  const shown = items.map(row => String(row || "").trim()).filter(Boolean);
  const list = document.createElement(style === "number" ? "ol" : "ul");
  list.className = "profile-tile-list is-" + style;
  if (!shown.length) {
    const empty = document.createElement("li");
    empty.className = "is-empty";
    empty.textContent = "Empty list.";
    list.appendChild(empty);
  } else {
    shown.forEach(row => {
      const item = document.createElement("li");
      item.textContent = row;
      list.appendChild(item);
    });
  }
  el.appendChild(list);
}

function paintProfileSpoiler(tile, el) {
  const title = (tile.props && tile.props.title) || "";
  const text = (tile.props && tile.props.text) || "";
  if (profileBoardIsEditing()) {
    const head = document.createElement("input");
    head.type = "text";
    head.className = "profile-spoiler-title";
    head.maxLength = 80;
    head.placeholder = "Spoiler title";
    head.value = title;
    bindProfileTextField(head, tile, (value) => { tile.props.title = value; });
    const area = document.createElement("textarea");
    area.className = "profile-spoiler-copy";
    area.maxLength = 1000;
    area.placeholder = "Hidden until someone opens this.";
    area.value = text;
    bindProfileTextField(area, tile, (value) => { tile.props.text = value; });
    el.appendChild(head);
    el.appendChild(area);
    return;
  }
  const wrap = document.createElement("div");
  wrap.className = "profile-spoiler";
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "profile-spoiler-title";
  toggle.textContent = title || "Spoiler";
  if (!title) toggle.classList.add("is-empty");
  const body = document.createElement("div");
  body.className = "profile-spoiler-copy";
  body.textContent = text || "Nothing hidden yet.";
  if (!text) body.classList.add("is-empty");
  let open = !!(tile.props && tile.props.start_open);
  function paintOpen() {
    wrap.classList.toggle("is-open", open);
    body.hidden = !open;
  }
  toggle.addEventListener("click", (e) => {
    e.stopPropagation();
    open = !open;
    paintOpen();
  });
  paintOpen();
  wrap.appendChild(toggle);
  wrap.appendChild(body);
  el.appendChild(wrap);
}

function paintProfilePlaceholder(tile, el) {
  const emptyInView = tile.type === "color_block";
  el.classList.add("is-placeholder");
  if (emptyInView && !(profileEditing && profileIsOwn)) return;
  const body = document.createElement("div");
  body.className = "profile-tile-body";
  const note = document.createElement("div");
  note.className = "profile-placeholder-note";
  note.textContent = "Placeholder. This piece isn't wired yet.";
  body.appendChild(note);
  el.appendChild(body);
}

let steamCardOwnerId = "";
let steamCardData = null;
let steamCardLoad = null;
let steamPlayingOwnerId = "";
let steamPlayingData = null;
let steamPlayingLoad = null;
let steamPlayingTimer = null;
let steamRecentOwnerId = "";
let steamRecentData = null;
let steamRecentLoad = null;
let steamLibraryOwnerId = "";
let steamLibraryData = null;
let steamLibraryLoad = null;
const steamLibraryPage = {};
let steamAchieveOwnerId = "";
let steamAchieveData = null;
let steamAchieveLoad = null;
let steamAchieveQueued = null;
let steamAchieveFill = null;
const steamAchievePage = {};
let steamBadgeOwnerId = "";
let steamBadgeData = null;
let steamBadgeLoad = null;
let steamBadgeFill = null;
let steamBadgeTries = 0;
const steamBadgePage = {};
let youtubeCardOwnerId = "";
let youtubeCardData = null;
let youtubeCardLoad = null;
let youtubeVideoOwnerId = "";
let youtubeVideoData = null;
let youtubeVideoLoad = null;
const youtubeVideoLive = {};
const youtubeVideoLiveRow = {};
const youtubeVideoPlaylist = {};
const youtubePlaylistStart = {};
const youtubeUploadsPage = {};
const youtubeLikedPage = {};
let youtubeLiveOwnerId = "";
let youtubeLiveData = null;
let youtubeLiveLoad = null;
let youtubePlaylistsOwnerId = "";
let youtubePlaylistsData = null;
let youtubePlaylistsLoad = null;
let youtubeLikedOwnerId = "";
let youtubeLikedData = null;
let youtubeLikedLoad = null;
let youtubeSubsOwnerId = "";
let youtubeSubsData = null;
let youtubeSubsLoad = null;
const youtubeCommentsStore = {};
const youtubeCommentsLoad = {};
const youtubeCommentsPage = {};
const YOUTUBE_COMMENT_PAGE = 6;
const youtubeLiveChatStore = {};
const youtubeLiveChatLoad = {};
let youtubeLiveChatTimer = null;
let youtubeSuperOwnerId = "";
let youtubeSuperData = null;
let youtubeSuperLoad = null;
let youtubeSuperTimer = null;
const youtubePlaylistsPage = {};
const youtubeMembershipsPage = {};
const YOUTUBE_MEMBER_MAX = 8;
const YOUTUBE_MEMBER_ROW_H = 56;
const YOUTUBE_MEMBER_PAD_Y = 16;

function ensureSteamCard() {
  const id = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!id || typeof serverAddress !== "string" || !serverAddress) return;
  if (!steamPlayingTimer) steamPlayingTimer = setInterval(refreshSteamSurfaces, 300000);
  if (steamCardOwnerId === id && (steamCardData || steamCardLoad)) return;
  steamCardOwnerId = id;
  steamCardData = null;
  steamCardLoad = fetch("https://" + serverAddress + "/profile/" + encodeURIComponent(id) + "/steam_card", { credentials: "include" })
    .then(response => response.ok ? response.json() : { linked: false })
    .then(data => { steamCardData = data || { linked: false }; })
    .catch(() => { steamCardData = { linked: false }; })
    .finally(() => {
      steamCardLoad = null;
      if (String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "") === id) repaintProfileSteamTiles();
    });
}

function steamFlag(props, key, fallback) {
  if (!props || props[key] == null) return fallback;
  return !!props[key];
}

function steamDateText(unix) {
  const n = Number(unix);
  if (!n) return "";
  const date = new Date(n * 1000);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function steamCountryName(code) {
  const text = String(code || "").trim();
  if (!text) return "";
  try {
    const names = new Intl.DisplayNames(["en"], { type: "region" });
    return names.of(text.toUpperCase()) || text;
  } catch (e) {
    return text;
  }
}

function steamProfileNote(text) {
  const note = document.createElement("div");
  note.className = "steam-profile-note";
  note.textContent = text;
  return note;
}

function isYoutubeWidget(type) {
  return String(type || "").indexOf("youtube_") === 0;
}

function ensureYoutubeCard() {
  const id = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!id || typeof serverAddress !== "string" || !serverAddress) return;
  if (youtubeCardOwnerId === id && (youtubeCardData || youtubeCardLoad)) return;
  youtubeCardOwnerId = id;
  youtubeCardData = null;
  youtubeCardLoad = fetch("https://" + serverAddress + "/profile/" + encodeURIComponent(id) + "/youtube_card", { credentials: "include" })
    .then(response => response.ok ? response.json() : { linked: false })
    .then(data => { youtubeCardData = data || { linked: false }; })
    .catch(() => { youtubeCardData = { linked: false }; })
    .finally(() => {
      youtubeCardLoad = null;
      if (String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "") === id) repaintProfileYoutubeTiles(true);
    });
}

function youtubeDateText(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function youtubeHandleText(url) {
  return String(url || "").replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

function youtubeCountLabel(raw, one, many) {
  if (raw == null || raw === "") return "";
  const n = Number(raw);
  if (!Number.isFinite(n)) return "";
  return n.toLocaleString() + " " + (n === 1 ? one : many);
}

function youtubeStartText(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const sec = Math.floor((date.getTime() - Date.now()) / 1000);
  if (sec <= 0) return "Starting soon";
  const min = Math.floor(sec / 60);
  const hr = Math.floor(min / 60);
  const day = Math.floor(hr / 24);
  if (min < 60) return min === 1 ? "Starts in 1 minute" : "Starts in " + min + " minutes";
  if (hr < 24) return hr === 1 ? "Starts in 1 hour" : "Starts in " + hr + " hours";
  if (day < 14) return day === 1 ? "Starts in 1 day" : "Starts in " + day + " days";
  const when = youtubeDateText(iso);
  return when ? "Starts · " + when : "";
}

function youtubeAgoText(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const sec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  const min = Math.floor(sec / 60);
  const hr = Math.floor(min / 60);
  const day = Math.floor(hr / 24);
  if (sec < 45) return "Just now";
  if (min < 60) return min === 1 ? "1 minute ago" : min + " minutes ago";
  if (hr < 24) return hr === 1 ? "1 hour ago" : hr + " hours ago";
  if (day < 30) return day === 1 ? "1 day ago" : day + " days ago";
  const month = Math.floor(day / 30);
  if (month < 12) return month === 1 ? "1 month ago" : month + " months ago";
  const year = Math.floor(day / 365);
  return year === 1 ? "1 year ago" : year + " years ago";
}

function ensureYoutubeVideo() {
  const id = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!id || typeof serverAddress !== "string" || !serverAddress) return;
  if (youtubeVideoOwnerId === id && (youtubeVideoData || youtubeVideoLoad)) return;
  youtubeVideoOwnerId = id;
  youtubeVideoData = null;
  youtubeVideoLoad = fetch("https://" + serverAddress + "/profile/" + encodeURIComponent(id) + "/youtube_video", { credentials: "include" })
    .then(response => response.ok ? response.json() : { linked: false, videos: [] })
    .then(data => { youtubeVideoData = data || { linked: false, videos: [] }; })
    .catch(() => { youtubeVideoData = { linked: false, videos: [] }; })
    .finally(() => {
      youtubeVideoLoad = null;
      if (String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "") === id) repaintProfileYoutubeTiles(true);
    });
}

function clearYoutubeVideoOverride(tileId) {
  delete youtubeVideoLive[tileId];
  delete youtubeVideoLiveRow[tileId];
  delete youtubeVideoPlaylist[tileId];
}

function youtubePlaylistOverride(tileId) {
  const row = youtubeVideoPlaylist[tileId];
  return row && row.id ? row : null;
}

function pickYoutubeVideo(data, props, tileId) {
  const playlist = youtubePlaylistOverride(tileId);
  if (playlist && playlist.video) return playlist.video;
  const rows = (data && Array.isArray(data.videos)) ? data.videos : [];
  const live = String(youtubeVideoLive[tileId] || "").trim();
  if (live) {
    const current = rows.find(row => row && String(row.id || "") === live);
    if (current) return current;
    const extra = youtubeVideoLiveRow[tileId];
    if (extra && String(extra.id || "") === live) return extra;
  }
  if (!rows.length) return null;
  if (props && props.mode === "specific") {
    const wanted = String((props && props.video_id) || "").trim();
    const hit = rows.find(row => row && String(row.id || "") === wanted);
    if (hit) return hit;
  }
  return rows[0];
}

function youtubePlayerSrc(videoId, playlistId) {
  const list = String(playlistId || "").trim();
  const id = String(videoId || "").trim();
  if (id) {
    const src = (typeof oneiraEmbedIframeSrc === "function")
      ? oneiraEmbedIframeSrc({ provider: "youtube", kind: "video", id })
      : "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(id) + "?rel=0&playsinline=1";
    return list ? src + (src.indexOf("?") >= 0 ? "&" : "?") + "list=" + encodeURIComponent(list) : src;
  }
  if (list) {
    return "https://www.youtube-nocookie.com/embed/videoseries?list=" + encodeURIComponent(list) + "&rel=0&playsinline=1";
  }
  return "";
}

function mountYoutubePlayer(host, videoId, editOverlay, playlistId) {
  if (typeof oneiraPlayers !== "undefined") {
    [...oneiraPlayers].forEach((api) => {
      if (api && api.root && !api.root.isConnected && api.destroy) api.destroy();
    });
  }
  const stage = document.createElement("div");
  stage.className = "youtube-video-stage" + (editOverlay ? " is-edit" : "");
  const src = youtubePlayerSrc(videoId, playlistId);
  let iframe = null;
  let liveSrc = src;
  let parked = false;
  function mountFrame(nextSrc) {
    liveSrc = nextSrc || "";
    if (iframe) {
      iframe.remove();
      iframe = null;
    }
    if (!liveSrc) return;
    iframe = document.createElement("iframe");
    iframe.src = liveSrc;
    iframe.setAttribute("allow", "clipboard-write; encrypted-media; fullscreen; picture-in-picture");
    iframe.setAttribute("allowfullscreen", "");
    iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    iframe.title = "YouTube";
    stage.appendChild(iframe);
    parked = false;
  }
  if (editOverlay) {
    const grab = document.createElement("div");
    grab.className = "youtube-video-grab";
    stage.appendChild(grab);
  }
  host.appendChild(stage);
  mountFrame(src);
  const handle = {
    root: stage,
    pause() {
      if (!iframe || parked) return;
      iframe.src = "about:blank";
      parked = true;
    },
    restore() {
      if (!parked || !liveSrc) return;
      mountFrame(liveSrc);
    },
    destroy() {
      if (typeof oneiraPlayers !== "undefined") oneiraPlayers.delete(handle);
      if (iframe) iframe.remove();
      if (stage.parentNode) stage.remove();
    }
  };
  if (typeof oneiraPlayers !== "undefined") oneiraPlayers.add(handle);
  return handle;
}

function paintYoutubeStub(tile, el) {
  applyProfileWidgetSurface(el, tile);
  applyProfileTextPaint(el, profileTextChrome(tile.props, tile.type));
  const meta = PROFILE_TILE_TYPES[tile.type] || { label: "YouTube" };
  mountSteamTitle(el, tile, meta.label || "YouTube", tile.type === "youtube_channel" ? "center" : "left");
  const card = document.createElement("div");
  card.className = "steam-recent-card";
  const linked = typeof profileHasConnection === "function" && profileHasConnection("youtube");
  card.appendChild(steamProfileNote(linked ? "" : "Connect YouTube to show this."));
  el.appendChild(card);
}

function paintYoutubeProfile(tile, el, cardOverride) {
  applyProfileWidgetSurface(el, tile);
  applyProfileTextPaint(el, profileTextChrome(tile.props, tile.type));
  const mini = el.classList.contains("mini-profile-widget-tile");
  if (!mini) mountSteamTitle(el, tile, "YouTube profile", "center");
  const card = document.createElement("div");
  card.className = "youtube-profile-card";
  const owner = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!cardOverride && (!youtubeCardData || youtubeCardOwnerId !== owner)) {
    ensureYoutubeCard();
    el.appendChild(card);
    return;
  }
  const data = cardOverride || youtubeCardData;
  const props = tile.props || {};
  if (!data.linked) {
    card.appendChild(steamProfileNote("Connect YouTube to show this."));
    el.appendChild(card);
    return;
  }
  const avail = data.available || {};
  const identityOn = data.identity !== false;
  const statsOn = data.stats !== false;
  if (!identityOn && !statsOn) {
    card.appendChild(steamProfileNote("Turn on Identity and Stats for YouTube."));
    el.appendChild(card);
    return;
  }
  const showBanner = identityOn && steamFlag(props, "show_banner", true) && avail.banner !== false && data.banner;
  const showAvatar = identityOn && steamFlag(props, "show_avatar", true) && avail.avatar !== false && data.avatar;
  if (showBanner) {
    card.classList.add("has-banner");
    const banner = document.createElement("div");
    banner.className = "youtube-profile-banner";
    banner.style.backgroundImage = "url(" + JSON.stringify(String(data.banner)) + ")";
    card.appendChild(banner);
  }
  if (showAvatar) {
    const face = document.createElement("div");
    face.className = "youtube-profile-face";
    const img = document.createElement("img");
    img.className = "youtube-profile-avatar";
    img.src = data.avatar;
    img.alt = "";
    img.draggable = false;
    face.appendChild(img);
    card.appendChild(face);
  }
  const body = document.createElement("div");
  body.className = "youtube-profile-body";
  if (identityOn) {
    if (steamFlag(props, "show_name", true) && avail.name !== false && data.name) {
      const name = document.createElement("div");
      name.className = "youtube-profile-name";
      name.textContent = data.name;
      body.appendChild(name);
    }
    if (steamFlag(props, "show_handle", false) && avail.handle !== false && data.profile_url) {
      const link = document.createElement("a");
      link.className = "youtube-profile-handle";
      link.href = data.profile_url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = youtubeHandleText(data.profile_url);
      link.addEventListener("pointerdown", (e) => e.stopPropagation());
      body.appendChild(link);
    }
  } else {
    body.appendChild(steamProfileNote("Turn on Identity for YouTube."));
  }
  if (statsOn) {
    const bits = [];
    if (steamFlag(props, "show_subscribers", true) && avail.subscribers !== false) {
      const text = youtubeCountLabel(data.subscribers, "subscriber", "subscribers");
      if (text) bits.push(text);
    }
    if (steamFlag(props, "show_views", true) && avail.views !== false) {
      const text = youtubeCountLabel(data.views, "view", "views");
      if (text) bits.push(text);
    }
    if (steamFlag(props, "show_videos", true) && avail.videos !== false) {
      const text = youtubeCountLabel(data.videos, "video", "videos");
      if (text) bits.push(text);
    }
    if (bits.length) {
      const stats = document.createElement("div");
      stats.className = "youtube-profile-stats";
      stats.textContent = bits.join(" · ");
      body.appendChild(stats);
    }
  } else {
    body.appendChild(steamProfileNote("Turn on Stats for YouTube."));
  }
  if (!mini && identityOn && steamFlag(props, "show_description", false) && avail.description !== false && data.description) {
    if (body.childNodes.length) {
      const rule = document.createElement("div");
      rule.className = "profile-text-rule youtube-profile-rule";
      body.appendChild(rule);
    }
    const desc = document.createElement("div");
    desc.className = "youtube-profile-desc";
    desc.textContent = data.description;
    body.appendChild(desc);
  }
  if (body.childNodes.length) card.appendChild(body);
  if (identityOn) {
    const footBits = [];
    if (steamFlag(props, "show_created", false) && avail.created && data.published) {
      const when = youtubeDateText(data.published);
      if (when) footBits.push("Created · " + when);
    }
    if (steamFlag(props, "show_country", false) && avail.country && data.country) {
      const place = steamCountryName(data.country);
      if (place) footBits.push(place);
    }
    if (footBits.length) {
      const foot = document.createElement("div");
      foot.className = "youtube-profile-foot";
      footBits.forEach(text => {
        const line = document.createElement("div");
        line.className = "youtube-profile-meta";
        line.textContent = text;
        foot.appendChild(line);
      });
      card.appendChild(foot);
    }
  }
  el.appendChild(card);
}

function paintYoutubeVideo(tile, el) {
  if (el._youtubePlayer && el._youtubePlayer.destroy) {
    el._youtubePlayer.destroy();
    el._youtubePlayer = null;
  }
  applyProfileWidgetSurface(el, tile);
  applyProfileTextPaint(el, profileTextChrome(tile.props, tile.type));
  mountSteamTitle(el, tile, "YouTube video", "left");
  const card = document.createElement("div");
  card.className = "youtube-video-card";
  const owner = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!youtubeVideoData || youtubeVideoOwnerId !== owner) {
    ensureYoutubeVideo();
    el.appendChild(card);
    return;
  }
  const data = youtubeVideoData;
  const props = tile.props || {};
  if (!data.linked) {
    card.appendChild(steamProfileNote("Connect YouTube to show this."));
    el.appendChild(card);
    return;
  }
  const playlist = youtubePlaylistOverride(tile.id);
  if (!playlist && data.uploads === false) {
    card.appendChild(steamProfileNote("Turn on Uploads for YouTube."));
    el.appendChild(card);
    return;
  }
  const video = pickYoutubeVideo(data, props, tile.id);
  if (!playlist && !video) {
    card.appendChild(steamProfileNote("No uploads to show."));
    el.appendChild(card);
    return;
  }
  if (playlist && !video && !playlist.id) {
    card.appendChild(steamProfileNote("No videos to play."));
    el.appendChild(card);
    return;
  }
  const avail = data.available || {};
  const identityOn = data.identity !== false;
  const statsOn = data.stats !== false;
  const liveOn = !!String(youtubeVideoLive[tile.id] || "").trim();
  const follow = !!playlist || liveOn;
  const showPlayer = steamFlag(props, "show_player", true) && (follow || avail.player !== false);
  if (showPlayer) {
    if (video && video.embeddable === false && !playlist) {
      const blocked = document.createElement("div");
      blocked.className = "youtube-video-stage is-blocked";
      if (video.thumb) blocked.style.backgroundImage = "url(" + JSON.stringify(String(video.thumb)) + ")";
      blocked.appendChild(steamProfileNote("Can't play here."));
      card.appendChild(blocked);
    } else {
      const playId = (video && video.embeddable !== false) ? video.id : "";
      el._youtubePlayer = mountYoutubePlayer(card, playId, !!(profileEditing && profileIsOwn), playlist && playlist.id);
    }
  }
  const body = document.createElement("div");
  body.className = "youtube-video-body";
  if (steamFlag(props, "show_video_title", true) && video && video.title) {
    const title = document.createElement("div");
    title.className = "youtube-video-title";
    title.textContent = video.title;
    body.appendChild(title);
  }
  const who = document.createElement("div");
  who.className = "youtube-video-who";
  if (identityOn && steamFlag(props, "show_avatar", true) && avail.avatar !== false && data.avatar) {
    const face = document.createElement("div");
    face.className = "youtube-video-face";
    const img = document.createElement("img");
    img.src = data.avatar;
    img.alt = "";
    img.draggable = false;
    face.appendChild(img);
    who.appendChild(face);
  }
  const whoText = document.createElement("div");
  whoText.className = "youtube-video-who-text";
  if (identityOn && steamFlag(props, "show_channel", true) && avail.channel !== false && data.name) {
    const name = document.createElement(data.profile_url ? "a" : "div");
    name.className = "youtube-video-channel";
    name.textContent = data.name;
    if (data.profile_url) {
      name.href = data.profile_url;
      name.target = "_blank";
      name.rel = "noopener noreferrer";
      name.addEventListener("pointerdown", (e) => e.stopPropagation());
    }
    whoText.appendChild(name);
  }
  if (statsOn && steamFlag(props, "show_subscribers", true) && avail.subscribers !== false) {
    const subs = youtubeCountLabel(data.subscribers, "subscriber", "subscribers");
    if (subs) {
      const line = document.createElement("div");
      line.className = "youtube-video-subs";
      line.textContent = subs;
      whoText.appendChild(line);
    }
  }
  if (whoText.childNodes.length) who.appendChild(whoText);
  if (who.childNodes.length) body.appendChild(who);
  const bits = [];
  if (steamFlag(props, "show_views", true) && (follow || avail.views !== false) && video) {
    const text = youtubeCountLabel(video.views, "view", "views");
    if (text) bits.push(text);
  }
  if (steamFlag(props, "show_published", true) && video && video.published) {
    const when = youtubeAgoText(video.published);
    if (when) bits.push(when);
  }
  if (steamFlag(props, "show_likes", true) && (follow || avail.likes !== false) && video) {
    const text = youtubeCountLabel(video.likes, "like", "likes");
    if (text) bits.push(text);
  }
  if (bits.length) {
    const stats = document.createElement("div");
    stats.className = "youtube-video-stats";
    stats.textContent = bits.join(" · ");
    body.appendChild(stats);
  }
  if (steamFlag(props, "show_description", false) && video && video.description) {
    if (body.childNodes.length) {
      const rule = document.createElement("div");
      rule.className = "profile-text-rule youtube-profile-rule";
      body.appendChild(rule);
    }
    const desc = document.createElement("div");
    desc.className = "youtube-video-desc";
    desc.textContent = video.description;
    body.appendChild(desc);
  }
  if (body.childNodes.length) card.appendChild(body);
  if (steamFlag(props, "show_comments", true) && (follow || avail.comments !== false) && video) {
    const count = youtubeCountLabel(video.comments, "comment", "comments");
    if (count) {
      const foot = document.createElement("div");
      foot.className = "youtube-video-foot";
      foot.textContent = count;
      card.appendChild(foot);
    }
  }
  el.appendChild(card);
}

const YOUTUBE_UPLOADS_GAP = 8;
const YOUTUBE_UPLOADS_PAD_Y = 16;
const YOUTUBE_UPLOADS_PAD_X = 24;
const YOUTUBE_UPLOADS_FOOT_H = 36;
const YOUTUBE_UPLOADS_TITLE_H = 37;
const YOUTUBE_UPLOADS_ROW_H = 68;
const YOUTUBE_UPLOADS_MAX = 6;

function youtubeWatchUrl(id) {
  return id ? "https://www.youtube.com/watch?v=" + encodeURIComponent(id) : "";
}

function youtubeLinkTarget(linkId) {
  const wanted = String(linkId || "").trim();
  if (!wanted) return null;
  const layout = profileDraft || profileSavedLayout;
  const page = typeof profilePageById === "function" ? profilePageById(layout, profileActivePageId) : null;
  const tiles = (page && page.tiles) || [];
  const target = tiles.find(item => item && item.id === wanted && item.type === "youtube_video");
  if (!target || !target.props || !target.props.findable) return null;
  return target;
}

function repaintProfileTileId(id) {
  const wanted = String(id || "");
  if (!wanted) return;
  const board = document.getElementById("profile-board");
  if (!board) return;
  const layout = profileDraft || profileSavedLayout;
  const page = typeof profilePageById === "function" ? profilePageById(layout, profileActivePageId) : null;
  const tile = ((page && page.tiles) || []).find(item => item && item.id === wanted);
  if (!tile) return;
  board.querySelectorAll(".profile-tile").forEach(node => {
    if (node.dataset.tileId !== wanted) return;
    const handle = node.querySelector(".profile-resize");
    paintProfileTileContent(tile, node);
    if (handle) node.appendChild(handle);
  });
}

function openYoutubeUpload(tile, video) {
  const layout = profileDraft || profileSavedLayout;
  const page = typeof profilePageById === "function" ? profilePageById(layout, profileActivePageId) : null;
  const current = ((page && page.tiles) || []).find(item => item && item.id === tile.id) || tile;
  const target = youtubeLinkTarget(current.props && current.props.link_tile);
  if (target && video && video.id) {
    youtubeVideoLive[target.id] = String(video.id);
    youtubeVideoLiveRow[target.id] = video;
    delete youtubeVideoPlaylist[target.id];
    repaintProfileTileId(target.id);
    repaintYoutubeCommentTiles();
    return;
  }
  const href = youtubeWatchUrl(video && video.id);
  if (href) window.open(href, "_blank", "noopener,noreferrer");
}

function loadYoutubePlaylistStart(playlistId, done) {
  const id = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  const wanted = String(playlistId || "").trim();
  if (!id || !wanted || typeof serverAddress !== "string" || !serverAddress) {
    if (done) done({ ok: false, playlist_id: "", video: null });
    return;
  }
  const key = id + ":" + wanted;
  const cached = youtubePlaylistStart[key];
  if (cached) {
    if (done) done(cached);
    return;
  }
  fetch("https://" + serverAddress + "/profile/" + encodeURIComponent(id) + "/youtube_playlist/" + encodeURIComponent(wanted), { credentials: "include" })
    .then(response => response.ok ? response.json() : { ok: false, playlist_id: wanted, video: null })
    .then(data => {
      const row = data || { ok: false, playlist_id: wanted, video: null };
      youtubePlaylistStart[key] = row;
      if (done) done(row);
    })
    .catch(() => {
      if (done) done({ ok: false, playlist_id: wanted, video: null });
    });
}

function openYoutubePlaylist(tile, list) {
  const layout = profileDraft || profileSavedLayout;
  const page = typeof profilePageById === "function" ? profilePageById(layout, profileActivePageId) : null;
  const current = ((page && page.tiles) || []).find(item => item && item.id === tile.id) || tile;
  const target = youtubeLinkTarget(current.props && current.props.link_tile);
  if (target && list && list.id) {
    loadYoutubePlaylistStart(list.id, (start) => {
      delete youtubeVideoLive[target.id];
      delete youtubeVideoLiveRow[target.id];
      youtubeVideoPlaylist[target.id] = {
        id: String((start && start.playlist_id) || list.id),
        video: (start && start.video) || null
      };
      repaintProfileTileId(target.id);
      repaintYoutubeCommentTiles();
    });
    return;
  }
  const href = youtubePlaylistUrl(list && list.id);
  if (href) window.open(href, "_blank", "noopener,noreferrer");
}

function youtubeListedUploads(rows, allowUnlisted) {
  return (rows || []).filter(row => {
    const privacy = String((row && row.privacy) || "public").toLowerCase();
    if (privacy === "private") return false;
    if (privacy === "unlisted" && !allowUnlisted) return false;
    return true;
  });
}

function sortYoutubeUploads(rows, sort) {
  const list = (rows || []).slice();
  if (sort === "views") {
    list.sort((a, b) => {
      const views = (Number(b && b.views) || 0) - (Number(a && a.views) || 0);
      if (views) return views;
      return String((b && b.published) || "").localeCompare(String((a && a.published) || ""));
    });
    return list;
  }
  list.sort((a, b) => String((b && b.published) || "").localeCompare(String((a && a.published) || "")));
  return list;
}

function youtubeUploadsFlowBox(tile, withFoot) {
  const chrome = profileTextChrome(tile.props, tile.type);
  const frameW = chrome.show_frame ? chrome.frame_width : 0;
  const pad = Math.max(clampProfileSpan(chrome.pad, 0, 32), frameW);
  const border = chrome.show_border && !chrome.border_gradient ? Number(chrome.border_width) || 0 : 0;
  const inset = pad + border;
  const title = tile.props && tile.props.show_title ? YOUTUBE_UPLOADS_TITLE_H : 0;
  const foot = withFoot ? YOUTUBE_UPLOADS_FOOT_H : 0;
  return {
    width: Math.max(0, tile.w * PROFILE_ROW_H - inset * 2 - YOUTUBE_UPLOADS_PAD_X),
    height: Math.max(0, tile.h * PROFILE_ROW_H - inset * 2 - title - foot - YOUTUBE_UPLOADS_PAD_Y)
  };
}

function youtubeUploadsPerPage(tile, withFoot) {
  const flow = youtubeUploadsFlowBox(tile, withFoot);
  const rows = Math.max(1, Math.floor((flow.height + YOUTUBE_UPLOADS_GAP) / (YOUTUBE_UPLOADS_ROW_H + YOUTUBE_UPLOADS_GAP)));
  return Math.min(YOUTUBE_UPLOADS_MAX, rows);
}

function youtubeUploadsLayout(tile, count) {
  let perPage = youtubeUploadsPerPage(tile, false);
  let pages = Math.max(1, Math.ceil(Math.max(0, count) / perPage) || 1);
  if (pages > 1) {
    perPage = youtubeUploadsPerPage(tile, true);
    pages = Math.max(1, Math.ceil(Math.max(0, count) / perPage) || 1);
  }
  return { perPage, pages };
}

function youtubeUploadsTurn(tile, el, page) {
  youtubeUploadsPage[tile.id] = page;
  if (el.classList.contains("is-opt-preview")) {
    el.innerHTML = "";
    paintYoutubeUploads(tile, el);
    return;
  }
  repaintProfileYoutubeTiles(true);
}

function paintYoutubeUploads(tile, el) {
  applyProfileWidgetSurface(el, tile);
  applyProfileTextPaint(el, profileTextChrome(tile.props, tile.type));
  mountSteamTitle(el, tile, "YouTube uploads", "left");
  const card = document.createElement("div");
  card.className = "youtube-uploads-card";
  const owner = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!youtubeVideoData || youtubeVideoOwnerId !== owner) {
    ensureYoutubeVideo();
    el.appendChild(card);
    return;
  }
  const data = youtubeVideoData;
  const props = tile.props || {};
  if (!data.linked) {
    card.appendChild(steamProfileNote("Connect YouTube to show this."));
    el.appendChild(card);
    return;
  }
  if (data.uploads === false) {
    card.appendChild(steamProfileNote("Turn on Uploads for YouTube."));
    el.appendChild(card);
    return;
  }
  const avail = data.available || {};
  const identityOn = data.identity !== false;
  const videos = sortYoutubeUploads(
    youtubeListedUploads(data.videos, steamFlag(props, "show_unlisted", false)),
    props.sort === "views" ? "views" : "date"
  );
  if (!videos.length) {
    card.appendChild(steamProfileNote("No uploads to show."));
    el.appendChild(card);
    return;
  }
  const layout = youtubeUploadsLayout(tile, videos.length);
  let page = Math.round(Number(youtubeUploadsPage[tile.id])) || 1;
  if (page < 1) page = 1;
  if (page > layout.pages) page = layout.pages;
  youtubeUploadsPage[tile.id] = page;
  const flow = document.createElement("div");
  flow.className = "youtube-uploads-flow";
  videos.slice((page - 1) * layout.perPage, page * layout.perPage).forEach(video => {
    const entry = document.createElement("div");
    entry.className = "youtube-uploads-entry";
    entry.addEventListener("click", (e) => {
      if (profileEditing && profileIsOwn) return;
      if (e.target.closest("a")) return;
      e.stopPropagation();
      openYoutubeUpload(tile, video);
    });
    if (steamFlag(props, "show_thumb", true) && avail.thumb !== false && video.thumb) {
      const thumb = document.createElement("div");
      thumb.className = "youtube-uploads-thumb";
      const img = document.createElement("img");
      img.src = video.thumb;
      img.alt = "";
      img.draggable = false;
      thumb.appendChild(img);
      entry.appendChild(thumb);
    }
    const copy = document.createElement("div");
    copy.className = "youtube-uploads-copy";
    if (steamFlag(props, "show_video_title", true) && video.title) {
      const title = document.createElement("div");
      title.className = "youtube-uploads-title";
      title.textContent = video.title;
      copy.appendChild(title);
    }
    if (identityOn && steamFlag(props, "show_channel", true) && avail.channel !== false && data.name) {
      const name = document.createElement(data.profile_url ? "a" : "div");
      name.className = "youtube-uploads-channel";
      name.textContent = data.name;
      if (data.profile_url) {
        name.href = data.profile_url;
        name.target = "_blank";
        name.rel = "noopener noreferrer";
        name.addEventListener("pointerdown", (e) => e.stopPropagation());
        name.addEventListener("click", (e) => e.stopPropagation());
      }
      copy.appendChild(name);
    }
    if (steamFlag(props, "show_views", true) && avail.views !== false) {
      const text = youtubeCountLabel(video.views, "view", "views");
      if (text) {
        const views = document.createElement("div");
        views.className = "youtube-uploads-views";
        views.textContent = text;
        copy.appendChild(views);
      }
    }
    if (copy.childNodes.length) entry.appendChild(copy);
    flow.appendChild(entry);
  });
  card.appendChild(flow);
  if (layout.pages > 1) {
    const foot = document.createElement("div");
    foot.className = "youtube-uploads-foot";
    const prev = document.createElement("button");
    prev.type = "button";
    prev.className = "steam-recent-page-btn";
    prev.textContent = "‹";
    prev.disabled = page <= 1;
    prev.addEventListener("click", (e) => {
      e.stopPropagation();
      if (page > 1) youtubeUploadsTurn(tile, el, page - 1);
    });
    const count = document.createElement("div");
    count.className = "steam-recent-page-count";
    count.textContent = String(page);
    const next = document.createElement("button");
    next.type = "button";
    next.className = "steam-recent-page-btn";
    next.textContent = "›";
    next.disabled = page >= layout.pages;
    next.addEventListener("click", (e) => {
      e.stopPropagation();
      if (page < layout.pages) youtubeUploadsTurn(tile, el, page + 1);
    });
    foot.addEventListener("pointerdown", (e) => e.stopPropagation());
    foot.appendChild(prev);
    foot.appendChild(count);
    foot.appendChild(next);
    card.appendChild(foot);
  }
  el.appendChild(card);
}

function youtubePlaylistUrl(id) {
  return id ? "https://www.youtube.com/playlist?list=" + encodeURIComponent(id) : "";
}

function sortYoutubePlaylists(rows, sort) {
  const list = (rows || []).slice();
  if (sort === "count") {
    list.sort((a, b) => {
      const count = (Number(b && b.count) || 0) - (Number(a && a.count) || 0);
      if (count) return count;
      return String((b && b.published) || "").localeCompare(String((a && a.published) || ""));
    });
    return list;
  }
  list.sort((a, b) => String((b && b.published) || "").localeCompare(String((a && a.published) || "")));
  return list;
}

function ensureYoutubePlaylists() {
  const id = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!id || typeof serverAddress !== "string" || !serverAddress) return;
  if (youtubePlaylistsOwnerId === id && (youtubePlaylistsData || youtubePlaylistsLoad)) return;
  youtubePlaylistsOwnerId = id;
  youtubePlaylistsData = null;
  youtubePlaylistsLoad = fetch("https://" + serverAddress + "/profile/" + encodeURIComponent(id) + "/youtube_playlists", { credentials: "include" })
    .then(response => response.ok ? response.json() : { linked: false, lists: [] })
    .then(data => { youtubePlaylistsData = data || { linked: false, lists: [] }; })
    .catch(() => { youtubePlaylistsData = { linked: false, lists: [] }; })
    .finally(() => {
      youtubePlaylistsLoad = null;
      if (String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "") === id) repaintProfileYoutubeTiles(true);
    });
}

function youtubePlaylistsTurn(tile, el, page) {
  youtubePlaylistsPage[tile.id] = page;
  if (el.classList.contains("is-opt-preview")) {
    el.innerHTML = "";
    paintYoutubePlaylists(tile, el);
    return;
  }
  repaintProfileYoutubeTiles(true);
}

function paintYoutubePlaylists(tile, el) {
  applyProfileWidgetSurface(el, tile);
  applyProfileTextPaint(el, profileTextChrome(tile.props, tile.type));
  mountSteamTitle(el, tile, "YouTube playlists", "left");
  const card = document.createElement("div");
  card.className = "youtube-uploads-card";
  const owner = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!youtubePlaylistsData || youtubePlaylistsOwnerId !== owner) {
    ensureYoutubePlaylists();
    el.appendChild(card);
    return;
  }
  const data = youtubePlaylistsData;
  const props = tile.props || {};
  if (!data.linked) {
    card.appendChild(steamProfileNote("Connect YouTube to show this."));
    el.appendChild(card);
    return;
  }
  if (data.playlists === false) {
    card.appendChild(steamProfileNote("Turn on Playlists for YouTube."));
    el.appendChild(card);
    return;
  }
  const avail = data.available || {};
  const identityOn = data.identity !== false;
  const lists = sortYoutubePlaylists(
    youtubeListedUploads(data.lists, steamFlag(props, "show_unlisted", false)),
    props.sort === "count" ? "count" : "date"
  );
  if (!lists.length) {
    card.appendChild(steamProfileNote("No playlists to show."));
    el.appendChild(card);
    return;
  }
  const layout = youtubeUploadsLayout(tile, lists.length);
  let page = Math.round(Number(youtubePlaylistsPage[tile.id])) || 1;
  if (page < 1) page = 1;
  if (page > layout.pages) page = layout.pages;
  youtubePlaylistsPage[tile.id] = page;
  const flow = document.createElement("div");
  flow.className = "youtube-uploads-flow";
  lists.slice((page - 1) * layout.perPage, page * layout.perPage).forEach(list => {
    const entry = document.createElement("div");
    entry.className = "youtube-uploads-entry";
    entry.addEventListener("click", (e) => {
      if (profileEditing && profileIsOwn) return;
      if (e.target.closest("a")) return;
      e.stopPropagation();
      openYoutubePlaylist(tile, list);
    });
    if (steamFlag(props, "show_thumb", true) && avail.thumb !== false && list.thumb) {
      const thumb = document.createElement("div");
      thumb.className = "youtube-uploads-thumb";
      const img = document.createElement("img");
      img.src = list.thumb;
      img.alt = "";
      img.draggable = false;
      thumb.appendChild(img);
      entry.appendChild(thumb);
    }
    const copy = document.createElement("div");
    copy.className = "youtube-uploads-copy";
    if (steamFlag(props, "show_video_title", true) && list.title) {
      const title = document.createElement("div");
      title.className = "youtube-uploads-title";
      title.textContent = list.title;
      copy.appendChild(title);
    }
    if (identityOn && steamFlag(props, "show_channel", true) && avail.channel !== false && data.name) {
      const name = document.createElement(data.profile_url ? "a" : "div");
      name.className = "youtube-uploads-channel";
      name.textContent = data.name;
      if (data.profile_url) {
        name.href = data.profile_url;
        name.target = "_blank";
        name.rel = "noopener noreferrer";
        name.addEventListener("pointerdown", (e) => e.stopPropagation());
        name.addEventListener("click", (e) => e.stopPropagation());
      }
      copy.appendChild(name);
    }
    if (steamFlag(props, "show_count", true) && avail.count !== false) {
      const text = youtubeCountLabel(list.count, "video", "videos");
      if (text) {
        const views = document.createElement("div");
        views.className = "youtube-uploads-views";
        views.textContent = text;
        copy.appendChild(views);
      }
    }
    if (copy.childNodes.length) entry.appendChild(copy);
    flow.appendChild(entry);
  });
  card.appendChild(flow);
  if (layout.pages > 1) {
    const foot = document.createElement("div");
    foot.className = "youtube-uploads-foot";
    const prev = document.createElement("button");
    prev.type = "button";
    prev.className = "steam-recent-page-btn";
    prev.textContent = "‹";
    prev.disabled = page <= 1;
    prev.addEventListener("click", (e) => {
      e.stopPropagation();
      if (page > 1) youtubePlaylistsTurn(tile, el, page - 1);
    });
    const count = document.createElement("div");
    count.className = "steam-recent-page-count";
    count.textContent = String(page);
    const next = document.createElement("button");
    next.type = "button";
    next.className = "steam-recent-page-btn";
    next.textContent = "›";
    next.disabled = page >= layout.pages;
    next.addEventListener("click", (e) => {
      e.stopPropagation();
      if (page < layout.pages) youtubePlaylistsTurn(tile, el, page + 1);
    });
    foot.addEventListener("pointerdown", (e) => e.stopPropagation());
    foot.appendChild(prev);
    foot.appendChild(count);
    foot.appendChild(next);
    card.appendChild(foot);
  }
  el.appendChild(card);
}

function sortYoutubeLiked(rows, sort) {
  const list = (rows || []).slice();
  const when = (row) => String((row && (row.liked || row.published)) || "");
  if (sort === "views") {
    list.sort((a, b) => {
      const views = (Number(b && b.views) || 0) - (Number(a && a.views) || 0);
      if (views) return views;
      return when(b).localeCompare(when(a));
    });
    return list;
  }
  list.sort((a, b) => when(b).localeCompare(when(a)));
  return list;
}

function ensureYoutubeLiked() {
  const id = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!id || typeof serverAddress !== "string" || !serverAddress) return;
  if (youtubeLikedOwnerId === id && (youtubeLikedData || youtubeLikedLoad)) return;
  youtubeLikedOwnerId = id;
  youtubeLikedData = null;
  youtubeLikedLoad = fetch("https://" + serverAddress + "/profile/" + encodeURIComponent(id) + "/youtube_liked", { credentials: "include" })
    .then(response => response.ok ? response.json() : { linked: false, videos: [] })
    .then(data => { youtubeLikedData = data || { linked: false, videos: [] }; })
    .catch(() => { youtubeLikedData = { linked: false, videos: [] }; })
    .finally(() => {
      youtubeLikedLoad = null;
      if (String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "") === id) repaintProfileYoutubeTiles(true);
    });
}

function youtubeLikedTurn(tile, el, page) {
  youtubeLikedPage[tile.id] = page;
  if (el.classList.contains("is-opt-preview")) {
    el.innerHTML = "";
    paintYoutubeLiked(tile, el);
    return;
  }
  repaintProfileYoutubeTiles(true);
}

function paintYoutubeLiked(tile, el) {
  applyProfileWidgetSurface(el, tile);
  applyProfileTextPaint(el, profileTextChrome(tile.props, tile.type));
  mountSteamTitle(el, tile, "YouTube liked videos", "left");
  const card = document.createElement("div");
  card.className = "youtube-uploads-card";
  const owner = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!youtubeLikedData || youtubeLikedOwnerId !== owner) {
    ensureYoutubeLiked();
    el.appendChild(card);
    return;
  }
  const data = youtubeLikedData;
  const props = tile.props || {};
  if (!data.linked) {
    card.appendChild(steamProfileNote("Connect YouTube to show this."));
    el.appendChild(card);
    return;
  }
  if (data.likes === false) {
    card.appendChild(steamProfileNote("Turn on Likes for YouTube."));
    el.appendChild(card);
    return;
  }
  const avail = data.available || {};
  const videos = sortYoutubeLiked(
    youtubeListedUploads(data.videos, steamFlag(props, "show_unlisted", false)),
    props.sort === "views" ? "views" : "date"
  );
  if (!videos.length) {
    card.appendChild(steamProfileNote("No liked videos to show."));
    el.appendChild(card);
    return;
  }
  const layout = youtubeUploadsLayout(tile, videos.length);
  let page = Math.round(Number(youtubeLikedPage[tile.id])) || 1;
  if (page < 1) page = 1;
  if (page > layout.pages) page = layout.pages;
  youtubeLikedPage[tile.id] = page;
  const flow = document.createElement("div");
  flow.className = "youtube-uploads-flow";
  videos.slice((page - 1) * layout.perPage, page * layout.perPage).forEach(video => {
    const entry = document.createElement("div");
    entry.className = "youtube-uploads-entry";
    entry.addEventListener("click", (e) => {
      if (profileEditing && profileIsOwn) return;
      if (e.target.closest("a")) return;
      e.stopPropagation();
      openYoutubeUpload(tile, video);
    });
    if (steamFlag(props, "show_thumb", true) && avail.thumb !== false && video.thumb) {
      const thumb = document.createElement("div");
      thumb.className = "youtube-uploads-thumb";
      const img = document.createElement("img");
      img.src = video.thumb;
      img.alt = "";
      img.draggable = false;
      thumb.appendChild(img);
      entry.appendChild(thumb);
    }
    const copy = document.createElement("div");
    copy.className = "youtube-uploads-copy";
    if (steamFlag(props, "show_video_title", true) && video.title) {
      const title = document.createElement("div");
      title.className = "youtube-uploads-title";
      title.textContent = video.title;
      copy.appendChild(title);
    }
    if (steamFlag(props, "show_channel", true) && avail.channel !== false && video.channel) {
      const name = document.createElement(video.channel_url ? "a" : "div");
      name.className = "youtube-uploads-channel";
      name.textContent = video.channel;
      if (video.channel_url) {
        name.href = video.channel_url;
        name.target = "_blank";
        name.rel = "noopener noreferrer";
        name.addEventListener("pointerdown", (e) => e.stopPropagation());
        name.addEventListener("click", (e) => e.stopPropagation());
      }
      copy.appendChild(name);
    }
    if (steamFlag(props, "show_views", true) && avail.views !== false) {
      const text = youtubeCountLabel(video.views, "view", "views");
      if (text) {
        const views = document.createElement("div");
        views.className = "youtube-uploads-views";
        views.textContent = text;
        copy.appendChild(views);
      }
    }
    if (copy.childNodes.length) entry.appendChild(copy);
    flow.appendChild(entry);
  });
  card.appendChild(flow);
  if (layout.pages > 1) {
    const foot = document.createElement("div");
    foot.className = "youtube-uploads-foot";
    const prev = document.createElement("button");
    prev.type = "button";
    prev.className = "steam-recent-page-btn";
    prev.textContent = "‹";
    prev.disabled = page <= 1;
    prev.addEventListener("click", (e) => {
      e.stopPropagation();
      if (page > 1) youtubeLikedTurn(tile, el, page - 1);
    });
    const count = document.createElement("div");
    count.className = "steam-recent-page-count";
    count.textContent = String(page);
    const next = document.createElement("button");
    next.type = "button";
    next.className = "steam-recent-page-btn";
    next.textContent = "›";
    next.disabled = page >= layout.pages;
    next.addEventListener("click", (e) => {
      e.stopPropagation();
      if (page < layout.pages) youtubeLikedTurn(tile, el, page + 1);
    });
    foot.addEventListener("pointerdown", (e) => e.stopPropagation());
    foot.appendChild(prev);
    foot.appendChild(count);
    foot.appendChild(next);
    card.appendChild(foot);
  }
  el.appendChild(card);
}

function youtubeChannelUrl(id) {
  return id ? "https://www.youtube.com/channel/" + encodeURIComponent(id) : "";
}

function ensureYoutubeSubscriptions() {
  const id = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!id || typeof serverAddress !== "string" || !serverAddress) return;
  if (youtubeSubsOwnerId === id && (youtubeSubsData || youtubeSubsLoad)) return;
  youtubeSubsOwnerId = id;
  youtubeSubsData = null;
  youtubeSubsLoad = fetch("https://" + serverAddress + "/profile/" + encodeURIComponent(id) + "/youtube_subscriptions", { credentials: "include" })
    .then(response => response.ok ? response.json() : { linked: false, channels: [] })
    .then(data => { youtubeSubsData = data || { linked: false, channels: [] }; })
    .catch(() => { youtubeSubsData = { linked: false, channels: [] }; })
    .finally(() => {
      youtubeSubsLoad = null;
      if (String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "") === id) repaintProfileYoutubeTiles(true);
    });
}

function paintYoutubeSubscriptions(tile, el) {
  applyProfileWidgetSurface(el, tile);
  applyProfileTextPaint(el, profileTextChrome(tile.props, tile.type));
  applyProfileSubSize(el, tile);
  const body = document.createElement("div");
  body.className = "profile-tile-body";
  const owner = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!youtubeSubsData || youtubeSubsOwnerId !== owner) {
    ensureYoutubeSubscriptions();
    el.appendChild(body);
    return;
  }
  const data = youtubeSubsData;
  if (!data.linked) {
    body.appendChild(steamProfileNote("Connect YouTube to show this."));
    el.appendChild(body);
    return;
  }
  if (data.subscriptions === false) {
    body.appendChild(steamProfileNote("Turn on Subscriptions for YouTube."));
    el.appendChild(body);
    return;
  }
  const channels = Array.isArray(data.channels) ? data.channels : [];
  if (!channels.length) {
    const empty = document.createElement("div");
    empty.className = "settings-opt-desc";
    empty.textContent = "No subscriptions to show.";
    body.appendChild(empty);
    el.appendChild(body);
    return;
  }
  channels.forEach(channel => {
    const row = document.createElement("div");
    row.className = "profile-friend-row";
    const face = document.createElement("div");
    face.className = "avatar-dot";
    if (channel.thumb) {
      const img = document.createElement("img");
      img.src = channel.thumb;
      img.alt = "";
      img.draggable = false;
      face.appendChild(img);
    } else {
      const shown = channel.title || "?";
      face.textContent = typeof avatarLetter === "function" ? avatarLetter(shown) : shown.slice(0, 1);
    }
    const name = document.createElement("div");
    name.className = "profile-friend-name";
    name.textContent = channel.title || "YouTube";
    row.appendChild(face);
    row.appendChild(name);
    if (!(profileEditing && profileIsOwn)) {
      row.classList.add("is-youtube-sub");
      row.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const href = channel.url || youtubeChannelUrl(channel.id);
        if (href) window.open(href, "_blank", "noopener,noreferrer");
      });
    }
    body.appendChild(row);
  });
  el.appendChild(body);
}

function youtubeMembershipPlaceholders() {
  const now = Date.now();
  const iso = (days) => new Date(now - days * 86400000).toISOString();
  return [
    { id: "m1", title: "Riley", months: 1, since: iso(5), level_rank: 2, url: "" },
    { id: "m2", title: "Sam", months: 0, since: iso(12), level_rank: 1, url: "" },
    { id: "m3", title: "Jordan", months: 24, since: iso(400), level_rank: 2, url: "" },
    { id: "m4", title: "Casey", months: 8, since: iso(90), level_rank: 1, url: "" },
    { id: "m5", title: "Avery", months: 3, since: iso(20), level_rank: 0, url: "" },
    { id: "m6", title: "Quinn", months: 36, since: iso(800), level_rank: 0, url: "" },
    { id: "m7", title: "Drew", months: 14, since: iso(45), level_rank: 2, url: "" },
    { id: "m8", title: "Morgan", months: 6, since: iso(25), level_rank: 1, url: "" },
    { id: "m9", title: "Taylor", months: 2, since: iso(8), level_rank: 0, url: "" },
    { id: "m10", title: "Reese", months: 18, since: iso(200), level_rank: 2, url: "" },
    { id: "m11", title: "Skyler", months: 4, since: iso(50), level_rank: 1, url: "" },
    { id: "m12", title: "Cameron", months: 10, since: iso(15), level_rank: 2, url: "" }
  ];
}

function youtubeMembershipsFlowBox(tile, withFoot) {
  const chrome = profileTextChrome(tile.props, tile.type);
  const frameW = chrome.show_frame ? chrome.frame_width : 0;
  const pad = Math.max(clampProfileSpan(chrome.pad, 0, 32), frameW);
  const border = chrome.show_border && !chrome.border_gradient ? Number(chrome.border_width) || 0 : 0;
  const inset = pad + border;
  const foot = withFoot ? YOUTUBE_UPLOADS_FOOT_H : 0;
  return Math.max(0, tile.h * PROFILE_ROW_H - inset * 2 - YOUTUBE_UPLOADS_TITLE_H - foot - YOUTUBE_MEMBER_PAD_Y);
}

function youtubeMembershipsPerPage(tile, withFoot) {
  const height = youtubeMembershipsFlowBox(tile, withFoot);
  const rows = Math.max(1, Math.floor(height / YOUTUBE_MEMBER_ROW_H));
  return Math.min(YOUTUBE_MEMBER_MAX, rows);
}

function youtubeMembershipsLayout(tile, count) {
  let perPage = youtubeMembershipsPerPage(tile, false);
  let pages = Math.max(1, Math.ceil(Math.max(0, count) / perPage) || 1);
  if (pages > 1) {
    perPage = youtubeMembershipsPerPage(tile, true);
    pages = Math.max(1, Math.ceil(Math.max(0, count) / perPage) || 1);
  }
  return { perPage, pages };
}

function youtubeMembershipsTurn(tile, el, page) {
  youtubeMembershipsPage[tile.id] = page;
  if (el.classList.contains("is-opt-preview")) {
    el.innerHTML = "";
    paintYoutubeMemberships(tile, el);
    return;
  }
  repaintProfileYoutubeTiles(true);
}

function youtubeMemberLevelNumber(row) {
  const rank = Number(row && row.level_rank);
  if (!Number.isFinite(rank)) return 0;
  return Math.max(0, Math.floor(rank)) + 1;
}

function youtubeListedMembers(rows, props) {
  const sort = (props && props.sort) || "recent";
  const lastMonth = !!(props && props.last_month);
  const cutoff = Date.now() - 30 * 86400000;
  const list = (rows || []).filter(row => {
    if (!row) return false;
    if (!lastMonth) return true;
    const at = Date.parse(row.since || "");
    return Number.isFinite(at) && at >= cutoff;
  });
  list.sort((a, b) => {
    if (sort === "oldest") return String(a.since || "").localeCompare(String(b.since || ""));
    if (sort === "longest") {
      const months = (Number(b.months) || 0) - (Number(a.months) || 0);
      if (months) return months;
      return String(a.since || "").localeCompare(String(b.since || ""));
    }
    if (sort === "high" || sort === "low") {
      const dir = sort === "high" ? 1 : -1;
      const rank = ((Number(b.level_rank) || 0) - (Number(a.level_rank) || 0)) * dir;
      if (rank) return rank;
      return String(a.title || "").localeCompare(String(b.title || ""));
    }
    return String(b.since || "").localeCompare(String(a.since || ""));
  });
  return list;
}

function paintYoutubeMemberships(tile, el) {
  applyProfileWidgetSurface(el, tile);
  applyProfileTextPaint(el, profileTextChrome(tile.props, tile.type));
  applyProfileMemberSize(el, tile);
  const body = document.createElement("div");
  body.className = "profile-tile-body";
  const linked = typeof profileHasConnection === "function" && profileHasConnection("youtube");
  if (!linked) {
    body.appendChild(steamProfileNote("Connect YouTube to show this."));
    el.appendChild(body);
    return;
  }
  const members = youtubeListedMembers(youtubeMembershipPlaceholders(), tile.props || {});
  if (!members.length) {
    const empty = document.createElement("div");
    empty.className = "settings-opt-desc";
    empty.textContent = "No memberships to show.";
    body.appendChild(empty);
    el.appendChild(body);
    return;
  }
  const layout = youtubeMembershipsLayout(tile, members.length);
  let page = Math.round(Number(youtubeMembershipsPage[tile.id])) || 1;
  if (page < 1) page = 1;
  if (page > layout.pages) page = layout.pages;
  youtubeMembershipsPage[tile.id] = page;
  const flow = document.createElement("div");
  flow.className = "profile-member-flow";
  members.slice((page - 1) * layout.perPage, page * layout.perPage).forEach(channel => {
    const row = document.createElement("div");
    row.className = "profile-friend-row";
    const face = document.createElement("div");
    face.className = "avatar-dot";
    if (channel.thumb) {
      const img = document.createElement("img");
      img.src = channel.thumb;
      img.alt = "";
      img.draggable = false;
      face.appendChild(img);
    } else {
      const shown = channel.title || "?";
      face.textContent = typeof avatarLetter === "function" ? avatarLetter(shown) : shown.slice(0, 1);
    }
    const level = youtubeMemberLevelNumber(channel);
    if (level) {
      const badge = document.createElement("div");
      badge.className = "profile-member-level";
      badge.textContent = String(level);
      face.appendChild(badge);
    }
    const copy = document.createElement("div");
    copy.className = "profile-member-copy";
    const name = document.createElement("div");
    name.className = "profile-friend-name";
    name.textContent = channel.title || "Member";
    copy.appendChild(name);
    const since = youtubeDateText(channel.since);
    if (since) {
      const foot = document.createElement("div");
      foot.className = "profile-member-since";
      foot.textContent = "Member Since: " + since;
      copy.appendChild(foot);
    }
    row.appendChild(face);
    row.appendChild(copy);
    if (!(profileEditing && profileIsOwn) && channel.url) {
      row.classList.add("is-youtube-member");
      row.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        window.open(channel.url, "_blank", "noopener,noreferrer");
      });
    }
    flow.appendChild(row);
  });
  body.appendChild(flow);
  el.appendChild(body);
  if (layout.pages > 1) {
    const foot = document.createElement("div");
    foot.className = "youtube-uploads-foot";
    const prev = document.createElement("button");
    prev.type = "button";
    prev.className = "steam-recent-page-btn";
    prev.textContent = "‹";
    prev.disabled = page <= 1;
    prev.addEventListener("click", (e) => {
      e.stopPropagation();
      if (page > 1) youtubeMembershipsTurn(tile, el, page - 1);
    });
    const count = document.createElement("div");
    count.className = "steam-recent-page-count";
    count.textContent = String(page);
    const next = document.createElement("button");
    next.type = "button";
    next.className = "steam-recent-page-btn";
    next.textContent = "›";
    next.disabled = page >= layout.pages;
    next.addEventListener("click", (e) => {
      e.stopPropagation();
      if (page < layout.pages) youtubeMembershipsTurn(tile, el, page + 1);
    });
    foot.addEventListener("pointerdown", (e) => e.stopPropagation());
    foot.appendChild(prev);
    foot.appendChild(count);
    foot.appendChild(next);
    el.appendChild(foot);
  }
}

function youtubeCommentUrl(videoId, commentId) {
  if (!videoId || !commentId) return "";
  return "https://www.youtube.com/watch?v=" + encodeURIComponent(videoId) + "&lc=" + encodeURIComponent(commentId);
}

function youtubeCommentsKey(videoId) {
  const owner = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  return owner + ":" + String(videoId || "");
}

function pickYoutubeCommentTarget(tile) {
  const props = (tile && tile.props) || {};
  const mode = props.mode === "specific" || props.mode === "link" ? props.mode : "recent";
  if (mode === "link") {
    const target = youtubeLinkTarget(props.link_tile);
    if (!target) return { missing: true, video: null };
    if (!youtubeVideoData || youtubeVideoOwnerId !== String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "")) {
      ensureYoutubeVideo();
      return { pending: true, video: null };
    }
    return { video: pickYoutubeVideo(youtubeVideoData, target.props, target.id) };
  }
  const rows = youtubeListedUploads(
    (youtubeVideoData && youtubeVideoData.videos) || [],
    steamFlag(props, "show_unlisted", false)
  );
  if (mode === "specific") {
    const wanted = String(props.video_id || "").trim();
    return { video: rows.find(row => row && String(row.id || "") === wanted) || null };
  }
  return { video: rows[0] || null };
}

function ensureYoutubeComments(videoId) {
  const id = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  const wanted = String(videoId || "").trim();
  if (!id || typeof serverAddress !== "string" || !serverAddress) return;
  const key = youtubeCommentsKey(wanted);
  if (youtubeCommentsStore[key] || youtubeCommentsLoad[key]) return;
  const query = wanted ? ("?video_id=" + encodeURIComponent(wanted)) : "";
  youtubeCommentsLoad[key] = fetch("https://" + serverAddress + "/profile/" + encodeURIComponent(id) + "/youtube_comments" + query, { credentials: "include" })
    .then(response => response.ok ? response.json() : { linked: false, threads: [] })
    .then(data => { youtubeCommentsStore[key] = data || { linked: false, threads: [] }; })
    .catch(() => { youtubeCommentsStore[key] = { linked: false, threads: [] }; })
    .finally(() => {
      youtubeCommentsLoad[key] = null;
      if (String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "") === id) repaintYoutubeCommentTiles();
    });
}

function youtubeCommentsTurn(tile, el, page) {
  const pick = pickYoutubeCommentTarget(tile);
  const videoId = pick.video && pick.video.id ? String(pick.video.id) : "";
  youtubeCommentsPage[tile.id + ":" + videoId] = page;
  if (el.classList.contains("is-opt-preview")) {
    el.innerHTML = "";
    paintYoutubeComments(tile, el);
    return;
  }
  repaintYoutubeCommentTiles();
}

function repaintYoutubeCommentTiles() {
  const board = document.getElementById("profile-board");
  if (!board) return;
  const layout = profileDraft || profileSavedLayout;
  const page = typeof profilePageById === "function" ? profilePageById(layout, profileActivePageId) : null;
  const tiles = (page && page.tiles) || [];
  board.querySelectorAll(".profile-tile").forEach(node => {
    const tile = tiles.find(item => item && item.id === node.dataset.tileId);
    if (!tile || tile.type !== "youtube_comments") return;
    const handle = node.querySelector(".profile-resize");
    paintProfileTileContent(tile, node);
    if (handle) node.appendChild(handle);
  });
}

function paintYoutubeComments(tile, el) {
  applyProfileWidgetSurface(el, tile);
  applyProfileTextPaint(el, profileTextChrome(tile.props, tile.type));
  mountSteamTitle(el, tile, "YouTube comments", "left");
  const card = document.createElement("div");
  card.className = "youtube-comments-card";
  const owner = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!youtubeVideoData || youtubeVideoOwnerId !== owner) {
    ensureYoutubeVideo();
    el.appendChild(card);
    return;
  }
  const data = youtubeVideoData;
  if (!data.linked) {
    card.appendChild(steamProfileNote("Connect YouTube to show this."));
    el.appendChild(card);
    return;
  }
  const pick = pickYoutubeCommentTarget(tile);
  if (pick.pending) {
    el.appendChild(card);
    return;
  }
  if (pick.missing) {
    card.appendChild(steamProfileNote("Link a Video to show this."));
    el.appendChild(card);
    return;
  }
  const video = pick.video;
  if (!video || !video.id) {
    card.appendChild(steamProfileNote("No uploads to show."));
    el.appendChild(card);
    return;
  }
  const key = youtubeCommentsKey(video.id);
  const packed = youtubeCommentsStore[key];
  if (!packed) {
    ensureYoutubeComments(video.id);
    el.appendChild(card);
    return;
  }
  if (packed.comments === false) {
    card.appendChild(steamProfileNote("Turn on Comments for YouTube."));
    el.appendChild(card);
    return;
  }
  const threads = Array.isArray(packed.threads) ? packed.threads : [];
  if (!threads.length) {
    card.appendChild(steamProfileNote("No comments to show."));
    el.appendChild(card);
    return;
  }
  const pages = Math.max(1, Math.ceil(threads.length / YOUTUBE_COMMENT_PAGE));
  const pageKey = tile.id + ":" + video.id;
  let page = Math.round(Number(youtubeCommentsPage[pageKey])) || 1;
  if (page < 1) page = 1;
  if (page > pages) page = pages;
  youtubeCommentsPage[pageKey] = page;
  const flow = document.createElement("div");
  flow.className = "youtube-comments-flow";
  threads.slice((page - 1) * YOUTUBE_COMMENT_PAGE, page * YOUTUBE_COMMENT_PAGE).forEach(row => {
    const entry = document.createElement("div");
    entry.className = "youtube-comments-row";
    entry.addEventListener("click", (e) => {
      if (profileEditing && profileIsOwn) return;
      if (e.target.closest("a")) return;
      e.stopPropagation();
      const href = youtubeCommentUrl(row.video_id || video.id, row.id);
      if (href) window.open(href, "_blank", "noopener,noreferrer");
    });
    const face = document.createElement("div");
    face.className = "avatar-dot youtube-comments-face";
    if (row.thumb) {
      const img = document.createElement("img");
      img.src = row.thumb;
      img.alt = "";
      img.draggable = false;
      face.appendChild(img);
    } else {
      const shown = row.author || "?";
      face.textContent = typeof avatarLetter === "function" ? avatarLetter(shown) : shown.slice(0, 1);
    }
    const copy = document.createElement("div");
    copy.className = "youtube-comments-copy";
    if (row.author) {
      const name = document.createElement(row.url ? "a" : "div");
      name.className = "youtube-comments-author";
      name.textContent = row.author;
      if (row.url) {
        name.href = row.url;
        name.target = "_blank";
        name.rel = "noopener noreferrer";
        name.addEventListener("pointerdown", (e) => e.stopPropagation());
        name.addEventListener("click", (e) => e.stopPropagation());
      }
      copy.appendChild(name);
    }
    if (row.text) {
      const text = document.createElement("div");
      text.className = "youtube-comments-text";
      text.textContent = row.text;
      copy.appendChild(text);
    }
    entry.appendChild(face);
    if (copy.childNodes.length) entry.appendChild(copy);
    flow.appendChild(entry);
  });
  card.appendChild(flow);
  if (pages > 1) {
    const foot = document.createElement("div");
    foot.className = "youtube-uploads-foot";
    const prev = document.createElement("button");
    prev.type = "button";
    prev.className = "steam-recent-page-btn";
    prev.textContent = "‹";
    prev.disabled = page <= 1;
    prev.addEventListener("click", (e) => {
      e.stopPropagation();
      if (page > 1) youtubeCommentsTurn(tile, el, page - 1);
    });
    const count = document.createElement("div");
    count.className = "steam-recent-page-count";
    count.textContent = String(page);
    const next = document.createElement("button");
    next.type = "button";
    next.className = "steam-recent-page-btn";
    next.textContent = "›";
    next.disabled = page >= pages;
    next.addEventListener("click", (e) => {
      e.stopPropagation();
      if (page < pages) youtubeCommentsTurn(tile, el, page + 1);
    });
    foot.addEventListener("pointerdown", (e) => e.stopPropagation());
    foot.appendChild(prev);
    foot.appendChild(count);
    foot.appendChild(next);
    card.appendChild(foot);
  }
  el.appendChild(card);
}

function youtubeLiveNowTarget(linkId) {
  const wanted = String(linkId || "").trim();
  if (!wanted) return null;
  const layout = profileDraft || profileSavedLayout;
  const page = typeof profilePageById === "function" ? profilePageById(layout, profileActivePageId) : null;
  const tiles = (page && page.tiles) || [];
  const target = tiles.find(item => item && item.id === wanted && item.type === "youtube_live_now");
  if (!target || !target.props || !target.props.findable) return null;
  return target;
}

function youtubeLiveChatOpen(rows, allowUnlisted) {
  const now = Date.now();
  return (rows || []).filter(row => {
    if (!youtubeLiveAllowed(row, allowUnlisted)) return false;
    const status = String((row && row.status) || "").toLowerCase();
    if (status === "live" || status === "livestarting") return true;
    if (status === "complete" || status === "revoked" || status === "testing" || status === "teststarting") return false;
    const at = Date.parse((row && row.scheduled) || "");
    return Number.isFinite(at) && at > now;
  }).sort((a, b) => {
    const aLive = a.status === "live" || a.status === "livestarting" ? 0 : 1;
    const bLive = b.status === "live" || b.status === "livestarting" ? 0 : 1;
    if (aLive !== bLive) return aLive - bLive;
    return (Date.parse(a.scheduled || 0) || 0) - (Date.parse(b.scheduled || 0) || 0);
  });
}

function pickYoutubeLiveChatTarget(tile) {
  const props = (tile && tile.props) || {};
  const mode = props.mode === "specific" || props.mode === "link" ? props.mode : "current";
  const owner = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (mode === "link") {
    const target = youtubeLiveNowTarget(props.link_tile);
    if (!target) return { missing: true, stream: null };
    if (!youtubeLiveData || youtubeLiveOwnerId !== owner) {
      ensureYoutubeLive();
      return { pending: true, stream: null };
    }
    const pick = pickYoutubeLive(youtubeLiveData, target.props || {});
    if (pick.mode === "live" || pick.mode === "scheduled") return { stream: pick.stream || null };
    return { stream: null };
  }
  const rows = youtubeLiveChatOpen(
    (youtubeLiveData && youtubeLiveData.streams) || [],
    steamFlag(props, "show_unlisted", false)
  );
  if (mode === "specific") {
    const wanted = String(props.video_id || "").trim();
    return { stream: rows.find(row => row && String(row.id || "") === wanted) || null };
  }
  return { stream: rows[0] || null };
}

function youtubeLiveChatKey(videoId) {
  const owner = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  return owner + ":" + String(videoId || "");
}

function ensureYoutubeLiveChat(videoId) {
  const id = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  const wanted = String(videoId || "").trim();
  if (!id || !wanted || typeof serverAddress !== "string" || !serverAddress) return;
  const key = youtubeLiveChatKey(wanted);
  const packed = youtubeLiveChatStore[key];
  if (youtubeLiveChatLoad[key]) return;
  if (packed && packed._at && (Date.now() - packed._at) < 15000) return;
  const query = "?video_id=" + encodeURIComponent(wanted);
  youtubeLiveChatLoad[key] = fetch("https://" + serverAddress + "/profile/" + encodeURIComponent(id) + "/youtube_live_chat" + query, { credentials: "include" })
    .then(response => response.ok ? response.json() : { linked: false, messages: [] })
    .then(data => {
      const row = data || { linked: false, messages: [] };
      row._at = Date.now();
      youtubeLiveChatStore[key] = row;
    })
    .catch(() => {
      if (!youtubeLiveChatStore[key]) youtubeLiveChatStore[key] = { linked: false, messages: [], _at: Date.now() };
      else youtubeLiveChatStore[key]._at = Date.now();
    })
    .finally(() => {
      youtubeLiveChatLoad[key] = null;
      if (String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "") === id) repaintYoutubeLiveChatTiles();
    });
}

function armYoutubeLiveChatTimer() {
  if (youtubeLiveChatTimer) return;
  youtubeLiveChatTimer = setInterval(() => {
    const board = document.getElementById("profile-board");
    if (!board || !board.querySelector(".profile-tile.is-youtube_live_chat")) return;
    repaintYoutubeLiveChatTiles();
  }, 15000);
}

function repaintYoutubeLiveChatTiles() {
  const board = document.getElementById("profile-board");
  if (!board) return;
  const layout = profileDraft || profileSavedLayout;
  const page = typeof profilePageById === "function" ? profilePageById(layout, profileActivePageId) : null;
  const tiles = (page && page.tiles) || [];
  board.querySelectorAll(".profile-tile").forEach(node => {
    const tile = tiles.find(item => item && item.id === node.dataset.tileId);
    if (!tile || tile.type !== "youtube_live_chat") return;
    const handle = node.querySelector(".profile-resize");
    paintProfileTileContent(tile, node);
    if (handle) node.appendChild(handle);
  });
}

function paintYoutubeLiveChat(tile, el) {
  applyProfileWidgetSurface(el, tile);
  applyProfileTextPaint(el, profileTextChrome(tile.props, tile.type));
  mountSteamTitle(el, tile, "YouTube live chat", "left");
  const card = document.createElement("div");
  card.className = "youtube-comments-card";
  const owner = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!youtubeLiveData || youtubeLiveOwnerId !== owner) {
    ensureYoutubeLive();
    el.appendChild(card);
    return;
  }
  const data = youtubeLiveData;
  if (!data.linked) {
    card.appendChild(steamProfileNote("Connect YouTube to show this."));
    el.appendChild(card);
    return;
  }
  const pick = pickYoutubeLiveChatTarget(tile);
  if (pick.pending) {
    el.appendChild(card);
    return;
  }
  if (pick.missing) {
    card.appendChild(steamProfileNote("Link a Live Now to show this."));
    el.appendChild(card);
    return;
  }
  const stream = pick.stream;
  if (!stream || !stream.id) {
    card.appendChild(steamProfileNote("No live chat to show."));
    el.appendChild(card);
    return;
  }
  armYoutubeLiveChatTimer();
  const key = youtubeLiveChatKey(stream.id);
  const packed = youtubeLiveChatStore[key];
  ensureYoutubeLiveChat(stream.id);
  if (!packed) {
    el.appendChild(card);
    return;
  }
  if (packed.live_chat === false) {
    card.appendChild(steamProfileNote("Turn on Live chat for YouTube."));
    el.appendChild(card);
    return;
  }
  if (packed.ready === false) {
    card.appendChild(steamProfileNote("Live chat opens when the stream is ready."));
    el.appendChild(card);
    return;
  }
  const rows = Array.isArray(packed.messages) ? packed.messages : [];
  const flow = document.createElement("div");
  flow.className = "youtube-comments-flow";
  rows.forEach(row => {
    const entry = document.createElement("div");
    entry.className = "youtube-comments-row";
    entry.addEventListener("click", (e) => {
      if (profileEditing && profileIsOwn) return;
      if (e.target.closest("a")) return;
      e.stopPropagation();
      const href = youtubeWatchUrl(row.video_id || stream.id);
      if (href) window.open(href, "_blank", "noopener,noreferrer");
    });
    const face = document.createElement("div");
    face.className = "avatar-dot youtube-comments-face";
    if (row.thumb) {
      const img = document.createElement("img");
      img.src = row.thumb;
      img.alt = "";
      img.draggable = false;
      face.appendChild(img);
    } else {
      const shown = row.author || "?";
      face.textContent = typeof avatarLetter === "function" ? avatarLetter(shown) : shown.slice(0, 1);
    }
    const copy = document.createElement("div");
    copy.className = "youtube-comments-copy";
    if (row.author) {
      const name = document.createElement(row.url ? "a" : "div");
      name.className = "youtube-comments-author";
      name.textContent = row.author;
      if (row.url) {
        name.href = row.url;
        name.target = "_blank";
        name.rel = "noopener noreferrer";
        name.addEventListener("pointerdown", (e) => e.stopPropagation());
        name.addEventListener("click", (e) => e.stopPropagation());
      }
      copy.appendChild(name);
    }
    if (row.text) {
      const text = document.createElement("div");
      text.className = "youtube-comments-text";
      text.textContent = row.text;
      copy.appendChild(text);
    }
    entry.appendChild(face);
    if (copy.childNodes.length) entry.appendChild(copy);
    flow.appendChild(entry);
  });
  card.appendChild(flow);
  el.appendChild(card);
  flow.scrollTop = flow.scrollHeight;
}

function pickYoutubeSuperChat(rows, sort) {
  const list = (rows || []).filter(row => row && row.id);
  if (!list.length) return null;
  if (sort === "amount") {
    list.sort((a, b) => {
      const money = (Number(b.micros) || 0) - (Number(a.micros) || 0);
      if (money) return money;
      return String((b && b.published) || "").localeCompare(String((a && a.published) || ""));
    });
  } else {
    list.sort((a, b) => String((b && b.published) || "").localeCompare(String((a && a.published) || "")));
  }
  return list[0];
}

function ensureYoutubeSuperChat() {
  const id = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!id || typeof serverAddress !== "string" || !serverAddress) return;
  if (youtubeSuperLoad) return;
  if (youtubeSuperOwnerId === id && youtubeSuperData && youtubeSuperData._at && (Date.now() - youtubeSuperData._at) < 15000) return;
  youtubeSuperOwnerId = id;
  youtubeSuperLoad = fetch("https://" + serverAddress + "/profile/" + encodeURIComponent(id) + "/youtube_super_chat", { credentials: "include" })
    .then(response => response.ok ? response.json() : { linked: false, events: [] })
    .then(data => {
      const row = data || { linked: false, events: [] };
      row._at = Date.now();
      youtubeSuperData = row;
    })
    .catch(() => {
      if (!youtubeSuperData) youtubeSuperData = { linked: false, events: [], _at: Date.now() };
      else youtubeSuperData._at = Date.now();
    })
    .finally(() => {
      youtubeSuperLoad = null;
      if (String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "") === id) repaintYoutubeSuperChatTiles();
    });
}

function armYoutubeSuperChatTimer() {
  if (youtubeSuperTimer) return;
  youtubeSuperTimer = setInterval(() => {
    const board = document.getElementById("profile-board");
    if (!board || !board.querySelector(".profile-tile.is-youtube_super_chat")) return;
    repaintYoutubeSuperChatTiles();
  }, 15000);
}

function repaintYoutubeSuperChatTiles() {
  const board = document.getElementById("profile-board");
  if (!board) return;
  const layout = profileDraft || profileSavedLayout;
  const page = typeof profilePageById === "function" ? profilePageById(layout, profileActivePageId) : null;
  const tiles = (page && page.tiles) || [];
  const packed = youtubeSuperData;
  board.querySelectorAll(".profile-tile").forEach(node => {
    const tile = tiles.find(item => item && item.id === node.dataset.tileId);
    if (!tile || tile.type !== "youtube_super_chat") return;
    const props = (tile && tile.props) || {};
    const row = packed && packed.linked && packed.super_chat !== false
      ? pickYoutubeSuperChat(packed.events, props.sort === "amount" ? "amount" : "recent")
      : null;
    const shown = String((row && row.id) || "");
    if (packed && node.dataset.superId === shown) {
      const timeEl = node.querySelector(".youtube-super-time");
      if (timeEl && row && row.published) timeEl.textContent = youtubeAgoText(row.published);
      ensureYoutubeSuperChat();
      return;
    }
    const handle = node.querySelector(".profile-resize");
    paintProfileTileContent(tile, node);
    if (handle) node.appendChild(handle);
  });
}

function paintYoutubeSuperChat(tile, el) {
  const owner = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!youtubeSuperData || youtubeSuperOwnerId !== owner) {
    applyProfileWidgetSurface(el, tile);
    applyProfileTextPaint(el, profileTextChrome(tile.props, tile.type));
    mountSteamTitle(el, tile, "YouTube super chat", "left");
    const wait = document.createElement("div");
    wait.className = "youtube-super-card";
    el.appendChild(wait);
    ensureYoutubeSuperChat();
    return;
  }
  const packed = youtubeSuperData;
  const props = (tile && tile.props) || {};
  const row = packed.linked && packed.super_chat !== false
    ? pickYoutubeSuperChat(packed.events, props.sort === "amount" ? "amount" : "recent")
    : null;
  applyProfileWidgetSurface(el, tile);
  applyProfileTextPaint(el, profileTextChrome(tile.props, tile.type));
  mountSteamTitle(el, tile, "YouTube super chat", "left");
  const card = document.createElement("div");
  card.className = "youtube-super-card";
  el.dataset.superId = String((row && row.id) || "");
  if (!packed.linked) {
    card.appendChild(steamProfileNote("Connect YouTube to show this."));
    el.appendChild(card);
    return;
  }
  if (packed.super_chat === false) {
    card.appendChild(steamProfileNote("Turn on Super Chat for YouTube."));
    el.appendChild(card);
    return;
  }
  ensureYoutubeSuperChat();
  armYoutubeSuperChatTimer();
  if (!row) {
    card.appendChild(steamProfileNote("No super chats to show."));
    el.appendChild(card);
    return;
  }
  const head = document.createElement("div");
  head.className = "youtube-super-head";
  const face = document.createElement("div");
  face.className = "avatar-dot youtube-super-face";
  if (row.thumb) {
    const img = document.createElement("img");
    img.src = row.thumb;
    img.alt = "";
    img.draggable = false;
    face.appendChild(img);
  } else {
    const letter = row.author || "?";
    face.textContent = typeof avatarLetter === "function" ? avatarLetter(letter) : letter.slice(0, 1);
  }
  const who = document.createElement("div");
  who.className = "youtube-super-who";
  const when = youtubeAgoText(row.published);
  if (row.author) {
    const name = document.createElement(row.url ? "a" : "div");
    name.className = "youtube-super-name";
    name.textContent = row.author;
    if (row.url) {
      name.href = row.url;
      name.target = "_blank";
      name.rel = "noopener noreferrer";
      name.addEventListener("pointerdown", (e) => e.stopPropagation());
      name.addEventListener("click", (e) => e.stopPropagation());
    }
    who.appendChild(name);
  }
  if (when) {
    const time = document.createElement("div");
    time.className = "youtube-super-time";
    time.textContent = when;
    who.appendChild(time);
  }
  const amount = document.createElement("div");
  amount.className = "youtube-super-amount";
  amount.textContent = row.amount || "";
  head.appendChild(face);
  if (who.childNodes.length) head.appendChild(who);
  if (row.amount) head.appendChild(amount);
  card.appendChild(head);
  if (row.text) {
    const body = document.createElement("div");
    body.className = "youtube-super-body";
    const text = document.createElement("div");
    text.className = "youtube-super-text";
    text.textContent = row.text;
    body.appendChild(text);
    card.appendChild(body);
  }
  el.appendChild(card);
}

function ensureYoutubeLive() {
  const id = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!id || typeof serverAddress !== "string" || !serverAddress) return;
  if (youtubeLiveOwnerId === id && (youtubeLiveData || youtubeLiveLoad)) return;
  youtubeLiveOwnerId = id;
  youtubeLiveData = null;
  youtubeLiveLoad = fetch("https://" + serverAddress + "/profile/" + encodeURIComponent(id) + "/youtube_live", { credentials: "include" })
    .then(response => response.ok ? response.json() : { linked: false, streams: [] })
    .then(data => { youtubeLiveData = data || { linked: false, streams: [] }; })
    .catch(() => { youtubeLiveData = { linked: false, streams: [] }; })
    .finally(() => {
      youtubeLiveLoad = null;
      if (String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "") === id) repaintProfileYoutubeTiles(true);
    });
}

function youtubeLiveAllowed(row, allowUnlisted) {
  const privacy = String((row && row.privacy) || "public").toLowerCase();
  if (privacy === "private") return false;
  if (privacy === "unlisted" && !allowUnlisted) return false;
  return true;
}

function pickYoutubeLive(data, props) {
  const allow = steamFlag(props, "show_unlisted", false);
  const rows = ((data && data.streams) || []).filter(row => youtubeLiveAllowed(row, allow));
  const live = rows.find(row => row.status === "live" || row.status === "livestarting");
  if (live) return { mode: "live", stream: live, last: null };
  const now = Date.now();
  const upcoming = rows.filter(row => {
    if (row.status === "complete" || row.status === "revoked" || row.status === "testing" || row.status === "teststarting") return false;
    const at = Date.parse(row.scheduled || "");
    return Number.isFinite(at) && at > now;
  }).sort((a, b) => Date.parse(a.scheduled) - Date.parse(b.scheduled));
  if (upcoming[0]) return { mode: "scheduled", stream: upcoming[0], last: null };
  const last = rows.filter(row => row.status === "complete").sort((a, b) => {
    return (Date.parse(b.ended || b.started || 0) || 0) - (Date.parse(a.ended || a.started || 0) || 0);
  })[0] || null;
  return { mode: "idle", stream: null, last };
}

function appendYoutubeLiveWho(body, data, props, avail, identityOn, statsOn) {
  const who = document.createElement("div");
  who.className = "youtube-video-who";
  if (identityOn && steamFlag(props, "show_avatar", true) && avail.avatar !== false && data.avatar) {
    const face = document.createElement("div");
    face.className = "youtube-video-face";
    const img = document.createElement("img");
    img.src = data.avatar;
    img.alt = "";
    img.draggable = false;
    face.appendChild(img);
    who.appendChild(face);
  }
  const whoText = document.createElement("div");
  whoText.className = "youtube-video-who-text";
  if (identityOn && steamFlag(props, "show_channel", true) && avail.channel !== false && data.name) {
    const name = document.createElement(data.profile_url ? "a" : "div");
    name.className = "youtube-video-channel";
    name.textContent = data.name;
    if (data.profile_url) {
      name.href = data.profile_url;
      name.target = "_blank";
      name.rel = "noopener noreferrer";
      name.addEventListener("pointerdown", (e) => e.stopPropagation());
    }
    whoText.appendChild(name);
  }
  if (statsOn && steamFlag(props, "show_subscribers", true) && avail.subscribers !== false) {
    const subs = youtubeCountLabel(data.subscribers, "subscriber", "subscribers");
    if (subs) {
      const line = document.createElement("div");
      line.className = "youtube-video-subs";
      line.textContent = subs;
      whoText.appendChild(line);
    }
  }
  if (whoText.childNodes.length) who.appendChild(whoText);
  if (who.childNodes.length) body.appendChild(who);
}

function paintYoutubeLive(tile, el) {
  if (el._youtubePlayer && el._youtubePlayer.destroy) {
    el._youtubePlayer.destroy();
    el._youtubePlayer = null;
  }
  applyProfileWidgetSurface(el, tile);
  applyProfileTextPaint(el, profileTextChrome(tile.props, tile.type));
  mountSteamTitle(el, tile, "YouTube live", "left");
  const card = document.createElement("div");
  card.className = "youtube-video-card";
  const owner = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!youtubeLiveData || youtubeLiveOwnerId !== owner) {
    ensureYoutubeLive();
    el.appendChild(card);
    return;
  }
  const data = youtubeLiveData;
  const props = tile.props || {};
  if (!data.linked) {
    card.appendChild(steamProfileNote("Connect YouTube to show this."));
    el.appendChild(card);
    return;
  }
  if (data.live === false) {
    card.appendChild(steamProfileNote("Turn on Live for YouTube."));
    el.appendChild(card);
    return;
  }
  const picked = pickYoutubeLive(data, props);
  const avail = data.available || {};
  const identityOn = data.identity !== false;
  const statsOn = data.stats !== false;
  const showStage = steamFlag(props, "show_player", true);
  const stream = picked.stream;
  const last = picked.last;
  if (showStage) {
    if (picked.mode === "live" && stream) {
      if (stream.embeddable === false) {
        const blocked = document.createElement("div");
        blocked.className = "youtube-video-stage is-blocked";
        if (stream.thumb) blocked.style.backgroundImage = "url(" + JSON.stringify(String(stream.thumb)) + ")";
        blocked.appendChild(steamProfileNote("Can't play here."));
        card.appendChild(blocked);
      } else {
        el._youtubePlayer = mountYoutubePlayer(card, stream.id, !!(profileEditing && profileIsOwn));
      }
    } else if (picked.mode === "scheduled" && stream) {
      const stage = document.createElement("div");
      stage.className = "youtube-video-stage youtube-live-thumb";
      if (stream.thumb) stage.style.backgroundImage = "url(" + JSON.stringify(String(stream.thumb)) + ")";
      card.appendChild(stage);
    } else {
      const idle = document.createElement("div");
      idle.className = "youtube-live-idle";
      const banner = document.createElement("div");
      banner.className = "youtube-live-idle-banner";
      if (identityOn && avail.banner !== false && data.banner) {
        banner.style.backgroundImage = "url(" + JSON.stringify(String(data.banner)) + ")";
      }
      idle.appendChild(banner);
      if (identityOn && steamFlag(props, "show_avatar", true) && avail.avatar !== false && data.avatar) {
        const face = document.createElement("div");
        face.className = "youtube-live-idle-face";
        const img = document.createElement("img");
        img.src = data.avatar;
        img.alt = "";
        img.draggable = false;
        face.appendChild(img);
        idle.appendChild(face);
      }
      const note = document.createElement("div");
      note.className = "youtube-live-idle-note";
      const who = identityOn && data.name ? data.name : "";
      note.textContent = who ? who + " Is not live" : "Is not live";
      idle.appendChild(note);
      card.appendChild(idle);
    }
  }
  const body = document.createElement("div");
  body.className = "youtube-video-body";
  if (picked.mode === "live" && stream) {
    if (steamFlag(props, "show_video_title", true) && stream.title) {
      const title = document.createElement("div");
      title.className = "youtube-video-title";
      title.textContent = stream.title;
      body.appendChild(title);
    }
    appendYoutubeLiveWho(body, data, props, avail, identityOn, statsOn);
    const bits = [];
    if (steamFlag(props, "show_views", true) && stream.views) {
      const text = youtubeCountLabel(stream.views, "view", "views");
      if (text) bits.push(text);
    }
    if (steamFlag(props, "show_published", true) && stream.started) {
      const when = youtubeAgoText(stream.started);
      if (when) bits.push(when);
    }
    if (steamFlag(props, "show_likes", true) && stream.likes) {
      const text = youtubeCountLabel(stream.likes, "like", "likes");
      if (text) bits.push(text);
    }
    if (steamFlag(props, "show_watching", true) && stream.watching) {
      const text = youtubeCountLabel(stream.watching, "watching", "watching");
      if (text) bits.push(text);
    }
    if (bits.length) {
      const stats = document.createElement("div");
      stats.className = "youtube-video-stats";
      stats.textContent = bits.join(" · ");
      body.appendChild(stats);
    }
    if (steamFlag(props, "show_description", false) && stream.description) {
      if (body.childNodes.length) {
        const rule = document.createElement("div");
        rule.className = "profile-text-rule youtube-profile-rule";
        body.appendChild(rule);
      }
      const desc = document.createElement("div");
      desc.className = "youtube-video-desc";
      desc.textContent = stream.description;
      body.appendChild(desc);
    }
  } else if (picked.mode === "scheduled" && stream) {
    if (steamFlag(props, "show_video_title", true) && stream.title) {
      const title = document.createElement("div");
      title.className = "youtube-video-title";
      title.textContent = stream.title;
      body.appendChild(title);
    }
    appendYoutubeLiveWho(body, data, props, avail, identityOn, statsOn);
    if (steamFlag(props, "show_published", true) && stream.scheduled) {
      const when = youtubeStartText(stream.scheduled);
      if (when) {
        const stats = document.createElement("div");
        stats.className = "youtube-video-stats";
        stats.textContent = when;
        body.appendChild(stats);
      }
    }
  } else if (last) {
    if (steamFlag(props, "show_video_title", true) && last.title) {
      const title = document.createElement("div");
      title.className = "youtube-video-title";
      title.textContent = last.title;
      body.appendChild(title);
    }
    const bits = [];
    if (steamFlag(props, "show_published", true) && (last.ended || last.started)) {
      const when = youtubeAgoText(last.ended || last.started);
      if (when) bits.push(when);
    }
    if (steamFlag(props, "show_views", true) && last.views) {
      const text = youtubeCountLabel(last.views, "view", "views");
      if (text) bits.push(text);
    }
    if (bits.length) {
      const stats = document.createElement("div");
      stats.className = "youtube-video-stats";
      stats.textContent = bits.join(" · ");
      body.appendChild(stats);
    }
  } else {
    appendYoutubeLiveWho(body, data, props, avail, identityOn, statsOn);
  }
  if (body.childNodes.length) card.appendChild(body);
  if (picked.mode === "live" && stream && steamFlag(props, "show_comments", true) && stream.comments) {
    const count = youtubeCountLabel(stream.comments, "comment", "comments");
    if (count) {
      const foot = document.createElement("div");
      foot.className = "youtube-video-foot";
      foot.textContent = count;
      card.appendChild(foot);
    }
  }
  el.appendChild(card);
}

function paintSteamProfile(tile, el) {
  applyProfileWidgetSurface(el, tile);
  applyProfileTextPaint(el, profileTextChrome(tile.props, tile.type));
  mountSteamTitle(el, tile, "Steam profile", "center");
  const card = document.createElement("div");
  card.className = "steam-profile-card";
  const owner = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!steamCardData || steamCardOwnerId !== owner) {
    ensureSteamCard();
    el.appendChild(card);
    return;
  }
  const data = steamCardData;
  const props = tile.props || {};
  if (!data.linked) {
    card.appendChild(steamProfileNote("Connect Steam to show this."));
    el.appendChild(card);
    return;
  }
  const avail = data.available || {};
  const identityOn = data.identity !== false;
  const levelOn = data.level !== false;
  if (!identityOn && !levelOn) {
    card.appendChild(steamProfileNote("Turn on Identity and Level and badges for Steam."));
    el.appendChild(card);
    return;
  }
  if (identityOn) {
    const top = document.createElement("div");
    top.className = "steam-profile-top";
    const showAvatar = steamFlag(props, "show_avatar", true) && avail.avatar !== false && data.avatar;
    const showLevel = steamFlag(props, "show_level", true) && avail.level && levelOn && data.player_level != null;
    if (showAvatar || showLevel) {
      const face = document.createElement("div");
      face.className = "steam-profile-face";
      if (showAvatar) {
        const img = document.createElement("img");
        img.className = "steam-profile-avatar";
        img.src = data.avatar;
        img.alt = "";
        img.draggable = false;
        face.appendChild(img);
      }
      if (showLevel) {
        const badge = document.createElement("span");
        badge.className = "steam-profile-level";
        badge.textContent = String(data.player_level);
        face.appendChild(badge);
      }
      top.appendChild(face);
    }
    const who = document.createElement("div");
    who.className = "steam-profile-who";
    if (steamFlag(props, "show_name", true) && avail.name !== false && data.name) {
      const name = document.createElement("div");
      name.className = "steam-profile-name";
      name.textContent = data.name;
      who.appendChild(name);
    }
    if (steamFlag(props, "show_online", true) && avail.online) {
      const status = document.createElement("div");
      status.className = "steam-profile-status";
      const dot = document.createElement("span");
      const state = Number(data.persona_state);
      const offline = state === 0;
      dot.className = "steam-profile-dot" + (offline ? "" : " is-online");
      const label = document.createElement("span");
      label.className = "steam-profile-status-text";
      if (offline) {
        const when = steamDateText(data.last_logoff);
        label.textContent = when ? ("Offline | Last online : " + when) : "Offline";
      } else {
        label.textContent = "Online";
      }
      status.appendChild(dot);
      status.appendChild(label);
      who.appendChild(status);
    }
    if (steamFlag(props, "show_link", true) && avail.link !== false && data.profile_url) {
      const link = document.createElement("a");
      link.className = "steam-profile-link";
      link.href = data.profile_url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = String(data.profile_url).replace(/^https?:\/\//, "").replace(/\/$/, "");
      link.addEventListener("pointerdown", (e) => e.stopPropagation());
      who.appendChild(link);
    }
    if (who.childNodes.length) top.appendChild(who);
    if (top.childNodes.length) card.appendChild(top);
    const lines = document.createElement("div");
    lines.className = "steam-profile-lines";
    if (steamFlag(props, "show_created", true) && avail.created) {
      const line = document.createElement("div");
      line.textContent = "Account created · " + steamDateText(data.time_created);
      lines.appendChild(line);
    }
    const place = [];
    if (steamFlag(props, "show_state", false) && avail.state && data.state) place.push(data.state);
    if (steamFlag(props, "show_country", false) && avail.country && data.country) place.push(steamCountryName(data.country));
    if (place.length) {
      const line = document.createElement("div");
      line.textContent = place.join(", ");
      lines.appendChild(line);
    }
    if (lines.childNodes.length) card.appendChild(lines);
  } else {
    card.appendChild(steamProfileNote("Turn on Identity for Steam."));
  }
  if (levelOn && !identityOn && steamFlag(props, "show_level", true) && avail.level && data.player_level != null) {
    const badge = document.createElement("span");
    badge.className = "steam-profile-level is-alone";
    badge.textContent = String(data.player_level);
    card.appendChild(badge);
  }
  const showXp = steamFlag(props, "show_xp", true) && avail.xp && avail.xp_next && levelOn;
  if (levelOn) {
    if (showXp && data.player_xp != null && data.xp_to_next != null) {
      const block = document.createElement("div");
      block.className = "steam-profile-xp";
      const track = document.createElement("div");
      track.className = "steam-profile-xp-track";
      const fill = document.createElement("div");
      fill.className = "steam-profile-xp-fill";
      let pct = 0;
      const xp = Number(data.player_xp);
      const toNext = Number(data.xp_to_next);
      const floor = Number(data.xp_floor);
      if (data.xp_floor != null && toNext >= 0) {
        const into = Math.max(0, xp - floor);
        const span = into + toNext;
        pct = span ? Math.max(0, Math.min(100, Math.round(into / span * 100))) : 0;
      }
      fill.style.width = pct + "%";
      track.appendChild(fill);
      const text = document.createElement("div");
      text.className = "steam-profile-xp-text";
      text.textContent = xp.toLocaleString() + " XP · " + toNext.toLocaleString() + " to next";
      block.appendChild(track);
      block.appendChild(text);
      card.appendChild(block);
    }
  } else {
    card.appendChild(steamProfileNote("Turn on Level and badges for Steam."));
  }
  el.appendChild(card);
}

const STEAM_RECENT_GAP = 8;
const STEAM_RECENT_PAGE_H = 36;
const STEAM_RECENT_TITLE_H = 37;
const STEAM_RECENT_FLOW_PAD = 12;
const steamRecentPage = {};

function steamRecentScale(props) {
  const n = Math.round(Number(props && props.entry_scale));
  if (!n || n < 50) return 100;
  return Math.min(150, n);
}

function steamRecentCount(props) {
  const n = Math.round(Number(props && props.show_count));
  if (!n || n < 1) return 10;
  return Math.min(10, n);
}

function steamRecentBox(props) {
  const scale = steamRecentScale(props);
  return {
    scale: scale / 100,
    w: Math.round(168 * scale / 100),
    h: Math.round(56 * scale / 100)
  };
}

function steamRecentMinSize(props) {
  const scale = steamRecentScale(props);
  const box = steamRecentBox(props);
  const floorW = Math.ceil(7 * scale / 100);
  const floorH = Math.ceil(6 * scale / 100);
  const needW = Math.ceil((box.w + STEAM_RECENT_FLOW_PAD * 2) / PROFILE_ROW_H);
  const needH = Math.ceil((box.h + STEAM_RECENT_TITLE_H + STEAM_RECENT_PAGE_H) / PROFILE_ROW_H);
  return {
    minW: Math.min(16, Math.max(floorW, needW, 1)),
    minH: Math.min(16, Math.max(floorH, needH, 1))
  };
}

function steamRecentFlowBox(tile) {
  const chrome = profileTextChrome(tile.props, tile.type);
  const frameW = chrome.show_frame ? chrome.frame_width : 0;
  const pad = Math.max(clampProfileSpan(chrome.pad, 0, 32), frameW);
  const border = chrome.show_border && !chrome.border_gradient ? Number(chrome.border_width) || 0 : 0;
  const inset = pad + border;
  const title = tile.props && tile.props.show_title ? STEAM_RECENT_TITLE_H : 0;
  return {
    width: Math.max(0, tile.w * PROFILE_ROW_H - inset * 2 - STEAM_RECENT_FLOW_PAD * 2),
    height: Math.max(0, tile.h * PROFILE_ROW_H - inset * 2 - title - STEAM_RECENT_PAGE_H)
  };
}

function steamRecentPerPage(tile) {
  const box = steamRecentBox(tile.props);
  const flow = steamRecentFlowBox(tile);
  const cols = Math.max(1, Math.floor((flow.width + STEAM_RECENT_GAP) / (box.w + STEAM_RECENT_GAP)));
  const rows = Math.max(1, Math.floor((flow.height + STEAM_RECENT_GAP) / (box.h + STEAM_RECENT_GAP)));
  return cols * rows;
}

function steamRecentTime(minutes) {
  const n = Math.max(0, Number(minutes) || 0);
  const hours = Math.floor(n / 60);
  const mins = n % 60;
  if (!hours) return n === 1 ? "1 minute" : n + " minutes";
  if (!mins) return hours === 1 ? "1 hour" : hours + " hours";
  return (hours === 1 ? "1 hour " : hours + " hours ") + (mins === 1 ? "1 minute" : mins + " minutes");
}

function steamPlayingTime(minutes) {
  const n = Number(minutes) || 0;
  if (n < 5) return "";
  const hours = Math.floor(n / 60);
  const mins = n % 60;
  if (!hours) return n + " minutes";
  if (!mins) return hours === 1 ? "1 hour" : hours + " hours";
  return (hours === 1 ? "1 hour " : hours + " hours ") + mins + " minutes";
}

function refreshSteamSurfaces() {
  const id = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!id || typeof serverAddress !== "string" || !serverAddress) return;
  const pull = (path) => fetch("https://" + serverAddress + "/profile/" + encodeURIComponent(id) + path, { credentials: "include" })
    .then(response => response.ok ? response.json() : null)
    .catch(() => null);
  Promise.all([pull("/steam_card"), pull("/steam_playing"), pull("/steam_recent"), pull("/steam_library")]).then(pair => {
    if (String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "") !== id) return;
    if (pair[0] && steamCardOwnerId === id) steamCardData = pair[0];
    if (pair[1] && steamPlayingOwnerId === id) steamPlayingData = pair[1];
    if (pair[2] && steamRecentOwnerId === id) steamRecentData = pair[2];
    if (pair[3] && steamLibraryOwnerId === id) steamLibraryData = pair[3];
    if (steamAchieveOwnerId === id) pullSteamAchievements(0);
    if (steamBadgeOwnerId === id) pullSteamBadges();
    if (!profileEditing) repaintProfileSteamTiles();
  });
}

function refreshSteamPlaying() {
  refreshSteamSurfaces();
}

function ensureSteamPlaying() {
  const id = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!id || typeof serverAddress !== "string" || !serverAddress) return;
  if (!steamPlayingTimer) steamPlayingTimer = setInterval(refreshSteamPlaying, 300000);
  if (steamPlayingOwnerId === id && (steamPlayingData || steamPlayingLoad)) return;
  steamPlayingOwnerId = id;
  steamPlayingData = null;
  steamPlayingLoad = fetch("https://" + serverAddress + "/profile/" + encodeURIComponent(id) + "/steam_playing", { credentials: "include" })
    .then(response => response.ok ? response.json() : { linked: false })
    .then(data => { steamPlayingData = data || { linked: false }; })
    .catch(() => { steamPlayingData = { linked: false }; })
    .finally(() => {
      steamPlayingLoad = null;
      if (String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "") === id) repaintProfileSteamTiles();
    });
}

function paintSteamPlaying(tile, el) {
  applyProfileWidgetSurface(el, tile);
  applyProfileTextPaint(el, profileTextChrome(tile.props, tile.type));
  mountSteamTitle(el, tile, "Currently playing", "left");
  const card = document.createElement("div");
  card.className = "steam-playing-card";
  const owner = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!steamPlayingData || steamPlayingOwnerId !== owner) {
    ensureSteamPlaying();
    el.appendChild(card);
    return;
  }
  const data = steamPlayingData;
  if (!data.linked) {
    card.appendChild(steamProfileNote("Connect Steam to show this."));
    el.appendChild(card);
    return;
  }
  if (data.playing === false) {
    card.appendChild(steamProfileNote("Turn on Playing now for Steam."));
    el.appendChild(card);
    return;
  }
  if (!data.in_game) {
    card.appendChild(steamProfileNote("Not in a game right now."));
    el.appendChild(card);
    return;
  }
  const appid = String(data.appid || "");
  if (/^\d+$/.test(appid)) {
    const frame = document.createElement("div");
    frame.className = "steam-playing-frame";
    const img = document.createElement("img");
    img.className = "steam-playing-art";
    img.alt = "";
    img.draggable = false;
    img.src = "https://cdn.cloudflare.steamstatic.com/steam/apps/" + appid + "/library_600x900.jpg";
    img.addEventListener("error", () => frame.remove());
    frame.appendChild(img);
    card.appendChild(frame);
  }
  const copy = document.createElement("div");
  copy.className = "steam-playing-copy";
  if (data.name) {
    const name = document.createElement("div");
    name.className = "steam-playing-name";
    name.textContent = data.name;
    copy.appendChild(name);
  }
  const time = steamPlayingTime(data.minutes);
  if (time) {
    const line = document.createElement("div");
    line.className = "steam-playing-time";
    line.textContent = time;
    copy.appendChild(line);
  }
  if (copy.childNodes.length) card.appendChild(copy);
  el.appendChild(card);
}

function ensureSteamRecent() {
  const id = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!id || typeof serverAddress !== "string" || !serverAddress) return;
  if (!steamPlayingTimer) steamPlayingTimer = setInterval(refreshSteamSurfaces, 300000);
  if (steamRecentOwnerId === id && (steamRecentData || steamRecentLoad)) return;
  steamRecentOwnerId = id;
  steamRecentData = null;
  steamRecentLoad = fetch("https://" + serverAddress + "/profile/" + encodeURIComponent(id) + "/steam_recent", { credentials: "include" })
    .then(response => response.ok ? response.json() : { linked: false })
    .then(data => { steamRecentData = data || { linked: false }; })
    .catch(() => { steamRecentData = { linked: false }; })
    .finally(() => {
      steamRecentLoad = null;
      if (String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "") === id) repaintProfileSteamTiles();
    });
}

function steamRecentTurn(tile, el, page) {
  steamRecentPage[tile.id] = page;
  if (el.classList.contains("is-opt-preview")) {
    el.innerHTML = "";
    paintSteamRecent(tile, el);
    return;
  }
  repaintProfileSteamTiles(true);
}

function paintSteamRecent(tile, el) {
  applyProfileWidgetSurface(el, tile);
  applyProfileTextPaint(el, profileTextChrome(tile.props, tile.type));
  mountSteamTitle(el, tile, "Recently played", "left");
  const card = document.createElement("div");
  card.className = "steam-recent-card";
  const flow = document.createElement("div");
  flow.className = "steam-recent-flow";
  const pages = document.createElement("div");
  pages.className = "steam-recent-pages";
  const box = steamRecentBox(tile.props);
  el.style.setProperty("--steam-entry-scale", String(box.scale));
  const owner = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  let games = [];
  let note = "";
  if (!steamRecentData || steamRecentOwnerId !== owner) {
    ensureSteamRecent();
  } else if (!steamRecentData.linked) {
    note = "Connect Steam to show this.";
  } else if (steamRecentData.enabled === false) {
    note = "Turn on Recently played for Steam.";
  } else if (steamRecentData.public === false) {
    note = "Recently played is hidden on this Steam profile.";
  } else {
    games = (steamRecentData.games || []).slice(0, steamRecentCount(tile.props));
    if (!games.length) note = "No games in the last two weeks.";
  }
  const perPage = steamRecentPerPage(tile);
  const pageCount = Math.max(1, Math.ceil(games.length / perPage));
  let page = Math.round(Number(steamRecentPage[tile.id])) || 1;
  if (page < 1) page = 1;
  if (page > pageCount) page = pageCount;
  steamRecentPage[tile.id] = page;
  if (note) {
    flow.classList.add("is-note");
    flow.appendChild(steamProfileNote(note));
  } else {
    games.slice((page - 1) * perPage, page * perPage).forEach(game => {
      const entry = document.createElement("div");
      entry.className = "steam-recent-entry";
      entry.style.width = box.w + "px";
      entry.style.height = box.h + "px";
      const icon = document.createElement("div");
      icon.className = "steam-recent-icon";
      const appid = String(game.appid || "");
      const hash = String(game.icon || "");
      if (/^\d+$/.test(appid) && hash) {
        const img = document.createElement("img");
        img.alt = "";
        img.draggable = false;
        img.src = "https://media.steampowered.com/steamcommunity/public/images/apps/" + appid + "/" + hash + ".jpg";
        img.addEventListener("error", () => img.remove());
        icon.appendChild(img);
      }
      const copy = document.createElement("div");
      copy.className = "steam-recent-copy";
      if (game.name) {
        const name = document.createElement("div");
        name.className = "steam-recent-name";
        name.textContent = game.name;
        copy.appendChild(name);
      }
      const time = document.createElement("div");
      time.className = "steam-recent-time";
      time.textContent = steamRecentTime(game.minutes);
      copy.appendChild(time);
      entry.appendChild(icon);
      entry.appendChild(copy);
      flow.appendChild(entry);
    });
  }
  const prev = document.createElement("button");
  prev.type = "button";
  prev.className = "steam-recent-page-btn";
  prev.textContent = "‹";
  prev.disabled = page <= 1;
  prev.addEventListener("click", (e) => {
    e.stopPropagation();
    if (page > 1) steamRecentTurn(tile, el, page - 1);
  });
  const count = document.createElement("div");
  count.className = "steam-recent-page-count";
  count.textContent = String(page);
  const next = document.createElement("button");
  next.type = "button";
  next.className = "steam-recent-page-btn";
  next.textContent = "›";
  next.disabled = page >= pageCount;
  next.addEventListener("click", (e) => {
    e.stopPropagation();
    if (page < pageCount) steamRecentTurn(tile, el, page + 1);
  });
  pages.addEventListener("pointerdown", (e) => e.stopPropagation());
  pages.appendChild(prev);
  pages.appendChild(count);
  pages.appendChild(next);
  card.appendChild(flow);
  card.appendChild(pages);
  el.appendChild(card);
}

function steamLibraryList(data, props) {
  const rows = (data.games || []).filter(game => Number(game.minutes) > 0);
  const byRecent = props && props.sort === "last_played";
  rows.sort((a, b) => {
    const played = (Number(b.minutes) || 0) - (Number(a.minutes) || 0);
    const seen = (Number(b.last_played) || 0) - (Number(a.last_played) || 0);
    return byRecent ? (seen || played) : (played || seen);
  });
  return rows.slice(0, 100);
}

function ensureSteamLibrary() {
  const id = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!id || typeof serverAddress !== "string" || !serverAddress) return;
  if (!steamPlayingTimer) steamPlayingTimer = setInterval(refreshSteamSurfaces, 300000);
  if (steamLibraryOwnerId === id && (steamLibraryData || steamLibraryLoad)) return;
  steamLibraryOwnerId = id;
  steamLibraryData = null;
  steamLibraryLoad = fetch("https://" + serverAddress + "/profile/" + encodeURIComponent(id) + "/steam_library", { credentials: "include" })
    .then(response => response.ok ? response.json() : { linked: false })
    .then(data => { steamLibraryData = data || { linked: false }; })
    .catch(() => { steamLibraryData = { linked: false }; })
    .finally(() => {
      steamLibraryLoad = null;
      if (String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "") === id) repaintProfileSteamTiles();
    });
}

function steamLibraryTurn(tile, el, page) {
  steamLibraryPage[tile.id] = page;
  if (el.classList.contains("is-opt-preview")) {
    el.innerHTML = "";
    paintSteamLibrary(tile, el);
    return;
  }
  repaintProfileSteamTiles(true);
}

function paintSteamLibrary(tile, el) {
  applyProfileWidgetSurface(el, tile);
  applyProfileTextPaint(el, profileTextChrome(tile.props, tile.type));
  mountSteamTitle(el, tile, "Library", "left");
  const card = document.createElement("div");
  card.className = "steam-recent-card";
  const flow = document.createElement("div");
  flow.className = "steam-recent-flow";
  const pages = document.createElement("div");
  pages.className = "steam-recent-pages";
  const box = steamRecentBox(tile.props);
  el.style.setProperty("--steam-entry-scale", String(box.scale));
  const owner = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  let games = [];
  let note = "";
  if (!steamLibraryData || steamLibraryOwnerId !== owner) {
    ensureSteamLibrary();
  } else if (!steamLibraryData.linked) {
    note = "Connect Steam to show this.";
  } else if (steamLibraryData.enabled === false) {
    note = "Turn on Library for Steam.";
  } else if (steamLibraryData.public === false) {
    note = "Library is hidden on this Steam profile.";
  } else {
    games = steamLibraryList(steamLibraryData, tile.props);
    if (!games.length) note = "No played games to show.";
  }
  const perPage = Math.max(1, Math.min(10, steamRecentPerPage(tile)));
  const pageCount = Math.max(1, Math.ceil(games.length / perPage));
  let page = Math.round(Number(steamLibraryPage[tile.id])) || 1;
  if (page < 1) page = 1;
  if (page > pageCount) page = pageCount;
  steamLibraryPage[tile.id] = page;
  if (note) {
    flow.classList.add("is-note");
    flow.appendChild(steamProfileNote(note));
  } else {
    games.slice((page - 1) * perPage, page * perPage).forEach(game => {
      const entry = document.createElement("div");
      entry.className = "steam-recent-entry";
      entry.style.width = box.w + "px";
      entry.style.height = box.h + "px";
      const icon = document.createElement("div");
      icon.className = "steam-recent-icon";
      const appid = String(game.appid || "");
      const hash = String(game.icon || "");
      if (/^\d+$/.test(appid) && hash) {
        const img = document.createElement("img");
        img.alt = "";
        img.draggable = false;
        img.src = "https://media.steampowered.com/steamcommunity/public/images/apps/" + appid + "/" + hash + ".jpg";
        img.addEventListener("error", () => img.remove());
        icon.appendChild(img);
      }
      const copy = document.createElement("div");
      copy.className = "steam-recent-copy";
      if (game.name) {
        const name = document.createElement("div");
        name.className = "steam-recent-name";
        name.textContent = game.name;
        copy.appendChild(name);
      }
      const time = document.createElement("div");
      time.className = "steam-recent-time";
      time.textContent = steamRecentTime(game.minutes);
      copy.appendChild(time);
      entry.appendChild(icon);
      entry.appendChild(copy);
      flow.appendChild(entry);
    });
  }
  const prev = document.createElement("button");
  prev.type = "button";
  prev.className = "steam-recent-page-btn";
  prev.textContent = "‹";
  prev.disabled = page <= 1;
  prev.addEventListener("click", (e) => {
    e.stopPropagation();
    if (page > 1) steamLibraryTurn(tile, el, page - 1);
  });
  const count = document.createElement("div");
  count.className = "steam-recent-page-count";
  count.textContent = String(page);
  const next = document.createElement("button");
  next.type = "button";
  next.className = "steam-recent-page-btn";
  next.textContent = "›";
  next.disabled = page >= pageCount;
  next.addEventListener("click", (e) => {
    e.stopPropagation();
    if (page < pageCount) steamLibraryTurn(tile, el, page + 1);
  });
  pages.addEventListener("pointerdown", (e) => e.stopPropagation());
  pages.appendChild(prev);
  pages.appendChild(count);
  pages.appendChild(next);
  card.appendChild(flow);
  card.appendChild(pages);
  el.appendChild(card);
}

function steamAchieveBox(props) {
  const scale = steamRecentScale(props);
  return {
    scale: scale / 100,
    w: Math.round(248 * scale / 100),
    h: Math.round(88 * scale / 100)
  };
}

function steamAchieveMinSize(props) {
  const scale = steamRecentScale(props);
  const box = steamAchieveBox(props);
  const floorW = Math.ceil(7 * scale / 100);
  const floorH = Math.ceil(6 * scale / 100);
  const needW = Math.ceil((box.w + STEAM_RECENT_FLOW_PAD * 2) / PROFILE_ROW_H);
  const needH = Math.ceil((box.h + STEAM_RECENT_TITLE_H + STEAM_RECENT_PAGE_H) / PROFILE_ROW_H);
  return {
    minW: Math.min(18, Math.max(floorW, needW, 1)),
    minH: Math.min(13, Math.max(floorH, needH, 1))
  };
}

function steamAchievePerPage(tile) {
  const box = steamAchieveBox(tile.props);
  const flow = steamRecentFlowBox(tile);
  const cols = Math.max(1, Math.floor((flow.width + STEAM_RECENT_GAP) / (box.w + STEAM_RECENT_GAP)));
  const rows = Math.max(1, Math.floor((flow.height + STEAM_RECENT_GAP) / (box.h + STEAM_RECENT_GAP)));
  return Math.max(1, Math.min(10, cols * rows));
}

function steamAchieveList(data, props) {
  const appid = Math.round(Number(props && props.appid)) || 0;
  const rows = (data.achievements || []).filter(row => !appid || Number(row.appid) === appid);
  const byRarity = props && props.sort === "rarity";
  rows.sort((a, b) => {
    if (byRarity) {
      const left = a.percent == null ? 101 : Number(a.percent);
      const right = b.percent == null ? 101 : Number(b.percent);
      return left - right || (Number(b.unlocked) || 0) - (Number(a.unlocked) || 0);
    }
    return (Number(b.unlocked) || 0) - (Number(a.unlocked) || 0);
  });
  return rows.slice(0, 100);
}

function steamAchieveIcon(url) {
  const text = String(url || "");
  return text.indexOf("https://") === 0 ? text : "";
}

function steamAchieveDate(unix) {
  const n = Number(unix) || 0;
  if (!n) return "";
  const date = new Date(n * 1000);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function steamAchievePercent(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "";
  const rounded = Math.round(n * 10) / 10;
  return (rounded % 1 ? rounded.toFixed(1) : String(rounded)) + "% of players have this achievement";
}

function closeSteamAchieveSubmenu() {
  const overlay = document.getElementById("steam-achieve-overlay");
  if (overlay) overlay.hidden = true;
}

function bindSteamAchieveSubmenu() {
  if (bindSteamAchieveSubmenu.ready) return;
  bindSteamAchieveSubmenu.ready = true;
  const overlay = document.getElementById("steam-achieve-overlay");
  const close = document.getElementById("steam-achieve-close");
  if (close) close.addEventListener("click", closeSteamAchieveSubmenu);
  if (overlay) {
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) closeSteamAchieveSubmenu();
    });
  }
  document.addEventListener("keydown", (e) => {
    const open = document.getElementById("steam-achieve-overlay");
    if (e.key === "Escape" && open && !open.hidden) closeSteamAchieveSubmenu();
  });
}

function openSteamAchieveSubmenu(row) {
  bindSteamAchieveSubmenu();
  const overlay = document.getElementById("steam-achieve-overlay");
  const title = document.getElementById("steam-achieve-title");
  const body = document.getElementById("steam-achieve-body");
  if (!overlay || !body) return;
  if (title) title.textContent = row.name || "Achievement";
  body.innerHTML = "";
  const top = document.createElement("div");
  top.className = "steam-achieve-top";
  const icon = steamAchieveIcon(row.icon);
  if (icon) {
    const img = document.createElement("img");
    img.className = "steam-achieve-art";
    img.alt = "";
    img.draggable = false;
    img.src = icon;
    img.addEventListener("error", () => img.remove());
    top.appendChild(img);
  }
  const facts = document.createElement("div");
  facts.className = "steam-achieve-facts";
  if (row.game) {
    const game = document.createElement("div");
    game.className = "steam-achieve-game";
    game.textContent = row.game;
    facts.appendChild(game);
  }
  const lines = [];
  const when = steamAchieveDate(row.unlocked);
  lines.push(when ? ("Unlocked " + when) : "Unlocked");
  const percent = steamAchievePercent(row.percent);
  if (percent) lines.push(percent);
  lines.forEach(text => {
    const line = document.createElement("div");
    line.className = "steam-achieve-fact";
    line.textContent = text;
    facts.appendChild(line);
  });
  top.appendChild(facts);
  body.appendChild(top);
  if (row.description) {
    const copy = document.createElement("div");
    copy.className = "steam-achieve-detail";
    copy.textContent = row.description;
    body.appendChild(copy);
  }
  overlay.hidden = false;
}

function scheduleSteamAchieveFill() {
  if (steamAchieveFill) return;
  steamAchieveFill = setTimeout(() => {
    steamAchieveFill = null;
    if (steamAchieveData && steamAchieveData.ready === false) pullSteamAchievements(0);
  }, 15000);
}

function pullSteamAchievements(appid) {
  const id = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!id || typeof serverAddress !== "string" || !serverAddress) return;
  if (steamAchieveLoad) {
    steamAchieveQueued = appid || 0;
    return;
  }
  const focus = Math.round(Number(appid)) || 0;
  const query = focus ? ("?appid=" + encodeURIComponent(String(focus))) : "";
  steamAchieveOwnerId = id;
  steamAchieveLoad = fetch("https://" + serverAddress + "/profile/" + encodeURIComponent(id) + "/steam_achievements" + query, { credentials: "include" })
    .then(response => response.ok ? response.json() : { linked: false })
    .then(data => { steamAchieveData = data || { linked: false }; })
    .catch(() => { steamAchieveData = { linked: false }; })
    .finally(() => {
      steamAchieveLoad = null;
      const next = steamAchieveQueued;
      steamAchieveQueued = null;
      if (String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "") === id) repaintProfileSteamTiles();
      if (next != null) pullSteamAchievements(next);
      else if (steamAchieveData && steamAchieveData.ready === false) scheduleSteamAchieveFill();
    });
}

function ensureSteamAchievements() {
  const id = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!id || typeof serverAddress !== "string" || !serverAddress) return;
  if (!steamPlayingTimer) steamPlayingTimer = setInterval(refreshSteamSurfaces, 300000);
  if (steamAchieveOwnerId === id && (steamAchieveData || steamAchieveLoad)) return;
  steamAchieveData = null;
  pullSteamAchievements(0);
}

function steamAchieveTurn(tile, el, page) {
  steamAchievePage[tile.id] = page;
  if (el.classList.contains("is-opt-preview")) {
    el.innerHTML = "";
    paintSteamAchievements(tile, el);
    return;
  }
  repaintProfileSteamTiles(true);
}

function paintSteamAchievements(tile, el) {
  applyProfileWidgetSurface(el, tile);
  applyProfileTextPaint(el, profileTextChrome(tile.props, tile.type));
  mountSteamTitle(el, tile, "Achievements", "left");
  const card = document.createElement("div");
  card.className = "steam-recent-card";
  const flow = document.createElement("div");
  flow.className = "steam-recent-flow";
  const pages = document.createElement("div");
  pages.className = "steam-recent-pages";
  const box = steamAchieveBox(tile.props);
  el.style.setProperty("--steam-entry-scale", String(box.scale));
  const owner = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  let rows = [];
  let note = "";
  if (!steamAchieveData || steamAchieveOwnerId !== owner) {
    ensureSteamAchievements();
  } else if (!steamAchieveData.linked) {
    note = "Connect Steam to show this.";
  } else if (steamAchieveData.enabled === false) {
    note = "Turn on Achievements for Steam.";
  } else if (steamAchieveData.public === false) {
    note = "Achievements are hidden on this Steam profile.";
  } else {
    rows = steamAchieveList(steamAchieveData, tile.props);
    if (!rows.length) note = "No achievements to show.";
  }
  const perPage = steamAchievePerPage(tile);
  const pageCount = Math.max(1, Math.ceil(rows.length / perPage));
  let page = Math.round(Number(steamAchievePage[tile.id])) || 1;
  if (page < 1) page = 1;
  if (page > pageCount) page = pageCount;
  steamAchievePage[tile.id] = page;
  if (note) {
    flow.classList.add("is-note");
    flow.appendChild(steamProfileNote(note));
  } else {
    rows.slice((page - 1) * perPage, page * perPage).forEach(row => {
      const entry = document.createElement("div");
      entry.className = "steam-recent-entry steam-achieve-entry";
      entry.style.width = box.w + "px";
      entry.style.height = box.h + "px";
      const icon = document.createElement("div");
      icon.className = "steam-recent-icon";
      const src = steamAchieveIcon(row.icon);
      if (src) {
        const img = document.createElement("img");
        img.alt = "";
        img.draggable = false;
        img.src = src;
        img.addEventListener("error", () => img.remove());
        icon.appendChild(img);
      }
      const copy = document.createElement("div");
      copy.className = "steam-recent-copy";
      const name = document.createElement("div");
      name.className = "steam-recent-name";
      name.textContent = row.name || "";
      copy.appendChild(name);
      if (row.description) {
        const desc = document.createElement("div");
        desc.className = "steam-achieve-desc";
        desc.textContent = row.description;
        copy.appendChild(desc);
      }
      entry.appendChild(icon);
      entry.appendChild(copy);
      entry.addEventListener("pointerdown", (e) => e.stopPropagation());
      entry.addEventListener("click", (e) => {
        e.stopPropagation();
        openSteamAchieveSubmenu(row);
      });
      flow.appendChild(entry);
    });
  }
  const prev = document.createElement("button");
  prev.type = "button";
  prev.className = "steam-recent-page-btn";
  prev.textContent = "‹";
  prev.disabled = page <= 1;
  prev.addEventListener("click", (e) => {
    e.stopPropagation();
    if (page > 1) steamAchieveTurn(tile, el, page - 1);
  });
  const count = document.createElement("div");
  count.className = "steam-recent-page-count";
  count.textContent = String(page);
  const next = document.createElement("button");
  next.type = "button";
  next.className = "steam-recent-page-btn";
  next.textContent = "›";
  next.disabled = page >= pageCount;
  next.addEventListener("click", (e) => {
    e.stopPropagation();
    if (page < pageCount) steamAchieveTurn(tile, el, page + 1);
  });
  pages.addEventListener("pointerdown", (e) => e.stopPropagation());
  pages.appendChild(prev);
  pages.appendChild(count);
  pages.appendChild(next);
  card.appendChild(flow);
  card.appendChild(pages);
  el.appendChild(card);
}

function steamBadgeBox(props) {
  const scale = steamRecentScale(props);
  return {
    scale: scale / 100,
    w: Math.round(248 * scale / 100),
    h: Math.round(72 * scale / 100)
  };
}

function steamBadgeMinSize(props) {
  const scale = steamRecentScale(props);
  const box = steamBadgeBox(props);
  const floorW = Math.ceil(7 * scale / 100);
  const floorH = Math.ceil(6 * scale / 100);
  const needW = Math.ceil((box.w + STEAM_RECENT_FLOW_PAD * 2) / PROFILE_ROW_H);
  const needH = Math.ceil((box.h + STEAM_RECENT_TITLE_H + STEAM_RECENT_PAGE_H) / PROFILE_ROW_H);
  return {
    minW: Math.min(18, Math.max(floorW, needW, 1)),
    minH: Math.min(13, Math.max(floorH, needH, 1))
  };
}

function steamBadgePerPage(tile) {
  const box = steamBadgeBox(tile.props);
  const flow = steamRecentFlowBox(tile);
  const cols = Math.max(1, Math.floor((flow.width + STEAM_RECENT_GAP) / (box.w + STEAM_RECENT_GAP)));
  const rows = Math.max(1, Math.floor((flow.height + STEAM_RECENT_GAP) / (box.h + STEAM_RECENT_GAP)));
  return Math.max(1, Math.min(10, cols * rows));
}

function steamBadgeList(data, props) {
  const rows = (data.badges || []).slice();
  const sort = props && props.sort;
  rows.sort((a, b) => {
    if (sort === "xp") return (Number(b.xp) || 0) - (Number(a.xp) || 0) || (Number(b.unlocked) || 0) - (Number(a.unlocked) || 0);
    if (sort === "level") return (Number(b.level) || 0) - (Number(a.level) || 0) || (Number(b.unlocked) || 0) - (Number(a.unlocked) || 0);
    return (Number(b.unlocked) || 0) - (Number(a.unlocked) || 0);
  });
  return rows.slice(0, 100);
}

function closeSteamBadgeSubmenu() {
  const overlay = document.getElementById("steam-badge-overlay");
  if (overlay) overlay.hidden = true;
}

function bindSteamBadgeSubmenu() {
  if (bindSteamBadgeSubmenu.ready) return;
  bindSteamBadgeSubmenu.ready = true;
  const overlay = document.getElementById("steam-badge-overlay");
  const close = document.getElementById("steam-badge-close");
  if (close) close.addEventListener("click", closeSteamBadgeSubmenu);
  if (overlay) {
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) closeSteamBadgeSubmenu();
    });
  }
  document.addEventListener("keydown", (e) => {
    const open = document.getElementById("steam-badge-overlay");
    if (e.key === "Escape" && open && !open.hidden) closeSteamBadgeSubmenu();
  });
}

function openSteamBadgeSubmenu(row) {
  bindSteamBadgeSubmenu();
  const overlay = document.getElementById("steam-badge-overlay");
  const title = document.getElementById("steam-badge-title");
  const body = document.getElementById("steam-badge-body");
  if (!overlay || !body) return;
  if (title) title.textContent = row.name || "Badge";
  body.innerHTML = "";
  const top = document.createElement("div");
  top.className = "steam-achieve-top";
  const icon = steamAchieveIcon(row.icon);
  if (icon) {
    const img = document.createElement("img");
    img.className = "steam-achieve-art";
    img.alt = "";
    img.draggable = false;
    img.src = icon;
    img.addEventListener("error", () => img.remove());
    top.appendChild(img);
  }
  const facts = document.createElement("div");
  facts.className = "steam-achieve-facts";
  const level = Math.round(Number(row.level)) || 0;
  if (level) {
    const line = document.createElement("div");
    line.className = "steam-achieve-game";
    line.textContent = "Level " + level;
    facts.appendChild(line);
  }
  const when = steamAchieveDate(row.unlocked);
  const unlocked = document.createElement("div");
  unlocked.className = "steam-achieve-fact";
  unlocked.textContent = when ? ("Unlocked " + when) : "Unlocked";
  facts.appendChild(unlocked);
  const scarcity = Math.round(Number(row.scarcity)) || 0;
  if (scarcity) {
    const line = document.createElement("div");
    line.className = "steam-achieve-fact";
    line.textContent = scarcity.toLocaleString() + " players have this badge";
    facts.appendChild(line);
  }
  if (row.foil) {
    const line = document.createElement("div");
    line.className = "steam-achieve-fact";
    line.textContent = "Foil";
    facts.appendChild(line);
  }
  top.appendChild(facts);
  body.appendChild(top);
  overlay.hidden = false;
}

function scheduleSteamBadgeFill() {
  if (steamBadgeFill || steamBadgeTries >= 3) return;
  steamBadgeFill = setTimeout(() => {
    steamBadgeFill = null;
    steamBadgeTries += 1;
    if (steamBadgeData && steamBadgeData.ready === false) pullSteamBadges();
  }, 15000);
}

function pullSteamBadges() {
  const id = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!id || typeof serverAddress !== "string" || !serverAddress) return;
  if (steamBadgeLoad) return;
  steamBadgeOwnerId = id;
  steamBadgeLoad = fetch("https://" + serverAddress + "/profile/" + encodeURIComponent(id) + "/steam_badges", { credentials: "include" })
    .then(response => response.ok ? response.json() : { linked: false })
    .then(data => { steamBadgeData = data || { linked: false }; })
    .catch(() => { steamBadgeData = { linked: false }; })
    .finally(() => {
      steamBadgeLoad = null;
      if (steamBadgeData && steamBadgeData.ready !== false) steamBadgeTries = 0;
      if (String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "") === id) repaintProfileSteamTiles();
      if (steamBadgeData && steamBadgeData.ready === false) scheduleSteamBadgeFill();
    });
}

function ensureSteamBadges() {
  const id = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  if (!id || typeof serverAddress !== "string" || !serverAddress) return;
  if (!steamPlayingTimer) steamPlayingTimer = setInterval(refreshSteamSurfaces, 300000);
  if (steamBadgeOwnerId === id && (steamBadgeData || steamBadgeLoad)) return;
  steamBadgeData = null;
  steamBadgeTries = 0;
  pullSteamBadges();
}

function steamBadgeTurn(tile, el, page) {
  steamBadgePage[tile.id] = page;
  if (el.classList.contains("is-opt-preview")) {
    el.innerHTML = "";
    paintSteamBadges(tile, el);
    return;
  }
  repaintProfileSteamTiles(true);
}

function paintSteamBadges(tile, el) {
  applyProfileWidgetSurface(el, tile);
  applyProfileTextPaint(el, profileTextChrome(tile.props, tile.type));
  mountSteamTitle(el, tile, "Badges", "left");
  const card = document.createElement("div");
  card.className = "steam-recent-card";
  const flow = document.createElement("div");
  flow.className = "steam-recent-flow";
  const pages = document.createElement("div");
  pages.className = "steam-recent-pages";
  const box = steamBadgeBox(tile.props);
  el.style.setProperty("--steam-entry-scale", String(box.scale));
  const owner = String(typeof profileOwnerId !== "undefined" ? profileOwnerId || "" : "");
  let rows = [];
  let note = "";
  if (!steamBadgeData || steamBadgeOwnerId !== owner) {
    ensureSteamBadges();
  } else if (!steamBadgeData.linked) {
    note = "Connect Steam to show this.";
  } else if (steamBadgeData.enabled === false) {
    note = "Turn on Level and badges for Steam.";
  } else if (steamBadgeData.public === false) {
    note = "Badges are hidden on this Steam profile.";
  } else {
    rows = steamBadgeList(steamBadgeData, tile.props);
    if (!rows.length && steamBadgeData.ready !== false) note = "No badges to show.";
  }
  const perPage = steamBadgePerPage(tile);
  const pageCount = Math.max(1, Math.ceil(rows.length / perPage));
  let page = Math.round(Number(steamBadgePage[tile.id])) || 1;
  if (page < 1) page = 1;
  if (page > pageCount) page = pageCount;
  steamBadgePage[tile.id] = page;
  if (note) {
    flow.classList.add("is-note");
    flow.appendChild(steamProfileNote(note));
  } else {
    rows.slice((page - 1) * perPage, page * perPage).forEach(row => {
      const entry = document.createElement("div");
      entry.className = "steam-recent-entry steam-badge-entry";
      entry.style.width = box.w + "px";
      entry.style.height = box.h + "px";
      const icon = document.createElement("div");
      icon.className = "steam-recent-icon";
      const src = steamAchieveIcon(row.icon);
      if (src) {
        const img = document.createElement("img");
        img.alt = "";
        img.draggable = false;
        img.src = src;
        img.addEventListener("error", () => img.remove());
        icon.appendChild(img);
      }
      const copy = document.createElement("div");
      copy.className = "steam-recent-copy";
      const name = document.createElement("div");
      name.className = "steam-recent-name";
      name.textContent = row.name || "";
      const xp = document.createElement("div");
      xp.className = "steam-badge-xp";
      xp.textContent = (Math.round(Number(row.xp)) || 0).toLocaleString() + " XP";
      copy.appendChild(name);
      copy.appendChild(xp);
      entry.appendChild(icon);
      entry.appendChild(copy);
      entry.addEventListener("pointerdown", (e) => e.stopPropagation());
      entry.addEventListener("click", (e) => {
        e.stopPropagation();
        openSteamBadgeSubmenu(row);
      });
      flow.appendChild(entry);
    });
  }
  const prev = document.createElement("button");
  prev.type = "button";
  prev.className = "steam-recent-page-btn";
  prev.textContent = "‹";
  prev.disabled = page <= 1;
  prev.addEventListener("click", (e) => {
    e.stopPropagation();
    if (page > 1) steamBadgeTurn(tile, el, page - 1);
  });
  const count = document.createElement("div");
  count.className = "steam-recent-page-count";
  count.textContent = String(page);
  const next = document.createElement("button");
  next.type = "button";
  next.className = "steam-recent-page-btn";
  next.textContent = "›";
  next.disabled = page >= pageCount;
  next.addEventListener("click", (e) => {
    e.stopPropagation();
    if (page < pageCount) steamBadgeTurn(tile, el, page + 1);
  });
  pages.addEventListener("pointerdown", (e) => e.stopPropagation());
  pages.appendChild(prev);
  pages.appendChild(count);
  pages.appendChild(next);
  card.appendChild(flow);
  card.appendChild(pages);
  el.appendChild(card);
}

function applyProfileSpoilerCover(el, tile) {
  if (!el || !tile || !(tile.props && tile.props.spoiler)) return;
  const preview = el.classList.contains("is-opt-preview") || !!(el.closest && el.closest(".profile-opt-preview"));
  const cover = document.createElement("button");
  cover.type = "button";
  cover.className = "profile-spoiler-cover";
  cover.textContent = "Spoiler";
  if (profileBoardIsEditing() && !preview) {
    cover.tabIndex = -1;
    cover.style.pointerEvents = "none";
  } else {
    cover.addEventListener("pointerdown", (e) => e.stopPropagation());
    cover.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      cover.remove();
    });
  }
  el.classList.add("has-spoiler-cover");
  el.appendChild(cover);
}

function paintProfileTileContent(tile, el) {
  paintProfileTileFace(tile, el);
  finishProfileTitleBand(el, tile);
  applyProfileSpoilerCover(el, tile);
}

function paintProfileTileFace(tile, el) {
  el.innerHTML = "";
  el.classList.remove("has-title-band");
  el.classList.toggle("is-compact-row", Number(tile.h) === 1);
  if (tile.type === "steam_profile") {
    paintSteamProfile(tile, el);
    return;
  }
  if (tile.type === "steam_playing_now") {
    paintSteamPlaying(tile, el);
    return;
  }
  if (tile.type === "steam_recently_played") {
    paintSteamRecent(tile, el);
    return;
  }
  if (tile.type === "steam_library") {
    paintSteamLibrary(tile, el);
    return;
  }
  if (tile.type === "steam_achievements") {
    paintSteamAchievements(tile, el);
    return;
  }
  if (tile.type === "steam_badges") {
    paintSteamBadges(tile, el);
    return;
  }
  if (tile.type === "youtube_channel") {
    paintYoutubeProfile(tile, el);
    return;
  }
  if (tile.type === "youtube_video") {
    paintYoutubeVideo(tile, el);
    return;
  }
  if (tile.type === "youtube_uploads") {
    paintYoutubeUploads(tile, el);
    return;
  }
  if (tile.type === "youtube_live_now") {
    paintYoutubeLive(tile, el);
    return;
  }
  if (tile.type === "youtube_playlists") {
    paintYoutubePlaylists(tile, el);
    return;
  }
  if (tile.type === "youtube_liked") {
    paintYoutubeLiked(tile, el);
    return;
  }
  if (tile.type === "youtube_subscriptions") {
    paintYoutubeSubscriptions(tile, el);
    return;
  }
  if (tile.type === "youtube_comments") {
    paintYoutubeComments(tile, el);
    return;
  }
  if (tile.type === "youtube_live_chat") {
    paintYoutubeLiveChat(tile, el);
    return;
  }
  if (tile.type === "youtube_super_chat") {
    paintYoutubeSuperChat(tile, el);
    return;
  }
  if (tile.type === "youtube_memberships") {
    paintYoutubeMemberships(tile, el);
    return;
  }
  if (isYoutubeWidget(tile.type)) {
    paintYoutubeStub(tile, el);
    return;
  }
  if (tile.type === "banner") {
    if (isServerWidgetPaint()) {
      const url = String((currentServerData && currentServerData.banner_url) || "").trim();
      el.style.background = url ? "transparent" : "#43b581";
      applyProfileTileBorder(el, tile);
      if (url) {
        const media = { url: url, still_url: (currentServerData && currentServerData.banner_still_url) || "" };
        if (typeof paintIdentityMedia === "function") {
          paintIdentityMedia(el, media, { attention: "profile", attentionHost: el });
        } else {
          el.style.backgroundImage = "url(" + JSON.stringify(url) + ")";
          el.style.backgroundSize = "cover";
          el.style.backgroundPosition = "center";
        }
      }
      return;
    }
    el.style.background = (tile.props && tile.props.color) || "#1e6b8a";
    applyProfileTileBorder(el, tile);
    if (typeof paintIdentityMedia === "function") {
      const media = typeof identityMediaForPaint === "function" ? identityMediaForPaint("banner", tile) : null;
      if (media) paintIdentityMedia(el, media, { attention: "profile", attentionHost: el });
    }
    return;
  }
  el.style.background = "";
  if (tile.type === "avatar") {
    const face = document.createElement("div");
    face.className = "profile-tile-avatar";
    if (isServerWidgetPaint()) {
      const url = String((currentServerData && currentServerData.icon_url) || "").trim();
      if (url) {
        const media = { url: url, still_url: (currentServerData && currentServerData.icon_still_url) || "" };
        if (typeof paintIdentityMedia === "function") {
          paintIdentityMedia(face, media, { circle: true, attention: "user", attentionHost: face });
        } else {
          face.style.backgroundImage = "url(" + JSON.stringify(url) + ")";
          face.style.backgroundSize = "cover";
        }
      } else {
        face.textContent = typeof avatarLetter === "function" ? avatarLetter(profileOwnerName()) : (profileOwnerName() || "?").slice(0, 1);
      }
    } else {
      const media = typeof identityMediaForPaint === "function" ? identityMediaForPaint("avatar", tile) : null;
      if (typeof identityHasImage === "function" && identityHasImage(media) && typeof paintIdentityMedia === "function") {
        paintIdentityMedia(face, media, { circle: true, attention: "user", attentionHost: face });
      } else {
        face.textContent = typeof avatarLetter === "function" ? avatarLetter(profileOwnerName()) : (profileOwnerName() || "?").slice(0, 1);
      }
    }
    applyProfileTileBorder(el, tile, face);
    el.appendChild(face);
    return;
  }
  applyProfileWidgetSurface(el, tile);
  if (tile.type === "display_name") {
    const chrome = profileTextChrome(tile.props, "display_name");
    applyProfileTextPaint(el, chrome);
    const row = document.createElement("div");
    row.className = "profile-tile-name-row";
    const name = document.createElement("div");
    name.className = "profile-tile-name";
    const typedName = tile.props && tile.props.identity && tile.props.identity.display_name;
    const shownName = isServerWidgetPaint()
      ? profileOwnerName()
      : (typedName != null && String(typedName).trim() ? String(typedName).trim() : profileOwnerName());
    name.textContent = shownName;
    row.appendChild(name);
    const aliases = isServerWidgetPaint() ? [] : profileOwnerAliases();
    const showAliases = !isServerWidgetPaint() && (!tile.props || tile.props.show_aliases !== false);
    if (showAliases && aliases.length) {
      const arrow = document.createElement("button");
      arrow.type = "button";
      arrow.className = "profile-alias-btn";
      arrow.textContent = "▾";
      arrow.title = "Previous names";
      arrow.addEventListener("pointerdown", (e) => e.stopPropagation());
      arrow.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (typeof openContextMenu !== "function") return;
        openContextMenu(e.clientX, e.clientY, {
          avatarText: (shownName || "?").slice(0, 1),
          title: "Previous names"
        }, aliases.map(label => ({ label, onSelect: () => {} })));
      });
      row.appendChild(arrow);
    }
    el.appendChild(row);
    if (!isServerWidgetPaint()) {
    const handle = document.createElement("div");
    handle.className = "profile-tile-handle";
    let handleText = "@" + profileOwnerHandle();
    if (tile.props && tile.props.show_pronouns) {
      const pronouns = profileOwnerPronouns() || (profileEditing && profileIsOwn ? "Pronouns" : "");
      if (pronouns) handleText += " | " + pronouns;
      if (!profileOwnerPronouns() && profileEditing && profileIsOwn) handle.classList.add("is-empty");
    }
    handle.textContent = handleText;
    el.appendChild(handle);
    if (tile.props && tile.props.show_status) {
      const status = document.createElement("div");
      status.className = "profile-tile-status" + (profileOwnerStatus() ? "" : " is-empty");
      status.textContent = profileOwnerStatus() || (profileEditing && profileIsOwn ? "Status" : "");
      if (status.textContent) el.appendChild(status);
    }
    }
    applyProfileWidgetSurface(el, tile);
    return;
  }
  if (tile.type === "member_since") {
    el.classList.add("is-text-chrome");
    applyProfileTextPaint(el, profileTextChrome(tile.props, tile.type));
    applyProfileWidgetSurface(el, tile);
    const body = document.createElement("div");
    body.className = "profile-tile-body";
    const date = document.createElement("div");
    date.className = "profile-since-date";
    date.textContent = profileOwnerMemberSince() || "—";
    body.appendChild(date);
    el.appendChild(body);
    return;
  }
  const host = profileUsesTextChrome(tile.type) ? mountProfileTextChrome(el, tile) : el;
  if (tile.type === "header") {
    paintProfileHeader(tile, host);
    return;
  }
  if (tile.type === "body") {
    paintProfileCopy(tile, host, "body");
    return;
  }
  if (tile.type === "footnote") {
    paintProfileCopy(tile, host, "footnote");
    return;
  }
  if (tile.type === "list") {
    paintProfileList(tile, host);
    return;
  }
  if (tile.type === "spoiler") {
    paintProfileSpoiler(tile, host);
    return;
  }
  if (tile.type === "divider") {
    paintProfileDivider(tile, el);
    return;
  }
  if (tile.type === "rail") {
    paintProfileRail(tile, el);
    return;
  }
  if (tile.type === "frame") {
    paintProfileFrame(tile, el);
    return;
  }
  if (tile.type === "meter") {
    paintProfileMeter(tile, el);
    return;
  }
  if (tile.type === "link_tree") {
    paintProfileLinkTree(tile, el);
    return;
  }
  if (tile.type === "button") {
    paintProfileButton(tile, el);
    return;
  }
  if (tile.type === "local_time" || tile.type === "details") {
    paintProfileLocalTime(tile, el);
    return;
  }
  if (tile.type === "icon") {
    paintProfileIcon(tile, el);
    return;
  }
  if (tile.type === "image") {
    paintProfileImage(tile, el);
    return;
  }
  if (tile.type === "video") {
    paintProfileVideo(tile, el);
    return;
  }
  if (tile.type === "music") {
    paintProfileMusic(tile, el);
    return;
  }
  if (tile.type === "embed") {
    paintProfileEmbed(tile, el);
    return;
  }
  if (tile.type === "gallery") {
    paintProfileGallery(tile, el);
    return;
  }
  if (tile.type === "comments") {
    paintProfileComments(tile, el);
    return;
  }
  if (tile.type === "display_server") {
    paintProfileDisplayServer(tile, el);
    return;
  }
  if (tile.type === "chat_room") {
    if (typeof paintProfileChatRoom === "function") paintProfileChatRoom(tile, el);
    return;
  }
  if (tile.type === "phone") {
    if (typeof paintProfilePhone === "function") paintProfilePhone(tile, el);
    return;
  }
  if (tile.type === "posts") {
    if (typeof paintProfilePosts === "function") paintProfilePosts(tile, el);
    return;
  }
  if (tile.type === "clock") {
    paintProfileClock(tile, el);
    return;
  }
  if (PROFILE_TILE_TYPES[tile.type] && PROFILE_TILE_TYPES[tile.type].placeholder) {
    paintProfilePlaceholder(tile, el);
    return;
  }
  if (tile.type === "friends") {
    applyProfileWidgetSurface(el, tile);
    applyProfileTextPaint(el, profileTextChrome(tile.props, tile.type));
    applyProfileFriendSize(el, tile);
    const body = document.createElement("div");
    body.className = "profile-tile-body";
    paintProfileFriends(body, tile);
    el.appendChild(body);
  }
}

function syncProfilePaletteForPage() {
  const palette = document.getElementById("profile-palette");
  const show = !!(profileIsOwn && profileEditing);
  if (palette) palette.hidden = !show;
  if (!show || !palette || typeof renderProfilePalette !== "function") return;
  const mini = typeof isMiniProfilePageId === "function" && isMiniProfilePageId(profileActivePageId);
  const mode = mini ? "mini" : "main";
  if ((mini || palette.dataset.mode !== mode) && !(typeof isMiniWidgetDragging === "function" && isMiniWidgetDragging())) {
    palette.dataset.mode = mode;
    renderProfilePalette();
  }
}

function paintMiniProfileEditorPage(board) {
  board.classList.add("is-mini-profile-page");
  board.classList.remove("is-editing");
  const wrap = document.createElement("div");
  wrap.className = "mini-profile-editor";
  const host = document.createElement("div");
  host.className = "mini-profile-card is-page";
  wrap.appendChild(host);
  board.appendChild(wrap);
  const editing = !!(profileEditing && profileIsOwn);
  if (typeof paintMiniProfileInto === "function") {
    paintMiniProfileInto(host, miniProfileDataFromOpenProfile(), {
      page: true,
      editing: editing
    });
  }
  if (editing && typeof buildProfileOptionsPanel === "function") {
    wrap.appendChild(buildProfileOptionsPanel());
  }
}

function refreshMiniProfileEditorCard() {
  const host = document.querySelector("#profile-board .mini-profile-card.is-page");
  if (!host || typeof paintMiniProfileInto !== "function") return;
  paintMiniProfileInto(host, miniProfileDataFromOpenProfile(), {
    page: true,
    editing: !!(profileEditing && profileIsOwn)
  });
}

function leftoverProfileBioText(layout) {
  let about = "";
  ((layout && layout.pages) || []).forEach((page) => {
    (page.tiles || []).forEach((tile) => {
      if (tile.type === "bio" && !about) about = String((tile.props || {}).text || "").trim();
    });
  });
  return about;
}

function miniProfileStore(layout) {
  const host = layout || profileDraft || profileSavedLayout || {};
  if (!host.mini_profile || typeof host.mini_profile !== "object") host.mini_profile = {};
  if (host.mini_profile.text == null) {
    const leftover = leftoverProfileBioText(host);
    if (leftover) host.mini_profile.text = leftover;
  }
  if (!Array.isArray(host.mini_profile.widgets)) host.mini_profile.widgets = [];
  if (host.mini_profile.show_status == null) host.mini_profile.show_status = true;
  if (host.mini_profile.show_pronouns == null) host.mini_profile.show_pronouns = true;
  if (!host.mini_profile.presence) host.mini_profile.presence = (typeof ownPresenceMode === "function")
    ? ownPresenceMode()
    : "online";
  return host.mini_profile;
}

function miniWidgetSlotOf(row, fallback) {
  const n = Math.round(Number(row && row.slot));
  if (n === 0 || n === 1 || n === 2) return n;
  return fallback == null ? -1 : fallback;
}

function ensureMiniWidgetSlots(store) {
  const host = store || miniProfileStore(profileDraft || profileSavedLayout);
  if (!host || !Array.isArray(host.widgets)) return [null, null, null];
  const slots = [null, null, null];
  const leftover = [];
  host.widgets.forEach((row) => {
    if (!row || !row.type) return;
    const n = miniWidgetSlotOf(row, -1);
    if (n >= 0 && !slots[n]) {
      row.slot = n;
      slots[n] = row;
    } else leftover.push(row);
  });
  leftover.forEach((row) => {
    const i = slots.findIndex((item) => !item);
    if (i < 0) return;
    row.slot = i;
    slots[i] = row;
  });
  host.widgets = host.widgets.filter((row) => slots.indexOf(row) >= 0);
  return slots;
}

function miniProfileWidgets() {
  const store = miniProfileStore(profileDraft || profileSavedLayout);
  ensureMiniWidgetSlots(store);
  return store.widgets;
}

function miniProfileBioTile() {
  const store = miniProfileStore(profileDraft || profileSavedLayout);
  const props = typeof defaultProfileTileProps === "function"
    ? defaultProfileTileProps("bio", store)
    : { text: store.text || "" };
  Object.keys(props).forEach((key) => {
    if (store[key] == null) store[key] = props[key];
  });
  return { id: "mini-bio", type: "bio", props: store, x: 0, y: 0, w: 6, h: 5 };
}

function miniProfileDataFromOpenProfile() {
  const layout = profileDraft || profileSavedLayout || {};
  let banner = "#1e6b8a";
  (layout.pages || []).forEach((page) => {
    if (page.id === "mini_profile") return;
    (page.tiles || []).forEach((tile) => {
      const props = tile.props || {};
      if (tile.type !== "banner") return;
      if (props.color && banner === "#1e6b8a") banner = props.color;
    });
  });
  const store = miniProfileStore(layout);
  ensureMiniWidgetSlots(store);
  const user = profileUser || {};
  return {
    user: {
      id: user.id || myUserId,
      username: user.username || myUsername,
      display_name: user.display_name || myDisplayName || myUsername,
      status: user.status || "",
      pronouns: user.pronouns || "",
      member_since: user.member_since || ""
    },
    banner_color: banner,
    identity: layout.identity || null,
    presence: (typeof ownPresenceMode === "function") ? ownPresenceMode() : (store.presence || "online"),
    show_status: store.show_status !== false,
    show_pronouns: store.show_pronouns !== false,
    is_self: true,
    in_server: false,
    note: "",
    widgets: (store.widgets || []).map((tile) => ({
      id: tile.id,
      type: tile.type,
      props: tile.props || {},
      slot: tile.slot,
      live: null
    })),
    roles: [],
    assignable: []
  };
}

function repaintProfileSteamTiles(force) {
  if (profileEditing && !force) return;
  const board = document.getElementById("profile-board");
  if (!board) return;
  const layout = profileDraft || profileSavedLayout;
  const page = typeof profilePageById === "function" ? profilePageById(layout, profileActivePageId) : null;
  const tiles = (page && page.tiles) || [];
  board.querySelectorAll(".profile-tile").forEach(el => {
    const tile = tiles.find(item => item && item.id === el.dataset.tileId);
    if (!tile || String(tile.type || "").indexOf("steam_") !== 0) return;
    const handle = el.querySelector(".profile-resize");
    paintProfileTileContent(typeof profilePhonePaintTile === "function" ? profilePhonePaintTile(tile) : tile, el);
    if (handle) el.appendChild(handle);
  });
}

function repaintProfileYoutubeTiles(force) {
  if (profileEditing && !force) return;
  const board = document.getElementById("profile-board");
  if (!board) return;
  const layout = profileDraft || profileSavedLayout;
  const page = typeof profilePageById === "function" ? profilePageById(layout, profileActivePageId) : null;
  const tiles = (page && page.tiles) || [];
  board.querySelectorAll(".profile-tile").forEach(el => {
    const tile = tiles.find(item => item && item.id === el.dataset.tileId);
    if (!tile || (tile.type !== "youtube_channel" && tile.type !== "youtube_video" && tile.type !== "youtube_uploads" && tile.type !== "youtube_live_now" && tile.type !== "youtube_playlists" && tile.type !== "youtube_liked" && tile.type !== "youtube_subscriptions" && tile.type !== "youtube_comments" && tile.type !== "youtube_live_chat" && tile.type !== "youtube_super_chat" && tile.type !== "youtube_memberships")) return;
    const handle = el.querySelector(".profile-resize");
    paintProfileTileContent(typeof profilePhonePaintTile === "function" ? profilePhonePaintTile(tile) : tile, el);
    if (handle) el.appendChild(handle);
  });
}

function renderProfileBoard() {
  const board = profileBoardElement();
  if (!board) return;
  bindProfileBoardScale();
  board.style.transform = "none";
  board.innerHTML = "";
  board.classList.remove("is-mini-profile-page");
  board.classList.toggle("is-editing", profileBoardIsEditing());
  const livePage = isServerCustomLiveView() && typeof currentServerCustomLivePage === "function"
    ? currentServerCustomLivePage()
    : null;
  board.classList.toggle(
    "is-view-only",
    !!(livePage && typeof canInteractServerCustomSection === "function" && !canInteractServerCustomSection(livePage))
  );
  board.style.gap = PROFILE_GAP + "px";
  if (!isServerWidgetBoard() && !isServerCustomLiveView()) syncProfilePaletteForPage();
  const layout = profileDraft || profileSavedLayout;
  const page = isServerWidgetBoard() && typeof currentProfilePage === "function"
    ? currentProfilePage()
    : (isServerCustomLiveView() && typeof currentServerCustomLivePage === "function"
      ? currentServerCustomLivePage()
      : profilePageById(layout, profileActivePageId));
  if (page && isMiniProfilePageId(page.id)) {
    paintMiniProfileEditorPage(board);
    syncProfileBoardScale();
    return;
  }
  if (typeof hidePhoneMiniChrome === "function" && !(typeof miniProfileOpen !== "undefined" && miniProfileOpen)) {
    hidePhoneMiniChrome();
  }
  const tiles = (page && page.tiles) || [];
  tiles.forEach((tile) => {
    if (tile.type !== "banner") return;
    if (tile.h > 5) tile.h = 3;
  });
  if (profileBoardIsEditing()) paintProfileGrid(board, page);
  if (!tiles.length) {
    const empty = document.createElement("div");
    empty.className = "profile-board-empty";
    empty.textContent = profileBoardIsEditing()
      ? "Drop pieces from the palette onto this page."
      : "Nothing on this page yet.";
    board.appendChild(empty);
  }
  tiles.forEach((tile) => {
    if (!tile) return;
    if (tile.type === "details") tile.type = "local_time";
    if (tile.type === "countdown") {
      tile.type = "clock";
      tile.props = tile.props || {};
      if (tile.props.mode !== "timer" && tile.props.mode !== "world") tile.props.mode = "countdown";
    }
    if (tile.type === "youtube" || tile.type === "twitch") tile.type = "embed";
    if (tile.type === "artwork") tile.type = "image";
    if (tile.type === "slideshow") {
      tile.type = "gallery";
      tile.props = tile.props || {};
      if (tile.props.mode !== "manual") tile.props.mode = "slideshow";
    }
    if (tile.type === "server_list" || tile.type === "featured_server") {
      tile.type = "display_server";
      tile.props = tile.props || {};
      const ids = Array.isArray(tile.props.server_ids) ? tile.props.server_ids.slice() : [];
      const one = String(tile.props.server_id || "").trim().toUpperCase();
      if (one && ids.indexOf(one) < 0) ids.unshift(one);
      tile.props.server_ids = ids;
      if (!tile.props.mode) tile.props.mode = ids.length ? "featured" : "all";
      if (!String(tile.props.title || "").trim()) tile.props.title = "Server List";
    }
    const size = clampProfileTileSize(tile.type, tile.w, tile.h, tile.x, tile);
    tile.w = size.w;
    tile.h = size.h;
  });
  if (typeof profilePhoneBindTiles === "function") profilePhoneBindTiles(tiles);
  if (typeof applyProfileBoardDisplayGrid === "function") applyProfileBoardDisplayGrid(board);
  profileTilesForPaint(tiles).forEach(({ tile }, stack) => {
    const face = typeof profilePhonePaintTile === "function" ? profilePhonePaintTile(tile) : tile;
    const el = document.createElement("div");
    el.className = "profile-tile is-" + tile.type + (profileBoardIsEditing() ? " is-editing" : "") + (tile.allow_overlap || (typeof profilePhonePaintOverlap === "function" && profilePhonePaintOverlap(tile)) ? " allows-overlap" : "");
    el.dataset.tileId = tile.id;
    el.style.zIndex = tile.type === "frame" ? String(stack + 1) : String(200 + stack);
    applyProfileTileStyle(el, face);
    paintProfileTileContent(face, el);
    if (profileBoardIsEditing() && typeof bindProfileTileDrag === "function") {
      const handle = document.createElement("div");
      handle.className = "profile-resize";
      el.appendChild(handle);
      bindProfileTileDrag(el, tile, handle);
      el.addEventListener("dblclick", (e) => {
        if (e.target.closest(".profile-resize")) return;
        if (isServerWidgetBoard()) {
          if (!profileTileIsText(tile.type)) return;
          e.preventDefault();
          e.stopPropagation();
          const field = e.target.closest("textarea, input");
          if (field) {
            el.classList.add("is-typing");
            field.focus();
            return;
          }
          armProfileTileTyping(el);
          return;
        }
        if (typeof isMiniProfileIdentityTile === "function" && isMiniProfileIdentityTile(tile.type)) return;
        if (tile.type === "banner" || tile.type === "avatar" || tile.type === "display_name" || tile.type === "member_since" || tile.type === "friends" || tile.type === "button" || tile.type === "image" || tile.type === "video" || tile.type === "music" || tile.type === "embed" || tile.type === "gallery" || tile.type === "comments" || tile.type === "display_server" || tile.type === "chat_room" || tile.type === "phone" || tile.type === "posts" || tile.type === "link_tree" || tile.type === "local_time" || tile.type === "details" || tile.type === "icon" || tile.type === "clock" || tile.type === "frame" || tile.type === "meter") {
          e.preventDefault();
          e.stopPropagation();
          if (typeof openProfileTileOptions === "function") openProfileTileOptions(tile);
          return;
        }
        if (!profileTileIsText(tile.type)) return;
        e.preventDefault();
        e.stopPropagation();
        const field = e.target.closest("textarea, input");
        if (field) {
          el.classList.add("is-typing");
          field.focus();
          return;
        }
        armProfileTileTyping(el);
      });
      el.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (typeof showProfileTileMenu === "function") showProfileTileMenu(e, tile);
      });
    }
    if (!profileEditing && profileIsOwn && !isServerCustomLiveView() && typeof bindProfileQuickEdit === "function") {
      bindProfileQuickEdit(el, tile);
    }
    if (!profileEditing && !profileIsOwn && !isServerWidgetPaint() && typeof bindProfileVisitorAvatar === "function") {
      bindProfileVisitorAvatar(el, tile);
    }
    board.appendChild(el);
  });
  syncProfileBoardScale();
  syncProfileLocalTimeClock();
}

function paintProfileGrid(board, page) {
  const rows = Math.max(18, (page && page.tiles || []).reduce((n, tile) => Math.max(n, tile.y + tile.h), 0) + 10);
  const overlay = document.createElement("div");
  overlay.className = "profile-grid-overlay";
  overlay.setAttribute("aria-hidden", "true");
  overlay.style.gridTemplateRows = "repeat(" + rows + ", " + PROFILE_ROW_H + "px)";
  const count = PROFILE_COLS * rows;
  for (let i = 0; i < count; i++) {
    overlay.appendChild(document.createElement("div"));
  }
  board.appendChild(overlay);
}
