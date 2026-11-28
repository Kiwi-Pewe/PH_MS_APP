let selectedPartyMembers = new Map();
let partyCreatePeople = [];
const MAX_PARTY_INVITES = 9;

document.getElementById("create-party-btn").addEventListener("click", openPartyModal);
document.getElementById("party-modal-close").addEventListener("click", closePartyModal);
const partyModalCancel = document.getElementById("party-modal-cancel");
if (partyModalCancel) partyModalCancel.addEventListener("click", closePartyModal);
document.getElementById("party-modal-overlay").addEventListener("click", (e) => {
  if (e.target.id === "party-modal-overlay") closePartyModal();
});
document.getElementById("party-modal-create-btn").addEventListener("click", submitCreateParty);
const partyModalSearch = document.getElementById("party-modal-search");
if (partyModalSearch) {
  partyModalSearch.addEventListener("input", () => paintPartyCreateResults());
  partyModalSearch.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    addFirstPartyCreateMatch();
  });
}
const partyModalFriendsOnly = document.getElementById("party-modal-friends-only");
const partyModalFriendsOfFriends = document.getElementById("party-modal-friends-of-friends");
if (partyModalFriendsOfFriends) {
  partyModalFriendsOfFriends.addEventListener("change", () => loadPartyCreatePeople());
}

function partyCreateFofOn() {
  return !!(partyModalFriendsOfFriends && partyModalFriendsOfFriends.checked);
}

function setPartyCreateError(text) {
  const err = document.getElementById("party-modal-error");
  if (!err) return;
  err.hidden = !text;
  err.textContent = text || "";
}

function partyCreatePersonName(person) {
  return (person && (person.display_name || person.username)) || "";
}

async function loadPartyCreatePeople() {
  try {
    const response = await fetch(
      `https://${serverAddress}/party_create_people?friends_of_friends=${partyCreateFofOn() ? "true" : "false"}`,
      { credentials: "include" }
    );
    const data = await response.json().catch(() => ({}));
    partyCreatePeople = response.ok && Array.isArray(data.people) ? data.people : [];
  } catch (e) {
    partyCreatePeople = [];
  }
  const allowed = new Set(partyCreatePeople.map((person) => Number(person.id)));
  Array.from(selectedPartyMembers.keys()).forEach((id) => {
    if (!allowed.has(Number(id))) selectedPartyMembers.delete(id);
  });
  const empty = document.getElementById("party-modal-empty-note");
  if (empty) empty.hidden = partyCreatePeople.length > 0;
  paintPartyCreatePills();
  paintPartyCreateResults();
}

function paintPartyCreatePills() {
  const host = document.getElementById("party-modal-pills");
  const count = document.getElementById("party-modal-count");
  if (count) count.textContent = selectedPartyMembers.size + " / " + MAX_PARTY_INVITES + " selected";
  if (!host) return;
  host.replaceChildren();
  selectedPartyMembers.forEach((person, id) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "party-modal-pill";
    chip.title = "Remove";
    const face = document.createElement("div");
    face.className = "avatar-dot";
    if (typeof paintUserFace === "function") paintUserFace(face, person, { name: partyCreatePersonName(person), userId: id });
    else face.textContent = typeof avatarLetter === "function" ? avatarLetter(partyCreatePersonName(person)) : "?";
    const label = document.createElement("span");
    label.textContent = partyCreatePersonName(person);
    const x = document.createElement("span");
    x.className = "party-modal-pill-x";
    x.textContent = "\u00d7";
    chip.appendChild(face);
    chip.appendChild(label);
    chip.appendChild(x);
    chip.addEventListener("click", () => {
      selectedPartyMembers.delete(id);
      paintPartyCreatePills();
      paintPartyCreateResults();
    });
    host.appendChild(chip);
  });
}

function partyCreateMatches() {
  const input = document.getElementById("party-modal-search");
  const needle = ((input && input.value) || "").trim().toLowerCase();
  if (!needle) return [];
  return partyCreatePeople.filter((person) => {
    if (selectedPartyMembers.has(Number(person.id))) return false;
    const name = partyCreatePersonName(person).toLowerCase();
    const username = String(person.username || "").toLowerCase();
    return name.indexOf(needle) !== -1 || username.indexOf(needle) !== -1;
  });
}

function paintPartyCreateResults() {
  const host = document.getElementById("party-modal-results");
  if (!host) return;
  const hits = partyCreateMatches();
  host.replaceChildren();
  if (!hits.length) {
    host.hidden = true;
    return;
  }
  host.hidden = false;
  hits.slice(0, 8).forEach((person) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "party-modal-hit";
    const face = document.createElement("div");
    face.className = "avatar-dot";
    if (typeof paintUserFace === "function") paintUserFace(face, person, { name: partyCreatePersonName(person), userId: person.id });
    else face.textContent = typeof avatarLetter === "function" ? avatarLetter(partyCreatePersonName(person)) : "?";
    const name = document.createElement("span");
    name.className = "party-modal-hit-name";
    name.textContent = partyCreatePersonName(person);
    btn.appendChild(face);
    btn.appendChild(name);
    btn.addEventListener("mousedown", (e) => e.preventDefault());
    btn.addEventListener("click", () => addPartyCreateMember(person));
    host.appendChild(btn);
  });
}

function addPartyCreateMember(person) {
  if (!person || person.id == null) return;
  if (selectedPartyMembers.size >= MAX_PARTY_INVITES) {
    setPartyCreateError("A party can have 9 other members.");
    return;
  }
  selectedPartyMembers.set(Number(person.id), person);
  const input = document.getElementById("party-modal-search");
  if (input) input.value = "";
  setPartyCreateError("");
  paintPartyCreatePills();
  paintPartyCreateResults();
}

function addFirstPartyCreateMatch() {
  const hits = partyCreateMatches();
  if (!hits.length) return;
  addPartyCreateMember(hits[0]);
}

async function openPartyModal() {
  selectedPartyMembers = new Map();
  partyCreatePeople = [];
  setPartyCreateError("");
  const name = document.getElementById("party-modal-name");
  if (name) name.value = "";
  const search = document.getElementById("party-modal-search");
  if (search) search.value = "";
  if (partyModalFriendsOnly) partyModalFriendsOnly.checked = true;
  if (partyModalFriendsOfFriends) {
    partyModalFriendsOfFriends.checked = false;
    partyModalFriendsOfFriends.disabled = false;
  }
  paintPartyCreatePills();
  const results = document.getElementById("party-modal-results");
  if (results) {
    results.hidden = true;
    results.replaceChildren();
  }
  const overlay = document.getElementById("party-modal-overlay");
  if (overlay) overlay.hidden = false;
  await loadPartyCreatePeople();
  if (name) name.focus();
}

function closePartyModal() {
  const overlay = document.getElementById("party-modal-overlay");
  if (overlay) overlay.hidden = true;
  const results = document.getElementById("party-modal-results");
  if (results) results.hidden = true;
}

async function submitCreateParty() {
  const nameInput = document.getElementById("party-modal-name");
  const name = nameInput ? String(nameInput.value || "").trim() : "";
  if (!name) {
    setPartyCreateError("Enter a party name.");
    if (nameInput) nameInput.focus();
    return;
  }
  setPartyCreateError("");
  const createBtn = document.getElementById("party-modal-create-btn");
  if (createBtn) createBtn.disabled = true;
  try {
    const response = await fetch(`https://${serverAddress}/create_party`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        party_name: name,
        member_ids: Array.from(selectedPartyMembers.keys()).map(Number),
        friends_only: !!(partyModalFriendsOnly && partyModalFriendsOnly.checked),
        allow_friends_of_friends: partyCreateFofOn()
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setPartyCreateError((typeof data.detail === "string" && data.detail) || "Could not create the party.");
      if (createBtn) createBtn.disabled = false;
      return;
    }
  } catch (e) {
    setPartyCreateError("Could not create the party.");
    if (createBtn) createBtn.disabled = false;
    return;
  }
  if (createBtn) createBtn.disabled = false;
  closePartyModal();
  loadConversations();
}

let editPartyId = null;
let editPartyFile = null;
let editPartyClear = false;
let editPartyPreviewUrl = "";

function setEditPartyError(text) {
  const err = document.getElementById("edit-party-error");
  if (!err) return;
  err.hidden = !text;
  err.textContent = text || "";
}

function setEditPartyBusy(busy) {
  const save = document.getElementById("edit-party-save");
  const cancel = document.getElementById("edit-party-cancel");
  const upload = document.getElementById("edit-party-upload");
  const remove = document.getElementById("edit-party-remove");
  if (save) save.disabled = !!busy;
  if (cancel) cancel.disabled = !!busy;
  if (upload) upload.disabled = !!busy;
  if (remove) remove.disabled = !!busy;
}

function paintEditPartyFace(name, iconUrl) {
  const face = document.getElementById("edit-party-face");
  if (!face) return;
  if (typeof paintPartyFace === "function") paintPartyFace(face, name, iconUrl);
  else face.textContent = typeof avatarLetter === "function" ? avatarLetter(name) : "?";
  const remove = document.getElementById("edit-party-remove");
  if (remove) remove.hidden = !iconUrl;
}

function closeEditParty() {
  editPartyId = null;
  editPartyFile = null;
  editPartyClear = false;
  if (editPartyPreviewUrl) {
    URL.revokeObjectURL(editPartyPreviewUrl);
    editPartyPreviewUrl = "";
  }
  const overlay = document.getElementById("edit-party-overlay");
  if (overlay) overlay.hidden = true;
  const input = document.getElementById("edit-party-file");
  if (input) input.value = "";
  setEditPartyError("");
  setEditPartyBusy(false);
}

function openEditParty(id) {
  const entry = (typeof conversationList !== "undefined" ? conversationList : []).find(
    (c) => c.type === "party" && Number(c.id) === Number(id)
  );
  if (!entry || Number(entry.ownerId) !== Number(myUserId)) return;
  if (editPartyPreviewUrl) {
    URL.revokeObjectURL(editPartyPreviewUrl);
    editPartyPreviewUrl = "";
  }
  editPartyId = id;
  editPartyFile = null;
  editPartyClear = false;
  const nameInput = document.getElementById("edit-party-name");
  if (nameInput) nameInput.value = entry.name || "";
  paintEditPartyFace(entry.name, entry.iconUrl);
  setEditPartyError("");
  const overlay = document.getElementById("edit-party-overlay");
  if (overlay) overlay.hidden = false;
  if (nameInput) nameInput.focus();
}

function pickEditPartyFile(file) {
  if (!file) return;
  if (typeof rejectProfileImage === "function") {
    const reason = rejectProfileImage(file);
    if (reason) {
      setEditPartyError(reason);
      return;
    }
  }
  if (editPartyPreviewUrl) URL.revokeObjectURL(editPartyPreviewUrl);
  editPartyFile = file;
  editPartyClear = false;
  editPartyPreviewUrl = URL.createObjectURL(file);
  const nameInput = document.getElementById("edit-party-name");
  paintEditPartyFace(nameInput ? nameInput.value : "", editPartyPreviewUrl);
  setEditPartyError("");
}

function clearEditPartyPicture() {
  if (editPartyPreviewUrl) {
    URL.revokeObjectURL(editPartyPreviewUrl);
    editPartyPreviewUrl = "";
  }
  editPartyFile = null;
  editPartyClear = true;
  const nameInput = document.getElementById("edit-party-name");
  paintEditPartyFace(nameInput ? nameInput.value : "", "");
  const input = document.getElementById("edit-party-file");
  if (input) input.value = "";
}

async function saveEditParty() {
  if (!editPartyId) return;
  const nameInput = document.getElementById("edit-party-name");
  const name = nameInput ? String(nameInput.value || "").trim() : "";
  if (!name) {
    setEditPartyError("Enter a party name.");
    if (nameInput) nameInput.focus();
    return;
  }
  setEditPartyBusy(true);
  setEditPartyError("");
  try {
    const payload = { party_id: editPartyId, party_name: name, clear_icon: !!editPartyClear };
    if (editPartyFile) {
      if (typeof uploadServerIconFile !== "function") throw new Error("Upload is not available.");
      const att = await uploadServerIconFile(editPartyFile);
      payload.clear_icon = false;
      payload.key = att.key;
      payload.mime = att.mime;
      payload.size = att.size;
      payload.name = att.name;
    }
    const response = await fetch(`https://${serverAddress}/update_party`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Could not save the party.");
    if (typeof applyPartyUpdated === "function") {
      applyPartyUpdated(data.id || editPartyId, data.party_name || name, data.icon_url, data.owner_id);
    }
    closeEditParty();
  } catch (err) {
    setEditPartyError(err.message || "Could not save the party.");
    setEditPartyBusy(false);
  }
}

(function bindEditParty() {
  const overlay = document.getElementById("edit-party-overlay");
  const closeBtn = document.getElementById("edit-party-close");
  const cancelBtn = document.getElementById("edit-party-cancel");
  const saveBtn = document.getElementById("edit-party-save");
  const uploadBtn = document.getElementById("edit-party-upload");
  const removeBtn = document.getElementById("edit-party-remove");
  const fileInput = document.getElementById("edit-party-file");
  if (closeBtn) closeBtn.addEventListener("click", closeEditParty);
  if (cancelBtn) cancelBtn.addEventListener("click", closeEditParty);
  if (saveBtn) saveBtn.addEventListener("click", saveEditParty);
  if (uploadBtn && fileInput) {
    uploadBtn.addEventListener("click", () => fileInput.click());
  }
  if (removeBtn) removeBtn.addEventListener("click", clearEditPartyPicture);
  if (fileInput) {
    fileInput.addEventListener("change", () => {
      pickEditPartyFile(fileInput.files && fileInput.files[0]);
      fileInput.value = "";
    });
  }
  if (overlay) {
    overlay.addEventListener("mousedown", (e) => {
      if (e.target === overlay) closeEditParty();
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const card = document.getElementById("edit-party-overlay");
    if (card && !card.hidden) closeEditParty();
  });
})();
