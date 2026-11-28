let mobileSearchTab = "members";
let mobileSearchPinsPage = 1;

function mobileSearchScreenOpen() {
  const screen = document.getElementById("mobile-search-screen");
  return !!(document.documentElement.classList.contains("oneira-phone") && screen && !screen.hidden);
}

function extraSearchHas() {
  if (!mobileSearchScreenOpen()) return [];
  if (mobileSearchTab === "media") return ["image", "video"];
  if (mobileSearchTab === "links") return ["link"];
  if (mobileSearchTab === "files") return ["file"];
  return [];
}

function mobileSearchPinsUseQuery() {
  const input = document.getElementById("mobile-search-input");
  if (((input && input.value) || "").trim()) return true;
  if (typeof searchFilters === "undefined" || !searchFilters) return false;
  if (searchFilters.author_id != null) return true;
  if (searchFilters.mentions_user_id != null) return true;
  if ((searchFilters.has || []).length) return true;
  if (searchFilters.pinned != null) return true;
  if (searchFilters.before || searchFilters.after || searchFilters.during) return true;
  if (searchFilters.channel_id != null && Number(searchFilters.channel_id) !== Number(currentChannelId)) return true;
  return false;
}

function mobileSearchPlaceKind() {
  const view = document.querySelector(".main-view.active");
  if (!view) return "";
  if (view.id === "view-chat" && openChatType === "dm") return "dm";
  if (view.id === "view-chat" && openChatType === "party") return "party";
  if (view.id === "view-channel") return "server";
  if (view.id === "view-community") {
    const room = document.getElementById("community-pane-room-chat");
    if (room && !room.hidden) return "room";
  }
  return "";
}

function mobileSearchCanOpen() {
  return !!mobileSearchPlaceKind();
}

function mobileSearchScopeName() {
  const kind = mobileSearchPlaceKind();
  if (kind === "dm" || kind === "party") return String(openChatName || "").trim();
  if (kind === "server") {
    const named = String(typeof currentChannelName !== "undefined" && currentChannelName ? currentChannelName : "").trim();
    if (named) return named.replace(/^#/, "").trim();
    const title = document.getElementById("channel-header-title");
    return title ? String(title.textContent || "").trim().replace(/^#/, "").trim() : "";
  }
  if (kind === "room") {
    const title = document.getElementById("community-room-chat-title");
    return title ? String(title.textContent || "").trim() : "";
  }
  return "";
}

function paintMobileSearchScopeChip() {
  const host = document.getElementById("mobile-search-chips");
  if (!host) return;
  const existing = host.querySelector(".is-scope");
  if (existing) existing.remove();
  if (mobileSearchPlaceKind() === "server") return;
  const name = mobileSearchScopeName();
  if (!name) return;
  const chip = document.createElement("span");
  chip.className = "chat-search-chip is-scope";
  chip.textContent = "in: " + name;
  host.insertBefore(chip, host.firstChild);
}

function onMobileSearchFiltersChanged() {
  if (!mobileSearchScreenOpen()) return;
  paintMobileSearchScopeChip();
  paintMobileSearchBody();
}

function mobileSearchMemberQuery() {
  const input = document.getElementById("mobile-search-input");
  let query = ((input && input.value) || "").trim().toLowerCase();
  if (query.charAt(0) === "@") query = query.slice(1).trim();
  return query;
}

function mobileSearchMemberMatch(member, query) {
  if (!query) return true;
  return [member.nickname, member.display_name, member.username].some((value) => {
    return String(value || "").trim().toLowerCase().indexOf(query) === 0;
  });
}

function mobileSearchDmPerson() {
  if (typeof memberList !== "undefined" && Array.isArray(memberList)) {
    const hit = memberList.find((row) => Number(row.id) === Number(openChatId));
    if (hit) return hit;
  }
  let status = "offline";
  if (typeof conversationList !== "undefined" && Array.isArray(conversationList)) {
    const convo = conversationList.find((row) => row.type === "dm" && Number(row.id) === Number(openChatId));
    if (convo) {
      status = typeof personPresence === "function" ? personPresence(convo) : (convo.presence || convo.status || "offline");
    }
  }
  return {
    id: openChatId,
    username: openChatName || "",
    avatar: typeof faceForUser === "function" ? faceForUser(openChatId) : {},
    status: status
  };
}

function mobileSearchSelfMember() {
  if (typeof myUserId === "undefined" || myUserId == null) return null;
  if (typeof memberList !== "undefined" && Array.isArray(memberList)) {
    const hit = memberList.find((row) => Number(row.id) === Number(myUserId));
    if (hit) return hit;
  }
  if (typeof communityRoomMemberRows !== "undefined" && Array.isArray(communityRoomMemberRows)) {
    const hit = communityRoomMemberRows.find((row) => Number(row.id) === Number(myUserId));
    if (hit) return hit;
  }
  let status = "online";
  if (typeof ownPresenceMode === "function") {
    const mode = ownPresenceMode();
    status = typeof presencePipClass === "function" ? presencePipClass(mode) : mode;
  }
  const avatar = typeof faceForUser === "function"
    ? faceForUser(myUserId)
    : ((typeof ownIdentityCache !== "undefined" && ownIdentityCache) ? ownIdentityCache.avatar : {});
  return {
    id: myUserId,
    username: myUsername || "",
    display_name: typeof myDisplayName !== "undefined" ? myDisplayName : "",
    avatar: avatar || {},
    status: status
  };
}

function mobileSearchEnsureSelf(rows) {
  const list = Array.isArray(rows) ? rows.slice() : [];
  if (typeof myUserId === "undefined" || myUserId == null) return list;
  if (list.some((row) => Number(row.id) === Number(myUserId))) return list;
  const self = mobileSearchSelfMember();
  if (self) list.push(self);
  return list;
}

function mobileSearchMemberRows() {
  const query = mobileSearchMemberQuery();
  const kind = mobileSearchPlaceKind();
  let rows = [];
  if (kind === "dm" && openChatId) {
    rows = [mobileSearchDmPerson()];
  } else if (kind === "room" && typeof communityRoomMemberRows !== "undefined") {
    rows = communityRoomMemberRows.slice();
  } else if (typeof memberList !== "undefined" && Array.isArray(memberList)) {
    rows = memberList.slice();
  }
  rows = rows.filter((member) => {
    if (typeof memberCanSeeCurrentChannel === "function" && !memberCanSeeCurrentChannel(member)) return false;
    return true;
  });
  rows = mobileSearchEnsureSelf(rows);
  return rows.filter((member) => mobileSearchMemberMatch(member, query));
}

function mobileSearchCanInvite() {
  const kind = mobileSearchPlaceKind();
  if (kind === "server" && typeof canInviteMembers === "function" && canInviteMembers()) return "server";
  if (kind === "party" && openChatId) return "party";
  return "";
}

function paintMobileSearchInvite(body) {
  const kind = mobileSearchCanInvite();
  if (!kind) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "mobile-search-invite";
  const mark = document.createElement("span");
  mark.className = "mobile-search-invite-mark";
  mark.textContent = "+";
  const label = document.createElement("span");
  label.textContent = kind === "party" ? "Add Members" : "Invite Members";
  btn.appendChild(mark);
  btn.appendChild(label);
  btn.addEventListener("click", () => {
    if (kind === "server" && typeof openInviteModal === "function") {
      const name = typeof currentServerData !== "undefined" && currentServerData ? currentServerData.name : "";
      openInviteModal("server", currentServerId, name);
      return;
    }
    if (kind === "party" && typeof openInviteModal === "function") {
      openInviteModal("party", openChatId, openChatName);
    }
  });
  body.appendChild(btn);
}

function paintMobileSearchEmpty(text) {
  const body = document.getElementById("mobile-search-body");
  const footer = document.getElementById("mobile-search-footer");
  if (!body) return;
  body.replaceChildren();
  const empty = document.createElement("div");
  empty.className = "search-results-empty";
  empty.textContent = text || "No messages matched that search.";
  body.appendChild(empty);
  if (footer) {
    footer.hidden = true;
    footer.replaceChildren();
  }
}

function paintMobileSearchMembers() {
  const body = document.getElementById("mobile-search-body");
  const footer = document.getElementById("mobile-search-footer");
  if (!body) return;
  body.replaceChildren();
  if (footer) {
    footer.hidden = true;
    footer.replaceChildren();
  }
  paintMobileSearchInvite(body);
  const shown = mobileSearchMemberRows();
  const query = mobileSearchMemberQuery();
  if (!shown.length) {
    const empty = document.createElement("div");
    empty.className = "member-rail-empty";
    empty.textContent = query ? "No members found" : "No members";
    body.appendChild(empty);
    return;
  }
  if (query) {
    shown.sort((a, b) => {
      const left = typeof memberVisibleName === "function" ? memberVisibleName(a) : (a.username || "");
      const right = typeof memberVisibleName === "function" ? memberVisibleName(b) : (b.username || "");
      return left.localeCompare(right, undefined, { sensitivity: "base" });
    });
    shown.forEach((member) => {
      if (typeof buildMemberRow !== "function") return;
      const row = buildMemberRow(member);
      row.dataset.memberGroup = "search";
      body.appendChild(row);
      const face = row.querySelector(".avatar-dot");
      if (face && typeof paintUserFace === "function") {
        paintUserFace(face, member, { name: member.username, userId: member.id });
      }
    });
    return;
  }
  const online = [];
  const offline = [];
  shown.forEach((member) => {
    if (typeof memberAppearsOnline === "function" && memberAppearsOnline(member.status)) online.push(member);
    else offline.push(member);
  });
  const byName = (a, b) => {
    const left = typeof memberVisibleName === "function" ? memberVisibleName(a) : (a.username || "");
    const right = typeof memberVisibleName === "function" ? memberVisibleName(b) : (b.username || "");
    return left.localeCompare(right, undefined, { sensitivity: "base" });
  };
  online.sort(byName);
  offline.sort(byName);
  if (mobileSearchPlaceKind() === "server" && typeof appendMemberGroup === "function") {
    const groups = new Map();
    const leftover = [];
    online.forEach((member) => {
      const hoist = member.hoist_role;
      if (hoist && hoist.id != null) {
        const key = String(hoist.id);
        if (!groups.has(key)) groups.set(key, { role: hoist, members: [] });
        groups.get(key).members.push(member);
      } else {
        leftover.push(member);
      }
    });
    Array.from(groups.values())
      .sort((a, b) => (a.role.position || 0) - (b.role.position || 0) || (a.role.id - b.role.id))
      .forEach((group) => {
        appendMemberGroup(body, group.role.name || "Role", group.members, group.role.color, "hoist-" + group.role.id, group.role);
      });
    appendMemberGroup(body, "Online", leftover, null, "online");
  } else if (typeof appendMemberGroup === "function") {
    appendMemberGroup(body, "Online", online, null, "online");
  }
  if (typeof appendMemberGroup === "function") appendMemberGroup(body, "Offline", offline, null, "offline");
}

function paintMobileSearchPager(footer, page, pages, onPage) {
  if (!footer) return;
  footer.replaceChildren();
  if (pages <= 1) {
    footer.hidden = true;
    return;
  }
  footer.hidden = false;
  const prev = document.createElement("button");
  prev.type = "button";
  prev.className = "settings-row-btn";
  prev.textContent = "Previous";
  prev.disabled = page <= 1;
  prev.addEventListener("click", () => onPage(page - 1));
  const label = document.createElement("span");
  label.className = "pins-page-label";
  label.textContent = "Page " + page + " of " + pages;
  const next = document.createElement("button");
  next.type = "button";
  next.className = "settings-row-btn";
  next.textContent = "Next";
  next.disabled = page >= pages;
  next.addEventListener("click", () => onPage(page + 1));
  footer.appendChild(prev);
  footer.appendChild(label);
  footer.appendChild(next);
}

async function paintMobileSearchPins(page) {
  const body = document.getElementById("mobile-search-body");
  const footer = document.getElementById("mobile-search-footer");
  if (!body) return;
  body.replaceChildren();
  if (footer) {
    footer.hidden = true;
    footer.replaceChildren();
  }
  if (typeof resolveCurrentPinScope !== "function") {
    paintMobileSearchEmpty("This chat doesn't have any pinned messages...yet.");
    return;
  }
  const loading = document.createElement("div");
  loading.className = "search-results-empty";
  loading.textContent = "Searching…";
  body.appendChild(loading);
  const scope = await resolveCurrentPinScope();
  if (!mobileSearchScreenOpen() || mobileSearchTab !== "pins") return;
  if (!scope) {
    paintMobileSearchEmpty("This chat doesn't have any pinned messages...yet.");
    return;
  }
  mobileSearchPinsPage = Math.max(1, page || 1);
  try {
    const response = await fetch(
      `https://${serverAddress}/pins/${scope.kind}/${scope.id}?page=${mobileSearchPinsPage}`,
      { credentials: "include" }
    );
    const data = await response.json().catch(() => ({}));
    if (!mobileSearchScreenOpen() || mobileSearchTab !== "pins") return;
    body.replaceChildren();
    if (!response.ok) {
      paintMobileSearchEmpty((typeof data.detail === "string" && data.detail) || "Could not load pins.");
      return;
    }
    const messages = data.messages || [];
    if (!messages.length) {
      paintMobileSearchEmpty("This chat doesn't have any pinned messages...yet.");
      return;
    }
    messages.forEach((row) => {
      if (typeof buildPinRow === "function") body.appendChild(buildPinRow(row));
    });
    paintMobileSearchPager(footer, data.page || mobileSearchPinsPage, data.pages || 1, (nextPage) => {
      paintMobileSearchPins(nextPage);
    });
  } catch (e) {
    if (!mobileSearchScreenOpen() || mobileSearchTab !== "pins") return;
    paintMobileSearchEmpty("Could not load pins.");
  }
}

function paintMobileSearchBody() {
  if (!mobileSearchScreenOpen()) return;
  if (mobileSearchTab === "members") {
    paintMobileSearchMembers();
    return;
  }
  if (mobileSearchTab === "pins") {
    if (mobileSearchPinsUseQuery()) {
      if (typeof runSearch === "function") runSearch(1);
      return;
    }
    paintMobileSearchPins(1);
    return;
  }
  if (typeof runSearch === "function") runSearch(1);
}

function setMobileSearchTab(tab) {
  mobileSearchTab = tab || "members";
  if (typeof pinsPanelOpen !== "undefined") pinsPanelOpen = mobileSearchTab === "pins";
  document.querySelectorAll("#mobile-search-tabs .mobile-search-tab").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-search-tab") === mobileSearchTab);
  });
  paintMobileSearchBody();
}

function applyMobileSearchChannelScope() {
  if (mobileSearchPlaceKind() !== "server" || !currentChannelId) return;
  searchFilters.channel_id = currentChannelId;
  searchFilters.channel_name = mobileSearchScopeName();
}

function openMobileSearch(startTab) {
  if (!document.documentElement.classList.contains("oneira-phone")) return;
  if (!mobileSearchCanOpen()) return;
  const screen = document.getElementById("mobile-search-screen");
  const input = document.getElementById("mobile-search-input");
  if (!screen) return;
  if (typeof closeSearchDropdown === "function") closeSearchDropdown();
  if (typeof resetSearchFilters === "function") resetSearchFilters();
  applyMobileSearchChannelScope();
  if (input) input.value = "";
  if (typeof syncSearchInputValues === "function") syncSearchInputValues(input);
  screen.hidden = false;
  mobileSearchTab = startTab || "members";
  if (typeof pinsPanelOpen !== "undefined") pinsPanelOpen = mobileSearchTab === "pins";
  document.querySelectorAll("#mobile-search-tabs .mobile-search-tab").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-search-tab") === mobileSearchTab);
  });
  if (typeof paintSearchChips === "function") paintSearchChips();
  else {
    paintMobileSearchScopeChip();
    paintMobileSearchBody();
  }
}

function closeMobileSearch() {
  const screen = document.getElementById("mobile-search-screen");
  const input = document.getElementById("mobile-search-input");
  if (typeof closeSearchDropdown === "function") closeSearchDropdown();
  if (input) {
    input.blur();
    input.value = "";
  }
  if (screen) screen.hidden = true;
  if (typeof pinsPanelOpen !== "undefined") pinsPanelOpen = false;
  if (typeof resetSearchFilters === "function") resetSearchFilters();
  if (typeof syncSearchInputValues === "function") syncSearchInputValues(input);
  if (typeof paintSearchChips === "function") paintSearchChips();
}

function bindMobileSearch() {
  const back = document.getElementById("mobile-search-back");
  if (back) back.addEventListener("click", () => closeMobileSearch());
  const filters = document.getElementById("mobile-search-filters");
  if (filters) {
    filters.addEventListener("click", () => {
      if (typeof openSearchFilterDropdown === "function") openSearchFilterDropdown();
    });
  }
  const input = document.getElementById("mobile-search-input");
  if (input) {
    input.addEventListener("input", () => {
      if (typeof syncSearchInputValues === "function") syncSearchInputValues(input);
      paintMobileSearchBody();
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        if (typeof closeSearchDropdown === "function") closeSearchDropdown();
        paintMobileSearchBody();
      } else if (e.key === "Escape") {
        closeMobileSearch();
      }
    });
  }
  document.querySelectorAll("#mobile-search-tabs .mobile-search-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      setMobileSearchTab(btn.getAttribute("data-search-tab"));
    });
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bindMobileSearch);
} else {
  bindMobileSearch();
}
