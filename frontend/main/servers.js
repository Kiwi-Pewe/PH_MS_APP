// ==================================================================
// servers.js - Server rail, opening a server, its sidebar, channel selection.
// ==================================================================

function channelTypeIcon(channelType) {
  const kind = String(channelType || "").toLowerCase();
  if (kind === "voice") return "\u{1F50A}";
  if (kind === "forums") return "\u{1F5C2}";
  if (kind === "announcements") return "\u{1F4E2}";
  if (kind === "doc") return "\u{1F4C4}";
  if (kind === "lists") return "\u2611";
  if (kind === "media") return "\u{1F5BC}";
  if (kind === "events") return "\u{1F4C5}";
  if (kind === "scheduling") return "\u{1F552}";
  if (kind === "docs") return "\u{1F4D5}";
  if (kind === "groups") return "\u{1F465}";
  if (kind === "tournaments") return "\u{1F3C6}";
  if (kind === "watchparty") return "\u{1F3A6}";
  return "#";
}

function channelTypeSidebarLabel(channelType) {
  const kind = String(channelType || "").toLowerCase();
  if (kind === "voice") return "Voice Channel";
  if (kind === "forums") return "Forums Channel";
  if (kind === "announcements") return "Announcements Channel";
  if (kind === "doc") return "Wallpaper Channel";
  if (kind === "lists") return "Lists Channel";
  if (kind === "media") return "Media Channel";
  if (kind === "events") return "Events Channel";
  if (kind === "scheduling") return "Scheduling Channel";
  if (kind === "docs") return "Docs Channel";
  if (kind === "groups") return "Groups Channel";
  if (kind === "tournaments") return "Tournaments Channel";
  if (kind === "watchparty") return "Watch Party Channel";
  return "Text Channel";
}

function applyServerList(servers, skipNotify) {
  serverList = servers || [];
  renderServerList();
  if (skipNotify) return;
  if (typeof loadServerNotifyPrefs === "function") {
    serverList.forEach((server) => {
      if (server && server.id) loadServerNotifyPrefs(server.id).catch(() => {});
    });
  }
  if (typeof loadChannelNotifyPrefs === "function") {
    serverList.forEach((server) => {
      if (server && server.id) loadChannelNotifyPrefs(server.id).catch(() => {});
    });
  }
}

async function loadServers() {
  try {
    const response = await fetch(`https://${serverAddress}/get_servers`, { credentials: "include" });
    if (!response.ok) return;
    const data = await response.json();
    applyServerList(data.servers || []);
  } catch (e) { /* leave last render in place */ }
}

function renderServerList() {
  const container = document.getElementById("server-list");
  container.innerHTML = "";
  serverList.forEach(server => {
    const wrap = document.createElement("div");
    wrap.className = "server-icon-wrap";
    wrap.dataset.serverId = server.id;
    wrap.dataset.dndKind = "server";

    const pill = document.createElement("span");
    pill.className = "rail-unread-pill";
    wrap.appendChild(pill);

    const icon = document.createElement("div");
    icon.className = "rail-icon server-icon" + (selectedRailIcon === server.id ? " active" : "");
    icon.title = server.name;
    icon.dataset.serverId = server.id;
    paintRailServerIcon(icon, server);
    icon.addEventListener("click", (e) => {
      if (typeof serverDndConsumeClick === "function" && serverDndConsumeClick()) return;
      openServer(server.id, icon);
    });
    icon.addEventListener("contextmenu", (e) => showServerContextMenu(e, server));

    const badge = document.createElement("span");
    badge.className = "icon-badge";
    icon.appendChild(badge);
    wrap.appendChild(icon);
    if (typeof decorateRailIcon === "function") decorateRailIcon(wrap, server);
    if (typeof bindServerRailDrag === "function") bindServerRailDrag(wrap, server);
    container.appendChild(wrap);
  });
}

function paintRailServerIcon(icon, server) {
  if (!icon) return;
  const badge = icon.querySelector(".icon-badge");
  icon.querySelectorAll(".server-icon-img").forEach(el => el.remove());
  [...icon.childNodes].forEach(node => {
    if (node.nodeType === 3) node.remove();
  });
  const url = server && server.icon_url;
  if (url) {
    icon.classList.add("has-icon");
    const img = document.createElement("img");
    img.className = "server-icon-img";
    img.alt = "";
    if (typeof bindAttentionGif === "function" && typeof isGifSrc === "function" && isGifSrc(url)) {
      bindAttentionGif(img, {
        live: url,
        still: (typeof iconStillOf === "function" ? iconStillOf(server) : "") || (typeof stillUrlFromGif === "function" ? stillUrlFromGif(url) : ""),
        kind: "server-icon",
        serverId: (server && server.id) || icon.getAttribute("data-server-id") || "",
        host: icon
      });
    } else {
      img.src = url;
    }
    icon.insertBefore(img, icon.firstChild);
  } else {
    icon.classList.remove("has-icon");
    const name = (server && server.name) || icon.title || "";
    icon.insertBefore(document.createTextNode(serverAvatarLetters(name)), badge || null);
  }
}

function applyServerIcon(serverId, iconUrl, stillUrl) {
  const nextStill = stillUrl || (typeof stillUrlFromGif === "function" ? stillUrlFromGif(iconUrl) : "");
  const meta = serverList.find(s => s.id === serverId);
  if (meta) {
    meta.icon_url = iconUrl || "";
    meta.icon_still_url = nextStill;
  }
  if (currentServerData && currentServerId === serverId) {
    currentServerData.icon_url = iconUrl || "";
    currentServerData.icon_still_url = nextStill;
  }
  const icon = document.querySelector(`.rail-icon.server-icon[data-server-id="${serverId}"]`);
  if (icon) {
    paintRailServerIcon(icon, {
      id: serverId,
      name: (meta && meta.name) || icon.title,
      icon_url: iconUrl || "",
      icon_still_url: nextStill
    });
  }
  if (typeof paintServerSettingsAvatar === "function") paintServerSettingsAvatar();
}

function paintServerSidebarBanner(server) {
  const view = document.getElementById("server-sidebar-view");
  const strip = document.getElementById("server-sidebar-banner");
  if (!view || !strip) return;
  const url = (server && server.banner_url) || "";
  const color = (server && server.banner_color) || "";
  const still = (typeof bannerStillOf === "function" ? bannerStillOf(server) : "") || (typeof stillUrlFromGif === "function" ? stillUrlFromGif(url) : "");
  if (typeof paintGifBannerStrip === "function") {
    paintGifBannerStrip(strip, url, color, still);
  } else {
    strip.style.backgroundImage = url ? "url(" + JSON.stringify(url) + ")" : "";
    strip.style.backgroundColor = (!url && color) ? color : "";
  }
  view.classList.toggle("has-banner", !!(url || color));
}

function applyServerName(serverId, name) {
  const next = name || "";
  const meta = serverList.find(s => s.id === serverId);
  if (meta) meta.name = next;
  const icon = document.querySelector(`.rail-icon.server-icon[data-server-id="${serverId}"]`);
  if (icon) {
    icon.title = next;
    paintRailServerIcon(icon, {
      id: serverId,
      name: next,
      icon_url: (meta && meta.icon_url) || "",
      icon_still_url: (meta && meta.icon_still_url) || ""
    });
  }
  if (currentServerId === serverId) {
    const sidebar = document.getElementById("server-sidebar-name");
    if (sidebar) sidebar.textContent = next;
    const label = document.getElementById("server-settings-index-label");
    if (label) label.textContent = next;
    if (typeof paintServerSettingsAvatar === "function") paintServerSettingsAvatar();
  }
  if (typeof syncServerSettingsName === "function") syncServerSettingsName(next);
}

function applyServerAbout(serverId, about) {
  const next = about || "";
  const meta = serverList.find(s => s.id === serverId);
  if (meta) meta.about = next;
  if (currentServerData && currentServerId === serverId) {
    currentServerData.about = next;
  }
  if (typeof syncServerSettingsAbout === "function") syncServerSettingsAbout(next);
}

function applyServerTimezone(serverId, zone) {
  const next = zone || "";
  const meta = serverList.find(s => s && String(s.id) === String(serverId));
  if (meta) meta.timezone = next;
  if (currentServerData && String(currentServerId) === String(serverId)) {
    currentServerData.timezone = next;
  }
  if (typeof syncServerSettingsTimezone === "function") syncServerSettingsTimezone(next);
  const overview = document.getElementById("server-overview");
  if (overview && overview.style.display !== "none" && typeof overviewPaintTimezone === "function") {
    overviewPaintTimezone();
  }
  if (currentChannelType === "events" && typeof renderCalendar === "function") renderCalendar();
}

function applyServerNotifications(serverId, kind) {
  const next = kind || "mentions";
  const meta = serverList.find(s => s.id === serverId);
  if (meta) meta.default_notifications = next;
  if (currentServerData && currentServerId === serverId) {
    currentServerData.default_notifications = next;
  }
  if (typeof syncServerSettingsNotifications === "function") syncServerSettingsNotifications(next);
}

function applyServerType(serverId, kind) {
  const next = kind || "";
  const meta = serverList.find(s => s.id === serverId);
  if (meta) meta.server_type = next;
  if (currentServerData && currentServerId === serverId) {
    currentServerData.server_type = next;
  }
  if (typeof syncServerSettingsType === "function") syncServerSettingsType(next);
  if (typeof paintServerListingTags === "function") paintServerListingTags();
}

function applyServerTags(serverId, tags) {
  const next = Array.isArray(tags) ? tags.slice() : [];
  const meta = serverList.find(s => s.id === serverId);
  if (meta) meta.tags = next;
  if (currentServerData && currentServerId === serverId) {
    currentServerData.tags = next;
  }
  if (typeof paintServerListingTags === "function") paintServerListingTags();
}

function applyServerUrl(serverId, slug) {
  const next = slug || "";
  const meta = serverList.find(s => s.id === serverId);
  if (meta) meta.url_slug = next;
  if (currentServerData && currentServerId === serverId) {
    currentServerData.url_slug = next;
  }
  if (typeof syncServerSettingsUrl === "function") syncServerSettingsUrl(next);
}

function applyServerBanner(serverId, banner) {
  const url = (banner && banner.banner_url) || "";
  const color = (banner && banner.banner_color) || "";
  const still = (banner && banner.banner_still_url) || (typeof stillUrlFromGif === "function" ? stillUrlFromGif(url) : "");
  const meta = serverList.find(s => s.id === serverId);
  if (meta) {
    meta.banner_url = url;
    meta.banner_still_url = still;
    meta.banner_color = color;
  }
  if (currentServerData && currentServerId === serverId) {
    currentServerData.banner_url = url;
    currentServerData.banner_still_url = still;
    currentServerData.banner_color = color;
    paintServerSidebarBanner(currentServerData);
  }
  if (typeof paintServerSettingsBanner === "function") paintServerSettingsBanner();
}

function selectRailIcon(id, iconEl) {
  selectedRailIcon = id == null || id === "" ? null : id;
  document.querySelectorAll(".rail-icon").forEach(i => i.classList.remove("active"));
  if (selectedRailIcon == null) {
    if (typeof refreshAttentionGifs === "function") refreshAttentionGifs();
    return;
  }
  const el = iconEl || (selectedRailIcon === "home"
    ? document.getElementById("home-icon")
    : document.querySelector(`.rail-icon.server-icon[data-server-id="${CSS.escape(String(selectedRailIcon))}"]`));
  if (el) el.classList.add("active");
  if (typeof refreshAttentionGifs === "function") refreshAttentionGifs();
}

function findChannelInServer(data, channelId) {
  if (!data || !data.categories || channelId == null) return null;
  for (const category of data.categories) {
    const hit = (category.channels || []).find((row) => Number(row.id) === Number(channelId) && channelVisibleInSidebar(row));
    if (hit) return hit;
  }
  return null;
}

function storeServerPlace(serverId, data) {
  if (typeof placeCache === "undefined" || !serverId || !data) return;
  const key = String(serverId);
  const prev = placeCache.servers[key];
  if (!prev) {
    placeCache.servers[key] = data;
    return;
  }
  const next = Object.assign({}, prev, data);
  if (data.members == null && prev.members) next.members = prev.members;
  if (data.roles == null && prev.roles) next.roles = prev.roles;
  if (data.voice == null && prev.voice) next.voice = prev.voice;
  if (data.land == null && prev.land) next.land = prev.land;
  if (data.overview_posts == null && prev.overview_posts) next.overview_posts = prev.overview_posts;
  placeCache.servers[key] = next;
}

function applyServerContents(serverId, data, opts) {
  opts = opts || {};
  currentServerId = serverId;
  currentServerOwnerId = data.owner;
  currentServerPerms = data.permissions || {};
  currentServerHighestRole = data.highest_role || null;
  currentServerTimeoutUntil = data.timeout_until || null;
  if (typeof paintServerSettingsAccess === "function") paintServerSettingsAccess();
  if (typeof paintServerTimeoutLock === "function") paintServerTimeoutLock();
  currentServerData = data;
  const listed = (typeof serverList !== "undefined" ? serverList : []).find((row) => row && String(row.id) === String(serverId));
  if (listed && data.icon_url) listed.icon_url = data.icon_url;
  if (listed && data.icon_still_url) listed.icon_still_url = data.icon_still_url;
  if (listed && !data.icon_url && listed.icon_url) currentServerData.icon_url = listed.icon_url;
  if (listed && !data.icon_still_url && listed.icon_still_url) currentServerData.icon_still_url = listed.icon_still_url;
  if (listed && data.url_slug) listed.url_slug = data.url_slug;
  if (listed && !data.url_slug && listed.url_slug) currentServerData.url_slug = listed.url_slug;
  const nameEl = document.getElementById("server-sidebar-name");
  if (nameEl) nameEl.textContent = (listed && listed.name) || data.name || "";
  paintServerSidebarBanner({
    banner_url: data.banner_url || (listed && listed.banner_url) || "",
    banner_still_url: data.banner_still_url || (listed && listed.banner_still_url) || "",
    banner_color: data.banner_color || (listed && listed.banner_color) || ""
  });
  if (data.categories && !opts.keepSidebar) renderServerSidebar(data);
  if (typeof paintServerSectionMembersRow === "function") paintServerSectionMembersRow();
  if (typeof paintServerMembersChannelListToggle === "function") paintServerMembersChannelListToggle();
  if (typeof paintServerSectionApplicationsRow === "function") paintServerSectionApplicationsRow();
  if (typeof applyServerCustomSections === "function") applyServerCustomSections(serverId, data.custom_sections || []);
}

function mapChannelHistory(messages) {
  return (messages || []).map((msg) => {
    const mapped = {
      id: msg.id,
      chatKind: "channel",
      isMine: !msg.is_webhook && !msg.webhook_id && msg.sender_id === myUserId,
      senderId: msg.sender_id,
      isWebhook: !!msg.is_webhook || !!msg.webhook_id,
      username: msg.username,
      nickname: msg.nickname || "",
      content: msg.content,
      attachment: typeof parseAttachment === "function" ? parseAttachment(msg.attachment) : msg.attachment,
      time: parseUtcTimestamp(msg.timestamp),
      edited: !!msg.edited,
      reactions: applyReactionMe(msg.reactions || []),
      avatar: msg.avatar || null,
      nameRole: msg.name_role || null,
      permaban: !!msg.permaban
    };
    if (typeof takeMessageAvatar === "function") takeMessageAvatar(mapped, msg);
    return typeof applyMentionFields === "function" ? applyMentionFields(mapped, msg) : mapped;
  });
}

function showServerChannelShell() {
  if (typeof hideChannelSurfaces === "function") hideChannelSurfaces();
  const overview = document.getElementById("server-overview");
  if (overview) overview.style.display = "none";
  const body = document.getElementById("channel-body");
  const messages = document.getElementById("channel-messages");
  const empty = document.getElementById("channel-empty");
  const composer = document.getElementById("channel-composer");
  if (body) body.style.display = "flex";
  if (composer) composer.style.display = "block";
  if (empty) empty.style.display = "none";
  if (messages) {
    messages.style.display = "block";
    fillPlaceHold(messages, 6);
  }
}

async function applyOpenServerLand(serverId, data, token) {
  const sameServer = String(currentServerId) === String(serverId);
  const keepSidebar = sameServer && !!document.querySelector("#category-list .channel-row");
  const keepMembers = sameServer && !!document.querySelector("#member-list-body .member-row");
  applyServerContents(serverId, data, { keepSidebar });
  if (typeof applyServerMembers === "function") applyServerMembers(serverId, data.members || [], { keepRows: keepMembers });
  if (typeof applyMentionRolesFromApi === "function") applyMentionRolesFromApi(data.roles || []);
  if (typeof applyVoiceRoster === "function" && data.voice) applyVoiceRoster(data.voice);
  const land = data.land || {};
  if (land.kind === "overview") {
    if (typeof openServerOverview === "function") {
      await openServerOverview({
        members: data.members || [],
        roles: data.roles || [],
        posts: data.overview_posts || []
      });
    } else showNoChannelSelected();
    return;
  }
  const wanted = land.channel_id || data.last_channel_id;
  const channel = findChannelInServer(data, wanted) || firstVisibleSidebarChannel();
  if (!channel) {
    showNoChannelSelected();
    return;
  }
  const messages = Array.isArray(land.messages) ? land.messages : null;
  if (messages && Number(currentChannelId) === Number(channel.id)) {
    currentChannelMessages = mapChannelHistory(messages);
    if (currentChannelMessages.length < 25) channelHasMoreHistory = false;
    if (typeof rememberPlaceMessages === "function") rememberPlaceMessages("channel", channel.id, currentChannelMessages);
    renderChannelMessages({ preserveScroll: true });
    return;
  }
  await selectChannel(channel, null, { keepPlace: true, token, messages });
}

async function openServer(serverId, iconEl, channelId, preload) {
  selectRailIcon(serverId, iconEl);
  if (typeof leaveDocIfNeeded === "function" && !(await leaveDocIfNeeded())) return;
  if (typeof closeProfileChrome === "function" && !closeProfileChrome()) return;

  const listed = (typeof serverList !== "undefined" ? serverList : []).find((row) => row && String(row.id) === String(serverId));
  const readyData = preload && preload.categories ? preload : null;
  const cached = readyData || (typeof placeCache !== "undefined" ? placeCache.servers[String(serverId)] : null);
  const hasMemberCache = !!(cached && Array.isArray(cached.members) && cached.members.length);
  const token = beginPlace({
    settings: true,
    serverSettings: true,
    channelSettings: true,
    sidebar: "server",
    view: "channel",
    topbar: "messages",
    titleEl: "channel-header-title",
    title: (listed && listed.name) || (cached && cached.name) || "",
    members: !hasMemberCache
  });
  currentServerId = serverId;
  const slug = (cached && cached.url_slug) || (listed && listed.url_slug) || "";
  if (typeof setAppAddress === "function") {
    if (slug) setAppAddress("/" + slug);
    else setAppAddress("/server/" + encodeURIComponent(serverId));
  }
  const nameEl = document.getElementById("server-sidebar-name");
  if (nameEl) nameEl.textContent = (listed && listed.name) || (cached && cached.name) || "";
  paintServerSidebarBanner({
    banner_url: (cached && cached.banner_url) || (listed && listed.banner_url) || "",
    banner_still_url: (cached && cached.banner_still_url) || (listed && listed.banner_still_url) || "",
    banner_color: (cached && cached.banner_color) || (listed && listed.banner_color) || ""
  });
  if (cached && cached.categories) applyServerContents(serverId, cached);
  else fillPlaceHold(document.getElementById("category-list"), 8);
  if (cached && Array.isArray(cached.members) && typeof applyServerMembers === "function") {
    applyServerMembers(serverId, cached.members);
  } else {
    fillPlaceHold(document.getElementById("member-list-body"), 6);
  }
  if (cached && cached.land && cached.land.kind === "channel" && Array.isArray(cached.land.messages) && cached.land.messages.length) {
    const cachedChannel = findChannelInServer(cached, channelId || cached.land.channel_id || cached.last_channel_id);
    if (cachedChannel) selectChannel(cachedChannel, null, { keepPlace: true, token, messages: cached.land.messages });
    else showServerChannelShell();
  } else {
    showServerChannelShell();
  }

  if (readyData) {
    storeServerPlace(serverId, readyData);
    await applyOpenServerLand(serverId, readyData, token);
    if (typeof syncAppAddress === "function") syncAppAddress();
    return;
  }

  let data;
  try {
    let path = `https://${serverAddress}/get_server_contents/${encodeURIComponent(serverId)}?land=1`;
    if (channelId) path += `&land_channel_id=${encodeURIComponent(channelId)}`;
    const response = await fetch(path, { credentials: "include" });
    if (!response.ok) return;
    data = await response.json();
  } catch (e) {
    return;
  }
  if (!placeIsCurrent(token)) return;
  storeServerPlace(serverId, data);
  await applyOpenServerLand(serverId, data, token);
  if (typeof syncAppAddress === "function") syncAppAddress();
}

async function refreshServerContentsSoft() {
  if (!currentServerId) return null;
  try {
    const response = await fetch(`https://${serverAddress}/get_server_contents/${currentServerId}`, { credentials: "include" });
    if (!response.ok) return null;
    const data = await response.json();
    currentServerOwnerId = data.owner;
    currentServerPerms = data.permissions || {};
    currentServerHighestRole = data.highest_role || null;
    currentServerTimeoutUntil = data.timeout_until || null;
    currentServerData = data;
    if (typeof paintServerSettingsAccess === "function") paintServerSettingsAccess();
    if (typeof paintServerTimeoutLock === "function") paintServerTimeoutLock();
    if (typeof afterServerStructureChange === "function") afterServerStructureChange();
    else renderServerSidebar(data);
    if (typeof paintChatAccess === "function") paintChatAccess();
    if (typeof renderMemberList === "function" && typeof memberListScope !== "undefined" && memberListScope === "server") renderMemberList();
    storeServerPlace(currentServerId, data);
    return data;
  } catch (e) {
    return null;
  }
}

function collapsedCategoryKey() {
  return String(typeof myUserId !== "undefined" ? myUserId : "0") + ":" + String(currentServerId || "0");
}

function readCollapsedCategories() {
  try {
    const store = JSON.parse(localStorage.getItem("oneira-collapsed-categories") || "{}");
    const list = store[collapsedCategoryKey()];
    return new Set(Array.isArray(list) ? list.map(Number) : []);
  } catch (e) {
    return new Set();
  }
}

function writeCollapsedCategory(categoryId, collapsed) {
  let store = {};
  try {
    store = JSON.parse(localStorage.getItem("oneira-collapsed-categories") || "{}");
  } catch (e) {
    store = {};
  }
  const ids = readCollapsedCategories();
  if (collapsed) ids.add(Number(categoryId));
  else ids.delete(Number(categoryId));
  store[collapsedCategoryKey()] = [...ids];
  localStorage.setItem("oneira-collapsed-categories", JSON.stringify(store));
}

function renderServerSidebar(data) {
  const list = document.getElementById("category-list");
  list.innerHTML = "";
  const canLayout = typeof canManageChannels === "function" ? canManageChannels() : data.owner === myUserId;

  const collapsedIds = readCollapsedCategories();
  data.categories.forEach(category => {
    const block = document.createElement("div");
    block.className = "category-block" + (collapsedIds.has(Number(category.id)) ? " collapsed" : "");
    block.dataset.categoryId = category.id;
    block.dataset.dndKind = "category";

    const header = document.createElement("div");
    header.className = "category-header";

    const arrow = document.createElement("span");
    arrow.className = "category-arrow";
    arrow.textContent = "\u25BE";
    header.appendChild(arrow);

    const nameEl = document.createElement("span");
    nameEl.className = "category-name";
    nameEl.textContent = category.name;
    nameEl.addEventListener("contextmenu", (e) => showCategoryContextMenu(e, category));
    header.appendChild(nameEl);

    if (canLayout) {
      const addBtn = document.createElement("button");
      addBtn.className = "category-add-btn";
      addBtn.title = "Create Channel";
      addBtn.textContent = "+";
      addBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openChannelModal(category.id);
      });
      header.appendChild(addBtn);

      const cog = document.createElement("button");
      cog.type = "button";
      cog.className = "channel-settings-btn";
      cog.title = "Edit Category";
      cog.textContent = "\u2699";
      cog.addEventListener("click", (e) => {
        e.stopPropagation();
        if (typeof openCategorySettings === "function") openCategorySettings(category);
      });
      header.appendChild(cog);
    }

    const channelsEl = document.createElement("div");
    channelsEl.className = "category-channels";
    channelsEl.dataset.categoryId = category.id;
    category.channels.forEach(channel => {
      if (!channelVisibleInSidebar(channel)) return;
      const row = document.createElement("div");
      row.className = "channel-row";
      row.dataset.channelId = channel.id;
      row.dataset.categoryId = category.id;
      row.dataset.channelType = channel.channel_type || "";
      row.dataset.dndKind = "channel";

      const icon = document.createElement("span");
      icon.className = "channel-icon";
      icon.textContent = channelTypeIcon(channel.channel_type);
      row.appendChild(icon);

      const label = document.createElement("span");
      label.className = "channel-label";
      label.textContent = channel.name;
      row.appendChild(label);

      if (typeof decorateChannelRow === "function") decorateChannelRow(row, channel);

      if (canLayout) {
        const cog = document.createElement("button");
        cog.type = "button";
        cog.className = "channel-settings-btn";
        cog.title = "Edit Channel";
        cog.textContent = "\u2699";
        cog.addEventListener("click", (e) => {
          e.stopPropagation();
          if (typeof openChannelSettingsForChannel === "function") openChannelSettingsForChannel(channel);
        });
        row.appendChild(cog);
      }

      row.addEventListener("click", (e) => {
        if (typeof serverDndConsumeClick === "function" && serverDndConsumeClick()) return;
        selectChannel(channel, row);
      });
      row.addEventListener("contextmenu", (e) => showChannelContextMenu(e, channel));
      if (canLayout && typeof bindChannelDrag === "function") bindChannelDrag(row, channel);
      if (channel.channel_type === "voice" && typeof bindVoiceMemberDrop === "function") bindVoiceMemberDrop(row, channel.id);
      channelsEl.appendChild(row);
    });

    header.addEventListener("click", (e) => {
      if (e.target.closest(".category-add-btn")) return;
      if (typeof serverDndConsumeClick === "function" && serverDndConsumeClick()) return;
      block.classList.toggle("collapsed");
      writeCollapsedCategory(category.id, block.classList.contains("collapsed"));
    });

    block.appendChild(header);
    block.appendChild(channelsEl);
    if (canLayout && typeof bindCategoryDrag === "function") bindCategoryDrag(block, category);
    if (canLayout && typeof bindCategoryChannelDropZone === "function") {
      bindCategoryChannelDropZone(header, category);
      bindCategoryChannelDropZone(channelsEl, category);
    }
    list.appendChild(block);
  });

  if (currentChannelId) {
    const activeRow = document.querySelector(`.channel-row[data-channel-id="${currentChannelId}"]`);
    if (activeRow) activeRow.classList.add("active");
  }
  if (typeof paintEventRailRows === "function") paintEventRailRows();
  if (typeof refreshEventRows === "function") refreshEventRows();
  if (typeof paintVoiceRails === "function") paintVoiceRails();
  if (typeof paintServerCustomSectionRows === "function") paintServerCustomSectionRows();
}

function rememberServerChannel(serverId, channelId) {
  if (!serverId || !channelId) return;
  fetch(`https://${serverAddress}/remember_server_channel`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ server_id: serverId, channel_id: channelId })
  }).catch(() => {});
}

function noteChannelOpened(channel, explicitBlocked) {
  if (!explicitBlocked && channel && channel.channel_type !== "voice" && currentServerId) rememberServerChannel(currentServerId, channel.id);
  if (!explicitBlocked && typeof stampChannelView === "function") stampChannelView(channel.id);
  if (typeof syncPinsForOpenChat === "function") syncPinsForOpenChat();
}

async function selectChannel(channel, rowEl, opts) {
  opts = opts || {};
  if (channel && channel.channel_type === "doc") {
    const next = firstVisibleSidebarChannel();
    if (next && next !== channel) await selectChannel(next, null, opts);
    else showNoChannelSelected();
    return;
  }
  const keepPlace = !!opts.keepPlace;
  const heldToken = opts.token || (keepPlace ? currentPlaceToken() : null);
  const explicitReturnId = currentChannelId;
  const explicitBlocked = typeof explicitChannelNeedsGate === "function" && explicitChannelNeedsGate(channel);
  if (!explicitBlocked && channel && channel.channel_type === "voice" && voiceJoinedChannelId !== channel.id) {
    if (!document.documentElement.classList.contains("oneira-phone")) {
      const stageWasOpen = voiceStageChannelId != null;
      const joined = typeof joinVoiceChannel === "function" ? await joinVoiceChannel(channel) : false;
      if (!joined) return;
      if (stageWasOpen) {
        if (typeof closeVoiceStage === "function") closeVoiceStage();
        const next = firstVisibleSidebarChannel();
        if (next) await selectChannel(next);
        else showNoChannelSelected();
      }
      return;
    }
  }
  if (channel && channel.channel_type !== "voice" && typeof closeVoiceStage === "function") closeVoiceStage();
  if (typeof hideMentionPicker === "function") hideMentionPicker();
  if (typeof abandonMessageEdit === "function") abandonMessageEdit();
  if (typeof abandonAnnouncementEdit === "function") abandonAnnouncementEdit();
  if (typeof abandonForumEdit === "function") abandonForumEdit();
  if (typeof clearPendingAttach === "function") clearPendingAttach();
  if (typeof clearPendingReply === "function") clearPendingReply();
  if (typeof resetTypingOnLeave === "function") resetTypingOnLeave();
  if (!(await leaveDocIfNeeded())) return;
  if (heldToken && !bodyIsCurrent(heldToken)) return;

  // A forum thread borrows the channel chat view, so leaving the channel
  // has to hand it back. Skipping this would leave sendChannelMessage
  // addressing the old thread from inside the next text channel.
  openForumPostId = null;
  openForumPostTitle = null;
  openForumPostBody = null;
  openForumPostAttachment = null;
  openForumPostEdited = false;
  openForumPostMentionUsers = {};
  openForumPostMentionRoles = {};
  openForumPostLocked = false;
  openForumPostSticky = false;
  openForumPostAuthorId = null;
  openForumPostAuthorUsername = null;
  openForumPostAuthorNickname = null;
  openForumPostAvatar = null;
  openForumPostNameRole = null;
  openForumPostCreatedAt = null;
  openForumPostTags = [];
  openForumPostReactions = [];
  document.getElementById("forum-back-btn").style.display = "none";
  const eventPageBack = document.getElementById("event-page-back");
  if (eventPageBack) eventPageBack.style.display = "none";
  const forumOpener = document.getElementById("forum-thread-opener");
  if (forumOpener) {
    forumOpener.hidden = true;
    forumOpener.replaceChildren();
  }
  hideDocsChrome();

  const kind = channel && channel.channel_type;
  const specialName = kind === "voice" || kind === "doc" || kind === "docs" || kind === "media" || kind === "scheduling";
  const earlyLabel = specialName ? channel.name : `#${channel.name}`;
  const token = heldToken || beginBody({
    view: "channel",
    titleEl: "channel-header-title",
    title: earlyLabel
  });

  currentChannelId = channel.id;
  currentChannelType = channel.channel_type;
  currentChannelName = channel.name;
  if (typeof syncMobilePlaceBar === "function") syncMobilePlaceBar();

  document.querySelectorAll(".channel-row").forEach(r => r.classList.remove("active"));
  const activeRow = document.querySelector(`.channel-row[data-channel-id="${channel.id}"]`);
  if (activeRow) activeRow.classList.add("active");

  switchMainView("channel");
  const isVoice = channel.channel_type === "voice";
  const isAnnouncement = channel.channel_type === "announcements";
  // "forums" plural - must match /create_forum and /get_forum_post's own
  // channel_type comparison, and the radio value in app.html that gets
  // stored verbatim at creation time.
  const isForums = channel.channel_type === "forums";
  const isDoc = channel.channel_type === "doc";
  const isDocs = channel.channel_type === "docs";
  const isMedia = channel.channel_type === "media";
  const isScheduling = channel.channel_type === "scheduling";
  const label = (isVoice || isDoc || isDocs || isMedia || isScheduling) ? channel.name : `#${channel.name}`;
  document.getElementById("channel-header-title").textContent = label;
  if (typeof setHeaderDescription === "function") {
    setHeaderDescription("channel-header-desc", channel.topic || "");
  }
  if (typeof closePinsPanel === "function") closePinsPanel();
  if (typeof setChatSearchPlaceholder === "function") {
    setChatSearchPlaceholder((isVoice || isDoc || isDocs || isMedia || isScheduling) ? ("Search " + channel.name) : ("Search #" + channel.name));
  }
  if (typeof syncChatSearchPlacement === "function") syncChatSearchPlacement();

  const channelEmpty = document.getElementById("channel-empty");
  const channelMessages = document.getElementById("channel-messages");
  const channelBody = document.getElementById("channel-body");
  const channelComposer = document.getElementById("channel-composer");
  const announcementsView = document.getElementById("announcements-view");
  const forumsView = document.getElementById("forums-view");
  const docsView = document.getElementById("docs-view");
  const listsView = document.getElementById("lists-view");
  const calendarView = document.getElementById("calendar-view");
  const docChannelView = document.getElementById("doc-channel-view");
  const mediaChannelView = document.getElementById("media-channel-view");
  const scheduleView = document.getElementById("schedule-view");

  // Special panels go down up front so each branch below only has to
  // turn its own on.
  announcementsView.style.display = "none";
  forumsView.style.display = "none";
  docsView.style.display = "none";
  if (listsView) listsView.style.display = "none";
  if (calendarView) calendarView.style.display = "none";
  if (docChannelView) docChannelView.style.display = "none";
  if (mediaChannelView) mediaChannelView.style.display = "none";
  if (scheduleView) scheduleView.style.display = "none";
  const voiceView = document.getElementById("voice-view");
  if (voiceView && channel.channel_type !== "voice") voiceView.style.display = "none";
  if (channel.channel_type !== "voice" && typeof hideVoiceLobby === "function") hideVoiceLobby();
  const eventPage = document.getElementById("event-page");
  if (eventPage) eventPage.style.display = "none";
  if (typeof closeEventPageIf === "function" && openEventId) closeEventPageIf(openEventId);
  if (typeof hideDocChannelChrome === "function") hideDocChannelChrome();
  if (typeof hideMediaChannelChrome === "function") hideMediaChannelChrome();
  if (typeof hideScheduleChrome === "function") hideScheduleChrome();
  const overview = document.getElementById("server-overview");
  if (overview) overview.style.display = "none";
  const membersSection = document.getElementById("server-members-section");
  if (membersSection) membersSection.style.display = "none";
  const applicationsSection = document.getElementById("server-applications-section");
  if (applicationsSection) applicationsSection.style.display = "none";
  const customSection = document.getElementById("server-custom-section");
  if (customSection) customSection.style.display = "none";
  if (typeof clearServerCustomLiveView === "function") clearServerCustomLiveView();
  if (typeof markServerSectionActive === "function") markServerSectionActive("");
  else {
    const overviewRow = document.getElementById("server-section-overview");
    if (overviewRow) overviewRow.classList.remove("active");
    const membersRow = document.getElementById("server-section-members");
    if (membersRow) membersRow.classList.remove("active");
    const applicationsRow = document.getElementById("server-section-applications");
    if (applicationsRow) applicationsRow.classList.remove("active");
  }

  if (explicitBlocked) {
    channelBody.style.display = "none";
    channelComposer.style.display = "none";
    if (typeof showExplicitChannelGate === "function") showExplicitChannelGate(channel, explicitReturnId);
    return;
  }
  if (typeof hideExplicitChannelGate === "function") hideExplicitChannelGate();
  if (typeof captureNewMessagesIntent === "function") {
    captureNewMessagesIntent("channel", channel.id, {
      unread: channel.unread,
      mention_count: channel.mention_count
    });
  }
  if (typeof markChannelReadLocal === "function") markChannelReadLocal(channel.id);

  if (isAnnouncement) {
    channelBody.style.display = "none";
    channelComposer.style.display = "none";
    announcementsView.style.display = "flex";
    hideAnnounceComposerEditing();
    document.getElementById("announce-new-post-btn").style.display =
      (typeof canCreateAnnouncements === "function" && canCreateAnnouncements()) ? "inline-flex" : "none";
    if (typeof clearAnnouncementSearch === "function") clearAnnouncementSearch();
    const announceBox = document.getElementById("announcements-posts");
    const cachedAnnounce = typeof recallPlaceMessages === "function" ? recallPlaceMessages("announce", channel.id) : null;
    if (cachedAnnounce && cachedAnnounce.length && typeof buildAnnouncementPostCard === "function") {
      currentAnnouncementPosts = cachedAnnounce;
      if (announceBox) {
        announceBox.innerHTML = "";
        cachedAnnounce.forEach((post) => announceBox.appendChild(buildAnnouncementPostCard(post)));
      }
    } else {
      fillPlaceHold(announceBox, 4);
    }
    await loadAnnouncementPosts(channel.id);
    if (!bodyIsCurrent(token)) return;
    noteChannelOpened(channel, explicitBlocked);
    if (typeof paintSlowmodeIndicator === "function") paintSlowmodeIndicator();
    return;
  }

  if (isForums) {
    channelBody.style.display = "none";
    channelComposer.style.display = "none";
    forumsView.style.display = "flex";
    hideForumComposerEditing();
    document.getElementById("forum-new-post-btn").style.display =
      (typeof canCreateTopics === "function" && canCreateTopics()) ? "inline-flex" : "none";
    if (typeof paintServerTimeoutLock === "function") paintServerTimeoutLock();
    forumFilterTagId = null;
    forumComposerTagIds = [];
    const forumBox = document.getElementById("forum-posts");
    const cachedForum = typeof recallPlaceMessages === "function" ? recallPlaceMessages("forum", channel.id) : null;
    if (cachedForum && cachedForum.length && typeof buildForumPostCard === "function") {
      currentForumPosts = cachedForum;
      if (forumBox) {
        forumBox.innerHTML = "";
        cachedForum.forEach((post) => forumBox.appendChild(buildForumPostCard(post)));
      }
    } else {
      fillPlaceHold(forumBox, 5);
    }
    await loadForumPosts(channel.id);
    if (!bodyIsCurrent(token)) return;
    noteChannelOpened(channel, explicitBlocked);
    if (typeof paintSlowmodeIndicator === "function") paintSlowmodeIndicator();
    return;
  }

  if (channel.channel_type === "lists") {
    channelBody.style.display = "none";
    channelComposer.style.display = "none";
    if (listsView) listsView.style.display = "flex";
    fillPlaceHold(document.getElementById("lists-open"), 5);
    if (typeof loadListItems === "function") await loadListItems(channel.id);
    if (!bodyIsCurrent(token)) return;
    noteChannelOpened(channel, explicitBlocked);
    return;
  }

  if (channel.channel_type === "events") {
    channelBody.style.display = "none";
    channelComposer.style.display = "none";
    if (calendarView) calendarView.style.display = "flex";
    if (typeof loadCalendar === "function") await loadCalendar(channel.id);
    if (!bodyIsCurrent(token)) return;
    noteChannelOpened(channel, explicitBlocked);
    return;
  }

  if (isDocs) {
    channelBody.style.display = "none";
    channelComposer.style.display = "none";
    if (docChannelView) docChannelView.style.display = "flex";
    fillPlaceHold(document.getElementById("doc-channel-grid"), 6);
    if (typeof loadDocEntries === "function") await loadDocEntries(channel.id);
    if (!bodyIsCurrent(token)) return;
    noteChannelOpened(channel, explicitBlocked);
    return;
  }

  if (isMedia) {
    channelBody.style.display = "none";
    channelComposer.style.display = "none";
    if (mediaChannelView) mediaChannelView.style.display = "flex";
    fillPlaceHold(document.getElementById("media-channel-grid"), 6);
    if (typeof loadMediaItems === "function") await loadMediaItems(channel.id);
    if (!bodyIsCurrent(token)) return;
    noteChannelOpened(channel, explicitBlocked);
    return;
  }

  if (isScheduling) {
    channelBody.style.display = "none";
    channelComposer.style.display = "none";
    if (scheduleView) scheduleView.style.display = "flex";
    const pins = document.getElementById("channel-pins-btn");
    if (pins) pins.style.display = "none";
    if (typeof loadSchedule === "function") await loadSchedule(channel.id);
    if (!bodyIsCurrent(token)) return;
    noteChannelOpened(channel, explicitBlocked);
    return;
  }

  if (isDoc) {
    channelBody.style.display = "none";
    channelComposer.style.display = "none";
    docsView.style.display = "flex";
    if (typeof loadDoc === "function") await loadDoc(channel.id);
    if (!bodyIsCurrent(token)) return;
    noteChannelOpened(channel, explicitBlocked);
    if (typeof paintSlowmodeIndicator === "function") paintSlowmodeIndicator();
    return;
  }

  channelBody.style.display = "flex";
  channelComposer.style.display = "block";

  if (isVoice) {
    channelBody.style.display = "none";
    channelComposer.style.display = "none";
    channelMessages.style.display = "none";
    channelEmpty.style.display = "none";
    const pins = document.getElementById("channel-pins-btn");
    if (pins) pins.style.display = "none";
    const inThisVoice = Number(voiceJoinedChannelId) === Number(channel.id);
    if (inThisVoice) {
      if (typeof openVoiceStage === "function") openVoiceStage(channel);
    } else if (document.documentElement.classList.contains("oneira-phone")) {
      if (typeof showVoiceLobby === "function") showVoiceLobby(channel);
    } else if (typeof openVoiceStage === "function") {
      openVoiceStage(channel);
    }
    noteChannelOpened(channel, explicitBlocked);
    return;
  }

  enableChannelComposer(label);
  channelEmpty.style.display = "none";
  channelMessages.style.display = "block";
  currentChannelMessages = [];
  channelHasMoreHistory = true;
  channelIsLoadingMore = false;
  if (opts.messages) {
    currentChannelMessages = mapChannelHistory(opts.messages);
    if (currentChannelMessages.length < 25) channelHasMoreHistory = false;
    if (typeof rememberPlaceMessages === "function") rememberPlaceMessages("channel", channel.id, currentChannelMessages);
    renderChannelMessages();
    noteChannelOpened(channel, explicitBlocked);
    return;
  }
  const cachedMessages = typeof recallPlaceMessages === "function" ? recallPlaceMessages("channel", channel.id) : null;
  if (cachedMessages && cachedMessages.length) {
    currentChannelMessages = cachedMessages;
    renderChannelMessages();
  } else {
    fillPlaceHold(channelMessages, 6);
  }

  const historyFetch = fetch(`https://${serverAddress}/get_channel_history/${channel.id}`, { credentials: "include" });
  try {
    const response = await historyFetch;
    if (!bodyIsCurrent(token)) return;
    if (!response.ok) {
      renderChannelMessages();
      noteChannelOpened(channel, explicitBlocked);
      return;
    }
    const data = await response.json();
    if (!bodyIsCurrent(token)) return;
    currentChannelMessages = mapChannelHistory(data.messages);
    if (currentChannelMessages.length < 25) channelHasMoreHistory = false;
    if (typeof rememberPlaceMessages === "function") rememberPlaceMessages("channel", channel.id, currentChannelMessages);
    renderChannelMessages();
  } catch (e) {
    if (!bodyIsCurrent(token)) return;
    renderChannelMessages();
  }
  if (bodyIsCurrent(token)) noteChannelOpened(channel, explicitBlocked);
}

function showNoChannelSelected() {
  if (typeof abandonMessageEdit === "function") abandonMessageEdit();
  if (typeof abandonAnnouncementEdit === "function") abandonAnnouncementEdit();
  if (typeof abandonForumEdit === "function") abandonForumEdit();
  if (typeof clearPendingAttach === "function") clearPendingAttach();
  if (typeof clearPendingReply === "function") clearPendingReply();
  if (typeof hideDocsChrome === "function") hideDocsChrome();
  openForumPostId = null;
  openForumPostTitle = null;
  openForumPostBody = null;
  openForumPostAttachment = null;
  openForumPostEdited = false;
  openForumPostMentionUsers = {};
  openForumPostMentionRoles = {};
  openForumPostLocked = false;
  openForumPostSticky = false;
  openForumPostAuthorId = null;
  openForumPostAuthorUsername = null;
  openForumPostAuthorNickname = null;
  openForumPostAvatar = null;
  openForumPostNameRole = null;
  openForumPostCreatedAt = null;
  openForumPostTags = [];
  openForumPostReactions = [];
  const back = document.getElementById("forum-back-btn");
  if (back) back.style.display = "none";
  const forumOpener = document.getElementById("forum-thread-opener");
  if (forumOpener) {
    forumOpener.hidden = true;
    forumOpener.replaceChildren();
  }

  currentChannelId = null;
  currentChannelType = null;
  currentChannelName = null;
  if (typeof hideExplicitChannelGate === "function") hideExplicitChannelGate();
  currentChannelMessages = [];

  switchMainView("channel");
  document.getElementById("announcements-view").style.display = "none";
  document.getElementById("forums-view").style.display = "none";
  document.getElementById("docs-view").style.display = "none";
  const listsPanel = document.getElementById("lists-view");
  if (listsPanel) listsPanel.style.display = "none";
  const calendarPanel = document.getElementById("calendar-view");
  if (calendarPanel) calendarPanel.style.display = "none";
  const docChannelPanel = document.getElementById("doc-channel-view");
  if (docChannelPanel) docChannelPanel.style.display = "none";
  if (typeof hideDocChannelChrome === "function") hideDocChannelChrome();
  const mediaChannelPanel = document.getElementById("media-channel-view");
  if (mediaChannelPanel) mediaChannelPanel.style.display = "none";
  if (typeof hideMediaChannelChrome === "function") hideMediaChannelChrome();
  if (typeof hideScheduleChrome === "function") hideScheduleChrome();
  const schedulePanel = document.getElementById("schedule-view");
  if (schedulePanel) schedulePanel.style.display = "none";
  const membersSection = document.getElementById("server-members-section");
  if (membersSection) membersSection.style.display = "none";
  const applicationsSection = document.getElementById("server-applications-section");
  if (applicationsSection) applicationsSection.style.display = "none";
  const customSection = document.getElementById("server-custom-section");
  if (customSection) customSection.style.display = "none";
  if (typeof clearServerCustomLiveView === "function") clearServerCustomLiveView();
  if (typeof markServerSectionActive === "function") markServerSectionActive("");
  const voicePanel = document.getElementById("voice-view");
  if (voicePanel) voicePanel.style.display = "none";
  if (typeof closeVoiceStage === "function") closeVoiceStage();
  if (typeof closeCalendarEvent === "function") closeCalendarEvent();
  document.getElementById("channel-body").style.display = "flex";
  document.getElementById("channel-composer").style.display = "block";
  document.getElementById("channel-header-title").textContent = "No channels yet";
  if (typeof setHeaderDescription === "function") setHeaderDescription("channel-header-desc", "");
  document.getElementById("channel-messages").style.display = "none";
  document.getElementById("channel-empty").style.display = "flex";
  document.getElementById("channel-empty-badge").textContent = "#";
  document.getElementById("channel-welcome-title").textContent = "";
  document.getElementById("channel-welcome-sub").textContent = "";
  disableChannelComposer("No channel selected.");
}

function channelVisibleInSidebar(channel) {
  if (!channel) return false;
  if (channel.channel_type === "doc") return false;
  if (currentServerOwnerId === myUserId) return true;
  const perms = channel.permissions || {};
  if (channel.channel_type === "announcements") {
    if (Object.prototype.hasOwnProperty.call(perms, "view_announcements")) return !!perms.view_announcements;
    return typeof canServerPerm !== "function" || canServerPerm("view_announcements");
  }
  if (channel.channel_type === "forums") {
    if (Object.prototype.hasOwnProperty.call(perms, "read_forums")) return !!perms.read_forums;
    return typeof canServerPerm !== "function" || canServerPerm("read_forums");
  }
  if (channel.channel_type === "text") {
    if (Object.prototype.hasOwnProperty.call(perms, "read_messages")) return !!perms.read_messages;
    if (channel.can_read != null) return !!channel.can_read;
    return typeof canServerPerm !== "function" || canServerPerm("read_messages");
  }
  if (channel.channel_type === "docs") {
    if (Object.prototype.hasOwnProperty.call(perms, "view_docs")) return !!perms.view_docs;
    return typeof canServerPerm !== "function" || canServerPerm("view_docs");
  }
  if (channel.channel_type === "media") {
    if (Object.prototype.hasOwnProperty.call(perms, "see_media")) return !!perms.see_media;
    return typeof canServerPerm !== "function" || canServerPerm("see_media");
  }
  if (channel.channel_type === "lists") {
    if (Object.prototype.hasOwnProperty.call(perms, "view_list")) return !!perms.view_list;
    return true;
  }
  return true;
}

function firstVisibleSidebarChannel() {
  if (!currentServerData) return null;
  return currentServerData.categories.flatMap(c => c.channels).find((channel) => channelVisibleInSidebar(channel) && channel.channel_type !== "voice") || null;
}

function channelStillInSidebar(channelId) {
  if (!currentServerData) return false;
  return currentServerData.categories.some(category =>
    category.channels.some(channel => channel.id === channelId && channelVisibleInSidebar(channel))
  );
}

function afterServerStructureChange() {
  if (!currentServerData) return;
  const stillOpen = currentChannelId && channelStillInSidebar(currentChannelId);
  renderServerSidebar(currentServerData);
  if (stillOpen) return;
  if (typeof hideDocsChrome === "function") hideDocsChrome();
  const firstChannel = firstVisibleSidebarChannel();
  if (firstChannel) {
    selectChannel(firstChannel);
  } else {
    showNoChannelSelected();
  }
}

function applyChannelDeleted(categoryId, channelId) {
  if (!currentServerData) return;
  const category = currentServerData.categories.find(c => c.id === categoryId);
  if (category) {
    category.channels = category.channels.filter(channel => channel.id !== channelId);
  }
  afterServerStructureChange();
}

function applyCategoryDeleted(categoryId) {
  if (!currentServerData) return;
  currentServerData.categories = currentServerData.categories.filter(c => c.id !== categoryId);
  afterServerStructureChange();
}

function applyServerRailOrder(servers) {
  if (!Array.isArray(servers) || !servers.length) return;
  const byId = new Map(servers.map((row) => [row.id, row.position]));
  serverList.forEach((server) => {
    if (byId.has(server.id)) server.position = byId.get(server.id);
  });
  serverList.sort((a, b) => (a.position || 0) - (b.position || 0) || String(a.id).localeCompare(String(b.id)));
  renderServerList();
}

function applyCategoriesReordered(categories) {
  if (!currentServerData || !Array.isArray(categories)) return;
  const byId = new Map(categories.map((row) => [row.id, row.position]));
  currentServerData.categories.forEach((category) => {
    if (byId.has(category.id)) category.position = byId.get(category.id);
  });
  currentServerData.categories.sort((a, b) => (a.position || 0) - (b.position || 0) || (a.id - b.id));
  renderServerSidebar(currentServerData);
}

function applyChannelsReordered(channels) {
  if (!currentServerData || !Array.isArray(channels)) return;
  const byId = new Map();
  (currentServerData.categories || []).forEach((category) => {
    (category.channels || []).forEach((channel) => byId.set(channel.id, channel));
  });
  const touched = new Set();
  channels.forEach((row) => {
    const channel = byId.get(row.id);
    if (!channel) return;
    touched.add(channel.category_id);
    touched.add(row.category_id);
    channel.category_id = row.category_id;
    channel.position = row.position;
  });
  currentServerData.categories.forEach((category) => {
    category.channels = (category.channels || []).filter((channel) => channel.category_id === category.id);
  });
  channels.forEach((row) => {
    const channel = byId.get(row.id);
    if (!channel) return;
    const category = currentServerData.categories.find((entry) => entry.id === row.category_id);
    if (!category) return;
    if (!category.channels.some((entry) => entry.id === channel.id)) category.channels.push(channel);
  });
  currentServerData.categories.forEach((category) => {
    if (!touched.has(category.id)) return;
    category.channels.sort((a, b) => (a.position || 0) - (b.position || 0) || (a.id - b.id));
  });
  renderServerSidebar(currentServerData);
}

function hideChannelSurfaces() {
  if (typeof clearServerCustomLiveView === "function") clearServerCustomLiveView();
  if (typeof hideVoiceLobby === "function") hideVoiceLobby();
  ["announcements-view", "forums-view", "docs-view", "lists-view", "calendar-view", "doc-channel-view", "media-channel-view", "schedule-view", "event-page", "channel-body", "channel-composer", "server-overview", "server-members-section", "server-applications-section", "server-custom-section"].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.parentElement && el.parentElement.id === "server-custom-preview") return;
    el.style.display = "none";
  });
  if (typeof openEventId !== "undefined" && openEventId) openEventId = null;
  if (typeof syncMobileEventPage === "function") syncMobileEventPage();
}
