// ==================================================================
// server-roles.js - Server Settings Roles page. Guilded layout.
// Unsaved edits sit in the right-hand review until Confirm. Members
// is the default role every member gets. Grey rows keep a footnote.
// ==================================================================

const SERVER_ROLE_SWATCHES = [
  "#99aab5", "#43b581", "#faa61a", "#f04747", "#e91e63",
  "#9b59b6", "#3498db", "#1abc9c", "#e67e22", "#95a5a6"
];

const SERVER_GRADIENT_PALETTES = [
  ["#000000", "#ffffff"],
  ["#f04747", "#faa61a"],
  ["#faa61a", "#43b581"],
  ["#43b581", "#3498db"],
  ["#3498db", "#9b59b6"],
  ["#9b59b6", "#e91e63"],
  ["#e91e63", "#f04747"],
  ["#1abc9c", "#3498db"],
  ["#e67e22", "#f04747"],
  ["#99aab5", "#ffffff"]
];

let hiddenGradientPalettes = new Set();
let customGradientPalettes = [];
let suppressRoleColor = false;
let roleListPass = 0;
let roleListPainting = false;
let roleListPaintQueued = false;
let gradientStopIndex = 0;
let gradientDeleteKey = "";
const GRADIENT_PALETTE_LIMIT = 10;

const SERVER_ROLE_PERMS = [
  {
    title: "General permissions",
    rows: [
      { id: "update_server", title: "Update server", desc: "Allows you to update the server's settings." },
      { id: "manage_roles", title: "Manage roles", desc: "Allows you to update lower-ranked roles." },
      { id: "invite_members", title: "Invite members", desc: "Allows you to directly invite members to the server." },
      { id: "kick_members", title: "Kick members", desc: "Allows you to kick members from the server." },
      { id: "ban_members", title: "Ban members", desc: "Allows you to ban members from the server." },
      { id: "timeout_members", title: "Timeout members", desc: "Allows you to timeout members on the server." },
      { id: "manage_channels", title: "Manage channels", desc: "Allows you to create new channels and edit or delete existing ones." },
      { id: "manage_webhooks", title: "Manage webhooks", desc: "Allows you to create new webhooks and edit or delete existing ones." },
      { id: "mention_everyone", title: "Can mention @everyone and @here", desc: "Allows you to use @everyone and @here mentions." },
      { id: "bypass_slowmode", title: "Slowmode exception", desc: "This role is exempt from any slowmode restrictions." }
    ]
  },
  {
    title: "Recruitment permissions",
    hidden: true,
    rows: [
      { id: "view_applications", title: "View applications", desc: "Allows you to view server and game applications.", hidden: true },
      { id: "approve_applications", title: "Approve applications", desc: "Allows you to approve server and game applications.", hidden: true },
      { id: "edit_applications", title: "Edit applications", desc: "Allows you to edit the server and game applications, and toggle accepting applications.", hidden: true },
      { id: "lfm_interest", title: "Indicate Find Players interest", desc: "Allows you to indicate interest in a player instead of an upvote.", hidden: true },
      { id: "lfm_status", title: "Modify Find Players status", desc: "Allows you to modify the Find Player status for the server listing card.", hidden: true }
    ]
  },
  {
    title: "Announcement permissions",
    rows: [
      { id: "view_announcements", title: "View announcements", desc: "Allows you to view announcements." },
      { id: "create_announcements", title: "Create and remove announcements", desc: "Allows you to create and remove announcements." },
      { id: "manage_announcements", title: "Manage announcements", desc: "Allows you to delete announcements by other members." }
    ]
  },
  {
    title: "Chat permissions",
    rows: [
      { id: "read_messages", title: "Read messages", desc: "Allows you to read chat messages." },
      { id: "send_messages", title: "Send messages", desc: "Allows you to send chat messages." },
      { id: "upload_chat_media", title: "Upload media", desc: "Allows you to upload images and videos to chat messages." },
      { id: "create_chat_threads", title: "Create threads", desc: "Allows you to create threads in the channel.", hidden: true },
      { id: "reply_chat_threads", title: "Send messages in threads", desc: "Allows you to reply to threads in the channel.", hidden: true },
      { id: "manage_messages", title: "Manage messages", desc: "Allows you to delete chat messages by other members." },
      { id: "pin_messages", title: "Pin messages", desc: "Allows you to pin and unpin messages in chat." },
      { id: "manage_chat_threads", title: "Manage threads", desc: "Allow you to archive and restore threads.", hidden: true }
    ]
  },
  {
    title: "Calendar permissions",
    rows: [
      { id: "view_events", title: "View events", desc: "Allows you to view events." },
      { id: "create_events", title: "Create events", desc: "Allows you to create events." },
      { id: "manage_events", title: "Manage events", desc: "Allows you to update events created by others and move them to other channels." },
      { id: "remove_events", title: "Remove events", desc: "Allows you to remove events created by others." },
      { id: "edit_rsvps", title: "Edit RSVPs", desc: "Allows you to edit the RSVP status for members in an event." }
    ]
  },
  {
    title: "Forum permissions",
    rows: [
      { id: "read_forums", title: "Read forums", desc: "Allows you to read forums." },
      { id: "create_topics", title: "Create forum topics", desc: "Allows you to create forum topics." },
      { id: "create_topic_replies", title: "Create topic replies", desc: "Allows you to create topic replies." },
      { id: "manage_topics", title: "Manage topics", desc: "Allows you to remove topics and replies created by others, or move them to other channels." },
      { id: "sticky_topics", title: "Sticky topics", desc: "Allows you to sticky a topic." },
      { id: "lock_topics", title: "Lock topics", desc: "Allows you to lock a topic." }
    ]
  },
  {
    title: "Wallpaper permissions",
    hidden: true,
    rows: [
      { id: "view_wallpaper", title: "View wallpaper", desc: "Allows you to view wallpaper channels." },
      { id: "create_wallpaper", title: "Create wallpaper", desc: "Allows you to create wallpaper pages." },
      { id: "manage_wallpaper", title: "Manage wallpaper", desc: "Allows you to update wallpaper pages created by others and move them to other channels." },
      { id: "remove_wallpaper", title: "Remove wallpaper", desc: "Allows you to remove wallpaper pages created by others." }
    ]
  },
  {
    title: "Docs permissions",
    rows: [
      { id: "view_docs", title: "View docs", desc: "Allows you to view docs channels." },
      { id: "create_docs", title: "Create docs", desc: "Allows you to create documents." },
      { id: "manage_docs", title: "Manage docs", desc: "Allows you to update documents created by others and move them to other channels." },
      { id: "remove_docs", title: "Remove docs", desc: "Allows you to remove documents created by others." }
    ]
  },
  {
    title: "Media permissions",
    rows: [
      { id: "see_media", title: "See media", desc: "Allows you to see media." },
      { id: "create_media", title: "Create media", desc: "Allows you to create media." },
      { id: "manage_media", title: "Manage media", desc: "Allows you to edit media created by others and move media items to other channels." },
      { id: "remove_media", title: "Remove media", desc: "Allows you to remove media created by others." }
    ]
  },
  {
    title: "Voice permissions",
    rows: [
      { id: "hear_voice", title: "Hear voice", desc: "Allows you to listen to voice chat." },
      { id: "talk_voice", title: "Add voice", desc: "Allows you to talk in voice chat." },
      { id: "manage_voice_rooms", title: "Manage Voice Rooms", desc: "Allows you to create, rename, and delete voice rooms.", hidden: true },
      { id: "move_voice", title: "Move members", desc: "Allows you to move members to other voice channels and disconnect them." },
      { id: "broadcast_voice", title: "Broadcast", desc: "Allows you to broadcast your voice to voice rooms lower in the hierarchy when speaking in voice chat.", hidden: true },
      { id: "whisper_voice", title: "Whisper", desc: "Allows you to direct your voice to specific users.", hidden: true },
      { id: "priority_speaker", title: "Priority speaker", desc: "Allows you to prioritize your voice when speaking in voice chat.", hidden: true },
      { id: "voice_activity", title: "Use voice activity", desc: "Allows you to use voice activity input mode for voice chats.", hidden: true },
      { id: "mute_members", title: "Mute members", desc: "Allows you to mute members in voice chat." },
      { id: "deafen_members", title: "Deafen members", desc: "Allows you to deafen members in voice chat." },
      { id: "voice_messages", title: "Send messages", desc: "Allows you to send chat messages in the voice channel." }
    ]
  },
  {
    title: "Competitive permissions",
    hidden: true,
    rows: [
      { id: "create_scrims", title: "Create scrims", desc: "Allows you to create matchmaking scrims.", hidden: true },
      { id: "manage_tournaments", title: "Create tournaments", desc: "Allows you to use the server to create and manage tournaments.", hidden: true },
      { id: "register_tournaments", title: "Register for tournaments", desc: "Allows you to register the server for tournaments.", hidden: true }
    ]
  },
  {
    title: "Customization permissions",
    rows: [
      { id: "manage_emoji", title: "Manage emoji", desc: "Allows the creation and management of server emoji and stickers." },
      { id: "change_nickname", title: "Change Nickname", desc: "Members with this permission can change their own nickname." },
      { id: "manage_nicknames", title: "Manage Nicknames", desc: "Members with this permission can change the nicknames of other members." }
    ]
  },
  {
    title: "Form permissions",
    rows: [
      { id: "form_responses", title: "Form responses", desc: "Allows you to view all form responses." },
      { id: "poll_results", title: "Poll results", desc: "Allows you to view all poll results." }
    ]
  },
  {
    title: "List permissions",
    rows: [
      { id: "view_list", title: "View list items", desc: "Allows you to view list items." },
      { id: "create_list", title: "Create list items", desc: "Allows you to create list items." },
      { id: "manage_list", title: "Manage list item messages", desc: "Allows you to update list item messages created by others and move list items to other channels." },
      { id: "remove_list", title: "Remove list items", desc: "Allows you to remove list items created by others." },
      { id: "complete_list", title: "Complete list items", desc: "Allows you to complete list items created by others." },
      { id: "reorder_list", title: "Reorder list items", desc: "Allows you to reorder list items." }
    ]
  },
  {
    title: "Bracket permissions",
    hidden: true,
    rows: [
      { id: "view_brackets", title: "View brackets", desc: "Allows you to view tournament brackets.", hidden: true },
      { id: "report_scores", title: "Report scores", desc: "Allows you to report match scores on behalf of your server.", hidden: true }
    ]
  },
  {
    title: "Scheduling permissions",
    rows: [
      { id: "view_schedules", title: "View schedules", desc: "Allows you to view server member's schedules." },
      { id: "create_schedule", title: "Create schedule", desc: "Allows you to let your server know your available schedule." },
      { id: "delete_schedule", title: "Delete schedule", desc: "Allows you to remove availabilities created by others." }
    ]
  },
  {
    title: "Bot permissions",
    hidden: true,
    rows: [
      { id: "manage_bots", title: "Manage bots", desc: "Allows you to create and edit bots for automated workflows.", hidden: true }
    ]
  },
  {
    title: "XP permissions",
    hidden: true,
    rows: [
      { id: "manage_xp", title: "Manage server XP", desc: "Allows you to manage XP on server members.", hidden: true }
    ]
  },
  {
    title: "Stream permissions",
    hidden: true,
    rows: [
      { id: "view_streams", title: "View streams", desc: "Allows you to view streams.", hidden: true },
      { id: "join_stream_voice", title: "Join voice", desc: "Allows you to listen to voice chat in the stream channel.", hidden: true },
      { id: "add_stream", title: "Add stream", desc: "Allows you to add a stream and also talk in the stream channel.", hidden: true },
      { id: "stream_messages", title: "Send messages", desc: "Allows you to send messages in the stream channel.", hidden: true },
      { id: "stream_voice", title: "Add voice", desc: "Allows you to talk in the stream channel.", hidden: true },
      { id: "stream_vad", title: "Use voice activity detection", desc: "Allows you to use voice activity input mode for talking in stream channels.", hidden: true }
    ]
  }
];

const SERVER_ROLE_SETTING_ROWS = [
  { id: "selfAssign", title: "Self-assignable", desc: "Allows members to assign this role to themselves." },
  { id: "mentionable", title: "Mentionable", desc: "Allow members to notify others by mentioning this role." },
  { id: "hoist", title: "Display Separately", desc: "If enabled, members with this role will display separately from other online members." },
  { id: "nameColor", title: "Name color", desc: "This role’s color is used on members’ display names in this server. If they have more than one, the highest role on the list wins." }
];

let serverRolesDraft = [];
let serverRolesOrigin = {};
let serverRolesSaved = [];
let serverRolesSelectedId = "members";
let serverRolesPhoneOpen = false;
let serverRolesNextId = 1;
let serverRolesLoadedFor = null;
let serverRolesReviewOpen = {};
let serverRolesSaving = false;
let serverRolesSaveError = "";

function emptyServerRolePerms() {
  const perms = {};
  SERVER_ROLE_PERMS.forEach((group) => {
    group.rows.forEach((row) => { perms[row.id] = false; });
  });
  return perms;
}

function defaultMembersPerms() {
  const perms = emptyServerRolePerms();
  ["invite_members", "mention_everyone", "read_messages", "send_messages", "upload_chat_media", "pin_messages", "view_announcements", "read_forums", "create_topics", "create_topic_replies", "view_wallpaper", "view_docs", "see_media", "hear_voice", "talk_voice", "voice_messages", "change_nickname"].forEach((id) => {
    perms[id] = true;
  });
  return perms;
}

function cloneServerRole(role) {
  return {
    id: role.id,
    name: role.name || "",
    builtin: !!role.builtin,
    position: role.position,
    color: role.color || "#99aab5",
    color2: role.color2 || "",
    gradientAngle: gradientPaintAngle(role.gradientAngle),
    colorMode: role.colorMode || "solid",
    selfAssign: !!role.selfAssign,
    mentionable: !!role.mentionable,
    hoist: !!role.hoist,
    nameColor: !!role.nameColor,
    perms: Object.assign({}, role.perms || emptyServerRolePerms()),
    created: !!role.created
  };
}

function roleRankValue(role) {
  if (!role) return [999999, 999999999];
  const pos = Number(role.position);
  const id = parseInt(role.id, 10);
  return [Number.isFinite(pos) ? pos : 999999, Number.isFinite(id) ? id : 999999999];
}

function roleIsBelow(role, other) {
  const a = roleRankValue(role);
  const b = roleRankValue(other);
  return a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]);
}

function canCreateServerRole() {
  if (currentServerOwnerId === myUserId) return true;
  if (typeof canManageRoles === "function" && !canManageRoles()) return false;
  return !!(currentServerHighestRole && !currentServerHighestRole.is_members);
}

function canRemoveServerRole(role) {
  return !!(role && !role.builtin && canEditServerRole(role));
}

function canEditServerRole(role) {
  if (!role) return false;
  if (currentServerOwnerId === myUserId) return true;
  if (typeof canManageRoles === "function" && !canManageRoles()) return false;
  if (isCreatedServerRole(role)) return true;
  if (!currentServerHighestRole) return false;
  return roleIsBelow(role, currentServerHighestRole);
}

function canGrantRolePerm(id) {
  if (currentServerOwnerId === myUserId) return true;
  return typeof canServerPerm === "function" && canServerPerm(id);
}

function normRoleColor(value) {
  const text = (value || "").trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(text) ? text : "#99aab5";
}

function normOptionalRoleColor(value) {
  const text = (value || "").trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(text) ? text : "";
}

function rememberSolidColor(role) {
  if (!role || normOptionalRoleColor(role.solidColor)) return;
  role.solidColor = normRoleColor(role.color);
}

function restoreSolidColor(role) {
  if (!role) return;
  const remembered = normOptionalRoleColor(role.solidColor);
  const origin = serverRolesOrigin[role.id];
  const originWasSolid = !(origin && normOptionalRoleColor(origin.color2));
  const originColor = originWasSolid && origin ? normRoleColor(origin.color) : "";
  role.colorMode = "solid";
  role.color2 = "";
  role.gradientAngle = 90;
  if (remembered && remembered !== "#000000") role.color = remembered;
  else if (originColor && originColor !== "#000000") role.color = originColor;
  else if (remembered) role.color = remembered;
  role.solidColor = "";
}

function detachRoleColorInputs() {
  suppressRoleColor = true;
  const host = document.getElementById("server-roles-editor");
  if (!host) return;
  host.querySelectorAll("input[type='color']").forEach((node) => {
    const shell = node.cloneNode(true);
    node.replaceWith(shell);
    shell.remove();
  });
}

function isCreatedServerRole(role) {
  return !!(role && (role.created || String(role.id).indexOf("draft-") === 0));
}

function permTitle(id) {
  for (let i = 0; i < SERVER_ROLE_PERMS.length; i += 1) {
    const row = SERVER_ROLE_PERMS[i].rows.find((item) => item.id === id);
    if (row) return row.title;
  }
  return id;
}

function settingTitle(id) {
  const row = SERVER_ROLE_SETTING_ROWS.find((item) => item.id === id);
  return (row && row.title) || id;
}

function onOffLabel(value) {
  return value ? "On" : "Off";
}

function roleChanges(role) {
  const origin = serverRolesOrigin[role.id];
  const changes = [];
  if (isCreatedServerRole(role)) {
    changes.push({ key: "created", kind: "created", label: "Created" });
  }
  if (!origin) return changes;
  if ((role.name || "") !== (origin.name || "")) {
    changes.push({ key: "name", kind: "text", label: "Role name", from: origin.name || "", to: role.name || "" });
  }
  if (normRoleColor(role.color) !== normRoleColor(origin.color)) {
    changes.push({ key: "color", kind: "color", label: "Role color", from: origin.color, to: role.color });
  }
  if (normOptionalRoleColor(role.color2) !== normOptionalRoleColor(origin.color2)) {
    changes.push({ key: "color2", kind: "color", label: "Gradient color", from: origin.color2 || "", to: role.color2 || "" });
  }
  const roleAngle = role.color2 ? gradientPaintAngle(role.gradientAngle) : 90;
  const originAngle = origin.color2 ? gradientPaintAngle(origin.gradientAngle) : 90;
  if (roleAngle !== originAngle) {
    changes.push({ key: "gradientAngle", kind: "text", label: "Gradient direction", from: originAngle + "°", to: roleAngle + "°" });
  }
  ["selfAssign", "mentionable", "hoist", "nameColor"].forEach((field) => {
    if (!!role[field] !== !!origin[field]) {
      changes.push({ key: field, kind: "toggle", label: settingTitle(field), from: !!origin[field], to: !!role[field] });
    }
  });
  livePermIds().forEach((id) => {
    if (!!role.perms[id] !== !!origin.perms[id]) {
      changes.push({ key: "perm:" + id, kind: "toggle", label: permTitle(id), from: !!origin.perms[id], to: !!role.perms[id] });
    }
  });
  return changes;
}

function isDirtyServerRole(role) {
  return roleChanges(role).length > 0;
}

function dirtyServerRoles() {
  return serverRolesDraft.filter(isDirtyServerRole);
}

function serverRoleOrderDirty() {
  if (serverRolesDraft.some((role) => role.created)) return true;
  const saved = (serverRolesSaved || []).map((row) => String(row.id));
  const draft = serverRolesDraft.filter((role) => !role.created).map((role) => role.id);
  if (saved.length !== draft.length) return true;
  return saved.some((id, index) => id !== draft[index]);
}

function serverRoleOrderChanged(role) {
  if (!role || role.created || role.builtin) return false;
  const saved = (serverRolesSaved || []).map((row) => String(row.id));
  const draft = serverRolesDraft.filter((row) => !row.created).map((row) => row.id);
  return saved.indexOf(role.id) !== draft.indexOf(role.id);
}

function positionForServerRole(role) {
  if (role.builtin) return 10000;
  let cursor = 0;
  for (const row of serverRolesDraft) {
    if (row.builtin) break;
    if (row.id === role.id) return cursor;
    if (!row.created && typeof canEditServerRole === "function" && !canEditServerRole(row)) {
      cursor = Number(row.position) + 100;
      continue;
    }
    cursor += 100;
  }
  return cursor;
}

function rolesToSave() {
  const map = new Map();
  dirtyServerRoles().filter(canEditServerRole).forEach((role) => map.set(role.id, role));
  if (serverRoleOrderDirty()) {
    serverRolesDraft.forEach((role) => {
      if (role.builtin || !canEditServerRole(role)) return;
      map.set(role.id, role);
    });
  }
  return Array.from(map.values());
}

function revertServerRoleOrder() {
  const savedIds = (serverRolesSaved || []).map((row) => String(row.id));
  const byId = {};
  serverRolesDraft.forEach((role) => { byId[role.id] = role; });
  const ordered = [];
  savedIds.forEach((id) => {
    if (byId[id]) ordered.push(byId[id]);
  });
  const created = serverRolesDraft.filter((role) => role.created);
  const membersIndex = ordered.findIndex((role) => role.builtin);
  if (membersIndex < 0) serverRolesDraft = ordered.concat(created);
  else ordered.splice(membersIndex, 0, ...created);
  if (membersIndex >= 0) serverRolesDraft = ordered;
  afterRoleChange(false);
}

function moveServerRoleBefore(roleId, beforeId) {
  const from = serverRolesDraft.findIndex((row) => String(row.id) === String(roleId));
  if (from < 0) return;
  const moving = serverRolesDraft[from];
  if (moving.builtin || !canEditServerRole(moving)) return;
  let insertAt;
  if (beforeId == null) {
    insertAt = serverRolesDraft.findIndex((row) => row.builtin);
    if (insertAt < 0) insertAt = serverRolesDraft.length;
  } else {
    insertAt = serverRolesDraft.findIndex((row) => String(row.id) === String(beforeId));
    if (insertAt < 0) return;
    const target = serverRolesDraft[insertAt];
    if (!target.builtin && !canEditServerRole(target)) return;
  }
  serverRolesDraft.splice(from, 1);
  if (from < insertAt) insertAt -= 1;
  serverRolesDraft.splice(insertAt, 0, moving);
  const membersAt = serverRolesDraft.findIndex((row) => row.builtin);
  if (membersAt >= 0 && membersAt !== serverRolesDraft.length - 1) {
    const members = serverRolesDraft.splice(membersAt, 1)[0];
    serverRolesDraft.push(members);
  }
  afterRoleChange(false);
}

function applyServerRolesFromApi(rows) {
  const list = Array.isArray(rows) ? rows : [];
  customGradientPalettes = [];
  serverRolesSaved = list;
  serverRolesDraft = list.map((row) => {
    const perms = emptyServerRolePerms();
    const incoming = row.permissions || {};
    Object.keys(perms).forEach((id) => { perms[id] = !!incoming[id]; });
    return {
      id: String(row.id),
      name: row.name || (row.is_members ? "Members" : "New Role"),
      builtin: !!row.is_members,
      position: row.position,
      color: normRoleColor(row.color),
      color2: normOptionalRoleColor(row.color_2),
      gradientAngle: row.color_2 ? gradientPaintAngle(row.gradient_angle) : 90,
      colorMode: row.color_2 ? "gradient" : "solid",
      selfAssign: !!row.self_assignable,
      mentionable: !!row.mentionable,
      hoist: !!row.hoist,
      nameColor: !!row.name_color,
      perms,
      created: false
    };
  });
  serverRolesOrigin = {};
  serverRolesDraft.forEach((role) => {
    serverRolesOrigin[role.id] = cloneServerRole(role);
  });
  if (!serverRolesDraft.some((role) => role.id === serverRolesSelectedId)) {
    const members = serverRolesDraft.find((role) => role.builtin);
    serverRolesSelectedId = members ? members.id : (serverRolesDraft[0] && serverRolesDraft[0].id) || "";
  }
  serverRolesReviewOpen = {};
  serverRolesSaveError = "";
  if (typeof applyMentionRolesFromApi === "function") applyMentionRolesFromApi(list);
}

function resetServerRolesDraft() {
  serverRolesLoadedFor = null;
  serverRolesSaved = [];
  serverRolesOrigin = {};
  serverRolesReviewOpen = {};
  serverRolesSaveError = "";
  serverRolesDraft = [{
    id: "members",
    name: "Members",
    builtin: true,
    position: 10000,
    color: "#99aab5",
    color2: "",
    colorMode: "solid",
    selfAssign: false,
    mentionable: false,
    hoist: false,
    nameColor: false,
    perms: defaultMembersPerms(),
    created: false
  }];
  serverRolesOrigin.members = cloneServerRole(serverRolesDraft[0]);
  serverRolesSelectedId = "members";
  serverRolesPhoneOpen = false;
  serverRolesNextId = 1;
}

function selectedServerRole() {
  return serverRolesDraft.find((role) => role.id === serverRolesSelectedId) || serverRolesDraft[0];
}

function isOneiraPhoneShell() {
  return document.documentElement.classList.contains("oneira-phone");
}

function paintServerRolesPhonePane() {
  const page = document.getElementById("server-settings-roles");
  if (page) page.classList.toggle("is-role-editor", isOneiraPhoneShell() && serverRolesPhoneOpen);
}

function openServerRoleEditor(roleId) {
  serverRolesSelectedId = roleId;
  serverRolesPhoneOpen = isOneiraPhoneShell();
  paintServerRolesPage();
  if (!serverRolesPhoneOpen) return;
  const main = document.getElementById("server-settings-main");
  if (main) main.scrollTop = 0;
}

function closeServerRoleEditor() {
  serverRolesPhoneOpen = false;
  paintServerRolesPage();
  const main = document.getElementById("server-settings-main");
  if (main) main.scrollTop = 0;
}

function roleToggle(checked, disabled, onChange) {
  const label = document.createElement("label");
  label.className = "toggle-switch settings-toggle" + (disabled ? " is-disabled" : "");
  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = !!checked;
  input.disabled = !!disabled;
  const track = document.createElement("span");
  track.className = "toggle-track";
  const thumb = document.createElement("span");
  thumb.className = "toggle-thumb";
  track.appendChild(thumb);
  label.appendChild(input);
  label.appendChild(track);
  if (onChange && !disabled) {
    input.addEventListener("change", () => onChange(input.checked));
  }
  return label;
}

function roleLaterNote(feature) {
  const note = document.createElement("div");
  note.className = "settings-note is-later";
  note.textContent = "Waits on " + feature + ".";
  return note;
}

function roleOptRow(title, desc, control, later) {
  const row = document.createElement("div");
  row.className = "settings-opt" + (later ? " is-later" : "");
  const text = document.createElement("div");
  text.className = "settings-opt-text";
  const heading = document.createElement("div");
  heading.className = "settings-opt-title";
  heading.textContent = title;
  text.appendChild(heading);
  if (desc) {
    const body = document.createElement("div");
    body.className = "settings-opt-desc";
    body.textContent = desc;
    text.appendChild(body);
  }
  if (later) text.appendChild(roleLaterNote(later));
  row.appendChild(text);
  if (control) {
    const wrap = document.createElement("div");
    wrap.className = "settings-opt-control";
    wrap.appendChild(control);
    row.appendChild(wrap);
  }
  return row;
}

function livePermIds() {
  const ids = [];
  SERVER_ROLE_PERMS.forEach((group) => {
    if (group.hidden) return;
    group.rows.forEach((row) => {
      if (row.hidden || row.later) return;
      ids.push(row.id);
    });
  });
  return ids;
}

function paintServerRolesList() {
  if (roleListPainting) {
    roleListPaintQueued = true;
    return;
  }
  const host = document.getElementById("server-roles-list");
  if (!host) return;
  roleListPainting = true;
  try {
  const pass = ++roleListPass;
  const roles = serverRolesDraft.slice();
  const fragment = document.createDocumentFragment();
  roles.forEach((role) => {
    if (pass !== roleListPass) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "server-role-item"
      + (role.id === serverRolesSelectedId ? " is-on" : "")
      + (!canEditServerRole(role) ? " is-locked" : "");
    btn.dataset.roleId = role.id;
    if (typeof bindRoleDrag === "function") bindRoleDrag(btn, role);
    const name = document.createElement("span");
    name.className = "server-role-item-name";
    name.textContent = role.name || "New Role";
    paintRoleNameColor(name, role);
    btn.appendChild(name);
    if (isDirtyServerRole(role)) {
      const dot = document.createElement("span");
      dot.className = "server-role-dirty";
      btn.appendChild(dot);
    }
    btn.addEventListener("click", () => {
      if (typeof serverDndConsumeClick === "function" && serverDndConsumeClick()) return;
      openServerRoleEditor(role.id);
    });
    btn.addEventListener("contextmenu", (e) => {
      if (!canRemoveServerRole(role) || typeof openContextMenu !== "function") return;
      e.preventDefault();
      e.stopPropagation();
      serverRolesSelectedId = role.id;
      paintServerRolesPage();
      openContextMenu(e.clientX, e.clientY, null, [
        { label: "Remove Role", danger: true, onSelect: () => openRemoveRoleConfirm(role) },
      ]);
    });
    if (pass !== roleListPass) return;
    fragment.appendChild(btn);
  });
  if (pass === roleListPass) host.replaceChildren(fragment);
  } finally {
    roleListPainting = false;
    if (roleListPaintQueued) {
      roleListPaintQueued = false;
      paintServerRolesList();
    }
  }
}

function roleColorCaption(text) {
  const cap = document.createElement("div");
  cap.className = "server-settings-help";
  cap.textContent = text;
  return cap;
}

function gradientPaintAngle(angle) {
  const turn = Number(angle);
  if (turn === 0 || turn === 90 || turn === 180 || turn === 270) return turn;
  return 90;
}

function roleGradientCss(color, color2, angle) {
  return "linear-gradient(" + gradientPaintAngle(angle) + "deg, " + color + ", " + color2 + ")";
}

function gradientPaletteKey(a, b) {
  const left = normOptionalRoleColor(a);
  const right = normOptionalRoleColor(b);
  if (!left || !right) return "";
  return left + "|" + right;
}

function rolesUsingPalette(key) {
  if (!key) return [];
  return serverRolesDraft.filter((role) => gradientPaletteKey(role.color, role.color2) === key);
}

function gradientPresetKeys() {
  return new Set(SERVER_GRADIENT_PALETTES.map((pair) => gradientPaletteKey(pair[0], pair[1])));
}

function extraGradientPaletteCount() {
  const preset = gradientPresetKeys();
  const seen = new Set();
  const add = (a, b) => {
    const key = gradientPaletteKey(a, b);
    if (!key || preset.has(key) || seen.has(key)) return;
    if (hiddenGradientPalettes.has(key) && !rolesUsingPalette(key).length) return;
    seen.add(key);
  };
  serverRolesDraft.forEach((row) => add(row.color, row.color2));
  customGradientPalettes.forEach((pair) => add(pair[0], pair[1]));
  return seen.size;
}

function visibleGradientPalettes(role) {
  const seen = new Set();
  const list = [];
  const add = (a, b) => {
    const key = gradientPaletteKey(a, b);
    if (!key || seen.has(key)) return;
    if (hiddenGradientPalettes.has(key) && !rolesUsingPalette(key).length) return;
    seen.add(key);
    list.push(key.split("|"));
  };
  if (role) add(role.color, role.color2);
  serverRolesDraft.forEach((row) => add(row.color, row.color2));
  customGradientPalettes.forEach((pair) => add(pair[0], pair[1]));
  SERVER_GRADIENT_PALETTES.forEach((pair) => add(pair[0], pair[1]));
  return list;
}

function validRoleHex(value, fallback) {
  return /^#[0-9a-fA-F]{6}$/.test(value || "") ? value : fallback;
}

function bindRoleColorInput(wrap, value, fallback, onPick) {
  const native = document.createElement("input");
  native.type = "color";
  native.value = validRoleHex(value, fallback);
  const apply = (commit) => {
    if (suppressRoleColor || !native.isConnected) return;
    onPick(native.value, commit);
  };
  native.addEventListener("input", () => apply(false));
  native.addEventListener("change", () => apply(true));
  wrap.appendChild(native);
}

function paintRoleNameColor(el, role) {
  if (!el) return;
  el.style.color = "";
  el.style.backgroundImage = "";
  el.style.webkitBackgroundClip = "";
  el.style.backgroundClip = "";
  el.style.webkitTextFillColor = "";
  el.classList.remove("has-text-gradient");
  if (role && role.colorMode === "gradient" && role.color && role.color2) {
    el.classList.add("has-text-gradient");
    el.style.backgroundImage = roleGradientCss(role.color, role.color2, role.gradientAngle);
    el.style.webkitBackgroundClip = "text";
    el.style.backgroundClip = "text";
    el.style.color = "transparent";
    el.style.webkitTextFillColor = "transparent";
    return;
  }
  el.style.color = (role && role.color) || "";
}

function paintRoleColorPicker(role, locked, key) {
  const swatches = document.createElement("div");
  swatches.className = "server-roles-swatches";
  const current = (role[key] || "").toLowerCase();
  SERVER_ROLE_SWATCHES.forEach((hex) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "server-role-swatch" + (current === hex.toLowerCase() ? " is-on" : "");
    dot.style.background = hex;
    dot.title = hex;
    if (!locked) {
      dot.addEventListener("click", () => {
        role[key] = hex;
        afterRoleChange(true);
      });
    } else {
      dot.disabled = true;
    }
    swatches.appendChild(dot);
  });
  const customWrap = document.createElement("span");
  customWrap.className = "server-role-color-hit";
  const custom = document.createElement("button");
  custom.type = "button";
  custom.tabIndex = -1;
  const inPalette = SERVER_ROLE_SWATCHES.some((hex) => hex.toLowerCase() === current);
  custom.className = "server-role-swatch-custom" + (!inPalette && current ? " is-on" : "");
  custom.textContent = "+";
  custom.title = "Custom color";
  if (!inPalette && current) custom.style.background = role[key];
  customWrap.appendChild(custom);
  if (!locked) {
    bindRoleColorInput(customWrap, role[key], "#99aab5", (value, commit) => {
      role[key] = value;
      custom.className = "server-role-swatch-custom is-on";
      custom.style.background = value;
      custom.style.color = "transparent";
      afterRoleChange(commit);
    });
  } else {
    custom.disabled = true;
  }
  swatches.appendChild(customWrap);
  return swatches;
}

function paintGradientPaletteRow(role, locked) {
  const wrap = document.createElement("div");
  wrap.className = "server-role-gradient";
  const row = document.createElement("div");
  row.className = "server-role-gradient-row";
  const stops = document.createElement("div");
  stops.className = "server-role-gradient-stops";
  ["color", "color2"].forEach((key, index) => {
    if (index === 1) {
      const plus = document.createElement("span");
      plus.className = "server-role-gradient-plus";
      plus.textContent = "+";
      stops.appendChild(plus);
    }
    const bubbleWrap = document.createElement("span");
    bubbleWrap.className = "server-role-color-hit";
    const bubble = document.createElement("button");
    bubble.type = "button";
    bubble.tabIndex = -1;
    bubble.className = "server-role-gradient-stop";
    const fallback = index === 0 ? "#000000" : "#ffffff";
    bubble.style.background = role[key] || fallback;
    bubble.title = index === 0 ? "First color" : "Second color";
    bubble.disabled = !!locked;
    bubbleWrap.appendChild(bubble);
    if (!locked) {
      bindRoleColorInput(bubbleWrap, role[key], fallback, (value, commit) => {
        role[key] = value;
        bubble.style.background = value;
        afterRoleChange(commit);
      });
    }
    stops.appendChild(bubbleWrap);
  });
  row.appendChild(stops);
  const divider = document.createElement("span");
  divider.className = "server-role-gradient-divider";
  row.appendChild(divider);
  const palettes = document.createElement("div");
  palettes.className = "server-roles-swatches server-role-gradient-palettes";
  const currentKey = gradientPaletteKey(role.color, role.color2);
  const pairs = visibleGradientPalettes(role);
  pairs.forEach((pair) => {
    const key = pair[0] + "|" + pair[1];
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "server-role-swatch" + (key === currentKey ? " is-on" : "");
    dot.style.background = roleGradientCss(pair[0], pair[1], 90);
    dot.title = pair[0] + " " + pair[1];
    dot.disabled = !!locked;
    dot.addEventListener("click", () => {
      role.color = pair[0];
      role.color2 = pair[1];
      afterRoleChange(true);
    });
    palettes.appendChild(dot);
  });
  row.appendChild(palettes);
  const addWrap = document.createElement("span");
  addWrap.className = "server-role-gradient-add";
  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "server-role-swatch-custom";
  addBtn.textContent = "+";
  const paletteFull = extraGradientPaletteCount() >= GRADIENT_PALETTE_LIMIT;
  addBtn.title = paletteFull ? "Maximum of 10 palettes" : "Add color";
  addBtn.disabled = !!locked || paletteFull;
  if (!locked && !paletteFull) {
    addBtn.addEventListener("click", () => {
      rememberSolidColor(role);
      hiddenGradientPalettes.delete(gradientPaletteKey("#000000", "#ffffff"));
      role.color = "#000000";
      role.color2 = "#ffffff";
      role.colorMode = "gradient";
      role.gradientAngle = 90;
      afterRoleChange(true);
    });
  }
  addWrap.appendChild(addBtn);
  row.appendChild(addWrap);
  wrap.appendChild(row);
  const actions = document.createElement("div");
  actions.className = "server-role-gradient-actions";
  const rotate = document.createElement("button");
  rotate.type = "button";
  rotate.className = "ghost-btn";
  rotate.textContent = "Rotate";
  rotate.disabled = !!locked;
  rotate.addEventListener("click", () => {
    role.gradientAngle = (gradientPaintAngle(role.gradientAngle) + 90) % 360;
    afterRoleChange(true);
  });
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "ghost-btn";
  remove.textContent = "Delete";
  remove.disabled = !!locked;
  remove.addEventListener("click", () => openGradientPaletteDelete(role));
  actions.appendChild(rotate);
  actions.appendChild(remove);
  wrap.appendChild(actions);
  return wrap;
}

function closeGradientPaletteDelete() {
  const overlay = document.getElementById("gradient-palette-overlay");
  if (overlay) overlay.hidden = true;
  gradientDeleteKey = "";
}

function openGradientPaletteDelete(role) {
  const key = gradientPaletteKey(role && role.color, role && role.color2);
  if (!key) return;
  const users = rolesUsingPalette(key);
  if (!users.length) {
    hiddenGradientPalettes.add(key);
    paintServerRolesPage();
    return;
  }
  gradientDeleteKey = key;
  const copy = document.getElementById("gradient-palette-copy");
  const names = document.getElementById("gradient-palette-names");
  const count = users.length === 1 ? "1 role" : users.length + " roles";
  if (copy) copy.textContent = "This palette is used by " + count + ".";
  if (names) {
    if (users.length > 1) {
      const shown = users.slice(0, 3).map((row) => row.name || "Role");
      let text = shown.join(", ");
      if (users.length > 3) text += " +" + (users.length - 3) + " More";
      names.hidden = false;
      names.textContent = text;
    } else {
      names.hidden = true;
      names.textContent = "";
    }
  }
  const overlay = document.getElementById("gradient-palette-overlay");
  if (overlay) overlay.hidden = false;
}

function confirmGradientPaletteDelete() {
  const key = gradientDeleteKey;
  if (!key) return;
  detachRoleColorInputs();
  rolesUsingPalette(key).forEach((role) => restoreSolidColor(role));
  customGradientPalettes = customGradientPalettes.filter((pair) => gradientPaletteKey(pair[0], pair[1]) !== key);
  hiddenGradientPalettes.add(key);
  closeGradientPaletteDelete();
  paintServerRolesPage();
}

function paintServerRolesEditor() {
  const host = document.getElementById("server-roles-editor");
  if (!host) return;
  suppressRoleColor = true;
  host.querySelectorAll("input[type='color']").forEach((node) => node.remove());
  const role = selectedServerRole();
  host.innerHTML = "";
  suppressRoleColor = false;
  if (!role) return;
  const locked = !canEditServerRole(role);

  if (locked) {
    const note = document.createElement("p");
    note.className = "server-settings-help";
    note.textContent = "You can only change roles below yours.";
    host.appendChild(note);
  }

  const nameField = document.createElement("div");
  nameField.className = "server-settings-field";
  const nameLabel = document.createElement("label");
  nameLabel.className = "server-settings-field-title";
  nameLabel.setAttribute("for", "server-roles-name");
  nameLabel.textContent = "Role name";
  const nameInput = document.createElement("input");
  nameInput.id = "server-roles-name";
  nameInput.className = "server-settings-input";
  nameInput.type = "text";
  nameInput.maxLength = 25;
  nameInput.autocomplete = "off";
  nameInput.value = role.name || "";
  nameInput.disabled = locked;
  nameInput.addEventListener("input", () => {
    role.name = nameInput.value;
    afterRoleChange(false);
  });
  nameField.appendChild(nameLabel);
  nameField.appendChild(nameInput);
  host.appendChild(nameField);

  const colorField = document.createElement("div");
  colorField.className = "server-settings-field";
  const colorTitle = document.createElement("div");
  colorTitle.className = "server-settings-field-title";
  colorTitle.textContent = "Role color";
  colorField.appendChild(colorTitle);

  const seg = document.createElement("div");
  seg.className = "appearance-seg server-roles-seg";
  const solidBtn = document.createElement("button");
  solidBtn.type = "button";
  solidBtn.textContent = "Solid";
  solidBtn.className = role.colorMode !== "gradient" ? "is-on" : "";
  solidBtn.addEventListener("click", () => {
    restoreSolidColor(role);
    afterRoleChange(true);
  });
  const gradBtn = document.createElement("button");
  gradBtn.type = "button";
  gradBtn.textContent = "Gradient";
  gradBtn.className = role.colorMode === "gradient" ? "is-on" : "";
  gradBtn.addEventListener("click", () => {
    role.colorMode = "gradient";
    if (!role.color2) {
      rememberSolidColor(role);
      role.color = "#000000";
      role.color2 = "#ffffff";
      role.gradientAngle = 90;
    }
    gradientStopIndex = 0;
    afterRoleChange(true);
  });
  seg.appendChild(solidBtn);
  seg.appendChild(gradBtn);
  colorField.appendChild(seg);

  if (role.colorMode === "gradient") {
    colorField.appendChild(paintGradientPaletteRow(role, locked));
  } else {
    colorField.appendChild(paintRoleColorPicker(role, locked, "color"));
  }
  host.appendChild(colorField);

  const settingsField = document.createElement("div");
  settingsField.className = "server-settings-field";
  const settingsTitle = document.createElement("div");
  settingsTitle.className = "server-settings-field-title";
  settingsTitle.textContent = "Role settings";
  settingsField.appendChild(settingsTitle);
  SERVER_ROLE_SETTING_ROWS.forEach((row) => {
    const later = row.later;
    const rowLocked = locked || !!later || (row.id === "selfAssign" && role.builtin);
    settingsField.appendChild(roleOptRow(
      row.title,
      row.desc,
      roleToggle(!!role[row.id], rowLocked, (on) => { role[row.id] = on; afterRoleChange(false); }),
      later
    ));
  });
  host.appendChild(settingsField);

  const bulkField = document.createElement("div");
  bulkField.className = "server-settings-field";
  const bulkTitle = document.createElement("div");
  bulkTitle.className = "server-settings-field-title";
  bulkTitle.textContent = "Bulk permission actions";
  const bulkRow = document.createElement("div");
  bulkRow.className = "server-roles-bulk";
  const disableAll = document.createElement("button");
  disableAll.type = "button";
  disableAll.className = "settings-row-btn";
  disableAll.textContent = "Disable all";
  disableAll.disabled = locked;
  disableAll.addEventListener("click", () => {
    livePermIds().forEach((id) => { if (canGrantRolePerm(id)) role.perms[id] = false; });
    afterRoleChange(true);
  });
  const enableAll = document.createElement("button");
  enableAll.type = "button";
  enableAll.className = "settings-row-btn";
  enableAll.textContent = "Enable all";
  enableAll.disabled = locked;
  enableAll.addEventListener("click", () => {
    livePermIds().forEach((id) => { if (canGrantRolePerm(id)) role.perms[id] = true; });
    afterRoleChange(true);
  });
  bulkRow.appendChild(disableAll);
  bulkRow.appendChild(enableAll);
  bulkField.appendChild(bulkTitle);
  bulkField.appendChild(bulkRow);
  host.appendChild(bulkField);

  SERVER_ROLE_PERMS.forEach((group) => {
    if (group.hidden) return;
    const visible = (group.rows || []).filter((row) => !row.hidden);
    if (!visible.length) return;
    const block = document.createElement("div");
    block.className = "server-roles-group";
    const heading = document.createElement("div");
    heading.className = "server-roles-group-title";
    heading.textContent = group.title;
    block.appendChild(heading);
    visible.forEach((row) => {
      block.appendChild(roleOptRow(
        row.title,
        row.desc,
        roleToggle(!!role.perms[row.id], locked || !!row.later || !canGrantRolePerm(row.id), (on) => { role.perms[row.id] = on; afterRoleChange(false); }),
        row.later
      ));
    });
    host.appendChild(block);
  });

  if (canRemoveServerRole(role)) {
    const removeField = document.createElement("div");
    removeField.className = "server-roles-remove";
    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "deny-btn";
    removeBtn.textContent = "Remove Role";
    removeBtn.addEventListener("click", () => openRemoveRoleConfirm(role));
    removeField.appendChild(removeBtn);
    host.appendChild(removeField);
  }
}

function afterRoleChange(repaintEditor) {
  if (repaintEditor) paintServerRolesEditor();
  paintServerRolesList();
  paintServerRolesReview();
}

function paintServerRolesPage() {
  const addBtn = document.getElementById("server-roles-add");
  if (addBtn) addBtn.disabled = !canCreateServerRole();
  paintServerRolesPhonePane();
  paintServerRolesEditor();
  paintServerRolesList();
  paintServerRolesReview();
}

function revertRoleChange(role, change) {
  const origin = serverRolesOrigin[role.id];
  if (change.key === "created") {
    serverRolesDraft = serverRolesDraft.filter((row) => row.id !== role.id);
    delete serverRolesOrigin[role.id];
    if (serverRolesSelectedId === role.id) {
      const members = serverRolesDraft.find((row) => row.builtin);
      serverRolesSelectedId = members ? members.id : (serverRolesDraft[0] && serverRolesDraft[0].id) || "";
      serverRolesPhoneOpen = false;
    }
    paintServerRolesPage();
    return;
  }
  if (!origin) return;
  if (change.key === "name") role.name = origin.name;
  else if (change.key === "color") {
    role.color = origin.color;
    role.solidColor = "";
  }
  else if (change.key === "color2") {
    role.color2 = origin.color2 || "";
    role.colorMode = role.color2 ? "gradient" : "solid";
    role.solidColor = "";
  } else if (change.key === "gradientAngle") {
    role.gradientAngle = origin.gradientAngle;
  }
  else if (change.key === "mentionable" || change.key === "hoist" || change.key === "nameColor") role[change.key] = origin[change.key];
  else if (change.key.indexOf("perm:") === 0) {
    const id = change.key.slice(5);
    role.perms[id] = !!origin.perms[id];
  }
  afterRoleChange(true);
}

function paintChangeValue(kind, value) {
  if (kind === "color") {
    if (!value) {
      const blank = document.createElement("span");
      blank.textContent = "None";
      return blank;
    }
    const swatch = document.createElement("span");
    swatch.className = "server-role-change-swatch";
    swatch.style.background = normRoleColor(value);
    swatch.title = normRoleColor(value);
    return swatch;
  }
  const text = document.createElement("span");
  text.textContent = kind === "toggle" ? onOffLabel(value) : (value || "—");
  return text;
}

function paintRoleReviewCard(host, spec) {
  if (!host) return;
  const roles = (spec && spec.roles) || [];
  const orderChanged = !!(spec && spec.orderChanged);
  host.innerHTML = "";
  host.hidden = !orderChanged && roles.length === 0;
  if (host.hidden) return;

  const card = document.createElement("div");
  card.className = "server-roles-review-card";
  if (spec.title) {
    const title = document.createElement("div");
    title.className = "server-settings-field-title";
    title.textContent = spec.title;
    card.appendChild(title);
  }

  const body = document.createElement("div");
  body.className = "server-roles-review-body";
  const openState = spec.openState || {};

  if (orderChanged) {
    const row = document.createElement("div");
    row.className = "server-roles-review-row";
    const copy = document.createElement("div");
    copy.className = "server-roles-review-copy";
    const label = document.createElement("div");
    label.className = "server-roles-review-label";
    label.textContent = "Role order";
    copy.appendChild(label);
    row.appendChild(copy);
    if (spec.onRevertOrder) {
      const revert = document.createElement("button");
      revert.type = "button";
      revert.className = "ghost-btn";
      revert.textContent = "Revert";
      revert.addEventListener("click", () => spec.onRevertOrder());
      row.appendChild(revert);
    }
    body.appendChild(row);
  }

  roles.forEach((role) => {
    const wrap = document.createElement("div");
    wrap.className = "server-roles-review-role";
    const header = document.createElement("button");
    header.type = "button";
    header.className = "server-roles-review-head";
    const open = openState[role.id] !== false;
    header.classList.toggle("is-open", open);
    header.setAttribute("aria-expanded", open ? "true" : "false");
    const name = document.createElement("span");
    name.className = "server-roles-review-head-name";
    name.style.color = role.color || "";
    name.textContent = role.name || "New Role";
    const caret = document.createElement("span");
    caret.className = "server-roles-review-caret";
    caret.textContent = open ? "▾" : "▸";
    header.appendChild(name);
    header.appendChild(caret);
    header.addEventListener("click", () => {
      if (spec.onToggle) spec.onToggle(role.id, !open);
      else {
        const next = !header.classList.contains("is-open");
        header.classList.toggle("is-open", next);
        header.setAttribute("aria-expanded", next ? "true" : "false");
        caret.textContent = next ? "▾" : "▸";
        const list = wrap.querySelector(".server-roles-review-list");
        if (list) list.style.display = next ? "flex" : "none";
      }
    });
    wrap.appendChild(header);
    if (open) {
      const list = document.createElement("div");
      list.className = "server-roles-review-list";
      (role.changes || []).forEach((change) => {
        const row = document.createElement("div");
        row.className = "server-roles-review-row";
        const copy = document.createElement("div");
        copy.className = "server-roles-review-copy";
        const label = document.createElement("div");
        label.className = "server-roles-review-label";
        label.textContent = change.label || change.key || "";
        copy.appendChild(label);
        if (change.kind !== "created" && change.kind !== "deleted") {
          const diff = document.createElement("div");
          diff.className = "server-roles-review-diff";
          diff.appendChild(paintChangeValue(change.kind, change.from));
          const arrow = document.createElement("span");
          arrow.textContent = "→";
          diff.appendChild(arrow);
          diff.appendChild(paintChangeValue(change.kind, change.to));
          copy.appendChild(diff);
        }
        row.appendChild(copy);
        if (spec.onRevertChange) {
          const revert = document.createElement("button");
          revert.type = "button";
          revert.className = "ghost-btn";
          revert.textContent = "Revert";
          revert.addEventListener("click", () => spec.onRevertChange(role, change));
          row.appendChild(revert);
        }
        list.appendChild(row);
      });
      wrap.appendChild(list);
    }
    body.appendChild(wrap);
  });
  card.appendChild(body);

  if (spec.error) {
    const err = document.createElement("p");
    err.className = "server-settings-help";
    err.style.color = "var(--danger)";
    err.textContent = spec.error;
    card.appendChild(err);
  }

  if (spec.onConfirm || spec.onCancel || spec.onClose) {
    const actions = document.createElement("div");
    actions.className = "server-roles-review-actions";
    if (spec.onConfirm) {
      const confirm = document.createElement("button");
      confirm.type = "button";
      confirm.className = "settings-row-btn";
      confirm.textContent = "Confirm";
      confirm.disabled = !!spec.busy;
      confirm.addEventListener("click", () => spec.onConfirm());
      actions.appendChild(confirm);
    }
    if (spec.onCancel) {
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "ghost-btn";
      cancel.textContent = "Cancel";
      cancel.disabled = !!spec.busy;
      cancel.addEventListener("click", () => spec.onCancel());
      actions.appendChild(cancel);
    }
    if (spec.onClose) {
      const close = document.createElement("button");
      close.type = "button";
      close.className = "ghost-btn";
      close.textContent = "Close";
      close.addEventListener("click", () => spec.onClose());
      actions.appendChild(close);
    }
    card.appendChild(actions);
  }
  host.appendChild(card);
}

function paintServerRolesReview() {
  const host = document.getElementById("server-roles-review");
  if (!host) return;
  const dirty = dirtyServerRoles();
  paintRoleReviewCard(host, {
    title: "Unsaved changes",
    orderChanged: serverRoleOrderDirty(),
    roles: dirty.map((role) => ({
      id: role.id,
      name: role.name,
      color: role.color,
      source: role,
      changes: roleChanges(role),
    })),
    openState: serverRolesReviewOpen,
    error: serverRolesSaveError,
    busy: serverRolesSaving,
    onToggle: (id, next) => {
      serverRolesReviewOpen[id] = next;
      paintServerRolesReview();
    },
    onRevertOrder: () => revertServerRoleOrder(),
    onRevertChange: (role, change) => revertRoleChange(role.source, change),
    onConfirm: () => confirmServerRoles(),
    onCancel: () => cancelServerRoles(),
  });
}

function addServerRoleLocal() {
  if (!canCreateServerRole()) return;
  const id = "draft-" + serverRolesNextId;
  serverRolesNextId += 1;
  const role = {
    id,
    name: "New Role",
    builtin: false,
    color: SERVER_ROLE_SWATCHES[serverRolesDraft.length % SERVER_ROLE_SWATCHES.length],
    color2: "",
    colorMode: "solid",
    selfAssign: false,
    mentionable: false,
    hoist: false,
    nameColor: false,
    perms: emptyServerRolePerms(),
    created: true
  };
  serverRolesOrigin[id] = cloneServerRole(role);
  let insertAt = serverRolesDraft.findIndex((row) => row.builtin);
  if (currentServerOwnerId !== myUserId) {
    let lastLocked = -1;
    serverRolesDraft.forEach((row, i) => {
      if (!isCreatedServerRole(row) && !canEditServerRole(row)) lastLocked = i;
    });
    insertAt = lastLocked + 1;
  }
  if (insertAt === -1) serverRolesDraft.push(role);
  else serverRolesDraft.splice(insertAt, 0, role);
  serverRolesSelectedId = id;
  serverRolesReviewOpen[id] = true;
  serverRolesPhoneOpen = isOneiraPhoneShell();
  paintServerRolesPage();
  if (!serverRolesPhoneOpen) return;
  const main = document.getElementById("server-settings-main");
  if (main) main.scrollTop = 0;
}

async function loadServerRoles() {
  if (!currentServerId) {
    resetServerRolesDraft();
    paintServerRolesPage();
    return;
  }
  try {
    const response = await fetch(`https://${serverAddress}/get_server_roles/${currentServerId}`, { credentials: "include" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Could not load roles.");
    applyServerRolesFromApi(data.roles || []);
    if (typeof applyServerPerms === "function") applyServerPerms(data.permissions || {}, data.highest_role);
    serverRolesLoadedFor = currentServerId;
  } catch (err) {
    resetServerRolesDraft();
    serverRolesSaveError = err.message || "Could not load roles.";
  }
  paintServerRolesPage();
}

function cancelServerRoles() {
  applyServerRolesFromApi(serverRolesSaved);
  serverRolesLoadedFor = currentServerId;
  paintServerRolesPage();
}

async function confirmServerRoles() {
  if (!currentServerId) return;
  if (typeof canManageRoles === "function" && !canManageRoles()) {
    serverRolesSaveError = "You do not have permission to manage roles.";
    paintServerRolesReview();
    return;
  }
  const dirty = rolesToSave();
  if (!dirty.length) return;
  serverRolesSaving = true;
  serverRolesSaveError = "";
  paintServerRolesReview();
  try {
    const response = await fetch(`https://${serverAddress}/save_server_roles`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        server_id: currentServerId,
        roles: dirty.map((role) => ({
          id: isCreatedServerRole(role) ? null : parseInt(role.id, 10),
          client_id: role.id,
          name: role.name,
          color: role.color,
          color_2: role.colorMode === "gradient" ? (role.color2 || "") : "",
          gradient_angle: role.colorMode === "gradient" ? gradientPaintAngle(role.gradientAngle) : 90,
          position: (serverRoleOrderDirty() || role.created) ? positionForServerRole(role) : Number(role.position || 0),
          mentionable: !!role.mentionable,
          hoist: !!role.hoist,
          name_color: !!role.nameColor,
          self_assignable: !!role.selfAssign,
          permissions: role.perms
        }))
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Could not save roles.");
    applyServerRolesFromApi(data.roles || []);
    serverRolesLoadedFor = currentServerId;
    if (typeof refreshServerMemberList === "function") refreshServerMemberList(currentServerId);
    if (typeof refreshServerPerms === "function") refreshServerPerms();
  } catch (err) {
    serverRolesSaveError = err.message || "Could not save roles.";
  } finally {
    serverRolesSaving = false;
    paintServerRolesPage();
  }
}

async function showServerSettingsTab(tab) {
  if (tab === "roles" && typeof canManageRoles === "function" && !canManageRoles()) {
    tab = typeof defaultServerSettingsTab === "function" ? defaultServerSettingsTab() : "overview";
  }
  if (tab === "members" && typeof canOpenServerMembers === "function" && !canOpenServerMembers()) {
    tab = typeof defaultServerSettingsTab === "function" ? defaultServerSettingsTab() : "overview";
  }
  if (tab === "invites" && typeof canOpenServerInvites === "function" && !canOpenServerInvites()) {
    tab = typeof defaultServerSettingsTab === "function" ? defaultServerSettingsTab() : "overview";
  }
  if (tab === "bans" && typeof canOpenServerBans === "function" && !canOpenServerBans()) {
    tab = typeof defaultServerSettingsTab === "function" ? defaultServerSettingsTab() : "overview";
  }
  if (tab === "discovery" && typeof canOpenServerPrivacy === "function" && !canOpenServerPrivacy()) {
    tab = typeof defaultServerSettingsTab === "function" ? defaultServerSettingsTab() : "overview";
  }
  if (tab === "emojis" && typeof canOpenServerEmojis === "function" && !canOpenServerEmojis()) {
    tab = typeof defaultServerSettingsTab === "function" ? defaultServerSettingsTab() : "overview";
  }
  if (tab === "stickers" && typeof canOpenServerEmojis === "function" && !canOpenServerEmojis()) {
    tab = typeof defaultServerSettingsTab === "function" ? defaultServerSettingsTab() : "overview";
  }
  if (tab === "integrations" && typeof canOpenServerIntegrations === "function" && !canOpenServerIntegrations()) {
    tab = typeof defaultServerSettingsTab === "function" ? defaultServerSettingsTab() : "overview";
  }
  if (tab === "audit" && typeof canOpenServerAudit === "function" && !canOpenServerAudit()) {
    tab = typeof defaultServerSettingsTab === "function" ? defaultServerSettingsTab() : "overview";
  }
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
  const custom = document.getElementById("server-settings-custom");
  const customPhone = document.getElementById("server-settings-custom-phone");
  const customBtn = document.getElementById("server-settings-custom-open");
  if (overview) overview.hidden = tab !== "overview";
  if (roles) roles.hidden = tab !== "roles";
  if (members) members.hidden = tab !== "members";
  if (invites) invites.hidden = tab !== "invites";
  if (bans) bans.hidden = tab !== "bans";
  if (privacy) privacy.hidden = tab !== "discovery";
  if (emojis) emojis.hidden = tab !== "emojis";
  if (stickers) stickers.hidden = tab !== "stickers";
  if (integrations) integrations.hidden = tab !== "integrations";
  if (audit) audit.hidden = tab !== "audit";
  if (custom) custom.hidden = true;
  if (customPhone) customPhone.hidden = true;
  if (customBtn) customBtn.classList.remove("active");
  if (typeof isServerCustomSectionsOpen !== "undefined" && isServerCustomSectionsOpen && typeof hideServerCustomSectionsChrome === "function") {
    hideServerCustomSectionsChrome();
  }
  document.querySelectorAll("#server-settings-nav .server-settings-nav-item[data-tab]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-tab") === tab);
  });
  if (tab === "roles") {
    serverRolesPhoneOpen = false;
    if (serverRolesLoadedFor !== currentServerId) await loadServerRoles();
    else paintServerRolesPage();
    return;
  }
  if (tab === "members" && typeof loadServerMembersPage === "function") {
    await loadServerMembersPage();
    return;
  }
  if (tab === "invites" && typeof loadServerInvitesPage === "function") {
    await loadServerInvitesPage();
    return;
  }
  if (tab === "bans" && typeof loadServerBansPage === "function") {
    await loadServerBansPage();
    return;
  }
  if (tab === "discovery" && typeof loadServerPrivacyPage === "function") {
    await loadServerPrivacyPage();
    return;
  }
  if (tab === "emojis" && typeof loadServerEmojisPage === "function") {
    await loadServerEmojisPage();
    return;
  }
  if (tab === "stickers" && typeof loadServerStickersPage === "function") {
    await loadServerStickersPage();
    return;
  }
  if (tab === "integrations" && typeof loadServerIntegrationsPage === "function") {
    await loadServerIntegrationsPage();
    return;
  }
  if (tab === "audit" && typeof loadServerAuditPage === "function") {
    await loadServerAuditPage();
  }
}

resetServerRolesDraft();

let removeRoleTarget = null;

function closeRemoveRoleConfirm() {
  const overlay = document.getElementById("remove-role-overlay");
  if (overlay) overlay.style.display = "none";
  removeRoleTarget = null;
  const err = document.getElementById("remove-role-error");
  if (err) {
    err.hidden = true;
    err.textContent = "";
  }
}

function openRemoveRoleConfirm(role) {
  if (!canRemoveServerRole(role)) return;
  const overlay = document.getElementById("remove-role-overlay");
  const copy = document.getElementById("remove-role-copy");
  const err = document.getElementById("remove-role-error");
  const confirm = document.getElementById("remove-role-confirm");
  if (!overlay || !copy) return;
  removeRoleTarget = role;
  const name = role.name || "New Role";
  copy.textContent = isCreatedServerRole(role)
    ? "Remove " + name + "?"
    : "Remove " + name + "? Members who have this role will lose it.";
  if (err) {
    err.hidden = true;
    err.textContent = "";
  }
  if (confirm) confirm.disabled = false;
  overlay.style.display = "flex";
}

function dropServerRoleDraft(role) {
  detachRoleColorInputs();
  const removedId = String(role.id);
  serverRolesDraft = serverRolesDraft.filter((row) => String(row.id) !== removedId);
  delete serverRolesOrigin[role.id];
  delete serverRolesOrigin[removedId];
  serverRolesSaved = (serverRolesSaved || []).filter((row) => String(row.id) !== removedId);
  if (String(serverRolesSelectedId) === removedId) {
    const members = serverRolesDraft.find((row) => row.builtin);
    serverRolesSelectedId = members ? members.id : ((serverRolesDraft[0] && serverRolesDraft[0].id) || "");
    serverRolesPhoneOpen = false;
  }
  paintServerRolesPage();
}

async function confirmRemoveRole() {
  const role = removeRoleTarget;
  if (!role || !currentServerId) return;
  const confirm = document.getElementById("remove-role-confirm");
  const err = document.getElementById("remove-role-error");
  if (isCreatedServerRole(role)) {
    dropServerRoleDraft(role);
    closeRemoveRoleConfirm();
    return;
  }
  if (confirm) confirm.disabled = true;
  try {
    const response = await fetch(`https://${serverAddress}/delete_server_role`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ server_id: currentServerId, role_id: parseInt(role.id, 10) }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Could not remove that role.");
    dropServerRoleDraft(role);
    closeRemoveRoleConfirm();
    if (typeof refreshServerMemberList === "function") refreshServerMemberList(currentServerId);
    if (typeof refreshServerPerms === "function") refreshServerPerms();
    if (typeof applyMentionRolesFromApi === "function") applyMentionRolesFromApi(data.roles || []);
  } catch (e) {
    if (err) {
      err.hidden = false;
      err.textContent = e.message || "Could not remove that role.";
    }
  } finally {
    if (confirm) confirm.disabled = false;
  }
}

document.getElementById("server-roles-add").addEventListener("click", () => {
  addServerRoleLocal();
});
const serverRolesBack = document.getElementById("server-roles-back");
if (serverRolesBack) {
  serverRolesBack.addEventListener("click", () => {
    closeServerRoleEditor();
  });
}

const removeRoleCancel = document.getElementById("remove-role-cancel");
const removeRoleConfirm = document.getElementById("remove-role-confirm");
const removeRoleOverlay = document.getElementById("remove-role-overlay");
if (removeRoleCancel) removeRoleCancel.addEventListener("click", closeRemoveRoleConfirm);
if (removeRoleConfirm) removeRoleConfirm.addEventListener("click", confirmRemoveRole);
if (removeRoleOverlay) {
  removeRoleOverlay.addEventListener("click", (e) => {
    if (e.target.id === "remove-role-overlay") closeRemoveRoleConfirm();
  });
}
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  const palette = document.getElementById("gradient-palette-overlay");
  if (palette && !palette.hidden) {
    e.stopPropagation();
    closeGradientPaletteDelete();
    return;
  }
  const card = document.getElementById("remove-role-overlay");
  if (!card || card.style.display !== "flex") return;
  e.stopPropagation();
  closeRemoveRoleConfirm();
}, true);

const gradientPaletteCancel = document.getElementById("gradient-palette-cancel");
const gradientPaletteConfirm = document.getElementById("gradient-palette-confirm");
const gradientPaletteClose = document.getElementById("gradient-palette-close");
const gradientPaletteOverlay = document.getElementById("gradient-palette-overlay");
if (gradientPaletteCancel) gradientPaletteCancel.addEventListener("click", closeGradientPaletteDelete);
if (gradientPaletteClose) gradientPaletteClose.addEventListener("click", closeGradientPaletteDelete);
if (gradientPaletteConfirm) gradientPaletteConfirm.addEventListener("click", confirmGradientPaletteDelete);
if (gradientPaletteOverlay) {
  gradientPaletteOverlay.addEventListener("click", (e) => {
    if (e.target.id === "gradient-palette-overlay") closeGradientPaletteDelete();
  });
}

document.querySelectorAll("#server-settings-nav .server-settings-nav-item[data-tab]").forEach((btn) => {
  btn.addEventListener("click", () => {
    showServerSettingsTab(btn.getAttribute("data-tab"));
  });
});
