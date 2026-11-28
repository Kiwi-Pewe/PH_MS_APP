// ==================================================================
// profile-identity.js - One picture / banner for every surface.
// Crop is free-drag like Discord. Draft until Profile Save.
// GIF search stays grey until Tenor.
// ==================================================================

const IDENTITY_RECENT_MAX = 6;
const IDENTITY_ZOOM_MIN = 1;
const IDENTITY_ZOOM_MAX = 3;
let ownIdentityCache = null;
const identityFaceCache = {};

function defaultIdentityCrop() {
  return { zoom: 1, rotation: 0, x: 0.5, y: 0.5 };
}

function emptyIdentityMedia() {
  return {
    key: "",
    url: "",
    mime: "",
    size: 0,
    name: "",
    still_url: "",
    crop: defaultIdentityCrop(),
    show_border: false,
    border_width: 3,
    border_color: "#ffffff",
    border_style: "solid"
  };
}

function normalizeIdentityCrop(raw) {
  const crop = raw && typeof raw === "object" ? raw : {};
  let zoom = Number(crop.zoom);
  if (!isFinite(zoom)) zoom = 1;
  zoom = Math.min(IDENTITY_ZOOM_MAX, Math.max(IDENTITY_ZOOM_MIN, zoom));
  let rotation = parseInt(crop.rotation, 10);
  if (!isFinite(rotation)) rotation = 0;
  rotation = ((Math.round(rotation / 90) * 90) % 360 + 360) % 360;
  function axis(value) {
    const n = Number(value);
    if (!isFinite(n)) return 0.5;
    return Math.min(1, Math.max(0, n));
  }
  return { zoom: zoom, rotation: rotation, x: axis(crop.x), y: axis(crop.y) };
}

function cloneIdentityMedia(media) {
  const src = media && typeof media === "object" ? media : {};
  const out = emptyIdentityMedia();
  out.key = src.key || "";
  out.url = src.url || "";
  out.mime = src.mime || "";
  out.size = src.size || 0;
  out.name = src.name || "";
  out.still_url = src.still_url || "";
  out.crop = normalizeIdentityCrop(src.crop);
  out.show_border = !!src.show_border;
  out.border_width = src.border_width || 3;
  out.border_color = src.border_color || "#ffffff";
  out.border_style = src.border_style || "solid";
  if (src._file) out._file = src._file;
  if (src._previewUrl) out._previewUrl = src._previewUrl;
  if (src._ownedPreview) out._ownedPreview = true;
  return out;
}

function identitySrc(media) {
  if (!media) return "";
  return media._previewUrl || media.url || "";
}

function identityHasImage(media) {
  return !!(media && (media._file || media.key || identitySrc(media)));
}

function ensureIdentityLayout(layout) {
  const host = layout || {};
  if (!host.identity || typeof host.identity !== "object") host.identity = {};
  if (!host.identity.avatar) host.identity.avatar = emptyIdentityMedia();
  if (!host.identity.banner) host.identity.banner = emptyIdentityMedia();
  if (!host.image_recents || typeof host.image_recents !== "object") {
    host.image_recents = { avatar: [], banner: [] };
  }
  if (!Array.isArray(host.image_recents.avatar)) host.image_recents.avatar = [];
  if (!Array.isArray(host.image_recents.banner)) host.image_recents.banner = [];
  return host;
}

function identityLayout() {
  if (typeof profileIsOwn !== "undefined" && profileIsOwn) {
    return ensureIdentityLayout(profileDraft || profileSavedLayout || {});
  }
  if (typeof phoneMiniOwnLayout !== "undefined" && phoneMiniOwnLayout) {
    return ensureIdentityLayout(phoneMiniOwnLayout);
  }
  return ensureIdentityLayout(profileDraft || profileSavedLayout || {});
}

function getIdentityMedia(kind) {
  const layout = identityLayout();
  return cloneIdentityMedia(layout.identity[kind === "banner" ? "banner" : "avatar"]);
}

function identityMediaForPaint(kind, tile) {
  const props = tile && tile.props;
  if (props && (props._file || props._previewUrl || props.key || (props.url && String(props.url).indexOf("blob:") === 0))) {
    return cloneIdentityMedia(props);
  }
  if (props && props.key && props.url) return cloneIdentityMedia(props);
  return getIdentityMedia(kind);
}

function getIdentityRecents(kind) {
  const layout = identityLayout();
  const list = layout.image_recents[kind === "banner" ? "banner" : "avatar"] || [];
  return list.filter((row) => row && row.url).slice(0, IDENTITY_RECENT_MAX);
}

function setIdentityMedia(kind, media) {
  const layout = ensureIdentityLayout(profileDraft || {});
  const next = cloneIdentityMedia(media);
  const slot = kind === "banner" ? "banner" : "avatar";
  const prev = layout.identity[slot];
  if (prev && prev._previewUrl && prev._previewUrl !== next._previewUrl) {
    URL.revokeObjectURL(prev._previewUrl);
  }
  layout.identity[slot] = next;
}

function pushIdentityRecent(layout, kind, media) {
  if (!media || !media.key) return;
  const host = ensureIdentityLayout(layout);
  const slot = kind === "banner" ? "banner" : "avatar";
  const next = {
    key: media.key,
    url: media.url || "",
    mime: media.mime || "",
    size: media.size || 0,
    name: media.name || "",
    still_url: media.still_url || ""
  };
  const kept = [next].concat((host.image_recents[slot] || []).filter((row) => row && row.key && row.key !== next.key));
  host.image_recents[slot] = kept.slice(0, IDENTITY_RECENT_MAX);
}

function dropIdentityDrafts(layout) {
  const ident = layout && layout.identity;
  if (!ident) return;
  ["avatar", "banner"].forEach((kind) => {
    const media = ident[kind];
    if (!media) return;
    if (media._previewUrl) URL.revokeObjectURL(media._previewUrl);
    delete media._file;
    delete media._previewUrl;
    delete media._ownedPreview;
  });
}

function identityCoverScale(natW, natH, frameW, frameH, rotation) {
  const rot = ((rotation % 360) + 360) % 360;
  const boxW = rot % 180 === 0 ? natW : natH;
  const boxH = rot % 180 === 0 ? natH : natW;
  if (!boxW || !boxH || !frameW || !frameH) return 1;
  return Math.max(frameW / boxW, frameH / boxH);
}

function clampIdentityCrop(crop, natW, natH, frameW, frameH) {
  const next = normalizeIdentityCrop(crop);
  const rot = next.rotation;
  const boxW0 = rot % 180 === 0 ? natW : natH;
  const boxH0 = rot % 180 === 0 ? natH : natW;
  const cover = identityCoverScale(natW, natH, frameW, frameH, rot);
  const boxW = boxW0 * cover * next.zoom;
  const boxH = boxH0 * cover * next.zoom;
  const minX = boxW <= frameW ? 0.5 : (frameW / 2) / boxW;
  const maxX = 1 - minX;
  const minY = boxH <= frameH ? 0.5 : (frameH / 2) / boxH;
  const maxY = 1 - minY;
  next.x = Math.min(maxX, Math.max(minX, next.x));
  next.y = Math.min(maxY, Math.max(minY, next.y));
  return next;
}

function applyIdentityCropToImg(img, crop, frameW, frameH, originX, originY) {
  const natW = img.naturalWidth || 1;
  const natH = img.naturalHeight || 1;
  const next = clampIdentityCrop(crop, natW, natH, frameW, frameH);
  const cover = identityCoverScale(natW, natH, frameW, frameH, next.rotation);
  const scale = cover * next.zoom;
  const rot = next.rotation;
  const boxW = (rot % 180 === 0 ? natW : natH) * scale;
  const boxH = (rot % 180 === 0 ? natH : natW) * scale;
  const ox = originX || 0;
  const oy = originY || 0;
  img.style.width = (natW * scale) + "px";
  img.style.height = (natH * scale) + "px";
  img.style.left = (ox + frameW / 2 + (0.5 - next.x) * boxW) + "px";
  img.style.top = (oy + frameH / 2 + (0.5 - next.y) * boxH) + "px";
  img.style.transformOrigin = "center center";
  img.style.transform = "translate(-50%, -50%) rotate(" + rot + "deg)";
  return next;
}

function paintIdentityMedia(host, media, opts) {
  opts = opts || {};
  if (!host) return;
  if (host._identityLayoutRO) {
    host._identityLayoutRO.disconnect();
    host._identityLayoutRO = null;
  }
  const existing = host.querySelector(":scope > .identity-media");
  if (existing) existing.remove();
  if (!identityHasImage(media)) return;
  const layer = document.createElement("div");
  layer.className = "identity-media" + (opts.circle ? " is-circle" : "");
  const img = document.createElement("img");
  img.alt = "";
  img.draggable = false;
  const live = identitySrc(media);
  let tries = 0;
  function layout() {
    const fw = host.clientWidth;
    const fh = host.clientHeight;
    if ((!fw || !fh) && tries < 40) {
      tries += 1;
      requestAnimationFrame(layout);
      return;
    }
    if (!fw || !fh || !img.naturalWidth) return;
    applyIdentityCropToImg(img, media.crop, fw, fh);
  }
  img.addEventListener("load", layout);
  if (opts.attention && typeof bindAttentionGif === "function" && typeof isGifMedia === "function" && isGifMedia(media)) {
    bindAttentionGif(img, {
      live,
      still: media.still_url || (typeof stillUrlFromGif === "function" ? stillUrlFromGif(live) : ""),
      kind: opts.attention,
      mime: media.mime || "",
      host: opts.attentionHost || host
    });
  } else {
    img.src = live;
  }
  layer.appendChild(img);
  host.appendChild(layer);
  if (opts.border !== false) applyIdentityBorder(host, media);
  if (typeof ResizeObserver === "function") {
    host._identityLayoutRO = new ResizeObserver(() => layout());
    host._identityLayoutRO.observe(host);
  }
  if (img.complete) layout();
  else requestAnimationFrame(layout);
}

function rememberOwnIdentity(layout) {
  const ident = (layout && layout.identity) || layout;
  if (!ident || (!ident.avatar && !ident.banner)) return;
  ownIdentityCache = {
    avatar: cloneIdentityMedia(ident.avatar),
    banner: cloneIdentityMedia(ident.banner)
  };
  if (typeof myUserId !== "undefined" && myUserId) rememberIdentityFace(myUserId, ownIdentityCache.avatar);
}

function takeMessageAvatar(mapped, raw) {
  if (mapped && raw && raw.avatar) {
    mapped.avatar = raw.avatar;
    rememberIdentityFace(mapped.senderId || raw.sender_id || raw.author_id, raw.avatar);
  }
  return mapped;
}

function rememberIdentityFace(userId, avatar) {
  if (!userId || !identityHasImage(avatar)) return;
  identityFaceCache[userId] = cloneIdentityMedia(avatar);
}

function faceForUser(userId, fallback) {
  if (userId && typeof myUserId !== "undefined" && userId === myUserId && ownIdentityCache) {
    return ownIdentityCache.avatar;
  }
  if (identityHasImage(fallback)) return fallback;
  return identityFaceCache[userId] || null;
}

function resolveIdentityAvatar(source, userId) {
  if (source && identityHasImage(source.avatar)) return cloneIdentityMedia(source.avatar);
  if (source && source.identity && identityHasImage(source.identity.avatar)) return cloneIdentityMedia(source.identity.avatar);
  if (source && (source.url || source._file || source._previewUrl || source.key)) return cloneIdentityMedia(source);
  return cloneIdentityMedia(faceForUser(userId, source && source.avatar));
}

function applyIdentityBorder(el, media) {
  if (!el) return;
  if (media && media.show_border) {
    el.style.border = (media.border_width || 3) + "px " + (media.border_style || "solid") + " " + (media.border_color || "#ffffff");
  } else {
    el.style.border = "";
  }
}

function paintUserFace(host, source, opts) {
  opts = opts || {};
  if (!host) return;
  const userId = opts.userId || (source && (source.id || source.senderId || source.sender_id || source.author_id));
  const name = opts.name || (source && (source.display_name || source.username || source.author_username)) || "";
  const media = resolveIdentityAvatar(source, userId);
  if (userId && (identityHasImage(media) || media.show_border)) rememberIdentityFace(userId, media);
  const pip = host.querySelector(":scope > .status-dot");
  Array.from(host.childNodes).forEach((node) => {
    if (node.nodeType === 3) node.remove();
  });
  host.querySelectorAll(":scope > .identity-media").forEach((node) => node.remove());
  let letter = host.querySelector(":scope > .face-letter, :scope > #footer-avatar-letter, :scope > #settings-card-letter");
  if (!letter) {
    letter = document.createElement("span");
    letter.className = "face-letter";
    host.insertBefore(letter, host.firstChild);
  }
  letter.textContent = typeof avatarLetter === "function" ? avatarLetter(name) : (name || "?").slice(0, 1);
  if (identityHasImage(media)) {
    letter.hidden = true;
    paintIdentityMedia(host, media, { circle: opts.circle !== false, border: false, attention: "user", attentionHost: host });
  } else {
    letter.hidden = false;
  }
  applyIdentityBorder(host, media);
  if (pip) host.appendChild(pip);
}

function presencePipClass(status) {
  const raw = String(status || "").toLowerCase();
  if (raw === "invisible") return "offline";
  if (raw === "online" || raw === "away" || raw === "dnd") return raw;
  return "offline";
}

const PRESENCE_CHOICES = [
  { id: "online", label: "Online" },
  { id: "away", label: "Away" },
  { id: "dnd", label: "Do Not Disturb" },
  { id: "invisible", label: "Invisible" }
];

let myPresenceMode = "online";

function normalizePresenceMode(raw) {
  const mode = String(raw || "").trim().toLowerCase();
  if (mode === "idle") return "away";
  if (mode === "online" || mode === "away" || mode === "dnd" || mode === "invisible") return mode;
  return "online";
}

function ownPresenceMode() {
  return normalizePresenceMode(myPresenceMode);
}

function ownPresenceLabel(mode) {
  const row = PRESENCE_CHOICES.find((item) => item.id === mode);
  return (row && row.label) || "Online";
}

function rememberOwnPresence(layout) {
  const host = layout || profileSavedLayout || profileDraft || {};
  const store = host.mini_profile && typeof host.mini_profile === "object" ? host.mini_profile : {};
  myPresenceMode = normalizePresenceMode(store.presence);
  if (typeof paintOwnPresence === "function") paintOwnPresence();
}

function writeOwnPresence(mode) {
  const next = normalizePresenceMode(mode);
  myPresenceMode = next;
  if (typeof profileIsOwn === "undefined" || !profileIsOwn) return;
  function patch(layout) {
    if (!layout || typeof layout !== "object") return;
    if (!layout.mini_profile || typeof layout.mini_profile !== "object") layout.mini_profile = {};
    layout.mini_profile.presence = next;
  }
  patch(typeof profileDraft !== "undefined" ? profileDraft : null);
  patch(typeof profileSavedLayout !== "undefined" ? profileSavedLayout : null);
}

function paintOwnPresence() {
  const mode = ownPresenceMode();
  const pipClass = presencePipClass(mode);
  const footerPip = document.querySelector("#account-footer .status-dot");
  if (footerPip) footerPip.className = "status-dot status-" + pipClass;
  const label = document.getElementById("footer-status-label") || document.querySelector("#account-footer .status-label");
  if (label) label.textContent = ownPresenceLabel(mode);
}

function applyOwnPresenceMode(mode) {
  writeOwnPresence(mode);
  if (typeof ws !== "undefined" && ws && ws.readyState === 1) {
    ws.send(JSON.stringify({ type: "presence", status: ownPresenceMode() }));
  }
  paintOwnPresence();
  if (typeof refreshPhoneMiniSurfaces === "function") refreshPhoneMiniSurfaces();
  else if (typeof refreshMiniProfileEditorCard === "function") refreshMiniProfileEditorCard();
  if (typeof paintProfileOptionsPresence === "function") paintProfileOptionsPresence();
}

async function saveOwnIdentityMediaNow(kind, media) {
  const slot = kind === "banner" ? "banner" : "avatar";
  const copy = cloneIdentityMedia(media);
  let layout = null;
  let apply = false;
  if (typeof profileIsOwn !== "undefined" && profileIsOwn && (profileDraft || profileSavedLayout)) {
    layout = profileDraft || (typeof cloneProfileLayout === "function"
      ? cloneProfileLayout(profileSavedLayout)
      : profileSavedLayout);
    profileDraft = layout;
    apply = true;
  } else if (typeof getPhoneMiniOwnLayout === "function") {
    layout = await getPhoneMiniOwnLayout();
  }
  if (!layout) throw new Error("Could not save profile.");
  ensureIdentityLayout(layout);
  layout.identity[slot] = copy;
  await flushIdentityUploads(layout);
  if (typeof stampOwnLocalTimeTimezone === "function") stampOwnLocalTimeTimezone(layout);
  if (typeof stampClockNamedTimezones === "function") stampClockNamedTimezones(layout);
  const cols = typeof PROFILE_COLS !== "undefined" ? PROFILE_COLS : 32;
  const response = await profileApi("/profile_layout", {
    method: "POST",
    body: JSON.stringify(Object.assign({ grid_cols: cols }, layout || { pages: [] }))
  });
  if (!response.ok) throw new Error("Could not save profile.");
  const data = await response.json();
  if (apply && typeof applyProfilePayload === "function") {
    applyProfilePayload(data);
    if (typeof isProfileOpen !== "undefined" && isProfileOpen && typeof paintProfileChrome === "function") {
      paintProfileChrome();
    }
  } else {
    rememberOwnIdentity(data.layout || layout);
    if (typeof setPhoneMiniOwnLayout === "function") {
      setPhoneMiniOwnLayout(typeof cloneProfileLayout === "function"
        ? cloneProfileLayout(data.layout || layout)
        : (data.layout || layout));
    }
  }
  if (typeof paintOwnFooterAvatar === "function") paintOwnFooterAvatar();
  if (typeof refreshOpenMiniProfile === "function") await refreshOpenMiniProfile();
}

function editMiniProfileMedia(kind, opts) {
  if (kind !== "avatar" && kind !== "banner") return;
  if (typeof openIdentityPicker !== "function") return;
  const current = (opts && opts.current)
    || (typeof getIdentityMedia === "function" ? getIdentityMedia(kind) : {});
  openIdentityPicker(kind, current, (media) => {
    if (opts && opts.saveNow) {
      saveOwnIdentityMediaNow(kind, media).catch((err) => {
        window.alert((err && err.message) || "Could not save profile.");
      });
      return;
    }
    if (typeof applyIdentityDraft === "function") applyIdentityDraft(kind, media);
    if (typeof markProfileDirty === "function") markProfileDirty();
    if (typeof refreshMiniProfileEditorCard === "function") refreshMiniProfileEditorCard();
    if (typeof paintOwnFooterAvatar === "function") paintOwnFooterAvatar();
  });
}

function personPresence(person) {
  const raw = String((person && (person.presence || person.online_status)) || "").toLowerCase();
  if (raw === "online" || raw === "away" || raw === "dnd") return raw;
  if (person && person.online === true) return "online";
  return "offline";
}

function railPersonFrom(person) {
  if (!person) return person;
  const copy = Object.assign({}, person);
  if (!copy.presence && !copy.online_status) {
    const raw = String(copy.status || "").toLowerCase();
    if (raw === "online" || raw === "away" || raw === "dnd" || raw === "offline") {
      copy.presence = raw;
      copy.status = String(copy.status_line || "").trim();
    }
  }
  return copy;
}

function personCustomStatus(person) {
  const row = railPersonFrom(person);
  if (personPresence(row) === "offline") return "";
  return String((row && (row.status || row.status_line || row.profile_status)) || "").trim();
}

function fillPersonRailSubtitle(textHost, person) {
  if (!textHost) return;
  const line = personCustomStatus(person);
  let sub = textHost.querySelector(".dm-subtitle");
  if (!line) {
    if (sub) sub.remove();
    return;
  }
  if (!sub) {
    sub = document.createElement("div");
    sub.className = "dm-subtitle";
    textHost.appendChild(sub);
  }
  sub.textContent = line;
}

function applyProfileFriendPresence(userId, status) {
  const pipClass = presencePipClass(status);
  if (typeof profileFriends !== "undefined" && Array.isArray(profileFriends)) {
    profileFriends.forEach((person) => {
      if (Number(person.id) === Number(userId)) person.presence = pipClass;
    });
  }
  const people = typeof profileFriends !== "undefined" ? profileFriends : [];
  document.querySelectorAll(".profile-tile.is-friends .profile-friend-row[data-user-id], .profile-opt-friend-picks .dm-item[data-user-id]").forEach((row) => {
    if (Number(row.dataset.userId) !== Number(userId)) return;
    const face = row.querySelector(".avatar-dot");
    if (face) {
      let pip = face.querySelector(":scope > .status-dot");
      if (!pip) {
        pip = document.createElement("div");
        face.appendChild(pip);
      }
      pip.className = "status-dot status-" + pipClass;
    }
    const person = people.find((item) => Number(item.id) === Number(userId)) || {
      id: userId,
      presence: pipClass,
      status: typeof userStatusLine === "function" ? userStatusLine(userId) : ""
    };
    fillPersonRailSubtitle(row.querySelector(".dm-item-text"), person);
  });
}

function paintDmPersonCard(person, opts) {
  opts = opts || {};
  const rail = railPersonFrom(person);
  const row = document.createElement(opts.tag || "div");
  row.className = "dm-item" + (opts.selected ? " active" : "");
  if (rail && rail.id != null) row.dataset.userId = String(rail.id);
  const face = document.createElement("div");
  face.className = "avatar-dot";
  const pip = document.createElement("div");
  pip.className = "status-dot status-" + personPresence(rail);
  face.appendChild(pip);
  const shown = (rail && (rail.display_name || rail.username)) || "User";
  if (typeof paintUserFace === "function") paintUserFace(face, rail, { name: shown, userId: rail && rail.id });
  const text = document.createElement("div");
  text.className = "dm-item-text";
  const who = document.createElement("div");
  who.className = "who";
  who.textContent = shown;
  text.appendChild(who);
  fillPersonRailSubtitle(text, rail);
  row.appendChild(face);
  row.appendChild(text);
  return row;
}

function paintOwnFooterAvatar() {
  const media = (typeof profileIsOwn !== "undefined" && profileIsOwn)
    ? getIdentityMedia("avatar")
    : (ownIdentityCache && ownIdentityCache.avatar);
  const source = {
    id: typeof myUserId !== "undefined" ? myUserId : null,
    username: myDisplayName || myUsername,
    avatar: media
  };
  const opts = { name: myDisplayName || myUsername };
  const footer = document.querySelector("#account-footer .avatar-dot");
  if (footer) paintUserFace(footer, source, opts);
  const card = document.querySelector("#settings-user-card .avatar-dot");
  if (card) paintUserFace(card, source, opts);
  paintOwnPresence();
}

async function flushIdentityUploads(layout) {
  if (!layout) return;
  const host = ensureIdentityLayout(layout);
  for (const kind of ["avatar", "banner"]) {
    const media = host.identity[kind];
    if (!media || !media._file) continue;
    if (typeof uploadProfileImageFile !== "function") throw new Error("Upload is not available.");
    const att = await uploadProfileImageFile(media._file);
    media.key = att.key;
    media.url = att.url;
    media.mime = att.mime;
    media.size = att.size;
    media.name = att.name || media.name || "";
    media.still_url = att.still_url || "";
    if (media._previewUrl) URL.revokeObjectURL(media._previewUrl);
    delete media._file;
    delete media._previewUrl;
    delete media._ownedPreview;
    pushIdentityRecent(host, kind, media);
  }
}

function applyIdentityDraft(kind, draft) {
  setIdentityMedia(kind, draft);
  if (draft) {
    delete draft._file;
    delete draft._previewUrl;
    delete draft._ownedPreview;
    delete draft.key;
    delete draft.url;
    delete draft.still_url;
    delete draft.mime;
    delete draft.size;
    delete draft.name;
    delete draft.crop;
  }
}

function findIdentityBoardTile(type) {
  const layout = profileDraft || profileSavedLayout || {};
  const pages = layout.pages || [];
  for (let i = 0; i < pages.length; i += 1) {
    const page = pages[i];
    if (page.id === "mini_profile") continue;
    const tiles = page.tiles || [];
    for (let j = 0; j < tiles.length; j += 1) {
      if (tiles[j].type === type) return tiles[j];
    }
  }
  return {
    id: "identity-" + type,
    type: type,
    props: {},
    x: 0,
    y: 0,
    w: type === "banner" ? 32 : 4,
    h: type === "banner" ? 3 : 4
  };
}

function seedIdentityOptionsDraft(tile, draft) {
  if (tile.type !== "avatar" && tile.type !== "banner") return;
  const ident = getIdentityMedia(tile.type);
  draft.key = ident.key;
  draft.url = ident.url;
  draft.mime = ident.mime;
  draft.size = ident.size;
  draft.name = ident.name;
  draft.crop = ident.crop;
  if (ident._file) draft._file = ident._file;
  if (ident._previewUrl) draft._previewUrl = ident._previewUrl;
  draft.show_border = !!ident.show_border;
  draft.border_width = ident.border_width || draft.border_width || 3;
  draft.border_color = ident.border_color || draft.border_color || "#ffffff";
  draft.border_style = ident.border_style || draft.border_style || "solid";
}

function dropIdentityOptionsDraft(draft, tile) {
  if (!draft) return;
  if (tile && (tile.type === "avatar" || tile.type === "banner")) {
    const ident = getIdentityMedia(tile.type);
    if (draft._ownedPreview && draft._previewUrl && draft._previewUrl !== ident._previewUrl) {
      URL.revokeObjectURL(draft._previewUrl);
    }
    delete draft._file;
    delete draft._previewUrl;
    delete draft._ownedPreview;
    return;
  }
  if (typeof dropProfileImageDraft === "function") dropProfileImageDraft(draft);
}

function fillIdentityImageOptions(box, kind, draft, onChange, hintEl) {
  if (!draft.crop) draft.crop = defaultIdentityCrop();
  const noun = kind === "banner" ? "banner" : "profile picture";
  const note = document.createElement("div");
  note.className = "settings-opt-desc";
  note.textContent = "One " + noun + " everywhere. Jpeg, png, gif, or webp. Max 5 MB. Animated gifs play for everyone.";
  box.appendChild(note);

  const preview = document.createElement("div");
  preview.className = "identity-opt-preview" + (kind === "avatar" ? " is-circle" : " is-banner");
  function paintPreview() {
    preview.innerHTML = "";
    if (identityHasImage(draft)) paintIdentityMedia(preview, draft, { circle: kind === "avatar" });
    else preview.textContent = kind === "avatar" ? "No picture" : "No image";
  }

  const actions = document.createElement("div");
  actions.className = "profile-opt-image-actions";
  const change = document.createElement("button");
  change.type = "button";
  change.className = "profile-link-add";
  const remove = document.createElement("button");
  remove.type = "button";
  remove.textContent = "Remove";

  function paintButtons() {
    const has = identityHasImage(draft);
    change.textContent = has ? "Change image" : "Upload image";
    remove.hidden = !has;
  }

  if (typeof profileOptHint === "function") {
    profileOptHint(change, "Upload a picture or pick one you used recently. Changes wait for Profile Save.", hintEl);
  }
  change.addEventListener("click", () => {
    openIdentityPicker(kind, draft, (media) => {
      if (draft._ownedPreview && draft._previewUrl && draft._previewUrl !== media._previewUrl) {
        URL.revokeObjectURL(draft._previewUrl);
      }
      Object.assign(draft, media);
      paintButtons();
      paintPreview();
      onChange();
    });
  });
  remove.addEventListener("click", () => {
    if (draft._ownedPreview && draft._previewUrl) URL.revokeObjectURL(draft._previewUrl);
    draft.key = "";
    draft.url = "";
    draft.mime = "";
    draft.size = 0;
    draft.name = "";
    draft.crop = defaultIdentityCrop();
    delete draft._file;
    delete draft._previewUrl;
    delete draft._ownedPreview;
    paintButtons();
    paintPreview();
    onChange();
  });

  actions.appendChild(change);
  actions.appendChild(remove);
  box.appendChild(preview);
  box.appendChild(actions);
  paintButtons();
  paintPreview();
}

function openIdentityPicker(kind, current, onPicked) {
  const overlay = document.createElement("div");
  overlay.className = "identity-overlay";
  const box = document.createElement("div");
  box.className = "identity-picker";
  const title = document.createElement("h3");
  title.textContent = kind === "banner" ? "Change Banner" : "Change Profile Picture";
  box.appendChild(title);

  const actions = document.createElement("div");
  actions.className = "identity-picker-actions";
  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = "image/jpeg,image/png,image/gif,image/webp";
  fileInput.hidden = true;
  const upload = document.createElement("button");
  upload.type = "button";
  upload.className = "settings-form-save";
  upload.textContent = "Upload image";
  const gif = document.createElement("button");
  gif.type = "button";
  gif.textContent = "Choose a GIF";
  gif.disabled = true;
  gif.title = "GIF search is coming soon.";
  upload.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", () => {
    const file = fileInput.files && fileInput.files[0];
    fileInput.value = "";
    if (!file) return;
    const reason = typeof rejectProfileImage === "function" ? rejectProfileImage(file) : "Upload is not available.";
    if (reason) {
      window.alert(reason);
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    overlay.remove();
    openIdentityCropper(kind, {
      key: "",
      url: previewUrl,
      mime: typeof fileMime === "function" ? fileMime(file) : file.type,
      size: file.size,
      name: file.name || "",
      crop: defaultIdentityCrop(),
      _file: file,
      _previewUrl: previewUrl,
      _ownedPreview: true
    }, onPicked, () => URL.revokeObjectURL(previewUrl));
  });
  actions.appendChild(upload);
  actions.appendChild(gif);
  box.appendChild(fileInput);
  box.appendChild(actions);

  const recentsWrap = document.createElement("div");
  recentsWrap.className = "identity-recents";
  const recentsLabel = document.createElement("div");
  recentsLabel.className = "identity-recents-label";
  recentsLabel.textContent = "Recent images";
  recentsWrap.appendChild(recentsLabel);
  const grid = document.createElement("div");
  grid.className = "identity-recents-grid";
  const recents = getIdentityRecents(kind);
  for (let i = 0; i < IDENTITY_RECENT_MAX; i += 1) {
    const slot = document.createElement("button");
    slot.type = "button";
    slot.className = "identity-recent";
    const row = recents[i];
    if (row) {
      const img = document.createElement("img");
      img.alt = "";
      img.src = row.url;
      slot.appendChild(img);
      slot.addEventListener("click", () => {
        overlay.remove();
        openIdentityCropper(kind, {
          key: row.key,
          url: row.url,
          mime: row.mime || "",
          size: row.size || 0,
          name: row.name || "",
          crop: (current && current.key === row.key) ? normalizeIdentityCrop(current.crop) : defaultIdentityCrop()
        }, onPicked, null);
      });
    } else {
      slot.disabled = true;
      slot.classList.add("is-empty");
    }
    grid.appendChild(slot);
  }
  recentsWrap.appendChild(grid);
  box.appendChild(recentsWrap);

  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.className = "identity-picker-cancel";
  cancel.textContent = "Cancel";
  cancel.addEventListener("click", () => overlay.remove());
  box.appendChild(cancel);

  overlay.appendChild(box);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.remove();
  });
  document.body.appendChild(overlay);
}

function identityCropFrame(kind) {
  if (kind === "banner") {
    return { w: 480, h: 160, pad: 32, circle: false, title: "Edit Banner" };
  }
  return { w: 248, h: 248, pad: 16, circle: true, title: "Edit Profile Picture" };
}

function sizeIdentityCropStage(box, stage, hole, design, used) {
  if (!box || !stage || !hole || !design || !used) return;
  const style = window.getComputedStyle(box);
  const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
  const avail = Math.max(120, box.clientWidth - padX);
  const want = design.w + design.pad * 2;
  let w = design.w;
  let h = design.h;
  let pad = design.pad;
  if (avail && want > avail) {
    const scale = avail / want;
    w = Math.max(1, Math.round(design.w * scale));
    h = Math.max(1, Math.round(design.h * scale));
    pad = Math.max(8, Math.round(design.pad * scale));
  }
  used.w = w;
  used.h = h;
  used.pad = pad;
  stage.style.width = (w + pad * 2) + "px";
  stage.style.height = (h + pad * 2) + "px";
  hole.style.left = pad + "px";
  hole.style.top = pad + "px";
  hole.style.width = w + "px";
  hole.style.height = h + "px";
}

function openIdentityCropper(kind, media, onApply, onCancel) {
  const working = cloneIdentityMedia(media);
  working.crop = normalizeIdentityCrop(working.crop);
  const design = identityCropFrame(kind);
  const used = {
    w: design.w,
    h: design.h,
    pad: design.pad,
    circle: design.circle,
    title: design.title
  };
  const stageW = used.w + used.pad * 2;
  const stageH = used.h + used.pad * 2;

  const overlay = document.createElement("div");
  overlay.className = "identity-overlay";
  const box = document.createElement("div");
  box.className = "identity-cropper";
  const title = document.createElement("h3");
  title.textContent = used.title;
  box.appendChild(title);

  const hint = document.createElement("div");
  hint.className = "identity-crop-hint";
  hint.textContent = "The bright area is what people see. Drag to move. Mini Profile uses the same crop, smaller.";
  box.appendChild(hint);

  const stage = document.createElement("div");
  stage.className = "identity-crop-stage";
  stage.style.width = stageW + "px";
  stage.style.height = stageH + "px";
  const img = document.createElement("img");
  img.alt = "";
  img.draggable = false;
  img.src = identitySrc(working);
  const hole = document.createElement("div");
  hole.className = "identity-crop-hole" + (used.circle ? " is-circle" : " is-banner");
  hole.style.left = used.pad + "px";
  hole.style.top = used.pad + "px";
  hole.style.width = used.w + "px";
  hole.style.height = used.h + "px";
  stage.appendChild(img);
  stage.appendChild(hole);
  box.appendChild(stage);

  const zoomRow = document.createElement("label");
  zoomRow.className = "identity-crop-zoom";
  zoomRow.textContent = "Zoom";
  const zoom = document.createElement("input");
  zoom.type = "range";
  zoom.min = String(IDENTITY_ZOOM_MIN);
  zoom.max = String(IDENTITY_ZOOM_MAX);
  zoom.step = "0.01";
  zoom.value = String(working.crop.zoom);
  zoomRow.appendChild(zoom);
  box.appendChild(zoomRow);

  const tools = document.createElement("div");
  tools.className = "identity-crop-tools";
  const rotate = document.createElement("button");
  rotate.type = "button";
  rotate.textContent = "Rotate";
  tools.appendChild(rotate);
  box.appendChild(tools);

  const actions = document.createElement("div");
  actions.className = "identity-crop-actions";
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.textContent = "Cancel";
  const apply = document.createElement("button");
  apply.type = "button";
  apply.className = "settings-form-save";
  apply.textContent = "Apply";
  actions.appendChild(cancel);
  actions.appendChild(apply);
  box.appendChild(actions);

  function layout() {
    if (!img.naturalWidth) return;
    working.crop = applyIdentityCropToImg(img, working.crop, used.w, used.h, used.pad, used.pad);
    zoom.value = String(working.crop.zoom);
  }

  function fitStage() {
    sizeIdentityCropStage(box, stage, hole, design, used);
    layout();
  }

  img.addEventListener("load", fitStage);
  zoom.addEventListener("input", () => {
    working.crop.zoom = Number(zoom.value) || 1;
    layout();
  });
  rotate.addEventListener("click", () => {
    working.crop.rotation = (working.crop.rotation + 90) % 360;
    layout();
  });

  let drag = null;
  stage.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    stage.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, cropX: working.crop.x, cropY: working.crop.y };
  });
  stage.addEventListener("pointermove", (e) => {
    if (!drag || !img.naturalWidth) return;
    const cover = identityCoverScale(img.naturalWidth, img.naturalHeight, used.w, used.h, working.crop.rotation);
    const scale = cover * working.crop.zoom;
    const rot = working.crop.rotation;
    const boxW = (rot % 180 === 0 ? img.naturalWidth : img.naturalHeight) * scale;
    const boxH = (rot % 180 === 0 ? img.naturalHeight : img.naturalWidth) * scale;
    working.crop.x = drag.cropX - (e.clientX - drag.x) / boxW;
    working.crop.y = drag.cropY - (e.clientY - drag.y) / boxH;
    layout();
  });
  function endDrag() { drag = null; }
  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);

  function close(ok) {
    overlay.remove();
    if (ok) onApply(working);
    else if (onCancel) onCancel();
  }
  cancel.addEventListener("click", () => close(false));
  apply.addEventListener("click", () => close(true));
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) close(false);
  });

  overlay.appendChild(box);
  document.body.appendChild(overlay);
  fitStage();
  window.requestAnimationFrame(fitStage);
}
