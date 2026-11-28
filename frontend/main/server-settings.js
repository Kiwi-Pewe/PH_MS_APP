// ==================================================================
// server-settings.js - Server Settings overlay. Overview through Audit
// Log are live; Delete Server is owner-only. Notifications stays grey.
// ==================================================================

function canServerPerm(perm) {
  if (currentServerOwnerId === myUserId) return true;
  return !!(currentServerPerms && currentServerPerms[perm]);
}

function findCurrentServerChannel() {
  if (!currentServerData || currentChannelId == null) return null;
  for (const category of currentServerData.categories || []) {
    const channel = (category.channels || []).find((row) => Number(row.id) === Number(currentChannelId));
    if (channel) return channel;
  }
  return null;
}

function channelPerm(perm, channel) {
  if (currentServerOwnerId === myUserId) return true;
  const target = channel || findCurrentServerChannel();
  if (target && target.permissions && Object.prototype.hasOwnProperty.call(target.permissions, perm)) {
    return !!target.permissions[perm];
  }
  if (target && perm === "read_messages" && target.can_read != null) return !!target.can_read;
  if (target && perm === "send_messages" && target.can_send != null) return !!target.can_send;
  return canServerPerm(perm);
}

function canUpdateServer() {
  return canServerPerm("update_server");
}

function canManageRoles() {
  return canServerPerm("manage_roles");
}

function canOpenServerMembers() {
  return canServerPerm("kick_members")
    || canServerPerm("ban_members")
    || canServerPerm("timeout_members")
    || canManageRoles()
    || canUpdateServer();
}

function canOpenServerInvites() {
  return canInviteMembers() || canUpdateServer();
}

function canOpenServerBans() {
  return canServerPerm("ban_members");
}

function canOpenServerPrivacy() {
  return canUpdateServer();
}

function canOpenServerEmojis() {
  return canServerPerm("manage_emoji");
}

function canOpenServerIntegrations() {
  return canUpdateServer();
}

function canOpenServerAudit() {
  return canUpdateServer();
}

function canDeleteServer() {
  return !!(currentServerId && currentServerOwnerId === myUserId);
}

function applyServerOwner(serverId, ownerId) {
  const next = Number(ownerId);
  if (typeof serverList !== "undefined") {
    const meta = (serverList || []).find((row) => row && String(row.id) === String(serverId));
    if (meta) meta.owner_id = next;
  }
  if (typeof serverRosterMembers !== "undefined" && Array.isArray(serverRosterMembers)) {
    serverRosterMembers.forEach((member) => {
      member.is_owner = Number(member.id) === next;
    });
    if (typeof paintServerMembersTable === "function") paintServerMembersTable();
  }
  if (typeof currentServerId !== "undefined" && String(currentServerId) === String(serverId)) {
    currentServerOwnerId = next;
    if (typeof paintServerSettingsAccess === "function") paintServerSettingsAccess();
  }
}

function canOpenServerSettings() {
  return canUpdateServer()
    || canManageRoles()
    || canOpenServerMembers()
    || canOpenServerBans()
    || canOpenServerEmojis();
}

function defaultServerSettingsTab() {
  if (canUpdateServer()) return "overview";
  if (canManageRoles()) return "roles";
  if (canOpenServerMembers()) return "members";
  if (canOpenServerInvites()) return "invites";
  if (canOpenServerBans()) return "bans";
  if (canOpenServerEmojis()) return "emojis";
  return "roles";
}

function canInviteMembers() {
  return canServerPerm("invite_members");
}

function canManageChannels() {
  return canServerPerm("manage_channels");
}

function canMentionEveryone() {
  return channelPerm("mention_everyone");
}

function canViewAnnouncements() {
  return channelPerm("view_announcements");
}

function canCreateAnnouncements() {
  return channelPerm("create_announcements");
}

function canManageAnnouncements() {
  return channelPerm("manage_announcements");
}

function canReadForums() {
  return channelPerm("read_forums");
}

function canCreateTopics() {
  return channelPerm("create_topics");
}

function canCreateTopicReplies() {
  return channelPerm("create_topic_replies");
}

function canManageTopics() {
  return channelPerm("manage_topics");
}

function canStickyTopics() {
  return channelPerm("sticky_topics");
}

function canLockTopics() {
  return channelPerm("lock_topics");
}

function canReadMessages() {
  return channelPerm("read_messages");
}

function canSendMessages() {
  const channel = findCurrentServerChannel();
  if (channel && channel.channel_type === "voice") return channelPerm("voice_messages");
  return channelPerm("send_messages");
}

function canUploadChatMedia() {
  return channelPerm("upload_chat_media");
}

function canManageMessages() {
  return channelPerm("manage_messages");
}

function canPinMessages() {
  return channelPerm("pin_messages");
}

function canViewWallpaper() {
  return channelPerm("view_wallpaper");
}

function canCreateWallpaper() {
  return channelPerm("create_wallpaper");
}

function canManageWallpaper() {
  return channelPerm("manage_wallpaper");
}

function canRemoveWallpaper() {
  return channelPerm("remove_wallpaper");
}

function applyServerPerms(perms, highestRole, timeoutUntil) {
  currentServerPerms = perms && typeof perms === "object" ? perms : {};
  if (arguments.length > 1) currentServerHighestRole = highestRole || null;
  if (arguments.length > 2) {
    currentServerTimeoutUntil = timeoutUntil || null;
    if (typeof paintServerTimeoutLock === "function") paintServerTimeoutLock();
  }
  paintServerSettingsAccess();
  if (typeof currentServerData !== "undefined" && currentServerData && typeof renderServerSidebar === "function") {
    renderServerSidebar(currentServerData);
  }
  if (typeof paintAnnouncementAccess === "function") paintAnnouncementAccess();
  if (typeof paintForumAccess === "function") paintForumAccess();
  if (typeof paintChatAccess === "function") paintChatAccess();
  if (typeof paintDocsAccess === "function") paintDocsAccess();
  if (typeof isServerSettingsOpen !== "undefined" && isServerSettingsOpen && !canOpenServerSettings()) {
    closeServerSettingsChrome();
  }
}

async function refreshServerPerms() {
  if (!currentServerId) return;
  try {
    const response = await fetch(`https://${serverAddress}/get_server_perms/${currentServerId}`, { credentials: "include" });
    if (!response.ok) return;
    const data = await response.json();
    applyServerPerms(data.permissions || {}, data.highest_role, data.timeout_until);
  } catch (e) { /* keep the last known set */ }
}

function paintServerSettingsAccess() {
  const overviewBtn = document.querySelector('#server-settings-nav [data-tab="overview"]');
  const rolesBtn = document.querySelector('#server-settings-nav [data-tab="roles"]');
  const membersBtn = document.querySelector('#server-settings-nav [data-tab="members"]');
  const invitesBtn = document.querySelector('#server-settings-nav [data-tab="invites"]');
  const bansBtn = document.querySelector('#server-settings-nav [data-tab="bans"]');
  const privacyBtn = document.querySelector('#server-settings-nav [data-tab="discovery"]');
  const emojisBtn = document.querySelector('#server-settings-nav [data-tab="emojis"]');
  const stickersBtn = document.querySelector('#server-settings-nav [data-tab="stickers"]');
  const integrationsBtn = document.querySelector('#server-settings-nav [data-tab="integrations"]');
  const auditBtn = document.querySelector('#server-settings-nav [data-tab="audit"]');
  const customBtn = document.getElementById("server-settings-custom-open");
  const deleteBtn = document.getElementById("server-settings-delete");
  const transferBtn = document.getElementById("server-settings-transfer");
  const foot = document.getElementById("server-settings-index-foot");
  const overviewDanger = document.getElementById("server-settings-overview-danger");
  const overviewDelete = document.getElementById("server-settings-overview-delete");
  const overviewTransfer = document.getElementById("server-settings-overview-transfer");
  const allowOverview = canUpdateServer();
  const allowRoles = canManageRoles();
  const allowMembers = canOpenServerMembers();
  const allowInvites = canOpenServerInvites();
  const allowBans = canOpenServerBans();
  const allowPrivacy = canOpenServerPrivacy();
  const allowEmojis = canOpenServerEmojis();
  const allowStickers = allowEmojis;
  const allowIntegrations = canOpenServerIntegrations();
  const allowAudit = canOpenServerAudit();
  const allowCustom = canUpdateServer() && !(typeof oneiraIsPhone === "function" && oneiraIsPhone());
  const allowDelete = canDeleteServer();
  if (overviewBtn) {
    overviewBtn.disabled = !allowOverview;
    overviewBtn.classList.toggle("is-later", !allowOverview);
  }
  if (rolesBtn) {
    rolesBtn.disabled = !allowRoles;
    rolesBtn.classList.toggle("is-later", !allowRoles);
  }
  if (membersBtn) {
    membersBtn.disabled = !allowMembers;
    membersBtn.classList.toggle("is-later", !allowMembers);
  }
  if (invitesBtn) {
    invitesBtn.disabled = !allowInvites;
    invitesBtn.classList.toggle("is-later", !allowInvites);
  }
  if (bansBtn) {
    bansBtn.disabled = !allowBans;
    bansBtn.classList.toggle("is-later", !allowBans);
  }
  if (privacyBtn) {
    privacyBtn.disabled = !allowPrivacy;
    privacyBtn.classList.toggle("is-later", !allowPrivacy);
  }
  if (emojisBtn) {
    emojisBtn.disabled = !allowEmojis;
    emojisBtn.classList.toggle("is-later", !allowEmojis);
  }
  if (stickersBtn) {
    stickersBtn.disabled = !allowStickers;
    stickersBtn.classList.toggle("is-later", !allowStickers);
  }
  if (integrationsBtn) {
    integrationsBtn.disabled = !allowIntegrations;
    integrationsBtn.classList.toggle("is-later", !allowIntegrations);
  }
  if (auditBtn) {
    auditBtn.disabled = !allowAudit;
    auditBtn.classList.toggle("is-later", !allowAudit);
  }
  if (customBtn) {
    customBtn.disabled = !allowCustom;
    customBtn.classList.toggle("is-later", !allowCustom);
  }
  if (foot) foot.hidden = !allowDelete;
  if (overviewDanger) overviewDanger.hidden = !allowDelete;
  if (deleteBtn) {
    deleteBtn.hidden = !allowDelete;
    deleteBtn.disabled = !allowDelete;
  }
  if (overviewDelete) {
    overviewDelete.hidden = !allowDelete;
    overviewDelete.disabled = !allowDelete;
  }
  if (transferBtn) {
    transferBtn.hidden = !allowDelete;
    transferBtn.disabled = !allowDelete;
  }
  if (overviewTransfer) {
    overviewTransfer.hidden = !allowDelete;
    overviewTransfer.disabled = !allowDelete;
  }
  if (typeof isServerSettingsOpen === "undefined" || !isServerSettingsOpen) return;
  const overview = document.getElementById("server-settings-overview");
  const roles = document.getElementById("server-settings-roles");
  const members = document.getElementById("server-settings-members");
  const invites = document.getElementById("server-settings-invites");
  const bans = document.getElementById("server-settings-bans");
  const privacy = document.getElementById("server-settings-discovery");
  const emojis = document.getElementById("server-settings-emojis");
  const stickers = document.getElementById("server-settings-stickers");
  const integrations = document.getElementById("server-settings-integrations");
  const audit = document.getElementById("server-settings-audit");
  if (!allowOverview && overview && !overview.hidden) {
    if (typeof showServerSettingsTab === "function") showServerSettingsTab(defaultServerSettingsTab());
  } else if (!allowRoles && roles && !roles.hidden) {
    if (typeof showServerSettingsTab === "function") showServerSettingsTab(defaultServerSettingsTab());
  } else if (!allowMembers && members && !members.hidden) {
    if (typeof showServerSettingsTab === "function") showServerSettingsTab(defaultServerSettingsTab());
  } else if (!allowInvites && invites && !invites.hidden) {
    if (typeof showServerSettingsTab === "function") showServerSettingsTab(defaultServerSettingsTab());
  } else if (!allowBans && bans && !bans.hidden) {
    if (typeof showServerSettingsTab === "function") showServerSettingsTab(defaultServerSettingsTab());
  } else if (!allowPrivacy && privacy && !privacy.hidden) {
    if (typeof showServerSettingsTab === "function") showServerSettingsTab(defaultServerSettingsTab());
  } else if (!allowEmojis && emojis && !emojis.hidden) {
    if (typeof showServerSettingsTab === "function") showServerSettingsTab(defaultServerSettingsTab());
  } else if (!allowStickers && stickers && !stickers.hidden) {
    if (typeof showServerSettingsTab === "function") showServerSettingsTab(defaultServerSettingsTab());
  } else if (!allowIntegrations && integrations && !integrations.hidden) {
    if (typeof showServerSettingsTab === "function") showServerSettingsTab(defaultServerSettingsTab());
  } else if (!allowAudit && audit && !audit.hidden) {
    if (typeof showServerSettingsTab === "function") showServerSettingsTab(defaultServerSettingsTab());
  }
}

function currentServerIconUrl() {
  if (currentServerData && currentServerId && currentServerData.icon_url) {
    return currentServerData.icon_url;
  }
  const meta = serverList.find(s => s.id === currentServerId);
  return (meta && meta.icon_url) || "";
}

function currentServerSettingsName() {
  return document.getElementById("server-sidebar-name").textContent
    || (serverList.find(s => s.id === currentServerId) || {}).name
    || "";
}

function setServerSettingsAvatarStatus(text) {
  const status = document.getElementById("server-settings-avatar-status");
  if (!status) return;
  status.hidden = !text;
  status.textContent = text || "";
}

function setServerSettingsAvatarBusy(busy) {
  const upload = document.getElementById("server-settings-avatar-upload");
  const remove = document.getElementById("server-settings-avatar-remove");
  if (upload) upload.disabled = !!busy;
  if (remove) remove.disabled = !!busy;
}

function paintServerSettingsAvatar() {
  const face = document.getElementById("server-settings-avatar");
  const letter = document.getElementById("server-settings-avatar-letter");
  const remove = document.getElementById("server-settings-avatar-remove");
  if (!face) return;
  const name = currentServerSettingsName();
  if (letter) {
    letter.textContent = typeof serverAvatarLetters === "function"
      ? serverAvatarLetters(name)
      : (name || "?").slice(0, 1);
  }
  const url = currentServerIconUrl();
  let img = face.querySelector(".server-settings-avatar-img");
  if (url) {
    face.classList.add("has-icon");
    if (!img) {
      img = document.createElement("img");
      img.className = "server-settings-avatar-img";
      img.alt = "";
      face.appendChild(img);
    }
    if (typeof bindAttentionGif === "function" && typeof isGifSrc === "function" && isGifSrc(url)) {
      bindAttentionGif(img, {
        live: url,
        still: (currentServerData && currentServerData.icon_still_url) || (typeof stillUrlFromGif === "function" ? stillUrlFromGif(url) : ""),
        kind: "user",
        host: face
      });
    } else {
      img.src = url;
    }
  } else {
    face.classList.remove("has-icon");
    if (img) img.remove();
  }
  if (remove) remove.hidden = !url;
}

async function saveServerIcon(payload) {
  const response = await fetch(`https://${serverAddress}/update_server_icon`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail || "Could not save the server icon.");
  return data;
}

async function uploadServerSettingsAvatar(file) {
  if (!currentServerId) return;
  if (!canUpdateServer()) return;
  setServerSettingsAvatarBusy(true);
  setServerSettingsAvatarStatus("Uploading…");
  try {
    if (typeof uploadServerIconFile !== "function") throw new Error("Upload is not available.");
    const att = await uploadServerIconFile(file);
    const saved = await saveServerIcon({
      server_id: currentServerId,
      key: att.key,
      mime: att.mime,
      size: att.size,
      name: att.name
    });
    if (typeof applyServerIcon === "function") {
      applyServerIcon(currentServerId, saved.icon_url || att.url || "", saved.icon_still_url || att.still_url || "");
    }
    setServerSettingsAvatarStatus("");
  } catch (err) {
    setServerSettingsAvatarStatus(err.message || "Could not upload that image.");
  } finally {
    setServerSettingsAvatarBusy(false);
    const input = document.getElementById("server-settings-avatar-file");
    if (input) input.value = "";
  }
}

function currentServerBanner() {
  const fromOpen = currentServerData && currentServerId ? currentServerData : null;
  const meta = serverList.find(s => s.id === currentServerId) || {};
  return {
    banner_url: (fromOpen && fromOpen.banner_url) || meta.banner_url || "",
    banner_still_url: (fromOpen && fromOpen.banner_still_url) || meta.banner_still_url || "",
    banner_color: (fromOpen && fromOpen.banner_color) || meta.banner_color || ""
  };
}

function defaultServerBannerColor() {
  const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
  if (typeof appearanceHex === "function" && appearanceHex(accent)) return appearanceHex(accent);
  return "#8b5cf6";
}

function setServerSettingsBannerStatus(text) {
  const status = document.getElementById("server-settings-banner-status");
  if (!status) return;
  status.hidden = !text;
  status.textContent = text || "";
}

function setServerSettingsBannerBusy(busy) {
  ["server-settings-banner-upload", "server-settings-banner-color-btn", "server-settings-banner-remove", "server-settings-banner-color", "server-settings-banner-hex"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.disabled = !!busy;
  });
}

function syncServerSettingsBannerColorInputs(color) {
  const hex = (typeof appearanceHex === "function" && appearanceHex(color)) || defaultServerBannerColor();
  const native = document.getElementById("server-settings-banner-native");
  const picker = document.getElementById("server-settings-banner-color");
  const text = document.getElementById("server-settings-banner-hex");
  if (native) native.value = hex;
  if (picker) picker.value = hex;
  if (text) text.value = hex;
}

function paintServerSettingsBanner() {
  const preview = document.getElementById("server-settings-banner");
  const remove = document.getElementById("server-settings-banner-remove");
  const colorRow = document.getElementById("server-settings-banner-color-row");
  if (!preview) return;
  const current = currentServerBanner();
  const url = current.banner_url;
  const color = current.banner_color;
  const still = current.banner_still_url || (typeof stillUrlFromGif === "function" ? stillUrlFromGif(url) : "");
  if (typeof paintGifBannerStrip === "function") {
    paintGifBannerStrip(preview, url, color, still);
  } else {
    preview.style.backgroundImage = url ? "url(" + JSON.stringify(url) + ")" : "";
    preview.style.backgroundColor = (!url && color) ? color : "";
  }
  preview.classList.toggle("has-image", !!url);
  preview.classList.toggle("has-color", !url && !!color);
  if (remove) remove.hidden = !(url || color);
  if (colorRow) colorRow.hidden = !(color && !url);
  if (color && !url) syncServerSettingsBannerColorInputs(color);
}

async function saveServerBanner(payload) {
  const response = await fetch(`https://${serverAddress}/update_server_banner`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Could not save the server banner.");
  return data;
}

function applySavedBanner(saved) {
  if (typeof applyServerBanner === "function") {
    applyServerBanner(currentServerId, {
      banner_url: saved.banner_url || "",
      banner_still_url: saved.banner_still_url || "",
      banner_color: saved.banner_color || ""
    });
  } else {
    paintServerSettingsBanner();
  }
}

async function uploadServerSettingsBanner(file) {
  if (!currentServerId) return;
  if (!canUpdateServer()) return;
  setServerSettingsBannerBusy(true);
  setServerSettingsBannerStatus("Uploading…");
  try {
    if (typeof uploadServerIconFile !== "function") throw new Error("Upload is not available.");
    const att = await uploadServerIconFile(file);
    const saved = await saveServerBanner({
      server_id: currentServerId,
      key: att.key,
      mime: att.mime,
      size: att.size,
      name: att.name
    });
    applySavedBanner(saved);
    setServerSettingsBannerStatus("");
  } catch (err) {
    setServerSettingsBannerStatus(err.message || "Could not upload that image.");
  } finally {
    setServerSettingsBannerBusy(false);
    const input = document.getElementById("server-settings-banner-file");
    if (input) input.value = "";
  }
}

async function saveServerSettingsBannerColor(color) {
  if (!currentServerId) return;
  if (!canUpdateServer()) return;
  const hex = (typeof appearanceHex === "function" && appearanceHex(color)) || "";
  if (!hex) {
    setServerSettingsBannerStatus("Use a hex color like #8b5cf6.");
    return;
  }
  setServerSettingsBannerBusy(true);
  setServerSettingsBannerStatus("");
  try {
    const saved = await saveServerBanner({ server_id: currentServerId, color: hex });
    applySavedBanner(saved);
  } catch (err) {
    setServerSettingsBannerStatus(err.message || "Could not save that color.");
  } finally {
    setServerSettingsBannerBusy(false);
  }
}

async function removeServerSettingsBanner() {
  if (!currentServerId) return;
  if (!canUpdateServer()) return;
  setServerSettingsBannerBusy(true);
  setServerSettingsBannerStatus("");
  try {
    const saved = await saveServerBanner({ server_id: currentServerId });
    applySavedBanner(saved);
  } catch (err) {
    setServerSettingsBannerStatus(err.message || "Could not remove the banner.");
  } finally {
    setServerSettingsBannerBusy(false);
  }
}

async function removeServerSettingsAvatar() {
  if (!currentServerId) return;
  if (!canUpdateServer()) return;
  setServerSettingsAvatarBusy(true);
  setServerSettingsAvatarStatus("");
  try {
    await saveServerIcon({ server_id: currentServerId, key: null });
    if (typeof applyServerIcon === "function") applyServerIcon(currentServerId, "");
  } catch (err) {
    setServerSettingsAvatarStatus(err.message || "Could not remove the icon.");
  } finally {
    setServerSettingsAvatarBusy(false);
  }
}

function savedServerSettingsName() {
  return (serverList.find(s => s.id === currentServerId) || {}).name
    || document.getElementById("server-sidebar-name").textContent
    || "";
}

function typedServerSettingsName() {
  const input = document.getElementById("server-settings-name");
  return input ? input.value : "";
}

function setServerSettingsNameStatus(text) {
  const status = document.getElementById("server-settings-name-status");
  if (!status) return;
  status.hidden = !text;
  status.textContent = text || "";
}

function setServerSettingsNameBusy(busy) {
  const input = document.getElementById("server-settings-name");
  const confirm = document.getElementById("server-settings-name-confirm");
  const cancel = document.getElementById("server-settings-name-cancel");
  if (input) input.disabled = !!busy;
  if (confirm) confirm.disabled = !!busy;
  if (cancel) cancel.disabled = !!busy;
}

function paintServerSettingsNameActions() {
  const actions = document.getElementById("server-settings-name-actions");
  const confirm = document.getElementById("server-settings-name-confirm");
  const typed = typedServerSettingsName().trim();
  const dirty = typed !== savedServerSettingsName().trim();
  if (actions) actions.hidden = !dirty;
  if (confirm) confirm.disabled = !typed;
}

function syncServerSettingsName(name) {
  const input = document.getElementById("server-settings-name");
  if (input) input.value = name || "";
  setServerSettingsNameStatus("");
  paintServerSettingsNameActions();
}

async function confirmServerSettingsName() {
  if (!currentServerId || !canUpdateServer()) return;
  const name = typedServerSettingsName().trim();
  if (!name) {
    setServerSettingsNameStatus("Server name cannot be empty.");
    paintServerSettingsNameActions();
    return;
  }
  if (name === savedServerSettingsName().trim()) {
    paintServerSettingsNameActions();
    return;
  }
  setServerSettingsNameBusy(true);
  setServerSettingsNameStatus("");
  try {
    const response = await fetch(`https://${serverAddress}/update_server_name`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ server_id: currentServerId, name })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Could not save the server name.");
    if (typeof applyServerName === "function") applyServerName(currentServerId, data.name || name);
  } catch (err) {
    setServerSettingsNameStatus(err.message || "Could not save the server name.");
  } finally {
    setServerSettingsNameBusy(false);
    paintServerSettingsNameActions();
  }
}

function cancelServerSettingsName() {
  syncServerSettingsName(savedServerSettingsName());
}

function savedServerSettingsAbout() {
  if (currentServerData && currentServerId && typeof currentServerData.about === "string") {
    return currentServerData.about;
  }
  return (serverList.find(s => s.id === currentServerId) || {}).about || "";
}

function typedServerSettingsAbout() {
  const area = document.getElementById("server-settings-about");
  return area ? area.value : "";
}

function setServerSettingsAboutStatus(text) {
  const status = document.getElementById("server-settings-about-status");
  if (!status) return;
  status.hidden = !text;
  status.textContent = text || "";
}

function setServerSettingsAboutBusy(busy) {
  const area = document.getElementById("server-settings-about");
  const confirm = document.getElementById("server-settings-about-confirm");
  const cancel = document.getElementById("server-settings-about-cancel");
  if (area) area.disabled = !!busy;
  if (confirm) confirm.disabled = !!busy;
  if (cancel) cancel.disabled = !!busy;
}

function autosizeServerSettingsAbout() {
  const area = document.getElementById("server-settings-about");
  if (!area) return;
  area.style.height = "auto";
  area.style.height = Math.max(area.scrollHeight, 120) + "px";
}

function paintServerSettingsAboutActions() {
  const actions = document.getElementById("server-settings-about-actions");
  if (actions) actions.hidden = typedServerSettingsAbout() === savedServerSettingsAbout();
}

function syncServerSettingsAbout(about) {
  const area = document.getElementById("server-settings-about");
  if (area) area.value = about || "";
  setServerSettingsAboutStatus("");
  paintServerSettingsAboutActions();
  autosizeServerSettingsAbout();
}

async function confirmServerSettingsAbout() {
  if (!currentServerId || !canUpdateServer()) return;
  const about = typedServerSettingsAbout();
  if (about === savedServerSettingsAbout()) {
    paintServerSettingsAboutActions();
    return;
  }
  if (about.length > 2000) {
    setServerSettingsAboutStatus("About text is too long.");
    return;
  }
  setServerSettingsAboutBusy(true);
  setServerSettingsAboutStatus("");
  try {
    const response = await fetch(`https://${serverAddress}/update_server_about`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ server_id: currentServerId, about })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Could not save the about text.");
    if (typeof applyServerAbout === "function") applyServerAbout(currentServerId, data.about || about);
  } catch (err) {
    setServerSettingsAboutStatus(err.message || "Could not save the about text.");
  } finally {
    setServerSettingsAboutBusy(false);
    paintServerSettingsAboutActions();
    autosizeServerSettingsAbout();
  }
}

function cancelServerSettingsAbout() {
  syncServerSettingsAbout(savedServerSettingsAbout());
}

const SERVER_NAME_MAX = 25;
const SERVER_SLUG_MAX = 10;
const SERVER_SLUG_RE = new RegExp("^[A-Za-z](?:[A-Za-z0-9-]{0," + Math.max(0, SERVER_SLUG_MAX - 2) + "}[A-Za-z0-9])$");
const RESERVED_SERVER_SLUGS = {
  main: true, app: true, login: true, invite: true, admin: true, shared: true,
  accessibility: true, index: true, api: true, cdn: true, settings: true,
  profile: true, communities: true, community: true, games: true, announcements: true,
  feedback: true, messages: true, home: true, server: true, servers: true, posts: true,
  about: true, help: true, support: true, legal: true, terms: true,
  privacy: true, status: true, blog: true, docs: true, static: true,
  assets: true, oneira: true, www: true, mail: true
};

function cleanServerSettingsSlug(value) {
  let text = String(value || "").trim();
  text = text.replace(/^https?:\/\//i, "");
  text = text.replace(/^(www\.)?oneira\.cc\//i, "");
  return text.replace(/^\/+|\/+$/g, "").replace(/[^A-Za-z0-9-]/g, "");
}

function savedServerSettingsUrl() {
  if (currentServerData && currentServerId && typeof currentServerData.url_slug === "string") {
    return currentServerData.url_slug;
  }
  return (serverList.find(s => s.id === currentServerId) || {}).url_slug || "";
}

function typedServerSettingsUrl() {
  const input = document.getElementById("server-settings-url");
  return input ? cleanServerSettingsSlug(input.value) : "";
}

function setServerSettingsUrlStatus(text) {
  const status = document.getElementById("server-settings-url-status");
  if (!status) return;
  status.hidden = !text;
  status.textContent = text || "";
}

function setServerSettingsUrlBusy(busy) {
  const input = document.getElementById("server-settings-url");
  const confirm = document.getElementById("server-settings-url-confirm");
  const cancel = document.getElementById("server-settings-url-cancel");
  if (input) input.disabled = !!busy;
  if (confirm) confirm.disabled = !!busy;
  if (cancel) cancel.disabled = !!busy;
}

function paintServerSettingsUrlActions() {
  const actions = document.getElementById("server-settings-url-actions");
  if (actions) actions.hidden = typedServerSettingsUrl() === savedServerSettingsUrl();
}

function syncServerSettingsUrl(slug) {
  const input = document.getElementById("server-settings-url");
  if (input) input.value = slug || "";
  setServerSettingsUrlStatus("");
  paintServerSettingsUrlActions();
}

function serverSettingsUrlError(slug) {
  if (!slug) return "";
  if (!SERVER_SLUG_RE.test(slug)) return "Use 2–" + SERVER_SLUG_MAX + " letters, numbers, or hyphens, starting with a letter.";
  if (RESERVED_SERVER_SLUGS[slug.toLowerCase()]) return "That URL is reserved.";
  return "";
}

async function confirmServerSettingsUrl() {
  if (!currentServerId || !canUpdateServer()) return;
  const slug = typedServerSettingsUrl();
  if (slug === savedServerSettingsUrl()) {
    paintServerSettingsUrlActions();
    return;
  }
  const reason = serverSettingsUrlError(slug);
  if (reason) {
    setServerSettingsUrlStatus(reason);
    return;
  }
  setServerSettingsUrlBusy(true);
  setServerSettingsUrlStatus("");
  try {
    const response = await fetch(`https://${serverAddress}/update_server_url`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ server_id: currentServerId, slug })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Could not save that URL.");
    if (typeof applyServerUrl === "function") applyServerUrl(currentServerId, data.url_slug || slug);
  } catch (err) {
    setServerSettingsUrlStatus(err.message || "Could not save that URL.");
  } finally {
    setServerSettingsUrlBusy(false);
    paintServerSettingsUrlActions();
  }
}

function cancelServerSettingsUrl() {
  syncServerSettingsUrl(savedServerSettingsUrl());
}

const SERVER_TYPES = {
  community: true,
  gaming: true,
  social: true,
  chill: true,
  roleplay: true,
  hangout: true,
  friends: true,
  anime: true,
  art: true,
  music: true,
  other: true
};

function savedServerSettingsType() {
  if (currentServerData && currentServerId && typeof currentServerData.server_type === "string") {
    return currentServerData.server_type;
  }
  return (serverList.find(s => s.id === currentServerId) || {}).server_type || "";
}

function setServerSettingsTypeStatus(text) {
  const status = document.getElementById("server-settings-type-status");
  if (!status) return;
  status.hidden = !text;
  status.textContent = text || "";
}

function syncServerSettingsType(kind) {
  const select = document.getElementById("server-settings-type");
  if (select) {
    const value = kind || "";
    if (value && !Array.from(select.options).some((option) => option.value === value)) {
      const extra = document.createElement("option");
      extra.value = value;
      extra.textContent = value.replace(/-/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
      select.appendChild(extra);
    }
    select.value = value;
  }
  setServerSettingsTypeStatus("");
}

let serverSettingsTimezoneSyncing = false;
let serverSettingsTimezoneSaving = false;

const SERVER_TIMEZONE_OPTIONS = [
  ["US & Canada", "America/New_York", "Eastern"],
  ["US & Canada", "America/Chicago", "Central"],
  ["US & Canada", "America/Denver", "Mountain"],
  ["US & Canada", "America/Phoenix", "Arizona"],
  ["US & Canada", "America/Los_Angeles", "Pacific"],
  ["US & Canada", "America/Anchorage", "Alaska"],
  ["US & Canada", "America/Adak", "Aleutian"],
  ["US & Canada", "Pacific/Honolulu", "Hawaii"],
  ["US & Canada", "America/Halifax", "Atlantic"],
  ["US & Canada", "America/St_Johns", "Newfoundland"],
  ["US & Canada", "Pacific/Pago_Pago", "Samoa"],
  ["US & Canada", "Pacific/Guam", "Chamorro"],
  ["Americas", "America/Mexico_City", "Mexico"],
  ["Americas", "America/Sao_Paulo", "Brazil"],
  ["Americas", "America/Argentina/Buenos_Aires", "Argentina"],
  ["Americas", "America/Santiago", "Chile"],
  ["Europe", "Europe/London", "Western Europe"],
  ["Europe", "Europe/Paris", "Central Europe"],
  ["Europe", "Europe/Bucharest", "Eastern Europe"],
  ["Europe", "Europe/Moscow", "Moscow"],
  ["Africa", "Africa/Lagos", "West Africa"],
  ["Africa", "Africa/Cairo", "Central Africa"],
  ["Africa", "Africa/Nairobi", "East Africa"],
  ["Africa", "Africa/Johannesburg", "South Africa"],
  ["Middle East", "Asia/Jerusalem", "Israel"],
  ["Middle East", "Asia/Dubai", "Gulf"],
  ["Middle East", "Asia/Tehran", "Iran"],
  ["Asia", "Asia/Kolkata", "India"],
  ["Asia", "Asia/Shanghai", "China"],
  ["Asia", "Asia/Tokyo", "Japan"],
  ["Asia", "Asia/Seoul", "Korea"],
  ["Asia", "Asia/Bangkok", "Indochina"],
  ["Asia", "Asia/Jakarta", "Western Indonesia"],
  ["Australia & Pacific", "Australia/Perth", "Australia Western"],
  ["Australia & Pacific", "Australia/Adelaide", "Australia Central"],
  ["Australia & Pacific", "Australia/Sydney", "Australia Eastern"],
  ["Australia & Pacific", "Pacific/Auckland", "New Zealand"],
  ["Australia & Pacific", "Pacific/Fiji", "Fiji"],
  ["UTC", "UTC", "UTC"],
];

const SERVER_TIMEZONE_ALIASES = {
  "US/Eastern": "America/New_York",
  "America/Detroit": "America/New_York",
  "America/Kentucky/Louisville": "America/New_York",
  "America/Indiana/Indianapolis": "America/New_York",
  "America/Toronto": "America/New_York",
  "America/Montreal": "America/New_York",
  "US/Central": "America/Chicago",
  "America/Winnipeg": "America/Chicago",
  "America/Indiana/Knox": "America/Chicago",
  "US/Mountain": "America/Denver",
  "America/Boise": "America/Denver",
  "America/Edmonton": "America/Denver",
  "US/Arizona": "America/Phoenix",
  "US/Pacific": "America/Los_Angeles",
  "America/Vancouver": "America/Los_Angeles",
  "US/Alaska": "America/Anchorage",
  "America/Juneau": "America/Anchorage",
  "America/Sitka": "America/Anchorage",
  "America/Nome": "America/Anchorage",
  "US/Aleutian": "America/Adak",
  "America/Atka": "America/Adak",
  "US/Hawaii": "Pacific/Honolulu",
  "Pacific/Johnston": "Pacific/Honolulu",
  "Canada/Atlantic": "America/Halifax",
  "America/Glace_Bay": "America/Halifax",
  "America/Moncton": "America/Halifax",
  "America/Puerto_Rico": "America/Halifax",
  "Canada/Newfoundland": "America/St_Johns",
  "Pacific/Samoa": "Pacific/Pago_Pago",
  "Pacific/Saipan": "Pacific/Guam",
  "Europe/Dublin": "Europe/London",
  "Europe/Lisbon": "Europe/London",
  "GB": "Europe/London",
  "Europe/Berlin": "Europe/Paris",
  "Europe/Rome": "Europe/Paris",
  "Europe/Madrid": "Europe/Paris",
  "Europe/Amsterdam": "Europe/Paris",
  "Europe/Helsinki": "Europe/Bucharest",
  "Europe/Athens": "Europe/Bucharest",
  "Europe/Kyiv": "Europe/Bucharest",
  "Africa/Casablanca": "Africa/Lagos",
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Hong_Kong": "Asia/Shanghai",
  "Asia/Singapore": "Asia/Shanghai",
  "Australia/Melbourne": "Australia/Sydney",
  "Australia/Brisbane": "Australia/Sydney",
};

function serverTimezoneMatch(zone) {
  const want = String(zone || "");
  if (!want) return null;
  const direct = SERVER_TIMEZONE_OPTIONS.find((row) => row[1] === want);
  if (direct) return { group: direct[0], value: direct[1], label: direct[2] };
  const aliased = SERVER_TIMEZONE_ALIASES[want];
  if (!aliased) return null;
  const row = SERVER_TIMEZONE_OPTIONS.find((entry) => entry[1] === aliased);
  if (!row) return null;
  return { group: row[0], value: row[1], label: row[2] };
}

function serverTimezoneLabel(zone) {
  const match = serverTimezoneMatch(zone);
  if (match) return match.label;
  return String(zone || "").replace(/_/g, " ");
}

function fillServerSettingsTimezones() {
  const select = document.getElementById("server-settings-timezone");
  if (!select) return;
  serverSettingsTimezoneSyncing = true;
  select.replaceChildren();
  const blank = document.createElement("option");
  blank.value = "";
  blank.textContent = "Select…";
  select.appendChild(blank);
  let currentGroup = null;
  let groupEl = null;
  SERVER_TIMEZONE_OPTIONS.forEach((row) => {
    if (!groupEl || currentGroup !== row[0]) {
      currentGroup = row[0];
      groupEl = document.createElement("optgroup");
      groupEl.label = currentGroup;
      select.appendChild(groupEl);
    }
    const option = document.createElement("option");
    option.value = row[1];
    option.textContent = row[2];
    groupEl.appendChild(option);
  });
  serverSettingsTimezoneSyncing = false;
}

function savedServerSettingsTimezone() {
  if (currentServerData && currentServerId && typeof currentServerData.timezone === "string") {
    return currentServerData.timezone;
  }
  return (serverList.find(s => s.id === currentServerId) || {}).timezone || "";
}

function setServerSettingsTimezoneStatus(text) {
  const status = document.getElementById("server-settings-timezone-status");
  if (!status) return;
  status.hidden = !text;
  status.textContent = text || "";
}

function syncServerSettingsTimezone(zone) {
  fillServerSettingsTimezones();
  const select = document.getElementById("server-settings-timezone");
  if (!select) return;
  const next = zone || "";
  const match = serverTimezoneMatch(next);
  const shown = (match && match.value) || next;
  serverSettingsTimezoneSyncing = true;
  if (shown && !Array.from(select.options).some((option) => option.value === shown)) {
    const extra = document.createElement("option");
    extra.value = shown;
    extra.textContent = serverTimezoneLabel(shown);
    select.appendChild(extra);
  }
  select.value = shown;
  serverSettingsTimezoneSyncing = false;
  setServerSettingsTimezoneStatus("");
}

function serverSettingsApiError(data, fallback) {
  if (data && typeof data.detail === "string") return data.detail;
  if (data && Array.isArray(data.detail) && data.detail[0]) {
    return data.detail[0].msg || data.detail[0].detail || fallback;
  }
  return fallback;
}

async function saveServerSettingsTimezone(zone) {
  if (serverSettingsTimezoneSyncing || serverSettingsTimezoneSaving) return;
  if (!currentServerId) return;
  if (!canUpdateServer()) {
    setServerSettingsTimezoneStatus("You do not have permission to update this server.");
    syncServerSettingsTimezone(savedServerSettingsTimezone());
    return;
  }
  const next = (zone || "").trim();
  const saved = savedServerSettingsTimezone();
  const savedMatch = serverTimezoneMatch(saved);
  const savedCanonical = (savedMatch && savedMatch.value) || saved;
  if (next === savedCanonical) return;
  serverSettingsTimezoneSaving = true;
  setServerSettingsTimezoneStatus("");
  try {
    const response = await fetch(`https://${serverAddress}/update_server_timezone`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ server_id: currentServerId, timezone: next })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(serverSettingsApiError(data, "Could not save the timezone."));
    if (typeof applyServerTimezone === "function") applyServerTimezone(currentServerId, data.timezone || next);
  } catch (err) {
    setServerSettingsTimezoneStatus(err.message || "Could not save the timezone.");
    syncServerSettingsTimezone(savedServerSettingsTimezone());
  } finally {
    serverSettingsTimezoneSaving = false;
  }
}

const SERVER_NOTIFICATIONS = { all: true, mentions: true };
const SERVER_NOTIFICATIONS_DEFAULT = "mentions";

function savedServerSettingsNotifications() {
  if (currentServerData && currentServerId && typeof currentServerData.default_notifications === "string") {
    const kind = currentServerData.default_notifications;
    if (SERVER_NOTIFICATIONS[kind]) return kind;
  }
  const meta = serverList.find(s => s.id === currentServerId) || {};
  if (SERVER_NOTIFICATIONS[meta.default_notifications]) return meta.default_notifications;
  return SERVER_NOTIFICATIONS_DEFAULT;
}

function setServerSettingsNotifyStatus(text) {
  const status = document.getElementById("server-settings-notify-status");
  if (!status) return;
  status.hidden = !text;
  status.textContent = text || "";
}

function syncServerSettingsNotifications(kind) {
  const next = SERVER_NOTIFICATIONS[kind] ? kind : SERVER_NOTIFICATIONS_DEFAULT;
  const list = document.getElementById("server-settings-notify");
  if (!list) return;
  list.querySelectorAll("[data-notify]").forEach((row) => {
    const on = row.getAttribute("data-notify") === next;
    row.classList.toggle("is-on", on);
    row.setAttribute("aria-checked", on ? "true" : "false");
    row.setAttribute("role", "radio");
  });
  setServerSettingsNotifyStatus("");
}

async function saveServerSettingsNotifications(kind) {
  if (!currentServerId || !canUpdateServer()) return;
  const next = (kind || "").trim().toLowerCase();
  if (!SERVER_NOTIFICATIONS[next]) {
    setServerSettingsNotifyStatus("Pick All Messages or Only @mentions.");
    syncServerSettingsNotifications(savedServerSettingsNotifications());
    return;
  }
  if (next === savedServerSettingsNotifications()) return;
  const list = document.getElementById("server-settings-notify");
  if (list) list.querySelectorAll("[data-notify]").forEach((row) => { row.disabled = true; });
  setServerSettingsNotifyStatus("");
  try {
    const response = await fetch(`https://${serverAddress}/update_server_notifications`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ server_id: currentServerId, default_notifications: next })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Could not save the default notifications.");
    if (typeof applyServerNotifications === "function") {
      applyServerNotifications(currentServerId, data.default_notifications || next);
    }
  } catch (err) {
    setServerSettingsNotifyStatus(err.message || "Could not save the default notifications.");
    syncServerSettingsNotifications(savedServerSettingsNotifications());
  } finally {
    if (list) list.querySelectorAll("[data-notify]").forEach((row) => { row.disabled = false; });
  }
}

async function saveServerSettingsType(kind) {
  if (!currentServerId || !canUpdateServer()) return;
  const next = (kind || "").trim().toLowerCase();
  if (next && !SERVER_TYPES[next]) {
    setServerSettingsTypeStatus("That is not a server type.");
    syncServerSettingsType(savedServerSettingsType());
    return;
  }
  if (next === savedServerSettingsType()) return;
  const select = document.getElementById("server-settings-type");
  if (select) select.disabled = true;
  setServerSettingsTypeStatus("");
  try {
    const response = await fetch(`https://${serverAddress}/update_server_type`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ server_id: currentServerId, server_type: next })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Could not save the server type.");
    if (typeof applyServerType === "function") applyServerType(currentServerId, data.server_type || next);
  } catch (err) {
    setServerSettingsTypeStatus(err.message || "Could not save the server type.");
    syncServerSettingsType(savedServerSettingsType());
  } finally {
    if (select) select.disabled = false;
  }
}

function paintServerPublicListing() {
  if (typeof paintServerPrivacyPage === "function") paintServerPrivacyPage();
}

function openServerSettings() {
  if (!currentServerId || !canOpenServerSettings()) return;
  if (typeof closeChannelSettingsChrome === "function") closeChannelSettingsChrome();
  if (typeof closeSettingsChrome === "function") closeSettingsChrome();
  if (typeof closeProfileChrome === "function" && !closeProfileChrome()) return;
  if (typeof closeContextMenu === "function") closeContextMenu();

  isServerSettingsOpen = true;
  paintServerSettingsAccess();
  if (typeof resetServerRolesDraft === "function") resetServerRolesDraft();
  if (typeof showServerSettingsTab === "function") {
    showServerSettingsTab(defaultServerSettingsTab());
  }
  const name = currentServerSettingsName();
  const label = document.getElementById("server-settings-index-label");
  if (label) label.textContent = name;
  syncServerSettingsName(name);
  syncServerSettingsAbout(savedServerSettingsAbout());
  syncServerSettingsUrl(savedServerSettingsUrl());
  syncServerSettingsType(savedServerSettingsType());
  paintServerPublicListing();
  if (typeof paintServerListingTags === "function") paintServerListingTags();
  syncServerSettingsTimezone(savedServerSettingsTimezone());
  syncServerSettingsNotifications(savedServerSettingsNotifications());
  setServerSettingsAvatarStatus("");
  setServerSettingsBannerStatus("");
  paintServerSettingsAvatar();
  paintServerSettingsBanner();

  const overlay = document.getElementById("server-settings-overlay");
  if (overlay) overlay.hidden = false;
  autosizeServerSettingsAbout();
  if (typeof refreshAttentionGifs === "function") refreshAttentionGifs();
}

function closeServerSettingsChrome() {
  if (typeof isServerCustomSectionsOpen !== "undefined" && isServerCustomSectionsOpen && typeof serverCustomDirty !== "undefined" && serverCustomDirty) {
    if (!window.confirm("Discard section changes?")) return false;
  }
  if (typeof hideServerCustomSectionsChrome === "function") hideServerCustomSectionsChrome();
  if (typeof serverCustomDirty !== "undefined") serverCustomDirty = false;
  isServerSettingsOpen = false;
  if (typeof closeGraphicMaterial === "function") closeGraphicMaterial();
  if (typeof closeEditApplication === "function") closeEditApplication();
  const overlay = document.getElementById("server-settings-overlay");
  if (overlay) overlay.hidden = true;
  if (typeof refreshAttentionGifs === "function") refreshAttentionGifs();
  const input = document.getElementById("server-settings-avatar-file");
  if (input) input.value = "";
  const bannerFile = document.getElementById("server-settings-banner-file");
  if (bannerFile) bannerFile.value = "";
  setServerSettingsAvatarStatus("");
  setServerSettingsBannerStatus("");
  cancelServerSettingsName();
  cancelServerSettingsAbout();
  cancelServerSettingsUrl();
}

document.getElementById("server-settings-close").addEventListener("click", () => {
  if (typeof isServerCustomSectionsOpen !== "undefined" && isServerCustomSectionsOpen) {
    if (typeof leaveServerCustomSections === "function") leaveServerCustomSections();
    return;
  }
  closeServerSettingsChrome();
});

document.getElementById("server-settings-avatar-upload").addEventListener("click", () => {
  if (!canUpdateServer()) return;
  const input = document.getElementById("server-settings-avatar-file");
  if (input) input.click();
});

document.getElementById("server-settings-avatar-file").addEventListener("change", (e) => {
  const file = e.target.files && e.target.files[0];
  if (file) uploadServerSettingsAvatar(file);
});

document.getElementById("server-settings-avatar-remove").addEventListener("click", () => {
  removeServerSettingsAvatar();
});

document.getElementById("server-settings-banner-upload").addEventListener("click", () => {
  if (!canUpdateServer()) return;
  const input = document.getElementById("server-settings-banner-file");
  if (input) input.click();
});

document.getElementById("server-settings-banner-file").addEventListener("change", (e) => {
  const file = e.target.files && e.target.files[0];
  if (file) uploadServerSettingsBanner(file);
});

document.getElementById("server-settings-banner-color-btn").addEventListener("click", () => {
  if (!canUpdateServer()) return;
  const current = currentServerBanner();
  syncServerSettingsBannerColorInputs(current.banner_color || defaultServerBannerColor());
  const native = document.getElementById("server-settings-banner-native");
  if (native) native.click();
});

document.getElementById("server-settings-banner-native").addEventListener("change", (e) => {
  saveServerSettingsBannerColor(e.target.value);
});

document.getElementById("server-settings-banner-color").addEventListener("input", (e) => {
  const preview = document.getElementById("server-settings-banner");
  if (preview) {
    preview.style.backgroundImage = "";
    preview.style.backgroundColor = e.target.value;
  }
  const hex = document.getElementById("server-settings-banner-hex");
  if (hex) hex.value = e.target.value.toLowerCase();
  const native = document.getElementById("server-settings-banner-native");
  if (native) native.value = e.target.value;
});

document.getElementById("server-settings-banner-color").addEventListener("change", (e) => {
  saveServerSettingsBannerColor(e.target.value);
});

document.getElementById("server-settings-banner-hex").addEventListener("change", (e) => {
  const clean = (typeof appearanceHex === "function" && appearanceHex(e.target.value)) || "";
  if (!clean) {
    setServerSettingsBannerStatus("Use a hex color like #8b5cf6.");
    syncServerSettingsBannerColorInputs(currentServerBanner().banner_color || defaultServerBannerColor());
    return;
  }
  syncServerSettingsBannerColorInputs(clean);
  saveServerSettingsBannerColor(clean);
});

document.getElementById("server-settings-banner-remove").addEventListener("click", () => {
  removeServerSettingsBanner();
});

document.getElementById("server-settings-name").addEventListener("input", () => {
  setServerSettingsNameStatus("");
  paintServerSettingsNameActions();
});

document.getElementById("server-settings-name").addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  e.preventDefault();
  confirmServerSettingsName();
});

document.getElementById("server-settings-name-confirm").addEventListener("click", () => {
  confirmServerSettingsName();
});

document.getElementById("server-settings-name-cancel").addEventListener("click", () => {
  cancelServerSettingsName();
});

document.getElementById("server-settings-about").addEventListener("input", () => {
  setServerSettingsAboutStatus("");
  paintServerSettingsAboutActions();
  autosizeServerSettingsAbout();
});

document.getElementById("server-settings-about-confirm").addEventListener("click", () => {
  confirmServerSettingsAbout();
});

document.getElementById("server-settings-about-cancel").addEventListener("click", () => {
  cancelServerSettingsAbout();
});

document.getElementById("server-settings-url").addEventListener("input", (e) => {
  const input = e.target;
  const cleaned = cleanServerSettingsSlug(input.value).slice(0, SERVER_SLUG_MAX);
  if (input.value !== cleaned) input.value = cleaned;
  setServerSettingsUrlStatus("");
  paintServerSettingsUrlActions();
});

document.getElementById("server-settings-url").addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  e.preventDefault();
  confirmServerSettingsUrl();
});

document.getElementById("server-settings-url-confirm").addEventListener("click", () => {
  confirmServerSettingsUrl();
});

document.getElementById("server-settings-url-cancel").addEventListener("click", () => {
  cancelServerSettingsUrl();
});

document.getElementById("server-settings-type").addEventListener("change", (e) => {
  saveServerSettingsType(e.target.value);
});

document.getElementById("server-settings-timezone").addEventListener("change", (e) => {
  if (serverSettingsTimezoneSyncing || serverSettingsTimezoneSaving) return;
  saveServerSettingsTimezone(e.target.value);
});

document.getElementById("server-settings-notify").addEventListener("click", (e) => {
  const row = e.target.closest("[data-notify]");
  if (!row || !document.getElementById("server-settings-notify").contains(row)) return;
  syncServerSettingsNotifications(row.getAttribute("data-notify"));
  saveServerSettingsNotifications(row.getAttribute("data-notify"));
});

document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  const graphic = document.getElementById("graphic-material-overlay");
  if (graphic && !graphic.hidden) return;
  const application = document.getElementById("edit-application-overlay");
  if (application && !application.hidden) return;
  const webhookEdit = document.getElementById("webhook-edit-overlay");
  if (webhookEdit && !webhookEdit.hidden) return;
  const webhookDelete = document.getElementById("webhook-delete-overlay");
  if (webhookDelete && !webhookDelete.hidden) return;
  const palette = document.getElementById("gradient-palette-overlay");
  if (palette && !palette.hidden) return;
  const customSettings = document.getElementById("server-custom-settings-overlay");
  if (customSettings && !customSettings.hidden) {
    if (typeof closeServerCustomSettings === "function") closeServerCustomSettings();
    return;
  }
  const customCreate = document.getElementById("server-custom-create-overlay");
  if (customCreate && !customCreate.hidden) {
    if (typeof closeServerCustomCreate === "function") closeServerCustomCreate();
    return;
  }
  if (!isServerSettingsOpen) return;
  if (typeof activeMenuEl !== "undefined" && activeMenuEl) return;
  if (typeof isServerCustomSectionsOpen !== "undefined" && isServerCustomSectionsOpen) {
    if (typeof leaveServerCustomSections === "function") leaveServerCustomSections();
    return;
  }
  closeServerSettingsChrome();
});
