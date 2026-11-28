let serverDndKind = null;
let serverDndId = null;
let serverDndCategoryId = null;
let serverDndMoved = false;
let serverDndDrop = null;

function serverDndConsumeClick() {
  if (!serverDndMoved) return false;
  serverDndMoved = false;
  return true;
}

function clearServerDndMarks() {
  document.querySelectorAll(".dnd-drop-before, .dnd-drop-after, .dnd-drop-into, .dnd-dragging").forEach((el) => {
    el.classList.remove("dnd-drop-before", "dnd-drop-after", "dnd-drop-into", "dnd-dragging");
  });
}

function markServerDndTarget(el, mode) {
  clearServerDndMarks();
  if (!el) return;
  if (serverDndKind === "server") {
    const wrap = document.querySelector(`.server-icon-wrap[data-server-id="${String(serverDndId)}"]`);
    if (wrap) wrap.classList.add("dnd-dragging");
  } else if (serverDndKind === "category") {
    const block = document.querySelector(`.category-block[data-category-id="${serverDndId}"]`);
    if (block) block.classList.add("dnd-dragging");
  } else if (serverDndKind === "channel") {
    const row = document.querySelector(`.channel-row[data-channel-id="${serverDndId}"]`);
    if (row) row.classList.add("dnd-dragging");
  } else if (serverDndKind === "role") {
    const row = document.querySelector(`.server-role-item[data-role-id="${String(serverDndId)}"]`);
    if (row) row.classList.add("dnd-dragging");
  } else if (serverDndKind === "voice-user") {
    document.querySelectorAll(`.voice-rail-user[data-user-id="${String(serverDndId)}"], .voice-tile[data-user-id="${String(serverDndId)}"]`).forEach((row) => {
      row.classList.add("dnd-dragging");
    });
  }
  if (mode === "before") el.classList.add("dnd-drop-before");
  else if (mode === "after") el.classList.add("dnd-drop-after");
  else if (mode === "into") el.classList.add("dnd-drop-into");
}

function endServerDnd() {
  clearServerDndMarks();
  serverDndKind = null;
  serverDndId = null;
  serverDndCategoryId = null;
  serverDndDrop = null;
}

async function postServerDnd(path, body) {
  const response = await fetch(`https://${serverAddress}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((typeof data.detail === "string" && data.detail) || "Could not reorder.");
  return data;
}

function nextRoleIdAfter(roleId) {
  const index = (serverRolesDraft || []).findIndex((row) => String(row.id) === String(roleId));
  if (index < 0 || index >= serverRolesDraft.length - 1) return null;
  return serverRolesDraft[index + 1].id;
}

function bindRoleDrag(btn, role) {
  if (!role || role.builtin) return;
  if (typeof canManageRoles === "function" && !canManageRoles()) return;
  if (typeof canEditServerRole === "function" && !canEditServerRole(role)) return;
  btn.draggable = true;
  btn.addEventListener("dragstart", (e) => {
    serverDndKind = "role";
    serverDndId = role.id;
    serverDndMoved = true;
    btn.classList.add("dnd-dragging");
    try { e.dataTransfer.setData("text/plain", String(role.id)); } catch (err) {}
    e.dataTransfer.effectAllowed = "move";
  });
  btn.addEventListener("dragend", () => endServerDnd());
  btn.addEventListener("dragover", (e) => {
    if (serverDndKind !== "role" || serverDndId == null) return;
    if (String(serverDndId) === String(role.id)) return;
    if (!role.builtin && typeof canEditServerRole === "function" && !canEditServerRole(role)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const rect = btn.getBoundingClientRect();
    const before = e.clientY < rect.top + rect.height / 2;
    serverDndDrop = { kind: "role", beforeId: before ? role.id : nextRoleIdAfter(role.id) };
    markServerDndTarget(btn, before ? "before" : "after");
  });
  btn.addEventListener("drop", (e) => {
    if (serverDndKind !== "role" || serverDndId == null) return;
    e.preventDefault();
    e.stopPropagation();
    const movedId = serverDndId;
    const beforeId = serverDndDrop && serverDndDrop.kind === "role" ? serverDndDrop.beforeId : role.id;
    endServerDnd();
    serverDndMoved = true;
    if (String(movedId) === String(beforeId)) return;
    if (typeof moveServerRoleBefore === "function") moveServerRoleBefore(movedId, beforeId);
  });
}

function bindServerRailDrag(wrap, server) {
  if (phoneDndIsPhone()) {
    wrap.draggable = false;
    bindPhoneReorder(wrap, "server", server.id, null);
  } else {
    wrap.draggable = true;
  }
  wrap.addEventListener("dragstart", (e) => {
    serverDndKind = "server";
    serverDndId = server.id;
    serverDndMoved = true;
    wrap.classList.add("dnd-dragging");
    try { e.dataTransfer.setData("text/plain", String(server.id)); } catch (err) {}
    e.dataTransfer.effectAllowed = "move";
  });
  wrap.addEventListener("dragend", () => endServerDnd());
  wrap.addEventListener("dragover", (e) => {
    if (serverDndKind !== "server" || serverDndId == null) return;
    if (String(serverDndId) === String(server.id)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const rect = wrap.getBoundingClientRect();
    const before = e.clientY < rect.top + rect.height / 2;
    serverDndDrop = { kind: "server", beforeId: before ? server.id : nextServerIdAfter(server.id) };
    markServerDndTarget(wrap, before ? "before" : "after");
  });
  wrap.addEventListener("drop", async (e) => {
    if (serverDndKind !== "server" || serverDndId == null) return;
    e.preventDefault();
    e.stopPropagation();
    const movedId = serverDndId;
    const beforeId = serverDndDrop && serverDndDrop.kind === "server" ? serverDndDrop.beforeId : server.id;
    endServerDnd();
    if (String(movedId) === String(beforeId)) return;
    serverDndMoved = true;
    try {
      const data = await postServerDnd("/reorder_server_rail", {
        server_id: movedId,
        before_server_id: beforeId == null ? null : beforeId,
      });
      if (typeof applyServerRailOrder === "function") applyServerRailOrder(data.servers || []);
    } catch (err) {
      if (typeof loadServers === "function") loadServers();
    }
  });
}

function nextServerIdAfter(serverId) {
  const ids = (serverList || []).map((row) => row.id);
  const index = ids.findIndex((id) => String(id) === String(serverId));
  if (index < 0 || index >= ids.length - 1) return null;
  return ids[index + 1];
}

let phoneDndWatch = null;
let phoneDndDocBound = false;

function phoneDndIsPhone() {
  return typeof oneiraIsPhone === "function" && oneiraIsPhone();
}

function clearPhoneDndWatchTimer() {
  if (phoneDndWatch && phoneDndWatch.timer) {
    clearTimeout(phoneDndWatch.timer);
    phoneDndWatch.timer = null;
  }
}

function resetPhoneDndWatch() {
  clearPhoneDndWatchTimer();
  if (phoneDndWatch && phoneDndWatch.dragging) endServerDnd();
  phoneDndWatch = null;
}

function phoneDndSourceEl() {
  if (!phoneDndWatch) return null;
  if (phoneDndWatch.kind === "server") {
    return document.querySelector(`.server-icon-wrap[data-server-id="${String(phoneDndWatch.id)}"]`);
  }
  if (phoneDndWatch.kind === "category") {
    return document.querySelector(`.category-block[data-category-id="${phoneDndWatch.id}"]`);
  }
  if (phoneDndWatch.kind === "channel") {
    return document.querySelector(`.channel-row[data-channel-id="${phoneDndWatch.id}"]`);
  }
  return phoneDndWatch.el;
}

function ensurePhoneDndDoc() {
  if (phoneDndDocBound) return;
  phoneDndDocBound = true;
  document.addEventListener("touchmove", onPhoneDndMove, { capture: true, passive: false });
  document.addEventListener("touchend", onPhoneDndEnd, { capture: true, passive: false });
  document.addEventListener("touchcancel", onPhoneDndEnd, { capture: true, passive: true });
}

function bindPhoneReorder(el, kind, id, categoryId) {
  if (!phoneDndIsPhone() || !el) return;
  el.draggable = false;
  ensurePhoneDndDoc();
  el.addEventListener("touchstart", (e) => {
    if (e.touches.length !== 1) return;
    if (e.target.closest && e.target.closest(".category-add-btn, .channel-settings-btn")) return;
    resetPhoneDndWatch();
    const t = e.touches[0];
    phoneDndWatch = {
      kind: kind,
      id: id,
      categoryId: categoryId,
      el: el,
      x: t.clientX,
      y: t.clientY,
      armed: false,
      dragging: false,
      timer: null
    };
    phoneDndWatch.timer = setTimeout(function () {
      if (!phoneDndWatch || phoneDndWatch.el !== el) return;
      phoneDndWatch.armed = true;
    }, 480);
  }, { passive: true });
}

function updatePhoneDndHover(x, y) {
  const source = phoneDndSourceEl();
  if (source) source.style.pointerEvents = "none";
  const hit = document.elementFromPoint(x, y);
  if (source) source.style.pointerEvents = "";
  if (!hit || !phoneDndWatch) return;
  if (phoneDndWatch.kind === "server") {
    const wrap = hit.closest(".server-icon-wrap");
    if (!wrap || wrap.dataset.serverId == null) return;
    if (String(wrap.dataset.serverId) === String(phoneDndWatch.id)) return;
    const rect = wrap.getBoundingClientRect();
    const before = y < rect.top + rect.height / 2;
    const sid = wrap.dataset.serverId;
    markServerDndTarget(wrap, before ? "before" : "after");
    serverDndDrop = { kind: "server", beforeId: before ? sid : nextServerIdAfter(sid) };
    return;
  }
  if (phoneDndWatch.kind === "category") {
    const block = hit.closest(".category-block");
    if (!block || block.dataset.categoryId == null) return;
    if (Number(block.dataset.categoryId) === Number(phoneDndWatch.id)) return;
    const rect = block.getBoundingClientRect();
    const before = y < rect.top + rect.height / 2;
    const cid = block.dataset.categoryId;
    markServerDndTarget(block, before ? "before" : "after");
    serverDndDrop = { kind: "category", beforeId: before ? cid : nextCategoryIdAfter(cid) };
    return;
  }
  const row = hit.closest(".channel-row");
  if (row && row.dataset.channelId != null) {
    if (Number(row.dataset.channelId) === Number(phoneDndWatch.id)) return;
    const rect = row.getBoundingClientRect();
    const before = y < rect.top + rect.height / 2;
    const catId = row.dataset.categoryId;
    const chId = row.dataset.channelId;
    markServerDndTarget(row, before ? "before" : "after");
    serverDndDrop = {
      kind: "channel",
      categoryId: catId,
      beforeId: before ? chId : nextChannelIdAfter(catId, chId)
    };
    return;
  }
  const block = hit.closest(".category-block");
  if (!block || block.dataset.categoryId == null) return;
  const zone = hit.closest(".category-channels") || block;
  markServerDndTarget(zone, "into");
  serverDndDrop = { kind: "channel", categoryId: block.dataset.categoryId, beforeId: null };
}

function onPhoneDndMove(e) {
  if (!phoneDndWatch) return;
  const t = e.touches[0];
  if (!t) return;
  const dx = Math.abs(t.clientX - phoneDndWatch.x);
  const dy = Math.abs(t.clientY - phoneDndWatch.y);
  if (!phoneDndWatch.armed && typeof activeMenuEl !== "undefined" && activeMenuEl) {
    phoneDndWatch.armed = true;
  }
  if (!phoneDndWatch.armed && !phoneDndWatch.dragging) {
    if (dx > 10 || dy > 10) resetPhoneDndWatch();
    return;
  }
  if (!phoneDndWatch.dragging) {
    if (dx <= 10 && dy <= 10) return;
    phoneDndWatch.dragging = true;
    clearPhoneDndWatchTimer();
    if (typeof closeContextMenu === "function") closeContextMenu();
    if (typeof mobileCancelDrawerClaim === "function") mobileCancelDrawerClaim();
    serverDndKind = phoneDndWatch.kind;
    serverDndId = phoneDndWatch.id;
    serverDndCategoryId = phoneDndWatch.categoryId;
    serverDndMoved = true;
    markServerDndTarget(phoneDndSourceEl() || phoneDndWatch.el, null);
  }
  e.preventDefault();
  updatePhoneDndHover(t.clientX, t.clientY);
}

function onPhoneDndEnd(e) {
  if (!phoneDndWatch) return;
  const watch = phoneDndWatch;
  const drop = serverDndDrop;
  const kind = serverDndKind;
  const movedId = serverDndId;
  clearPhoneDndWatchTimer();
  phoneDndWatch = null;
  if (watch.dragging) {
    if (e && e.preventDefault) e.preventDefault();
    commitPhoneDndDrop(drop, kind, movedId);
    return;
  }
  if (watch.armed) serverDndMoved = true;
}

async function commitPhoneDndDrop(drop, kind, movedId) {
  if (drop == null) drop = serverDndDrop;
  if (kind == null) kind = serverDndKind;
  if (movedId == null) movedId = serverDndId;
  if (kind === "server") {
    if (!drop || drop.kind !== "server") {
      endServerDnd();
      serverDndMoved = true;
      return;
    }
    const beforeId = drop.beforeId;
    endServerDnd();
    serverDndMoved = true;
    if (beforeId != null && String(movedId) === String(beforeId)) return;
    try {
      const data = await postServerDnd("/reorder_server_rail", {
        server_id: movedId,
        before_server_id: beforeId == null ? null : beforeId,
      });
      if (typeof applyServerRailOrder === "function") applyServerRailOrder(data.servers || []);
    } catch (err) {
      if (typeof loadServers === "function") loadServers();
    }
    return;
  }
  if (kind === "category") {
    if (!drop || drop.kind !== "category") {
      endServerDnd();
      serverDndMoved = true;
      return;
    }
    const beforeId = drop.beforeId;
    endServerDnd();
    serverDndMoved = true;
    if (beforeId != null && Number(movedId) === Number(beforeId)) return;
    try {
      const data = await postServerDnd("/reorder_category", {
        category_id: Number(movedId),
        before_category_id: beforeId == null ? null : Number(beforeId),
      });
      if (typeof applyCategoriesReordered === "function") applyCategoriesReordered(data.categories || []);
    } catch (err) {
      if (currentServerId && typeof openServer === "function") openServer(currentServerId);
    }
    return;
  }
  if (kind === "channel") {
    if (!drop || drop.kind !== "channel") {
      endServerDnd();
      serverDndMoved = true;
      return;
    }
    await commitChannelDrop(drop);
    return;
  }
  endServerDnd();
}

function bindCategoryDrag(block, category) {
  const header = block.querySelector(".category-header");
  if (!header) return;
  if (phoneDndIsPhone()) {
    header.draggable = false;
    bindPhoneReorder(header, "category", category.id, null);
  } else {
    header.draggable = true;
  }
  header.addEventListener("dragstart", (e) => {
    if (e.target.closest(".category-add-btn")) {
      e.preventDefault();
      return;
    }
    serverDndKind = "category";
    serverDndId = category.id;
    serverDndMoved = true;
    block.classList.add("dnd-dragging");
    try { e.dataTransfer.setData("text/plain", String(category.id)); } catch (err) {}
    e.dataTransfer.effectAllowed = "move";
  });
  header.addEventListener("dragend", () => endServerDnd());
  block.addEventListener("dragover", (e) => {
    if (serverDndKind !== "category" || serverDndId == null) return;
    if (Number(serverDndId) === Number(category.id)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    const rect = block.getBoundingClientRect();
    const before = e.clientY < rect.top + rect.height / 2;
    serverDndDrop = {
      kind: "category",
      beforeId: before ? category.id : nextCategoryIdAfter(category.id),
    };
    markServerDndTarget(block, before ? "before" : "after");
  });
  block.addEventListener("drop", async (e) => {
    if (serverDndKind !== "category" || serverDndId == null) return;
    e.preventDefault();
    e.stopPropagation();
    const movedId = Number(serverDndId);
    const beforeId = serverDndDrop && serverDndDrop.kind === "category" ? serverDndDrop.beforeId : category.id;
    endServerDnd();
    if (Number(movedId) === Number(beforeId)) return;
    serverDndMoved = true;
    try {
      const data = await postServerDnd("/reorder_category", {
        category_id: movedId,
        before_category_id: beforeId == null ? null : Number(beforeId),
      });
      if (typeof applyCategoriesReordered === "function") applyCategoriesReordered(data.categories || []);
    } catch (err) {
      if (currentServerId && typeof openServer === "function") openServer(currentServerId);
    }
  });
}

function nextCategoryIdAfter(categoryId) {
  const ids = ((currentServerData && currentServerData.categories) || []).map((row) => row.id);
  const index = ids.findIndex((id) => Number(id) === Number(categoryId));
  if (index < 0 || index >= ids.length - 1) return null;
  return ids[index + 1];
}

function bindChannelDrag(row, channel) {
  if (phoneDndIsPhone()) {
    row.draggable = false;
    bindPhoneReorder(row, "channel", channel.id, channel.category_id);
  } else {
    row.draggable = true;
  }
  row.addEventListener("dragstart", (e) => {
    e.stopPropagation();
    serverDndKind = "channel";
    serverDndId = channel.id;
    serverDndCategoryId = channel.category_id;
    serverDndMoved = true;
    row.classList.add("dnd-dragging");
    try { e.dataTransfer.setData("text/plain", String(channel.id)); } catch (err) {}
    e.dataTransfer.effectAllowed = "move";
  });
  row.addEventListener("dragend", () => endServerDnd());
  row.addEventListener("dragover", (e) => {
    if (serverDndKind !== "channel" || serverDndId == null) return;
    if (Number(serverDndId) === Number(channel.id)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    const rect = row.getBoundingClientRect();
    const before = e.clientY < rect.top + rect.height / 2;
    serverDndDrop = {
      kind: "channel",
      categoryId: channel.category_id,
      beforeId: before ? channel.id : nextChannelIdAfter(channel.category_id, channel.id),
    };
    markServerDndTarget(row, before ? "before" : "after");
  });
  row.addEventListener("drop", async (e) => {
    if (serverDndKind !== "channel" || serverDndId == null) return;
    e.preventDefault();
    e.stopPropagation();
    await commitChannelDrop(serverDndDrop || {
      kind: "channel",
      categoryId: channel.category_id,
      beforeId: channel.id,
    });
  });
}

function nextChannelIdAfter(categoryId, channelId) {
  const category = ((currentServerData && currentServerData.categories) || []).find((row) => Number(row.id) === Number(categoryId));
  const ids = ((category && category.channels) || []).filter((row) => typeof channelVisibleInSidebar !== "function" || channelVisibleInSidebar(row)).map((row) => row.id);
  const index = ids.findIndex((id) => Number(id) === Number(channelId));
  if (index < 0 || index >= ids.length - 1) return null;
  return ids[index + 1];
}

function bindCategoryChannelDropZone(el, category) {
  el.addEventListener("dragover", (e) => {
    if (serverDndKind !== "channel" || serverDndId == null) return;
    if (e.target.closest(".channel-row")) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    serverDndDrop = { kind: "channel", categoryId: category.id, beforeId: null };
    markServerDndTarget(el, "into");
  });
  el.addEventListener("drop", async (e) => {
    if (serverDndKind !== "channel" || serverDndId == null) return;
    if (e.target.closest(".channel-row")) return;
    e.preventDefault();
    e.stopPropagation();
    await commitChannelDrop({ kind: "channel", categoryId: category.id, beforeId: null });
  });
}

async function commitChannelDrop(drop) {
  const movedId = Number(serverDndId);
  const categoryId = drop && drop.categoryId;
  const beforeId = drop && drop.beforeId;
  endServerDnd();
  if (!movedId || categoryId == null) return;
  serverDndMoved = true;
  try {
    const data = await postServerDnd("/reorder_channel", {
      channel_id: movedId,
      category_id: Number(categoryId),
      before_channel_id: beforeId == null ? null : Number(beforeId),
    });
    if (typeof applyChannelsReordered === "function") applyChannelsReordered(data.channels || []);
  } catch (err) {
    if (currentServerId && typeof openServer === "function") openServer(currentServerId);
  }
}

function bindVoiceUserDrag(line, person) {
  if (!line || !person || Number(person.user_id) === Number(myUserId)) return;
  if (typeof canModerateVoicePerson !== "function" || !canModerateVoicePerson(person, "move_voice")) return;
  line.draggable = true;
  line.addEventListener("dragstart", (e) => {
    e.stopPropagation();
    serverDndKind = "voice-user";
    serverDndId = person.user_id;
    serverDndMoved = true;
    line.classList.add("dnd-dragging");
    try { e.dataTransfer.setData("text/plain", String(person.user_id)); } catch (err) {}
    e.dataTransfer.effectAllowed = "move";
  });
  line.addEventListener("dragend", () => endServerDnd());
}

function bindVoiceMemberDrop(el, channelId) {
  if (!el || channelId == null || channelId === "") return;
  el.addEventListener("dragover", (e) => {
    if (serverDndKind !== "voice-user" || serverDndId == null) return;
    const here = typeof voiceChannelIdFor === "function" ? voiceChannelIdFor(serverDndId) : null;
    if (Number(here) === Number(channelId)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    serverDndDrop = { kind: "voice-user", channelId };
    markServerDndTarget(el, "into");
  });
  el.addEventListener("drop", async (e) => {
    if (serverDndKind !== "voice-user" || serverDndId == null) return;
    e.preventDefault();
    e.stopPropagation();
    const userId = Number(serverDndId);
    const destId = Number((serverDndDrop && serverDndDrop.kind === "voice-user" && serverDndDrop.channelId) || channelId);
    endServerDnd();
    serverDndMoved = true;
    if (typeof postVoiceModerate === "function") postVoiceModerate(userId, { dest_channel_id: destId });
  });
}

document.addEventListener("dragover", (e) => {
  if (!serverDndKind) return;
  e.preventDefault();
});

document.addEventListener("drop", (e) => {
  if (!serverDndKind) return;
  e.preventDefault();
  endServerDnd();
});
