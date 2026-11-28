let voiceRosterServerId = null;
let voiceRoster = {};
let voiceJoinedChannelId = null;
let voiceJoinedServerId = null;
let voiceJoinedChannelName = "";
let voiceJoinedServerName = "";
let voiceStageChannelId = null;
let voiceTextOpen = false;
let voiceMuted = false;
let voiceDeafened = false;
let voiceServerMuted = false;
let voiceServerDeafened = false;
let voiceHoldMuted = false;
let voiceHoldDeafened = false;
let voiceCameraOn = false;
let voiceCanTalk = true;
let voiceCameraStream = null;
let voiceLocalStream = null;
let voiceMediaStarting = false;
let voiceIceServers = [{ urls: "stun:stun.cloudflare.com:3478" }];
let voiceAudioContext = null;
let voiceLevelTimer = 0;
let voiceStatsTimer = 0;
let voiceSpeaking = false;
let voiceSpeakUntil = 0;
let voiceGainNode = null;
let voiceSendStream = null;
let voiceMicTestAudio = null;
let voiceMicTestStream = null;
const voicePeers = new Map();
var voiceShareStream = null;
var voiceWatching = false;
const voiceInputDevices = [];
const voiceOutputDevices = [];
const voiceBannerColors = new Map();

function voiceFaceUrl(media) {
  return (media && media.url) || "";
}

function voiceFaceMime(media) {
  return (media && media.mime) || "";
}

function applyVoiceRoster(data) {
  if (!data || data.server_id == null) return;
  if (String(data.server_id).startsWith("dm:") || String(data.server_id).startsWith("party:")) return;
  if (String(voiceRosterServerId) !== String(data.server_id) && String(currentServerId) !== String(data.server_id)) {
    if (String(voiceJoinedServerId) === String(data.server_id)) syncVoiceSeat(data);
    return;
  }
  if (String(currentServerId) === String(data.server_id)) {
    voiceRosterServerId = data.server_id;
    voiceRoster = data.channels || {};
    syncVoiceSeat(data);
    if (voiceJoinedChannelId) seatSelfInVoice(voiceJoinedChannelId);
    paintVoiceRails();
    if (voiceStageChannelId) paintVoiceStage();
    const lobby = document.getElementById("voice-lobby");
    if (lobby && !lobby.hidden && currentChannelType === "voice") {
      paintVoiceLobby(voiceChannelById(currentChannelId));
    }
    syncServerVoiceHold();
    if (voiceJoinedChannelId) ensureVoiceMedia();
  }
}

function syncVoiceSeat(data) {
  if (!data || String(data.server_id).startsWith("dm:") || String(data.server_id).startsWith("party:")) return;
  let found = null;
  Object.keys(data.channels || {}).forEach((channelId) => {
    if ((data.channels[channelId] || []).some((person) => Number(person.user_id) === Number(myUserId))) {
      found = Number(channelId);
    }
  });
  if (voiceJoinedServerId && String(data.server_id) !== String(voiceJoinedServerId)) return;
  if (found) {
    const moved = Number(voiceJoinedChannelId) !== Number(found);
    voiceJoinedChannelId = found;
    voiceJoinedServerId = data.server_id;
    const channel = voiceChannelById(found);
    if (channel) voiceJoinedChannelName = channel.name || "Voice";
    if (channel && channel.permissions && Object.prototype.hasOwnProperty.call(channel.permissions, "talk_voice")) {
      voiceCanTalk = !!channel.permissions.talk_voice;
    } else if (typeof canServerPerm === "function") {
      voiceCanTalk = !!canServerPerm("talk_voice");
    }
    if (currentServerOwnerId === myUserId) voiceCanTalk = true;
    if (!voiceCanTalk) voiceMuted = true;
    if (moved && voiceStageChannelId) {
      voiceStageChannelId = found;
      paintVoiceStage();
    }
    paintVoiceDock();
    return;
  }
  if (!voiceJoinedChannelId || String(data.server_id) !== String(voiceJoinedServerId || currentServerId)) return;
  stopVoiceMedia();
  voiceJoinedChannelId = null;
  voiceJoinedServerId = null;
  voiceJoinedChannelName = "";
  voiceJoinedServerName = "";
  if (voiceHoldMuted) voiceMuted = false;
  if (voiceHoldDeafened) voiceDeafened = false;
  voiceHoldMuted = false;
  voiceHoldDeafened = false;
  voiceServerMuted = false;
  voiceServerDeafened = false;
  if (voiceStageChannelId) closeVoiceStage();
  paintVoiceDock();
  restoreVoiceLobbyIfPhone();
}

async function loadVoiceRoster(serverId) {
  voiceRosterServerId = serverId;
  voiceRoster = {};
  paintVoiceRails();
  try {
    const response = await fetch(`https://${serverAddress}/voice_roster/${serverId}`, { credentials: "include" });
    if (!response.ok) return;
    const data = await response.json();
    if (String(currentServerId) !== String(serverId)) return;
    applyVoiceRoster(data);
  } catch (err) {
    return;
  }
}

async function joinVoiceChannel(channel) {
  if (typeof isServerTimedOut === "function" && isServerTimedOut()) {
    window.alert("You are timed out.");
    return false;
  }
  const response = await fetch(`https://${serverAddress}/voice_join`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ channel_id: channel.id })
  });
  if (!response.ok) {
    let detail = "Could not join that voice channel.";
    try {
      const data = await response.json();
      if (typeof data.detail === "string" && data.detail) detail = data.detail;
    } catch (err) {
      detail = "Could not join that voice channel.";
    }
    window.alert(detail);
    return false;
  }
  const data = await response.json();
  voiceJoinedChannelId = channel.id;
  voiceJoinedServerId = data.server_id || currentServerId;
  voiceJoinedChannelName = channel.name || "Voice";
  voiceJoinedServerName = (currentServerData && currentServerData.name) || (document.getElementById("server-sidebar-name") || {}).textContent || "Server";
  voiceCanTalk = data.can_talk !== false;
  if (!voiceCanTalk) voiceMuted = true;
  voiceCameraOn = false;
  applyVoiceRoster(data);
  voiceJoinedChannelId = channel.id;
  voiceJoinedServerId = data.server_id || currentServerId;
  voiceJoinedChannelName = channel.name || "Voice";
  seatSelfInVoice(channel.id);
  paintVoiceRails();
  if (voiceStageChannelId) paintVoiceStage();
  paintVoiceDock();
  paintVoiceInputs();
  ensureVoiceMedia();
  return true;
}

function dropVoiceOnDisconnect() {
  stopVoiceMedia();
  const stageWasOpen = voiceStageChannelId != null;
  const mine = Number(myUserId);
  Object.keys(voiceRoster).forEach((channelId) => {
    voiceRoster[channelId] = (voiceRoster[channelId] || []).filter((person) => Number(person.user_id) !== mine);
  });
  voiceJoinedChannelId = null;
  voiceJoinedServerId = null;
  voiceJoinedChannelName = "";
  voiceJoinedServerName = "";
  paintVoiceDock();
  paintVoiceRails();
  if (!stageWasOpen) return;
  closeVoiceStage();
  if (restoreVoiceLobbyIfPhone()) return;
  const body = document.getElementById("channel-body");
  const composer = document.getElementById("channel-composer");
  if (body) body.style.display = "flex";
  if (composer) composer.style.display = "block";
}

async function leaveVoiceChannel() {
  if (typeof noteLocalCallLeave === "function") noteLocalCallLeave();
  const stageWasOpen = voiceStageChannelId != null;
  stopVoiceMedia();
  voiceJoinedChannelId = null;
  voiceJoinedServerId = null;
  voiceJoinedChannelName = "";
  voiceJoinedServerName = "";
  voiceCanTalk = true;
  if (voiceHoldMuted) voiceMuted = false;
  if (voiceHoldDeafened) voiceDeafened = false;
  voiceHoldMuted = false;
  voiceHoldDeafened = false;
  voiceServerMuted = false;
  voiceServerDeafened = false;
  paintVoiceDock();
  try {
    await fetch(`https://${serverAddress}/voice_leave`, { method: "POST", credentials: "include" });
  } catch (err) {
    return;
  }
  if (stageWasOpen) {
    closeVoiceStage();
    if (restoreVoiceLobbyIfPhone()) return;
    const next = typeof firstVisibleSidebarChannel === "function" ? firstVisibleSidebarChannel() : null;
    if (next && typeof selectChannel === "function") await selectChannel(next);
    else if (typeof showNoChannelSelected === "function") showNoChannelSelected();
  }
}

function fitVoiceLine(node, startPx, floorPx) {
  if (!node) return;
  let size = startPx;
  node.style.fontSize = size + "px";
  const box = node.clientWidth;
  if (!box) return;
  while (size > floorPx && node.scrollWidth > box + 1) {
    size -= 0.5;
    node.style.fontSize = size + "px";
  }
}

function paintVoiceDock() {
  const card = document.getElementById("voice-user-card");
  if (!card) return;
  if (!voiceJoinedChannelId) {
    card.hidden = true;
    const share = document.getElementById("voice-share-overlay");
    if (share) share.hidden = true;
    return;
  }
  card.hidden = false;
  const where = document.getElementById("voice-user-where");
  const mine = typeof myVoiceCall === "function" ? myVoiceCall() : null;
  const place = mine ? (mine.label || voiceJoinedChannelName || "Call") : (voiceJoinedChannelName + " / " + voiceJoinedServerName);
  if (where) {
    where.textContent = place;
    where.title = place;
  }
  paintVoiceInputs();
  requestAnimationFrame(() => {
    fitVoiceLine(card.querySelector(".voice-user-status"), 12, 9);
    fitVoiceLine(where, 11, 8);
  });
}

function myVoicePerson() {
  if (!voiceJoinedChannelId) return null;
  return peopleInVoice(voiceJoinedChannelId).find((person) => Number(person.user_id) === Number(myUserId)) || null;
}

function syncServerVoiceHold() {
  const me = myVoicePerson();
  const wasServerMuted = voiceServerMuted;
  const wasServerDeaf = voiceServerDeafened;
  voiceServerMuted = !!(me && me.server_muted);
  voiceServerDeafened = !!(me && me.server_deafened);
  const held = voiceServerMuted || voiceServerDeafened;
  const wasHeld = wasServerMuted || wasServerDeaf;
  if (held && !wasHeld && !voiceMuted) voiceHoldMuted = true;
  if (held) voiceMuted = true;
  else if (wasHeld && voiceHoldMuted) {
    voiceMuted = false;
    voiceHoldMuted = false;
  } else if (!held) {
    voiceHoldMuted = false;
  }
  if (voiceServerDeafened) {
    voiceDeafened = true;
    voiceHoldDeafened = true;
  } else if (wasServerDeaf && voiceHoldDeafened) {
    voiceDeafened = false;
    voiceHoldDeafened = false;
  }
  paintVoiceInputs();
}

function paintVoiceInputs() {
  const held = voiceServerMuted || voiceServerDeafened;
  const muteOn = voiceMuted || voiceDeafened || !voiceCanTalk || held;
  const live = !!(voiceJoinedChannelId || voiceLocalStream);
  document.querySelectorAll("#footer-mute, #voice-ctrl-mute, #voice-lobby-mute, #chat-call-mute").forEach((button) => {
    button.disabled = !voiceCanTalk || held;
    button.classList.toggle("is-off", muteOn);
    button.classList.toggle("is-held", held);
    button.classList.toggle("is-open", live && !muteOn);
    button.classList.toggle("is-speaking", live && !muteOn && voiceSpeaking);
    const label = held ? "Server Muted" : (muteOn ? "Unmute" : "Mute");
    button.title = label;
    button.setAttribute("aria-label", label);
  });
  const deafen = document.getElementById("footer-deafen");
  if (deafen) {
    deafen.disabled = voiceServerDeafened;
    deafen.classList.toggle("is-off", voiceDeafened);
    deafen.classList.toggle("is-held", voiceServerDeafened);
    deafen.classList.toggle("is-open", live && !voiceDeafened);
    const label = voiceServerDeafened ? "Server Deafened" : (voiceDeafened ? "Undeafen" : "Deafen");
    deafen.title = label;
    deafen.setAttribute("aria-label", label);
  }
  document.querySelectorAll("#voice-user-camera, #voice-ctrl-camera, #chat-call-camera").forEach((button) => {
    button.classList.toggle("is-off", !voiceCameraOn);
  });
  document.querySelectorAll("#voice-user-screen, #voice-ctrl-screen, #chat-call-share").forEach((button) => {
    button.classList.toggle("is-live", !!voiceShareStream);
    button.title = voiceShareStream ? "Stop sharing" : "Share screen";
  });
  applyVoiceSendState();
  applyVoicePlayback();
}

function openVoiceShare() {
  if (voiceShareStream) {
    if (typeof stopVoiceShare === "function") stopVoiceShare();
    return;
  }
  const share = document.getElementById("voice-share-overlay");
  if (share) share.hidden = false;
  if (typeof showVoiceShare === "function") showVoiceShare();
}

function hideVoiceLobby() {
  const lobby = document.getElementById("voice-lobby");
  if (lobby) lobby.hidden = true;
}

function restoreVoiceLobbyIfPhone() {
  if (!document.documentElement.classList.contains("oneira-phone")) return false;
  if (currentChannelType !== "voice" || currentChannelId == null) return false;
  const channel = voiceChannelById(currentChannelId);
  if (!channel) return false;
  showVoiceLobby(channel);
  return true;
}

function paintVoiceLobby(channel) {
  const lobby = document.getElementById("voice-lobby");
  const empty = document.getElementById("voice-lobby-empty");
  const peopleHost = document.getElementById("voice-lobby-people");
  if (!lobby || !channel) return;
  const people = peopleInVoice(channel.id);
  if (peopleHost) {
    peopleHost.replaceChildren();
    people.forEach((person) => peopleHost.appendChild(paintVoiceTile(person)));
    peopleHost.hidden = !people.length;
  }
  if (empty) empty.hidden = people.length > 0;
  lobby.hidden = false;
}

function showVoiceLobby(channel) {
  voiceStageChannelId = null;
  voiceTextOpen = false;
  const grid = document.getElementById("main-grid");
  if (grid) {
    grid.classList.remove("voice-stage-open");
    grid.classList.remove("voice-chat-open");
  }
  const view = document.getElementById("voice-view");
  if (view) view.style.display = "none";
  const chat = document.getElementById("voice-chat");
  if (chat) chat.hidden = true;
  const body = document.getElementById("channel-body");
  const composer = document.getElementById("channel-composer");
  if (body) body.style.display = "none";
  if (composer) composer.style.display = "none";
  const pins = document.getElementById("channel-pins-btn");
  if (pins) pins.style.display = "none";
  paintVoiceLobby(channel);
  if (typeof mobileCloseDrawers === "function") mobileCloseDrawers();
}

async function confirmJoinVoice() {
  if (currentChannelType !== "voice" || currentChannelId == null) return;
  const channel = voiceChannelById(currentChannelId);
  if (!channel) return;
  const joined = await joinVoiceChannel(channel);
  if (!joined) return;
  hideVoiceLobby();
  openVoiceStage(channel);
  paintVoiceRails();
  if (typeof mobileCloseDrawers === "function") mobileCloseDrawers();
}

function closeVoiceStage() {
  const grid = document.getElementById("main-grid");
  const wasOpen = !!(grid && grid.classList.contains("voice-stage-open"));
  voiceStageChannelId = null;
  voiceTextOpen = false;
  if (grid) {
    grid.classList.remove("voice-stage-open");
    grid.classList.remove("voice-chat-open");
  }
  if (wasOpen) {
    const users = document.getElementById("user-list");
    if (users && grid.classList.contains("has-member-list")) users.style.display = "flex";
  }
  const view = document.getElementById("voice-view");
  if (view) view.style.display = "none";
  const chat = document.getElementById("voice-chat");
  if (chat) chat.hidden = true;
  const menu = document.getElementById("voice-more");
  if (menu) menu.hidden = true;
  hideVoiceLobby();
}

function seatSelfInVoice(channelId) {
  if (channelId == null || myUserId == null) return;
  const key = String(channelId);
  const people = peopleInVoice(channelId).slice();
  if (people.some((person) => Number(person.user_id) === Number(myUserId))) {
    voiceRoster[key] = people;
    return;
  }
  const avatar = typeof faceForUser === "function"
    ? faceForUser(myUserId)
    : ((typeof ownIdentityCache !== "undefined" && ownIdentityCache) ? ownIdentityCache.avatar : {});
  people.push({
    user_id: myUserId,
    username: myDisplayName || myUsername || "",
    avatar: avatar || {},
    speaking: !!voiceSpeaking,
    sharing: !!voiceShareStream
  });
  voiceRoster[key] = people;
}

function peopleInVoice(channelId) {
  if (channelId == null) return [];
  const direct = voiceRoster[String(channelId)] || voiceRoster[channelId];
  if (Array.isArray(direct)) return direct;
  const want = Number(channelId);
  const keys = Object.keys(voiceRoster);
  for (let i = 0; i < keys.length; i++) {
    if (Number(keys[i]) === want && Array.isArray(voiceRoster[keys[i]])) return voiceRoster[keys[i]];
  }
  return [];
}

function paintVoiceRails() {
  document.querySelectorAll(".voice-rail").forEach((node) => node.remove());
  document.querySelectorAll("#category-list .channel-row").forEach((row) => {
    if (row.classList.contains("event-rail-row")) return;
    const people = peopleInVoice(row.dataset.channelId);
    if (!people.length) return;
    const rail = document.createElement("div");
    rail.className = "voice-rail";
    people.forEach((person) => {
      const line = document.createElement("button");
      line.type = "button";
      line.dataset.userId = String(person.user_id);
      line.className = "voice-rail-user" + (person.server_muted || person.server_deafened ? " is-server-muted" : "");
      const face = document.createElement("span");
      face.className = "voice-rail-face";
      mountVoiceFace(face, person, false, 24);
      const dot = document.createElement("span");
      dot.className = "voice-rail-status";
      face.appendChild(dot);
      const name = document.createElement("span");
      name.className = "voice-rail-name";
      name.textContent = person.username || "Someone";
      line.appendChild(face);
      line.appendChild(name);
      if (person.sharing) {
        const live = document.createElement("span");
        live.className = "voice-rail-live";
        live.textContent = "LIVE";
        line.appendChild(live);
        if (Number(person.user_id) !== Number(myUserId)) {
          const watch = document.createElement("span");
          watch.className = "voice-rail-watch";
          watch.textContent = voiceWatching ? "Watching" : "Watch";
          watch.addEventListener("click", (event) => {
            event.stopPropagation();
            if (typeof startWatchingVoice === "function") startWatchingVoice();
          });
          line.appendChild(watch);
        }
      }
      line.addEventListener("click", (event) => {
        event.stopPropagation();
        if (typeof serverDndConsumeClick === "function" && serverDndConsumeClick()) return;
        if (typeof openMiniProfile === "function") openMiniProfile(person.user_id, line);
      });
      line.addEventListener("contextmenu", (event) => openVoiceModerationMenu(event, person));
      if (typeof bindVoiceUserDrag === "function") bindVoiceUserDrag(line, person);
      rail.appendChild(line);
    });
    rail.dataset.channelId = row.dataset.channelId || "";
    if (typeof bindVoiceMemberDrop === "function") bindVoiceMemberDrop(rail, row.dataset.channelId);
    row.after(rail);
  });
}

function voiceCameraFor(userId) {
  if (voiceCameraStream && Number(userId) === Number(myUserId)) return voiceCameraStream;
  const peer = typeof voicePeer === "function" ? voicePeer(userId) : null;
  return peer && peer.cameraStream ? peer.cameraStream : null;
}

function mountVoiceFace(host, person, speaking, size) {
  const camera = voiceCameraFor(person && person.user_id);
  if (camera) {
    const video = document.createElement("video");
    video.autoplay = true;
    video.muted = true;
    video.playsInline = true;
    video.srcObject = camera;
    video.play().catch(() => {});
    host.appendChild(video);
    return;
  }
  const url = voiceFaceUrl(person.avatar);
  const mime = voiceFaceMime(person.avatar);
  if (!url) {
    const letter = document.createElement("span");
    letter.className = "voice-face-letter";
    letter.textContent = (person.username || "?").slice(0, 1).toUpperCase();
    host.appendChild(letter);
    return;
  }
  if (mime === "image/gif" || (typeof isGifSrc === "function" && isGifSrc(url))) {
    const img = document.createElement("img");
    img.alt = "";
    if (typeof bindAttentionGif === "function") {
      bindAttentionGif(img, {
        live: url,
        still: (person.avatar && person.avatar.still_url) || (typeof stillUrlFromGif === "function" ? stillUrlFromGif(url) : ""),
        mime: mime,
        kind: "voice",
        speaking: !!speaking
      });
    } else {
      img.src = url;
    }
    host.appendChild(img);
    return;
  }
  const img = document.createElement("img");
  img.alt = "";
  img.src = url;
  host.appendChild(img);
}

function dominantBannerColor(url) {
  if (voiceBannerColors.has(url)) return Promise.resolve(voiceBannerColors.get(url));
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const size = 24;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, size, size);
      let pixels;
      try {
        pixels = ctx.getImageData(0, 0, size, size).data;
      } catch (err) {
        resolve("");
        return;
      }
      const buckets = new Map();
      for (let i = 0; i < pixels.length; i += 16) {
        if (pixels[i + 3] < 128) continue;
        const key = ((pixels[i] >> 4) << 8) | ((pixels[i + 1] >> 4) << 4) | (pixels[i + 2] >> 4);
        buckets.set(key, (buckets.get(key) || 0) + 1);
      }
      let best = 0;
      let color = "";
      buckets.forEach((count, key) => {
        if (count <= best) return;
        best = count;
        const red = ((key >> 8) & 15) * 17;
        const green = ((key >> 4) & 15) * 17;
        const blue = (key & 15) * 17;
        color = "rgb(" + red + ", " + green + ", " + blue + ")";
      });
      if (color) voiceBannerColors.set(url, color);
      resolve(color);
    };
    img.onerror = () => resolve("");
    img.src = url;
  });
}

function paintVoiceTile(person) {
  const tile = document.createElement("div");
  tile.className = "voice-tile" + (person.speaking ? " is-speaking" : "") + (person.server_muted || person.server_deafened ? " is-server-muted" : "");
  tile.dataset.userId = String(person.user_id);
  tile.style.background = person.banner_color || "var(--panel)";
  if (person.banner_url) {
    dominantBannerColor(person.banner_url).then((color) => {
      if (color && tile.isConnected) tile.style.background = color;
    });
  }
  const face = document.createElement("div");
  face.className = "voice-tile-face";
  mountVoiceFace(face, person, !!person.speaking, 96);
  tile.appendChild(face);
  const tag = document.createElement("div");
  tag.className = "voice-tile-name";
  tag.textContent = person.username || "Someone";
  tile.appendChild(tag);
  tile.addEventListener("contextmenu", (event) => openVoiceModerationMenu(event, person));
  if (typeof bindVoiceUserDrag === "function") bindVoiceUserDrag(tile, person);
  return tile;
}

function voiceChannelIdFor(userId) {
  let found = null;
  Object.keys(voiceRoster || {}).forEach((channelId) => {
    if ((voiceRoster[channelId] || []).some((row) => Number(row.user_id) === Number(userId))) found = channelId;
  });
  return found;
}

function voiceChannelById(channelId) {
  if (!currentServerData || channelId == null) return null;
  for (const category of currentServerData.categories || []) {
    const channel = (category.channels || []).find((row) => Number(row.id) === Number(channelId));
    if (channel) return channel;
  }
  return null;
}

function canModerateVoicePerson(person, perm) {
  if (!person || Number(person.user_id) === Number(myUserId)) return false;
  const channel = voiceChannelById(voiceChannelIdFor(person.user_id));
  const flags = channel && channel.permissions;
  const allowed = flags && Object.prototype.hasOwnProperty.call(flags, perm)
    ? !!flags[perm]
    : (typeof canServerPerm === "function" && canServerPerm(perm));
  if (!allowed) return false;
  if (currentServerOwnerId === myUserId) return true;
  const member = (typeof memberList !== "undefined" && Array.isArray(memberList) ? memberList : []).find((row) => Number(row.id) === Number(person.user_id));
  if (member && member.is_owner) return false;
  if (!currentServerHighestRole) return false;
  const theirs = (member && member.highest_role) || { position: 10000, id: 0 };
  return typeof roleIsBelow === "function" && roleIsBelow(theirs, currentServerHighestRole);
}

function voiceMoveChannelOptions(excludeId, onPick) {
  const options = [];
  ((currentServerData && currentServerData.categories) || []).forEach((category) => {
    (category.channels || []).forEach((channel) => {
      if (channel.channel_type !== "voice") return;
      if (Number(channel.id) === Number(excludeId)) return;
      const flags = channel.permissions;
      const allowed = flags && Object.prototype.hasOwnProperty.call(flags, "move_voice")
        ? !!flags.move_voice
        : (typeof canServerPerm === "function" && canServerPerm("move_voice"));
      if (!allowed && currentServerOwnerId !== myUserId) return;
      options.push({
        label: channel.name || "Voice",
        onSelect: () => onPick(channel.id)
      });
    });
  });
  return options;
}

function voiceModerationOptions(person) {
  const options = [];
  if (canModerateVoicePerson(person, "mute_members")) {
    options.push({
      label: person.server_muted ? "Unmute" : "Server Mute",
      onSelect: () => postVoiceModerate(person.user_id, { muted: !person.server_muted })
    });
  }
  if (canModerateVoicePerson(person, "deafen_members")) {
    options.push({
      label: person.server_deafened ? "Undeafen" : "Server Deafen",
      onSelect: () => postVoiceModerate(person.user_id, { deafened: !person.server_deafened })
    });
  }
  if (canModerateVoicePerson(person, "move_voice")) {
    options.push({
      label: "Disconnect",
      danger: true,
      onSelect: () => postVoiceModerate(person.user_id, { disconnect: true })
    });
    const dests = voiceMoveChannelOptions(voiceChannelIdFor(person.user_id), (channelId) => {
      postVoiceModerate(person.user_id, { dest_channel_id: channelId });
    });
    options.push(dests.length
      ? { label: "Move To", submenu: dests }
      : { label: "Move To", disabled: true });
  }
  return options;
}

async function openVoiceModerationMenu(event, person) {
  event.preventDefault();
  event.stopPropagation();
  if (!person || typeof openContextMenu !== "function") return;
  const member = typeof memberFromVoicePerson === "function"
    ? memberFromVoicePerson(person)
    : { id: person.user_id, username: person.username, avatar: person.avatar };
  const options = typeof memberContextOptions === "function"
    ? await memberContextOptions(member)
    : [];
  const voiceRows = voiceModerationOptions(person);
  if (voiceRows.length) {
    if (options.filter(Boolean).length) options.push({ separator: true });
    options.push(...voiceRows);
  }
  if (!options.filter(Boolean).length) return;
  const reference = typeof memberContextReference === "function"
    ? memberContextReference(member)
    : {
      avatarText: (person.username || "?").slice(0, 1).toUpperCase(),
      title: person.username || "",
      userId: person.user_id,
      avatar: person.avatar
    };
  openContextMenu(event.clientX, event.clientY, reference, options);
}

async function postVoiceModerate(userId, change) {
  if (!currentServerId) return;
  try {
    const response = await fetch(`https://${serverAddress}/voice_moderate`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.assign({ server_id: currentServerId, user_id: userId }, change))
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) window.alert(typeof data.detail === "string" ? data.detail : "Could not update that member.");
  } catch (err) {
    window.alert("Could not update that member.");
  }
}

function paintVoiceStage() {
  const board = document.getElementById("voice-stage");
  if (!board || !voiceStageChannelId) return;
  const people = peopleInVoice(voiceStageChannelId);
  const sharer = people.find((person) => person.sharing) || null;
  const someoneElse = !!(sharer && Number(sharer.user_id) !== Number(myUserId));
  const iAmHost = !!(voiceShareStream && (!sharer || Number(sharer.user_id) === Number(myUserId)));
  if (!someoneElse) voiceWatching = false;
  const showing = iAmHost
    ? people.find((person) => Number(person.user_id) === Number(myUserId))
    : (someoneElse && voiceWatching ? sharer : null);
  board.replaceChildren();
  board.classList.toggle("is-streaming", !!showing);
  if (showing && typeof paintVoiceStream === "function") board.appendChild(paintVoiceStream(showing));
  if (!showing && someoneElse && typeof paintWatchTile === "function") board.appendChild(paintWatchTile(sharer));
  const row = document.createElement("div");
  if (showing) row.className = "voice-stream-row";
  people.forEach((person) => {
    const tile = paintVoiceTile(person);
    if (showing) row.appendChild(tile);
    else board.appendChild(tile);
  });
  if (showing) board.appendChild(row);
}

function applyVoiceTextLayout() {
  const grid = document.getElementById("main-grid");
  const users = document.getElementById("user-list");
  const on = !!(voiceTextOpen && voiceStageChannelId != null);
  if (grid) grid.classList.toggle("voice-chat-open", on);
  if (users) {
    if (on) users.style.display = "none";
    else if (grid && grid.classList.contains("has-member-list")) users.style.display = "flex";
  }
  paintVoiceChannelChat();
}

async function openVoiceTextChannel(channel) {
  if (!channel || channel.channel_type !== "voice") return;
  if (Number(voiceJoinedChannelId) !== Number(channel.id)) return;
  const onStage = Number(voiceStageChannelId) === Number(channel.id);
  if (!onStage) {
    voiceTextOpen = true;
    if (typeof selectChannel === "function") await selectChannel(channel);
    applyVoiceTextLayout();
    return;
  }
  voiceTextOpen = !voiceTextOpen;
  applyVoiceTextLayout();
}

function openVoiceStage(channel) {
  hideVoiceLobby();
  voiceStageChannelId = channel.id;
  const grid = document.getElementById("main-grid");
  if (grid) grid.classList.add("voice-stage-open");
  const body = document.getElementById("channel-body");
  const composer = document.getElementById("channel-composer");
  const view = document.getElementById("voice-view");
  if (body) body.style.display = "none";
  if (composer) composer.style.display = "none";
  if (view) view.style.display = "flex";
  const pins = document.getElementById("channel-pins-btn");
  if (pins) pins.style.display = "none";
  paintVoiceStage();
  applyVoiceTextLayout();
  if (typeof mobileCloseDrawers === "function") mobileCloseDrawers();
}

function paintVoiceChannelChat(opts) {
  const panel = document.getElementById("voice-chat");
  const wrap = document.getElementById("voice-chat-messages");
  if (!panel || !wrap) return;
  const open = !!(voiceTextOpen && voiceStageChannelId != null && currentChannelType === "voice" && Number(voiceStageChannelId) === Number(currentChannelId));
  panel.hidden = !open;
  if (!open) return;
  wrap.replaceChildren();
  if (typeof buildChannelStartCard === "function" && currentChannelId !== null) {
    wrap.appendChild(buildChannelStartCard(currentChannelName));
  }
  if (typeof renderClusteredMessages === "function") renderClusteredMessages(wrap, currentChannelMessages || []);
  if (typeof scrollFeedToNewOrEnd === "function") scrollFeedToNewOrEnd(wrap, opts);
  else if (!opts || !opts.preserveScroll) wrap.scrollTop = wrap.scrollHeight;
  paintVoiceChatComposer();
}

function paintVoiceChatComposer() {
  const input = document.getElementById("voice-chat-input");
  if (!input) return;
  const allowed = typeof canSendMessages !== "function" || canSendMessages();
  input.disabled = !allowed;
  input.placeholder = allowed ? "Type Message" : "You cannot send messages in this channel.";
}

async function sendVoiceChatMessage() {
  const input = document.getElementById("voice-chat-input");
  const channelInput = document.getElementById("channel-composer-input");
  if (!input || !channelInput || input.disabled) return;
  const text = input.value;
  if (!text.trim()) return;
  channelInput.value = text;
  if (typeof sendChannelMessage !== "function") return;
  await sendChannelMessage();
  if (!channelInput.value) input.value = "";
  else input.value = channelInput.value;
}

function voiceMicId() {
  return localStorage.getItem("oneira-voice-mic") || "";
}

function voiceSpeakerId() {
  return localStorage.getItem("oneira-voice-speaker") || "";
}

function voicePercent(key, fallback) {
  const raw = localStorage.getItem(key);
  const n = Number(raw);
  if (raw == null || raw === "" || Number.isNaN(n)) return fallback;
  return Math.min(100, Math.max(0, n));
}

function voiceMicVolume() {
  return voicePercent("oneira-voice-mic-volume", 100) / 100;
}

function voiceSpeakerVolume() {
  return voicePercent("oneira-voice-speaker-volume", 100) / 100;
}

function voiceProcess(key) {
  if (key === "oneira-voice-auto-gain") return false;
  return localStorage.getItem(key) !== "0";
}

function voiceSensitivityAuto() {
  return (localStorage.getItem("oneira-voice-sensitivity-auto") || "1") !== "0";
}

function voiceSpeakThreshold() {
  if (voiceSensitivityAuto()) return 0.04;
  const slider = voicePercent("oneira-voice-sensitivity", 73);
  return 0.12 - (slider / 100) * 0.11;
}

function applyVoiceMicGain() {
  if (voiceGainNode) voiceGainNode.gain.value = voiceMicVolume();
  applyVoiceTestVolume();
}

function voiceOutgoingTrack() {
  if (voiceSendStream && voiceSendStream.getAudioTracks()[0]) return voiceSendStream.getAudioTracks()[0];
  return voiceLocalStream && voiceLocalStream.getAudioTracks()[0];
}

function fillVoiceDeviceSelect(select, devices, kind) {
  if (!select) return;
  const stored = kind === "audioinput" ? voiceMicId() : voiceSpeakerId();
  const current = select.value || stored;
  const fallback = kind === "audioinput" ? "Microphone" : "Speaker";
  select.replaceChildren();
  const blank = document.createElement("option");
  blank.value = "";
  blank.textContent = "Default";
  select.appendChild(blank);
  devices.forEach((device, index) => {
    const row = document.createElement("option");
    row.value = device.deviceId;
    row.textContent = device.label || (fallback + " " + (index + 1));
    select.appendChild(row);
  });
  const values = Array.from(select.options).map((option) => option.value);
  select.value = values.includes(current) ? current : "";
}

async function refreshVoiceDevices() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
  const list = await navigator.mediaDevices.enumerateDevices();
  voiceInputDevices.splice(0, voiceInputDevices.length, ...list.filter((device) => device.kind === "audioinput"));
  voiceOutputDevices.splice(0, voiceOutputDevices.length, ...list.filter((device) => device.kind === "audiooutput"));
  fillVoiceDeviceSelect(document.getElementById("voice-mic-select"), voiceInputDevices, "audioinput");
  fillVoiceDeviceSelect(document.getElementById("voice-speaker-select"), voiceOutputDevices, "audiooutput");
}

function voiceCaptureConstraints(withDevice) {
  const audio = {
    echoCancellation: voiceProcess("oneira-voice-echo"),
    noiseSuppression: voiceProcess("oneira-voice-noise"),
    autoGainControl: false
  };
  if (withDevice && voiceMicId()) audio.deviceId = { exact: voiceMicId() };
  return { audio: audio, video: false };
}

async function captureVoiceMic() {
  try {
    return await navigator.mediaDevices.getUserMedia(voiceCaptureConstraints(true));
  } catch (err) {
    if (!voiceMicId()) throw err;
    return navigator.mediaDevices.getUserMedia(voiceCaptureConstraints(false));
  }
}

function applyVoiceSendState() {
  const open = !voiceMuted && !voiceDeafened;
  [voiceLocalStream, voiceSendStream].forEach((stream) => {
    if (!stream) return;
    stream.getAudioTracks().forEach((track) => {
      track.enabled = open;
    });
  });
  if (!open && voiceSpeaking) {
    voiceSpeaking = false;
    sendVoiceSpeaking(false);
    markVoiceSpeaking(myUserId, false);
  }
}

function applyVoiceSink(audio) {
  const sink = voiceSpeakerId();
  if (!sink || typeof audio.setSinkId !== "function") return;
  audio.setSinkId(sink).catch(() => {});
}

function applyVoiceTestVolume() {
  if (!voiceMicTestAudio) return;
  const level = voiceMicTestStream ? voiceMicVolume() * voiceSpeakerVolume() : voiceSpeakerVolume();
  voiceMicTestAudio.volume = level;
  applyVoiceSink(voiceMicTestAudio);
}

function applyVoicePlayback() {
  voicePeers.forEach((peer) => {
    peer.audio.muted = voiceDeafened;
    peer.audio.volume = voiceSpeakerVolume();
    applyVoiceSink(peer.audio);
    if (!peer.shareAudio) return;
    peer.shareAudio.muted = voiceDeafened;
    peer.shareAudio.volume = voiceSpeakerVolume();
    applyVoiceSink(peer.shareAudio);
  });
  applyVoiceTestVolume();
}

function paintVoiceSignal(ms) {
  const node = document.getElementById("voice-user-signal");
  if (!node) return;
  node.classList.remove("is-good", "is-fair", "is-poor");
  if (ms == null || !voiceJoinedChannelId || !voicePeers.size) {
    node.title = "Connection strength";
    return;
  }
  const rounded = Math.max(1, Math.round(ms));
  node.title = rounded + " ms";
  if (rounded <= 150) node.classList.add("is-good");
  else if (rounded <= 300) node.classList.add("is-fair");
  else node.classList.add("is-poor");
}

function sendVoiceSignal(targetId, payload) {
  if (!ws || ws.readyState !== 1 || !voiceJoinedChannelId) return;
  ws.send(JSON.stringify({
    type: "voice_signal",
    target_user_id: targetId,
    channel_id: voiceJoinedChannelId,
    payload: payload
  }));
}

function sendVoiceSpeaking(speaking) {
  if (!ws || ws.readyState !== 1) return;
  ws.send(JSON.stringify({ type: "voice_speaking", speaking: !!speaking }));
}

function voiceMeshPeople() {
  const mine = typeof myVoiceCall === "function" ? myVoiceCall() : null;
  if (mine) return mine.joined || [];
  return peopleInVoice(voiceJoinedChannelId);
}

function markVoiceSpeaking(userId, speaking) {
  const people = voiceMeshPeople();
  const person = people.find((row) => Number(row.user_id) === Number(userId));
  if (person) person.speaking = !!speaking;
  if (Number(userId) === Number(myUserId)) {
    document.querySelectorAll("#footer-mute, #voice-ctrl-mute, #voice-lobby-mute, #chat-call-mute").forEach((button) => {
      button.classList.toggle("is-speaking", !!speaking);
    });
  }
  document.querySelectorAll(".call-face").forEach((face) => {
    if (Number(face.dataset.userId) !== Number(userId)) return;
    const audible = !!speaking && !face.classList.contains("is-ringing");
    face.classList.toggle("is-speaking", audible);
    if (voiceCameraFor(userId)) return;
    if (!person || voiceFaceMime(person.avatar) !== "image/gif") return;
    face.replaceChildren();
    mountVoiceFace(face, person, audible, 80);
  });
  document.querySelectorAll(".voice-tile").forEach((tile) => {
    if (Number(tile.dataset.userId) !== Number(userId)) return;
    tile.classList.toggle("is-speaking", !!speaking);
    const face = tile.querySelector(".voice-tile-face");
    if (voiceCameraFor(userId)) return;
    if (!face || !person || voiceFaceMime(person.avatar) !== "image/gif") return;
    face.replaceChildren();
    mountVoiceFace(face, person, !!speaking, 96);
  });
}

function applyVoiceSpeaking(data) {
  if (!data) return;
  markVoiceSpeaking(data.user_id, data.speaking);
}

async function loadVoiceIce() {
  try {
    const response = await fetch(`https://${serverAddress}/voice_ice`, { credentials: "include" });
    if (!response.ok) return;
    const data = await response.json();
    if (Array.isArray(data.iceServers) && data.iceServers.length) voiceIceServers = data.iceServers;
  } catch (err) {
    return;
  }
}

function closeVoicePeer(userId) {
  const peer = voicePeers.get(userId);
  if (!peer) return;
  peer.pc.onicecandidate = null;
  peer.pc.ontrack = null;
  peer.pc.onsignalingstatechange = null;
  peer.pc.close();
  peer.audio.srcObject = null;
  peer.audio.remove();
  if (peer.shareAudio) {
    peer.shareAudio.srcObject = null;
    peer.shareAudio.remove();
  }
  voicePeers.delete(userId);
  if (!voicePeers.size) paintVoiceSignal(null);
}

function stopVoiceLevel() {
  if (voiceLevelTimer) cancelAnimationFrame(voiceLevelTimer);
  voiceLevelTimer = 0;
  voiceGainNode = null;
  voiceSendStream = null;
  if (voiceAudioContext) {
    voiceAudioContext.close().catch(() => {});
    voiceAudioContext = null;
  }
}

function stopVoiceMicTest() {
  if (voiceMicTestAudio) {
    voiceMicTestAudio.pause();
    voiceMicTestAudio.srcObject = null;
    voiceMicTestAudio.remove();
    voiceMicTestAudio = null;
  }
  if (voiceMicTestStream) {
    voiceMicTestStream.getTracks().forEach((track) => track.stop());
    voiceMicTestStream = null;
  }
  const button = document.getElementById("voice-mic-test");
  if (button) button.textContent = "Mic Test";
}

async function toggleVoiceMicTest() {
  if (voiceMicTestAudio) {
    stopVoiceMicTest();
    return;
  }
  let stream = null;
  if (voiceSendStream && voiceSendStream.getAudioTracks().length) stream = voiceSendStream;
  else if (voiceLocalStream && voiceLocalStream.getAudioTracks().length) stream = voiceLocalStream;
  else {
    try {
      stream = await captureVoiceMic();
    } catch (err) {
      window.alert("Oneira can't use the microphone.");
      return;
    }
    voiceMicTestStream = stream;
  }
  const audio = document.createElement("audio");
  audio.autoplay = true;
  audio.srcObject = stream;
  document.body.appendChild(audio);
  voiceMicTestAudio = audio;
  applyVoiceTestVolume();
  audio.play().catch(() => {});
  const button = document.getElementById("voice-mic-test");
  if (button) button.textContent = "Stop Test";
}

function resetVoiceSettings() {
  [
    "oneira-voice-mic",
    "oneira-voice-speaker",
    "oneira-voice-mic-volume",
    "oneira-voice-speaker-volume",
    "oneira-voice-echo",
    "oneira-voice-noise",
    "oneira-voice-sensitivity-auto",
    "oneira-voice-sensitivity"
  ].forEach((key) => localStorage.removeItem(key));
  stopVoiceMicTest();
  applyVoicePlayback();
  applyVoiceMicGain();
  if (voiceLocalStream && voiceLocalStream.getAudioTracks().length) retargetVoiceMic();
}

function refreshVoiceFaces() {
  if (voiceStageChannelId) paintVoiceStage();
  if (typeof paintVoiceRails === "function") paintVoiceRails();
  if (typeof paintCallChrome === "function") paintCallChrome();
}

function voiceCameraMid(pc) {
  if (!voiceCameraStream || !pc) return "";
  const track = voiceCameraStream.getVideoTracks()[0];
  const sender = track && pc.getSenders().find((row) => row.track === track);
  return sender && sender.transceiver && sender.transceiver.mid ? sender.transceiver.mid : "";
}

function voiceCapCamera(pc) {
  if (!voiceCameraStream || !pc) return;
  const track = voiceCameraStream.getVideoTracks()[0];
  pc.getSenders().forEach((sender) => {
    if (!sender.track || sender.track !== track) return;
    try {
      const params = sender.getParameters();
      if (!params.encodings || !params.encodings.length) params.encodings = [{}];
      params.encodings[0].maxBitrate = 900000;
      params.encodings[0].maxFramerate = 30;
      sender.setParameters(params).catch(() => {});
    } catch (err) {
      return;
    }
  });
}

function voicePushCamera() {
  voiceEachPeer((peer, userId) => {
    const track = voiceCameraStream && voiceCameraStream.getVideoTracks()[0];
    if (!track) return;
    if (!peer.pc.getSenders().some((sender) => sender.track === track)) peer.pc.addTrack(track, voiceCameraStream);
    voiceCapCamera(peer.pc);
    if (peer.pc.signalingState === "stable") makeVoiceOffer(userId);
    else peer.shareOffer = true;
  });
  refreshVoiceFaces();
}

function voicePullCamera() {
  const tracks = voiceCameraStream ? voiceCameraStream.getTracks() : [];
  voiceEachPeer((peer, userId) => {
    peer.pc.getSenders().forEach((sender) => {
      if (sender.track && tracks.indexOf(sender.track) !== -1) peer.pc.removeTrack(sender);
    });
    peer.cameraStream = null;
    peer.cameraMid = "";
    if (peer.pc.signalingState === "stable") makeVoiceOffer(userId);
    else peer.shareOffer = true;
  });
  refreshVoiceFaces();
}

async function setVoiceCamera(on) {
  if (!voiceJoinedChannelId) return;
  if (!on) {
    if (voiceCameraStream) {
      voicePullCamera();
      voiceCameraStream.getTracks().forEach((track) => track.stop());
      voiceCameraStream = null;
    }
    voiceCameraOn = false;
    paintVoiceInputs();
    refreshVoiceFaces();
    return;
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: "user", width: { max: 1280 }, height: { max: 720 }, frameRate: { max: 30 } }
    });
    if (!voiceJoinedChannelId) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    if (voiceCameraStream) voiceCameraStream.getTracks().forEach((track) => track.stop());
    voiceCameraStream = stream;
    voiceCameraOn = true;
    paintVoiceInputs();
    voicePushCamera();
  } catch (err) {
    voiceCameraOn = false;
    paintVoiceInputs();
    window.alert("Oneira can't use the camera.");
  }
}

function stopVoiceMedia() {
  if (voiceCameraStream) {
    voiceCameraStream.getTracks().forEach((track) => track.stop());
    voiceCameraStream = null;
  }
  voiceCameraOn = false;
  if (typeof stopVoiceShare === "function") stopVoiceShare(true);
  if (voiceStatsTimer) clearInterval(voiceStatsTimer);
  voiceStatsTimer = 0;
  Array.from(voicePeers.keys()).forEach((userId) => closeVoicePeer(userId));
  stopVoiceLevel();
  if (voiceSpeaking) sendVoiceSpeaking(false);
  voiceSpeaking = false;
  stopVoiceMicTest();
  if (voiceLocalStream) {
    voiceLocalStream.getTracks().forEach((track) => track.stop());
    voiceLocalStream = null;
  }
  paintVoiceSignal(null);
}

function watchVoiceLevel() {
  stopVoiceLevel();
  if (!voiceLocalStream) return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  voiceAudioContext = new AudioCtx();
  voiceAudioContext.resume().catch(() => {});
  const source = voiceAudioContext.createMediaStreamSource(voiceLocalStream);
  voiceGainNode = voiceAudioContext.createGain();
  voiceGainNode.gain.value = voiceMicVolume();
  const dest = voiceAudioContext.createMediaStreamDestination();
  source.connect(voiceGainNode);
  voiceGainNode.connect(dest);
  voiceSendStream = dest.stream;
  const analyser = voiceAudioContext.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);
  const samples = new Uint8Array(analyser.fftSize);
  const tick = () => {
    voiceLevelTimer = requestAnimationFrame(tick);
    if (!voiceLocalStream) return;
    analyser.getByteTimeDomainData(samples);
    let sum = 0;
    for (let i = 0; i < samples.length; i += 1) {
      const sample = (samples[i] - 128) / 128;
      sum += sample * sample;
    }
    const level = Math.sqrt(sum / samples.length);
    const open = !voiceMuted && !voiceDeafened;
    if (open && level > voiceSpeakThreshold()) voiceSpeakUntil = performance.now() + 450;
    if (!open) voiceSpeakUntil = 0;
    const audible = open && performance.now() < voiceSpeakUntil;
    if (audible === voiceSpeaking) return;
    voiceSpeaking = audible;
    markVoiceSpeaking(myUserId, audible);
    sendVoiceSpeaking(audible);
  };
  tick();
}

async function sampleVoiceStats() {
  let worst = null;
  const peers = Array.from(voicePeers.values());
  for (let i = 0; i < peers.length; i += 1) {
    try {
      const stats = await peers[i].pc.getStats();
      stats.forEach((report) => {
        if (report.type !== "candidate-pair" || report.state !== "succeeded" || report.currentRoundTripTime == null) return;
        const ms = report.currentRoundTripTime * 1000;
        if (worst == null || ms > worst) worst = ms;
      });
    } catch (err) {
      continue;
    }
  }
  paintVoiceSignal(worst);
}

function queueVoiceIce(peer, candidate) {
  if (!peer.pc.remoteDescription) {
    peer.iceQueue.push(candidate);
    return;
  }
  peer.pc.addIceCandidate(candidate).catch(() => {});
}

async function flushVoiceIce(peer) {
  const queued = peer.iceQueue.splice(0);
  for (let i = 0; i < queued.length; i += 1) {
    try {
      await peer.pc.addIceCandidate(queued[i]);
    } catch (err) {
      continue;
    }
  }
}

async function makeVoiceOffer(userId) {
  const peer = voicePeers.get(userId);
  if (!peer || peer.makingOffer) return;
  peer.makingOffer = true;
  try {
    const offer = await peer.pc.createOffer();
    await peer.pc.setLocalDescription(offer);
    if (typeof voiceCapVideo === "function") voiceCapVideo(peer.pc);
    voiceCapCamera(peer.pc);
    sendVoiceSignal(userId, { kind: "offer", sdp: peer.pc.localDescription, camera_mid: voiceCameraMid(peer.pc) });
  } catch (err) {
    return;
  } finally {
    peer.makingOffer = false;
  }
}

function openVoicePeer(userId, fromOffer) {
  const pc = new RTCPeerConnection({ iceServers: voiceIceServers });
  const localTrack = voiceOutgoingTrack();
  if (localTrack) pc.addTrack(localTrack, voiceSendStream || voiceLocalStream);
  else pc.addTransceiver("audio", { direction: "recvonly" });
  if (voiceCameraStream) {
    const cameraTrack = voiceCameraStream.getVideoTracks()[0];
    if (cameraTrack) pc.addTrack(cameraTrack, voiceCameraStream);
  }
  if (typeof voiceViewerWantsShare === "function" && voiceViewerWantsShare(userId)) voiceAttachShare(pc);
  const audio = document.createElement("audio");
  audio.autoplay = true;
  audio.dataset.voiceUser = String(userId);
  document.body.appendChild(audio);
  const shareAudio = document.createElement("audio");
  shareAudio.autoplay = true;
  shareAudio.dataset.voiceShare = String(userId);
  document.body.appendChild(shareAudio);
  const peer = { pc: pc, audio: audio, shareAudio: shareAudio, videoStream: null, cameraStream: null, cameraMid: "", makingOffer: false, iceQueue: [], shareOffer: false };
  pc.ontrack = (event) => {
    const track = event.track;
    if (track.kind === "video") {
      const mid = event.transceiver && event.transceiver.mid;
      if (peer.cameraMid && mid === peer.cameraMid) {
        peer.cameraStream = event.streams[0] || new MediaStream([track]);
        track.onended = () => {
          peer.cameraStream = null;
          refreshVoiceFaces();
        };
        refreshVoiceFaces();
        return;
      }
      peer.videoStream = event.streams[0] || new MediaStream([track]);
      track.onended = () => {
        if (peer.videoStream) peer.videoStream = null;
        if (voiceStageChannelId) paintVoiceStage();
        if (typeof paintCallChrome === "function") paintCallChrome();
      };
      if (voiceStageChannelId) paintVoiceStage();
      if (typeof paintCallChrome === "function") paintCallChrome();
      return;
    }
    const element = peer.audio.srcObject ? peer.shareAudio : peer.audio;
    element.srcObject = event.streams[0] || new MediaStream([track]);
    element.muted = voiceDeafened;
    element.volume = voiceSpeakerVolume();
    applyVoiceSink(element);
    element.play().catch(() => {});
  };
  pc.onsignalingstatechange = () => {
    if (pc.signalingState !== "stable" || !peer.shareOffer) return;
    peer.shareOffer = false;
    makeVoiceOffer(userId);
  };
  pc.onicecandidate = (event) => {
    if (!event.candidate) return;
    sendVoiceSignal(userId, { kind: "ice", candidate: event.candidate.toJSON() });
  };
  voicePeers.set(userId, peer);
  if (!fromOffer && Number(myUserId) < Number(userId)) makeVoiceOffer(userId);
  else if (fromOffer && voiceShareStream && typeof voiceViewerWantsShare === "function" && voiceViewerWantsShare(userId)) peer.shareOffer = true;
  return peer;
}

function voiceEachPeer(fn) {
  voicePeers.forEach(fn);
}

function voicePeer(userId) {
  return voicePeers.get(Number(userId));
}

async function receiveVoiceSignal(data) {
  if (!data || !voiceJoinedChannelId || String(data.channel_id) !== String(voiceJoinedChannelId)) return;
  const userId = Number(data.from_user_id);
  if (!userId || userId === Number(myUserId)) return;
  const payload = data.payload || {};
  if (!voiceLocalStream) await ensureVoiceMedia();
  const existing = voicePeers.get(userId);
  const peer = existing || openVoicePeer(userId, payload.kind === "offer");
  if (payload.kind === "offer" && payload.sdp) {
    peer.cameraMid = payload.camera_mid || "";
    if (!peer.cameraMid) peer.cameraStream = null;
    const collision = peer.makingOffer || peer.pc.signalingState !== "stable";
    if (collision && Number(myUserId) < userId) return;
    try {
      await peer.pc.setRemoteDescription(payload.sdp);
      await flushVoiceIce(peer);
      const answer = await peer.pc.createAnswer();
      await peer.pc.setLocalDescription(answer);
      sendVoiceSignal(userId, { kind: "answer", sdp: peer.pc.localDescription, camera_mid: voiceCameraMid(peer.pc) });
    } catch (err) {
      return;
    }
    return;
  }
  if (payload.kind === "answer" && payload.sdp) {
    if (Object.prototype.hasOwnProperty.call(payload, "camera_mid")) {
      peer.cameraMid = payload.camera_mid || "";
      if (!peer.cameraMid) peer.cameraStream = null;
    }
    try {
      await peer.pc.setRemoteDescription(payload.sdp);
      await flushVoiceIce(peer);
    } catch (err) {
      return;
    }
    return;
  }
  if (payload.kind === "ice" && payload.candidate) queueVoiceIce(peer, payload.candidate);
}

function connectVoicePeers() {
  if (!voiceJoinedChannelId || !voiceLocalStream) return;
  const ids = new Set();
  voiceMeshPeople().forEach((person) => {
    const userId = Number(person.user_id);
    if (!userId || userId === Number(myUserId)) return;
    ids.add(userId);
    if (!voicePeers.has(userId)) openVoicePeer(userId, false);
  });
  Array.from(voicePeers.keys()).forEach((userId) => {
    if (!ids.has(userId)) closeVoicePeer(userId);
  });
}

function ensureVoiceMedia() {
  if (!voiceJoinedChannelId) return Promise.resolve();
  if (voiceLocalStream) {
    connectVoicePeers();
    return Promise.resolve();
  }
  if (voiceMediaStarting) return voiceMediaStarting;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.resolve();
  voiceMediaStarting = (async () => {
    try {
      await loadVoiceIce();
      if (!voiceJoinedChannelId) return;
      let stream = null;
      if (!voiceCanTalk) stream = new MediaStream();
      else {
        try {
          stream = await captureVoiceMic();
        } catch (err) {
          stream = new MediaStream();
          window.alert("Oneira can't use the microphone. You can still hear the channel.");
        }
      }
      if (!voiceJoinedChannelId) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      voiceLocalStream = stream;
      applyVoiceSendState();
      if (voiceLocalStream.getAudioTracks().length) watchVoiceLevel();
      if (voiceStatsTimer) clearInterval(voiceStatsTimer);
      voiceStatsTimer = setInterval(sampleVoiceStats, 2000);
      refreshVoiceDevices();
      connectVoicePeers();
    } finally {
      voiceMediaStarting = null;
    }
  })();
  return voiceMediaStarting;
}

async function retargetVoiceMic() {
  if (!voiceLocalStream) return;
  let next = null;
  try {
    next = await captureVoiceMic();
  } catch (err) {
    return;
  }
  const track = next.getAudioTracks()[0];
  if (!track) {
    next.getTracks().forEach((item) => item.stop());
    return;
  }
  voiceLocalStream.getTracks().forEach((item) => item.stop());
  voiceLocalStream = next;
  applyVoiceSendState();
  watchVoiceLevel();
  const outgoing = voiceOutgoingTrack();
  let missingSender = !outgoing;
  voicePeers.forEach((peer) => {
    const sender = peer.pc.getSenders().find((row) => row.track && row.track.kind === "audio");
    if (sender && outgoing) sender.replaceTrack(outgoing);
    else missingSender = true;
  });
  if (!missingSender) return;
  Array.from(voicePeers.keys()).forEach((userId) => closeVoicePeer(userId));
  connectVoicePeers();
}

function retargetVoiceSpeaker() {
  applyVoicePlayback();
}

async function openVoiceSettings() {
  const menu = document.getElementById("voice-more");
  if (menu) menu.hidden = true;
  if (typeof openSettings === "function") await openSettings();
  if (typeof jumpToSettings === "function") jumpToSettings("voice-video");
}

function bindVoiceControls() {
  const leave = document.getElementById("voice-ctrl-leave");
  if (leave) leave.addEventListener("click", () => leaveVoiceChannel());
  const cardLeave = document.getElementById("voice-user-leave");
  if (cardLeave) cardLeave.addEventListener("click", () => leaveVoiceChannel());
  const menu = document.getElementById("voice-more");
  const settings = document.getElementById("voice-ctrl-settings");
  if (settings) settings.addEventListener("click", () => openVoiceSettings());
  const callSettings = document.getElementById("chat-call-settings");
  if (callSettings) callSettings.addEventListener("click", () => openVoiceSettings());
  const legacySettings = document.getElementById("voice-more-settings");
  if (legacySettings) legacySettings.addEventListener("click", () => openVoiceSettings());
  const footerSettings = document.getElementById("footer-settings");
  if (footerSettings) {
    footerSettings.addEventListener("click", () => {
      if (typeof openSettings === "function") openSettings();
    });
  }
  const footerMute = document.getElementById("footer-mute");
  const stageMute = document.getElementById("voice-ctrl-mute");
  const lobbyMute = document.getElementById("voice-lobby-mute");
  const toggleMute = () => {
    if (!voiceCanTalk || voiceServerMuted || voiceServerDeafened) return;
    voiceMuted = !voiceMuted;
    if (!voiceMuted) voiceDeafened = false;
    paintVoiceInputs();
  };
  const callMute = document.getElementById("chat-call-mute");
  if (footerMute) {
    footerMute.disabled = false;
    footerMute.addEventListener("click", toggleMute);
  }
  if (stageMute) {
    stageMute.disabled = false;
    stageMute.addEventListener("click", toggleMute);
  }
  if (lobbyMute) lobbyMute.addEventListener("click", toggleMute);
  if (callMute) callMute.addEventListener("click", toggleMute);
  const lobbyJoin = document.getElementById("voice-lobby-join");
  if (lobbyJoin) lobbyJoin.addEventListener("click", () => confirmJoinVoice());
  const stageChat = document.getElementById("voice-ctrl-chat");
  if (stageChat) {
    stageChat.addEventListener("click", () => {
      const channel = voiceChannelById(voiceStageChannelId);
      if (typeof openVoiceTextChannel === "function") openVoiceTextChannel(channel);
    });
  }
  const chatClose = document.getElementById("voice-chat-close");
  if (chatClose) {
    chatClose.addEventListener("click", () => {
      const channel = voiceChannelById(voiceStageChannelId);
      if (voiceTextOpen && typeof openVoiceTextChannel === "function") openVoiceTextChannel(channel);
    });
  }
  const footerDeafen = document.getElementById("footer-deafen");
  if (footerDeafen) {
    footerDeafen.addEventListener("click", () => {
      if (voiceServerDeafened) return;
      voiceDeafened = !voiceDeafened;
      if (voiceDeafened) voiceMuted = true;
      paintVoiceInputs();
    });
  }
  const toggleCamera = () => {
    setVoiceCamera(!voiceCameraOn);
  };
  const cardCamera = document.getElementById("voice-user-camera");
  const stageCamera = document.getElementById("voice-ctrl-camera");
  const callCamera = document.getElementById("chat-call-camera");
  if (cardCamera) cardCamera.addEventListener("click", toggleCamera);
  if (stageCamera) stageCamera.addEventListener("click", toggleCamera);
  if (callCamera) callCamera.addEventListener("click", toggleCamera);
  const cardScreen = document.getElementById("voice-user-screen");
  const stageScreen = document.getElementById("voice-ctrl-screen");
  const callScreen = document.getElementById("chat-call-share");
  if (cardScreen) cardScreen.addEventListener("click", () => openVoiceShare());
  if (stageScreen) stageScreen.addEventListener("click", () => openVoiceShare());
  if (callScreen) callScreen.addEventListener("click", () => openVoiceShare());
  const shareOverlay = document.getElementById("voice-share-overlay");
  if (shareOverlay) {
    shareOverlay.addEventListener("click", (event) => {
      if (event.target !== shareOverlay) return;
      shareOverlay.hidden = true;
      if (typeof hideVoiceShare === "function") hideVoiceShare();
    });
  }
  document.addEventListener("click", (event) => {
    if (menu && !menu.hidden && !event.target.closest("#voice-more")) menu.hidden = true;
  });
  const voiceChatInput = document.getElementById("voice-chat-input");
  if (voiceChatInput) {
    voiceChatInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendVoiceChatMessage();
      }
    });
  }
  paintVoiceInputs();
}

bindVoiceControls();
