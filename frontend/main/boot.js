// ==================================================================
// boot.js - Startup, session identity, and the WebSocket inbound router.
// ==================================================================

window.addEventListener("load", () => {
  serverAddress = API_HOST;

  // Identity comes from the verified session (/whoami), not a trusted
  // client-side param. credentials: "include" needed since api.oneira.cc
  // is a different origin from oneira.cc.
  fetch(`https://${serverAddress}/whoami`, { credentials: "include" })
    .then((response) => {
      if (!response.ok) {
        throw new Error("Not logged in");
      }
      return response.json();
    })
    .then((data) => {
      myUsername = data.username;
      myDisplayName = data.display_name || data.username;
      myUserId = data.id;
      if (typeof hydrateAppearance === "function") hydrateAppearance(data.appearance);
      if (typeof hydrateAccessibility === "function") hydrateAccessibility(data.accessibility);
      if (typeof hydrateLanguageTime === "function") hydrateLanguageTime(data.language_time);
      if (data.identity && typeof rememberOwnIdentity === "function") rememberOwnIdentity(data.identity);
      if (typeof noteRecoveryResetPending === "function") noteRecoveryResetPending(!!data.recovery_reset_pending);
      if (data.recovery_code) {
        try { sessionStorage.setItem("oneira_recovery_code", data.recovery_code); } catch (e) {}
      }
      if (!appEntered) {
        appEntered = true;
        enterApp();
      }
      connectSocket();
      if (typeof loadCommunityPolicy === "function") loadCommunityPolicy();
      if (typeof loadCommunityPhone === "function") loadCommunityPhone();
      if (typeof loadNewsBadge === "function") loadNewsBadge();
      if (typeof loadNewsBroadcast === "function") loadNewsBroadcast();
      if (typeof applyNotificationRuntimePrefs === "function") applyNotificationRuntimePrefs();
      if (typeof loadFeedAlertPrefs === "function") loadFeedAlertPrefs().catch(() => {});
    })
    .catch(() => {
      const path = window.location.pathname || "";
      const stay = path.endsWith("/main/app.html") || path.endsWith("/main/app") || path === "/" || path.endsWith("/login.html");
      const next = !stay && path.charAt(0) === "/" ? path + window.location.search : "";
      window.location.href = "../login.html" + (next ? ("?redirect=" + encodeURIComponent(next)) : "");
    });
});

let appEntered = false;
let socketLeaving = false;
let socketRetry = 0;
let socketReconnectTimer = null;

window.addEventListener("beforeunload", () => {
  socketLeaving = true;
});

function showConnectionStatus() {
  const el = document.getElementById("connection-status");
  if (el) el.hidden = false;
}

function hideConnectionStatus() {
  const el = document.getElementById("connection-status");
  if (el) el.hidden = true;
}

function scheduleSocketReconnect() {
  if (socketReconnectTimer || socketLeaving) return;
  const wait = Math.min(10000, 1000 * Math.pow(2, socketRetry));
  socketRetry += 1;
  socketReconnectTimer = setTimeout(() => {
    socketReconnectTimer = null;
    connectSocket();
  }, wait);
}

function noteSocketClosed(opened) {
  if (socketLeaving) return;
  if (opened) {
    showConnectionStatus();
    scheduleSocketReconnect();
    return;
  }
  fetch(`https://${serverAddress}/whoami`, { credentials: "include" })
    .then((response) => {
      if (!response.ok) {
        window.location.href = "../login.html";
        return;
      }
      showConnectionStatus();
      scheduleSocketReconnect();
    })
    .catch(() => {
      showConnectionStatus();
      scheduleSocketReconnect();
    });
}

function connectSocket() {
  if (socketLeaving) return;
  if (socketReconnectTimer) {
    clearTimeout(socketReconnectTimer);
    socketReconnectTimer = null;
  }
  ws = new WebSocket(`wss://${serverAddress}/ws`);

  let hasOpened = false;

  ws.onopen = () => {
    hasOpened = true;
    socketRetry = 0;
    hideConnectionStatus();
    if (!appEntered) {
      appEntered = true;
      enterApp();
    }
    publishViewerFocus();
  };

  ws.onclose = () => {
    const opened = hasOpened;
    ws = null;
    if (typeof dropVoiceOnDisconnect === "function") dropVoiceOnDisconnect();
    noteSocketClosed(opened);
  };

  ws.onmessage = (event) => {
    let data;
    try { data = JSON.parse(event.data); } catch (e) { return; }
    if (data.type === "friend_request") {
      refreshFriendsView();
      if (typeof noteCommunityPhoneFriendRequest === "function") noteCommunityPhoneFriendRequest(data);
    }

    if (data.type === "message_ack" && data.temp_id) {
      const row = currentMessages.find(m => m.tempId === data.temp_id)
        || currentChannelMessages.find(m => m.tempId === data.temp_id);
      if (row) row.id = data.id;
      if (typeof ackCommunityRoomMessage === "function") ackCommunityRoomMessage(data.temp_id, data.id);
      if (typeof ackCommunityPhoneMessage === "function") ackCommunityPhoneMessage(data.temp_id, data.id);
    }

    if (data.type === "error" && data.temp_id) {
      const tempId = data.temp_id;
      const channelHit = currentChannelMessages.some((row) => row.tempId === tempId);
      const dmHit = currentMessages.some((row) => row.tempId === tempId);
      currentChannelMessages = currentChannelMessages.filter((row) => row.tempId !== tempId);
      currentMessages = currentMessages.filter((row) => row.tempId !== tempId);
      if (channelHit && typeof renderChannelMessages === "function") renderChannelMessages();
      if (dmHit && typeof renderMessages === "function") renderMessages();
      if (typeof dropCommunityRoomTemp === "function") dropCommunityRoomTemp(tempId);
      if (typeof dropCommunityPhoneTemp === "function") dropCommunityPhoneTemp(tempId);
      window.alert(data.detail || "Could not send.");
    }

    if (data.type === "message_pending_delete" && deletionEventTargetsOpenChat(data)) {
      markLocalPending(data.kind, data.message_id, data.deletion_requested_at);
    }
    if (data.type === "message_reinstated" && deletionEventTargetsOpenChat(data)) {
      markLocalReinstated(data.kind, data.message_id);
    }
    if (data.type === "message_deleted" && deletionEventTargetsOpenChat(data)) {
      if (data.tombstone) markLocalDeleted(data.kind, data.message_id);
      else removeLocalMessage(data.kind, data.message_id);
    }
    if (data.type === "message_reacted" && deletionEventTargetsOpenChat(data)) {
      const row = findLocalMessage(data.kind, data.message_id);
      if (row) {
        row.reactions = applyReactionMe(data.reactions || []);
        rerenderForKind(data.kind);
      }
    }
    if (data.type === "message_pinned" || data.type === "message_unpinned") {
      if (typeof applyPinRealtime === "function") applyPinRealtime(data);
    }
    if (data.type === "message_edited" && deletionEventTargetsOpenChat(data)) {
      const row = findLocalMessage(data.kind, data.message_id);
      if (row) {
        row.content = data.content;
        row.attachment = typeof parseAttachment === "function" ? parseAttachment(data.attachment) : data.attachment;
        row.edited = true;
        if (typeof applyMentionFields === "function") applyMentionFields(row, data);
        rerenderForKind(data.kind);
      }
    }

    if (data.type === "typing") {
      if (typeof noteRemoteTyping === "function") noteRemoteTyping(data);
    }

    if (data.type === "message") {
      if (typeof isUserBlocked === "function" && isUserBlocked(data.sender_id)) return;
      const isOpen = openChatType === "dm" && openChatId === data.sender_id;
      const dmCard = { displayName: data.display_name };
      if (typeof data.status === "string") dmCard.status = data.status;
      bumpConversation("dm", data.sender_id, data.username, !isOpen, dmCard);
      if (isOpen) {
        const row = {
          id: data.id,
          chatKind: "dm",
          isMine: false,
          senderId: data.sender_id,
          isSystem: !!data.is_system,
          username: data.username,
          content: data.content,
          attachment: typeof parseAttachment === "function" ? parseAttachment(data.attachment) : data.attachment,
          time: data.timestamp ? parseUtcTimestamp(data.timestamp) : new Date(),
          edited: false,
          reactions: [],
          avatar: data.avatar || null
        };
        if (typeof takeMessageAvatar === "function") takeMessageAvatar(row, data);
        if (typeof applyMentionFields === "function") applyMentionFields(row, data);
        currentMessages.push(row);
        renderMessages();
        if (typeof clearRemoteTyper === "function") clearRemoteTyper(data.sender_id);
      }
    }

    if (data.type === "party_message") {
      if (data.sender_id && typeof isUserBlocked === "function" && isUserBlocked(data.sender_id)) return;
      const isOpen = openChatType === "party" && openChatId === data.party_id;
      bumpConversation("party", data.party_id, data.party_name, !isOpen, { mentioned: !!data.mentioned });
      if (isOpen) {
        if (typeof stampPartyView === "function") stampPartyView(data.party_id);
        const row = {
          id: data.id,
          chatKind: "party",
          isMine: false,
          senderId: data.sender_id,
          isSystem: !!data.is_system || data.sender_id == null,
          username: data.username,
          content: data.content,
          attachment: typeof parseAttachment === "function" ? parseAttachment(data.attachment) : data.attachment,
          time: data.timestamp ? parseUtcTimestamp(data.timestamp) : new Date(),
          edited: false,
          avatar: data.avatar || null
        };
        if (typeof takeMessageAvatar === "function") takeMessageAvatar(row, data);
        if (typeof applyMentionFields === "function") applyMentionFields(row, data);
        currentMessages.push(row);
        renderMessages();
        if (typeof clearRemoteTyper === "function") clearRemoteTyper(data.sender_id);
      }
    }

    if (data.type === "room_message") {
      if (typeof applyCommunityRoomMessage === "function") applyCommunityRoomMessage(data);
    }

    if (data.type === "room_roster") {
      if (typeof applyCommunityRoomRoster === "function") applyCommunityRoomRoster(data);
    }

    if (data.type === "room_closed") {
      if (typeof applyCommunityRoomClosed === "function") applyCommunityRoomClosed(data);
    }

    if (data.type === "profile_chat" && typeof applyProfileChatMessage === "function") {
      applyProfileChatMessage(data);
    }

    if (data.type === "profile_chat_cleared" && typeof applyProfileChatCleared === "function") {
      applyProfileChatCleared(data);
    }

    if (data.type === "phone_matched") {
      if (typeof loadCommunityPhone === "function") loadCommunityPhone({ alert: true });
    }

    if (data.type === "phone_message") {
      if (typeof applyCommunityPhoneMessage === "function") applyCommunityPhoneMessage(data);
    }

    if (data.type === "phone_friend") {
      if (typeof applyCommunityPhoneFriend === "function") applyCommunityPhoneFriend(data);
    }

    if (data.type === "phone_ended") {
      if (typeof applyCommunityPhoneEnded === "function") applyCommunityPhoneEnded(data);
    }

    if (data.type === "phone_open") {
      if (typeof takeCommunityPhoneDm === "function") takeCommunityPhoneDm(data.partner, false);
      if (typeof loadCommunityPhone === "function") loadCommunityPhone();
    }

    if (data.type === "phone_moved") {
      if (typeof takeCommunityPhoneDm === "function") takeCommunityPhoneDm(data.partner, true);
      if (typeof loadCommunityPhone === "function") loadCommunityPhone();
    }

    if (data.type === "channel_message") {
      if (typeof isUserBlocked === "function" && isUserBlocked(data.sender_id)) return;
      const isOpen = currentChannelId === data.channel_id;
      if (typeof noteIncomingChannelMessage === "function") {
        noteIncomingChannelMessage(data.channel_id, data.server_id, !!data.mentioned, isOpen);
      }
      if (isOpen) {
        const row = {
          id: data.id,
          chatKind: "channel",
          senderId: data.sender_id,
          isMine: false,
          isWebhook: !!data.is_webhook || !!data.webhook_id,
          username: data.username,
          nickname: data.nickname || "",
          content: data.content,
          attachment: typeof parseAttachment === "function" ? parseAttachment(data.attachment) : data.attachment,
          time: data.timestamp ? parseUtcTimestamp(data.timestamp) : new Date(),
          edited: false,
          reactions: [],
          avatar: data.avatar || null,
          nameRole: data.name_role || null
        };
        if (typeof takeMessageAvatar === "function") takeMessageAvatar(row, data);
        if (typeof applyMentionFields === "function") applyMentionFields(row, data);
        currentChannelMessages.push(row);
        renderChannelMessages();
        if (typeof clearRemoteTyper === "function") clearRemoteTyper(data.sender_id);
      }
    }

    // Mirrors channel_message above almost exactly, because a forum
    // thread IS the channel chat view with a different id behind it -
    // only the "is this the open one" test differs. Sender is excluded
    // server-side, so isMine is always false here.
    if (data.type === "forum_message") {
      if (typeof isUserBlocked === "function" && isUserBlocked(data.sender_id || data.author_id)) return;
      const isOpen = openForumPostId === data.post_id;
      if (typeof noteIncomingChannelMessage === "function") {
        noteIncomingChannelMessage(data.channel_id, data.server_id, !!data.mentioned, isOpen);
      }
      if (isOpen) {
        const row = {
          id: data.id,
          chatKind: "forum",
          senderId: data.sender_id,
          isMine: false,
          username: data.username,
          nickname: data.nickname || "",
          content: data.content,
          attachment: typeof parseAttachment === "function" ? parseAttachment(data.attachment) : data.attachment,
          time: data.timestamp ? parseUtcTimestamp(data.timestamp) : new Date(),
          edited: false,
          reactions: [],
          avatar: data.avatar || null,
          nameRole: data.name_role || null
        };
        if (typeof takeMessageAvatar === "function") takeMessageAvatar(row, data);
        if (typeof applyMentionFields === "function") applyMentionFields(row, data);
        currentChannelMessages.push(row);
        renderChannelMessages();
        if (typeof clearRemoteTyper === "function") clearRemoteTyper(data.sender_id);
      }
    }

    // NOT gated on the channel being open, same reasoning as
    // announcement_comment below: forumCardElements only has entries for
    // cards actually built, so the lookup is its own guard. Unlike every
    // other broadcast here the sender is NOT excluded from this one -
    // they're inside the thread while their own card list sits behind
    // them, so letting it reach them keeps that card correct with no
    // separate local-patch path.
    if (data.type === "forum_post_updated") {
      patchForumCard(data.post_id, data.message_count, data.last_activity, "last_reply" in data ? data.last_reply : undefined);
    }

    if (data.type === "forum_post_edited") {
      applyForumPostEdit(data);
    }

    if (data.type === "forum_post_deleted") {
      removeForumPostFromView(data.post_id);
    }

    if (data.type === "forum_post_flags") {
      applyForumPostFlags(data.post_id, data.sticky, data.locked);
    }

    if (data.type === "forum_settings_updated") {
      if (
        data.settings
        && currentChannelType === "forums"
        && currentChannelId
        && Number(currentChannelId) === Number(data.channel_id)
        && typeof applyForumChannelSettings === "function"
      ) {
        applyForumChannelSettings(data.settings);
      }
      if (
        typeof isChannelSettingsOpen !== "undefined"
        && isChannelSettingsOpen
        && channelSettingsKind === "channel"
        && channelSettingsTarget
        && Number(channelSettingsTarget.id) === Number(data.channel_id)
        && typeof applyChannelSettingsForumSettings === "function"
        && data.settings
      ) {
        applyChannelSettingsForumSettings(data.settings);
      }
    }

    // Sender is excluded from these broadcasts (server_broadcast's
    // exclude_user_id), so no double-add guard needed for our own creations.
    if (data.type === "category_created") {
      if (currentServerId === data.server_id && currentServerData) {
        currentServerData.categories.push(data.category);
        renderServerSidebar(currentServerData);
      }
    }

    if (data.type === "channel_created") {
      if (currentServerId === data.server_id && currentServerData) {
        const category = currentServerData.categories.find(c => c.id === data.channel.category_id);
        if (category) {
          category.channels.push(data.channel);
          renderServerSidebar(currentServerData);
        }
      }
    }

    if (data.type === "categories_reordered") {
      if (currentServerId === data.server_id && typeof applyCategoriesReordered === "function") {
        applyCategoriesReordered(data.categories || []);
      }
    }

    if (data.type === "channels_reordered") {
      if (currentServerId === data.server_id && typeof applyChannelsReordered === "function") {
        applyChannelsReordered(data.channels || []);
      }
    }

    if (data.type === "channel_updated") {
      if (currentServerId === data.server_id && typeof applyChannelUpdated === "function") {
        applyChannelUpdated(data.channel || {});
      }
    }

    if (data.type === "category_updated") {
      if (currentServerId === data.server_id && typeof applyCategoryUpdated === "function") {
        applyCategoryUpdated(data.category || {});
      }
    }

    if (data.type === "channel_deleted") {
      if (currentServerId === data.server_id) {
        applyChannelDeleted(data.category_id, data.channel_id);
      }
    }

    if (data.type === "category_deleted") {
      if (currentServerId === data.server_id) {
        applyCategoryDeleted(data.category_id);
      }
    }

    if (data.type === "party_updated") {
      if (typeof applyPartyUpdated === "function") {
        applyPartyUpdated(data.party_id, data.party_name, data.icon_url || "", data.owner_id);
      }
    }

    if (data.type === "server_icon_updated") {
      if (typeof applyServerIcon === "function") applyServerIcon(data.server_id, data.icon_url || "", data.icon_still_url || "");
    }

    if (data.type === "server_banner_updated") {
      if (typeof applyServerBanner === "function") {
        applyServerBanner(data.server_id, {
          banner_url: data.banner_url || "",
          banner_still_url: data.banner_still_url || "",
          banner_color: data.banner_color || ""
        });
      }
    }

    if (data.type === "server_name_updated") {
      if (typeof applyServerName === "function") applyServerName(data.server_id, data.name || "");
    }

    if (data.type === "server_custom_sections_updated") {
      if (typeof applyServerCustomSections === "function") applyServerCustomSections(data.server_id, data.custom_sections || []);
    }

    if (data.type === "server_owner_updated") {
      if (typeof applyServerOwner === "function") applyServerOwner(data.server_id, data.owner_id);
    }

    if (data.type === "server_nickname_updated") {
      if (typeof applyServerNickname === "function") applyServerNickname(data.server_id, data.user_id, data.nickname || "");
    }

    if (data.type === "server_about_updated") {
      if (typeof applyServerAbout === "function") applyServerAbout(data.server_id, data.about || "");
    }

    if (data.type === "server_url_updated") {
      if (typeof applyServerUrl === "function") applyServerUrl(data.server_id, data.url_slug || "");
    }

    if (data.type === "server_type_updated") {
      if (typeof applyServerType === "function") applyServerType(data.server_id, data.server_type || "");
    }

    if (data.type === "server_tags_updated") {
      if (typeof applyServerTags === "function") applyServerTags(data.server_id, data.tags || []);
    }

    if (data.type === "server_timezone_updated") {
      if (typeof applyServerTimezone === "function") applyServerTimezone(data.server_id, data.timezone || "");
    }

    if (data.type === "server_notifications_updated") {
      if (typeof applyServerNotifications === "function") {
        applyServerNotifications(data.server_id, data.default_notifications || "mentions");
      }
    }

    if (data.type === "server_members_channel_list_updated") {
      if (typeof applyServerMembersChannelList === "function") {
        applyServerMembersChannelList(data.server_id, data.show_members_in_channel_list);
      }
    }

    if (data.type === "server_application_updated") {
      if (typeof applyServerApplicationEvent === "function") applyServerApplicationEvent(data);
    }

    if (data.type === "application_accepted") {
      if (typeof loadServers === "function") loadServers();
    }

    if (data.type === "server_privacy_updated") {
      if (typeof applyServerPrivacy === "function") {
        applyServerPrivacy(data.server_id, {
          privacy_mode: data.privacy_mode || "private",
          discoverable: !!data.discoverable,
          explicit: !!data.explicit,
          applications_enabled: !!data.applications_enabled,
          application_form: data.application_form
        });
      }
      if (typeof isServerSettingsOpen !== "undefined" && isServerSettingsOpen
        && String(data.server_id) === String(currentServerId)
        && typeof paintServerPrivacyPage === "function") {
        paintServerPrivacyPage();
      }
    }

    if (data.type === "server_roles_updated") {
      if (data.server_id === currentServerId && typeof applyMentionRolesFromApi === "function") {
        applyMentionRolesFromApi(data.roles || []);
      }
      if (typeof applyServerRolesFromApi === "function" && data.server_id === currentServerId) {
        if (typeof dirtyServerRoles !== "function" || !dirtyServerRoles().length) {
          applyServerRolesFromApi(data.roles || []);
          serverRolesLoadedFor = data.server_id;
          if (typeof paintServerRolesPage === "function") paintServerRolesPage();
        }
      }
      if (typeof refreshServerMemberList === "function") refreshServerMemberList(data.server_id);
      if (data.server_id === currentServerId && typeof refreshServerPerms === "function") refreshServerPerms();
    }

    if (data.type === "channel_role_perms_updated") {
      if (data.server_id === currentServerId && typeof refreshServerContentsSoft === "function") {
        refreshServerContentsSoft();
      }
      if (typeof isChannelSettingsOpen !== "undefined" && isChannelSettingsOpen
        && channelSettingsKind === "channel"
        && channelSettingsTarget
        && Number(channelSettingsTarget.id) === Number(data.channel_id)
        && typeof loadChannelSettingsRolePerms === "function") {
        loadChannelSettingsRolePerms();
      }
    }

    if (data.type === "category_role_perms_updated") {
      if (data.server_id === currentServerId && typeof refreshServerContentsSoft === "function") {
        refreshServerContentsSoft();
      }
      if (typeof isChannelSettingsOpen !== "undefined" && isChannelSettingsOpen
        && channelSettingsTarget
        && typeof loadChannelSettingsRolePerms === "function") {
        if (channelSettingsKind === "category" && Number(channelSettingsTarget.id) === Number(data.category_id)) {
          loadChannelSettingsRolePerms();
        }
        if (channelSettingsKind === "channel" && Number(channelSettingsTarget.category_id) === Number(data.category_id)) {
          loadChannelSettingsRolePerms();
        }
      }
    }

    if (data.type === "server_member_roles_updated") {
      if (typeof applyMemberRolesUpdated === "function") {
        applyMemberRolesUpdated(data.server_id, data.user_id, data.hoist_role || null, data.name_role || null);
      }
      if (data.server_id === currentServerId && data.user_id === myUserId && typeof refreshServerPerms === "function") {
        refreshServerPerms();
      }
    }

    if (data.type === "presence") {
      applyPresence(data.user_id, data.status);
      if (typeof noteFriendPresenceForToast === "function") noteFriendPresenceForToast(data);
    }

    if (data.type === "presence_self") {
      if (typeof writeOwnPresence === "function") writeOwnPresence(data.status);
      else if (typeof rememberOwnPresence === "function") rememberOwnPresence();
      if (typeof paintOwnPresence === "function") paintOwnPresence();
      else if (typeof paintOwnFooterAvatar === "function") paintOwnFooterAvatar();
    }

    if (data.type === "status_line" && typeof applyUserStatusLine === "function") {
      applyUserStatusLine(data.user_id, data.status_line || "");
    }

    if (data.type === "member_joined") {
      applyMemberJoined(data.scope, data.scope_id, data.member);
    }

    if (data.type === "member_left") {
      applyMemberLeft(data.scope, data.scope_id, data.user_id);
    }

    if (data.type === "feed_alert") {
      if (data.alert && typeof noteIncomingFeedAlert === "function") noteIncomingFeedAlert(data.alert);
    }

    if (data.type === "feed_alert_removed") {
      if (typeof dropFeedAlertLocally === "function") dropFeedAlertLocally(data.id);
    }

    if (data.type === "member_timeout") {
      if (typeof applyMemberTimeout === "function") {
        applyMemberTimeout(data.server_id, data.user_id, data.timeout_until || null, data.timeout_reason || "");
      }
    }

    if (data.type === "removed_from_server") {
      if (typeof applyRemovedFromServer === "function") applyRemovedFromServer(data);
    }

    if (data.type === "removed_from_party") {
      if (typeof applyRemovedFromParty === "function") applyRemovedFromParty(data);
    }

    if (data.type === "server_deleted") {
      if (typeof applyServerDeleted === "function") applyServerDeleted(data.server_id);
    }

    if (data.type === "announcement_reacted") {
      patchAnnouncementReactions(data.post_id, data.reactions || []);
    }

    if (data.type === "news_reacted" && typeof patchNewsReactions === "function") {
      patchNewsReactions(data.post_id, data.reactions || []);
    }

    if (data.type === "news_comment_reacted" && typeof patchCommentReactions === "function") {
      patchCommentReactions(data.comment_id, data.reactions || []);
    }

    if (data.type === "forum_post_reacted") {
      patchForumPostReactions(data.post_id, data.reactions || []);
    }

    if (data.type === "comment_reacted") {
      patchCommentReactions(data.comment_id, data.reactions || []);
    }

    if (data.type === "media_comment" && typeof applyMediaComment === "function") {
      applyMediaComment(data);
      if (typeof noteIncomingChannelMessage === "function") {
        noteIncomingChannelMessage(data.channel_id, data.server_id, false, Number(currentChannelId) === Number(data.channel_id));
      }
    }

    if (data.type === "media_comment_deleted" && typeof removeMediaComment === "function") {
      removeMediaComment(data.item_id, data.comment_id, data.comment_count);
    }

    if (data.type === "media_comment_reacted" && typeof patchMediaCommentReactions === "function") {
      patchMediaCommentReactions(data.comment_id, data.reactions || []);
    }

    if (data.type === "list_item_created" && typeof appendListItem === "function") {
      appendListItem(data.item);
      if (data.item && typeof noteIncomingChannelMessage === "function") {
        noteIncomingChannelMessage(data.item.channel_id, data.server_id, false, Number(currentChannelId) === Number(data.item.channel_id));
      }
    }

    if (data.type === "list_item_deleted" && typeof removeListItem === "function") {
      if (Number(currentChannelId) === Number(data.channel_id)) removeListItem(data.item_id);
    }

    if (data.type === "list_item_updated" && typeof applyListItem === "function") {
      applyListItem(data.item);
    }

    if (data.type === "list_item_moved" && data.item) {
      if (typeof removeListItem === "function" && Number(currentChannelId) === Number(data.from_channel_id)) removeListItem(data.item.id);
      if (typeof appendListItem === "function" && Number(currentChannelId) === Number(data.item.channel_id)) appendListItem(data.item);
    }

    if (data.type === "list_thread_message" && typeof applyListThreadMessage === "function") {
      applyListThreadMessage(data.item_id, data.message, data.thread_count);
      if (typeof noteIncomingChannelMessage === "function") {
        noteIncomingChannelMessage(data.channel_id, data.server_id, false, Number(currentChannelId) === Number(data.channel_id));
      }
    }

    if (data.type === "list_reordered" && typeof loadListItems === "function" && Number(currentChannelId) === Number(data.channel_id)) {
      loadListItems(data.channel_id);
    }

    if (data.type === "calendar_event_created" && typeof applyCalendarEvent === "function") {
      applyCalendarEvent(data.event);
      if (data.event && typeof noteIncomingChannelMessage === "function") {
        noteIncomingChannelMessage(data.event.channel_id, data.server_id, false, Number(currentChannelId) === Number(data.event.channel_id));
      }
      if (typeof noteEventUnread === "function") noteEventUnread(data.event);
      if (typeof refreshEventRows === "function") refreshEventRows();
    }

    if (data.type === "calendar_event_updated" && typeof applyCalendarEvent === "function") {
      applyCalendarEvent(data.event);
      if (typeof noteEventUnread === "function") noteEventUnread(data.event);
      if (typeof refreshEventRows === "function") refreshEventRows();
      if (typeof paintOpenEventPage === "function") paintOpenEventPage(data.event);
    }

    if (data.type === "calendar_event_deleted" && typeof removeCalendarEvent === "function") {
      if (Number(currentChannelId) === Number(data.channel_id)) removeCalendarEvent(data.event_id);
      if (typeof closeEventPageIf === "function") closeEventPageIf(data.event_id);
      if (typeof refreshEventRows === "function") refreshEventRows();
    }

    if (data.type === "calendar_event_comment" && typeof reloadOpenEventPage === "function") {
      reloadOpenEventPage(data.event_id);
      if (typeof noteIncomingChannelMessage === "function") {
        noteIncomingChannelMessage(data.channel_id, data.server_id, false, Number(currentChannelId) === Number(data.channel_id));
      }
    }

    if (data.type === "calendar_event_reacted" && typeof patchEventReactions === "function") {
      patchEventReactions(data.event_id, data.reactions || []);
    }

    if ((data.type === "doc_entry_created" || data.type === "doc_entry_updated") && typeof applyDocEntry === "function") {
      applyDocEntry(data.doc);
      if (data.type === "doc_entry_created" && data.doc && typeof noteIncomingChannelMessage === "function") {
        noteIncomingChannelMessage(data.doc.channel_id, data.server_id, false, Number(currentChannelId) === Number(data.doc.channel_id));
      }
    }

    if (data.type === "doc_entry_deleted" && typeof removeDocEntry === "function") {
      if (Number(currentChannelId) === Number(data.channel_id)) removeDocEntry(data.doc_id);
    }

    if ((data.type === "media_item_created" || data.type === "media_item_updated") && typeof applyMediaItem === "function") {
      applyMediaItem(data.item);
      if (data.type === "media_item_created" && data.item && typeof noteIncomingChannelMessage === "function") {
        noteIncomingChannelMessage(data.item.channel_id, data.server_id, false, Number(currentChannelId) === Number(data.item.channel_id));
      }
    }

    if (data.type === "media_item_deleted" && typeof removeMediaItem === "function") {
      if (Number(currentChannelId) === Number(data.channel_id)) removeMediaItem(data.item_id);
    }

    if ((data.type === "schedule_block_created" || data.type === "schedule_block_updated") && typeof applyScheduleBlock === "function") {
      applyScheduleBlock(data.block);
    }

    if (data.type === "schedule_block_deleted" && typeof removeScheduleBlock === "function") {
      if (Number(currentChannelId) === Number(data.channel_id)) removeScheduleBlock(data.block_id);
    }

    if (data.type === "news_created" && typeof applyIncomingNewsPost === "function") {
      applyIncomingNewsPost(data.post);
    }

    if (data.type === "news_updated" && typeof applyIncomingNewsUpdate === "function") {
      applyIncomingNewsUpdate(data.post);
    }

    if (data.type === "news_deleted" && typeof applyIncomingNewsDelete === "function") {
      applyIncomingNewsDelete(data.post_id);
    }

    if (data.type === "news_broadcast" && typeof paintNewsBroadcastBanner === "function") {
      paintNewsBroadcastBanner(data);
    }

    if (data.type === "announcement_created") {
      const post = data.post;
      if (typeof applyMentionFields === "function") applyMentionFields(post, post);
      const isOpen = currentChannelId === post.channel_id;
      if (typeof noteIncomingChannelMessage === "function") {
        noteIncomingChannelMessage(
          post.channel_id,
          data.server_id,
          !post.followed && typeof mentionedFromPayload === "function" ? mentionedFromPayload(post.body, post.mentionUsers || post.mention_users, post.mentioned, post.mentioned_ids) : !!post.mentioned,
          isOpen
        );
      }
      if (isOpen) {
        appendNewAnnouncementPost(post);
      }
    }

    // Not gated on the channel being open — commentThreadElements only
    // has entries for posts actually rendered, so the lookup is the
    // guard. Count always updates; comment only appends if expanded.
    if (data.type === "profile_comment" && typeof applyIncomingProfileComment === "function") {
      applyIncomingProfileComment(data);
    }

    if (data.type === "announcement_comment") {
      if (typeof applyMentionFields === "function") applyMentionFields(data.comment, data.comment);
      if (typeof noteIncomingChannelMessage === "function" && data.channel_id) {
        noteIncomingChannelMessage(
          data.channel_id,
          data.server_id,
          typeof mentionedFromPayload === "function" ? mentionedFromPayload(data.comment.content, data.comment.mentionUsers || data.comment.mention_users, data.comment.mentioned, data.comment.mentioned_ids) : !!data.comment.mentioned,
          currentChannelId === data.channel_id
        );
      }
      const els = commentThreadElements[data.post_id];
      const state = commentThreadState[data.post_id];
      if (els) {
        if (els.btnEl) els.btnEl.textContent = `${data.comment.comment_count} comments`;
        if (state && state.expanded && els.listEl) {
          data.comment.reactions = applyReactionMe(data.comment.reactions || []);
          state.comments.push(data.comment);
          els.listEl.appendChild(buildCommentElement(data.comment));
          if (typeof syncAnnounceCommentsEmpty === "function") syncAnnounceCommentsEmpty(data.post_id);
        }
      }
    }

    // Deleter never receives this broadcast — their own cleanup happens
    // directly in deleteCommentFromContextMenu instead.
    if (data.type === "comment_deleted") {
      removeCommentFromThread(data.post_id, data.comment_id, data.comment_count);
    }

    if (data.type === "news_comment") {
      const key = typeof commentThreadKey === "function" ? commentThreadKey(data.post_id, "news") : data.post_id;
      const comment = data.comment || {};
      comment.chatKind = "news_comment";
      comment.reactions = typeof applyReactionMe === "function" ? applyReactionMe(comment.reactions || []) : (comment.reactions || []);
      const post = (typeof newsPosts !== "undefined" ? newsPosts : []).find((row) => Number(row.id) === Number(data.post_id));
      if (post && comment.comment_count != null) post.comment_count = comment.comment_count;
      const els = typeof commentThreadElements !== "undefined" ? commentThreadElements[key] : null;
      const state = typeof commentThreadState !== "undefined" ? commentThreadState[key] : null;
      if (els) {
        if (els.btnEl && comment.comment_count != null) els.btnEl.textContent = comment.comment_count + " comments";
        if (state && state.expanded && els.listEl && typeof buildCommentElement === "function") {
          state.comments.push(comment);
          els.listEl.appendChild(buildCommentElement(comment));
          if (typeof syncAnnounceCommentsEmpty === "function") syncAnnounceCommentsEmpty(key);
        }
      }
    }

    if (data.type === "news_comment_deleted" && typeof removeCommentFromThread === "function") {
      const key = typeof commentThreadKey === "function" ? commentThreadKey(data.post_id, "news") : data.post_id;
      removeCommentFromThread(key, data.comment_id, data.comment_count);
    }

    if (data.type === "news_comment_edited" && typeof applyCommentEdit === "function") {
      applyCommentEdit(data);
    }

    if (data.type === "comment_edited" && typeof applyCommentEdit === "function") {
      applyCommentEdit(data);
    }

    if (data.type === "announcement_highlighted" && typeof applyAnnouncementHighlight === "function") {
      applyAnnouncementHighlight(data);
    }

    if (data.type === "voice_call" && typeof applyVoiceCall === "function") {
      applyVoiceCall(data);
    }
    if (data.type === "call_line" && typeof applyCallLine === "function") {
      applyCallLine(data);
    }
    if (data.type === "call_line_update" && typeof applyCallLineUpdate === "function") {
      applyCallLineUpdate(data);
    }
    if (data.type === "voice_roster" && typeof applyVoiceRoster === "function") {
      applyVoiceRoster(data);
    }
    if (data.type === "voice_signal" && typeof receiveVoiceSignal === "function") {
      receiveVoiceSignal(data);
    }
    if (data.type === "voice_speaking" && typeof applyVoiceSpeaking === "function") {
      applyVoiceSpeaking(data);
    }
    if (data.type === "voice_stream" && typeof applyVoiceStream === "function") {
      applyVoiceStream(data);
    }
    if (data.type === "voice_watchers" && typeof applyVoiceWatchers === "function") {
      applyVoiceWatchers(data);
    }

    // Same exclude_user_id pattern — deleter's own cleanup happens
    // directly in deletePostFromContextMenu instead. Not gated on the
    // channel being open, same reasoning as announcement_comment above:
    // removePostFromView's own DOM/array lookups are the guard, and
    // simply no-op if this post isn't currently rendered.
    if (data.type === "announcement_deleted") {
      removePostFromView(data.post_id);
    }

    if (data.type === "announcement_edited") {
      applyAnnouncementEdit(data);
    }

    if (data.type === "announcement_published" && typeof markAnnouncementPublished === "function") {
      if (currentChannelId === data.channel_id) markAnnouncementPublished(data.post_id, data.published_at);
    }

    if (data.type === "doc_locked") handleDocLocked(data);
    if (data.type === "doc_unlocked") handleDocUnlocked(data);
    if (data.type === "doc_updated") handleDocUpdated(data);

    // "post_forum" is broadcast by /create_forum but deliberately NOT
    // used to insert a card here, and this comment exists so nobody
    // "fixes" that. Inserting someone else's new card would reorder the
    // list under a reader mid-scroll, which is exactly what the Forums
    // no-live-reorder rule forbids - other people's posts appear on the
    // next channel load instead. Your own post is added locally by
    // submitCreateForumPost, so it still shows the moment you post it.
    // Mentions still light the rail, because a ping is not a reorder.
    if (data.type === "post_forum") {
      const post = data.content || {};
      const channelId = post.channel_id || data.channel_id;
      if (channelId && typeof noteIncomingChannelMessage === "function") {
        const isOpen = currentChannelId === channelId && openForumPostId === null;
        noteIncomingChannelMessage(
          channelId,
          data.server_id,
          typeof mentionedFromPayload === "function" ? mentionedFromPayload(post.body, post.mention_users, false, post.mentioned_ids) : false,
          isOpen
        );
      }
    }
  };
}

function applyReadyPayload(data) {
  if (typeof setBlockedUserIds === "function") setBlockedUserIds(data.blocked_ids || []);
  if (typeof applyServerList === "function") applyServerList(data.servers || [], true);
  if (typeof rememberNotifyBundle === "function") rememberNotifyBundle(data.notify, data.servers || []);
  if (typeof applyConversationLists === "function") applyConversationLists(data.conversations, data.parties, data.closed_mutes);
  if (typeof applyFriendsView === "function") applyFriendsView(data.friends || {});
  if (typeof applyFeedAlerts === "function") applyFeedAlerts((data.feed && data.feed.alerts) || []);
}

async function applyReadyPlace(place) {
  if (!place || !place.kind) return false;
  if (place.kind === "home") {
    if (typeof goHome === "function") await goHome();
    return true;
  }
  if (place.kind === "community" && typeof openCommunities === "function") {
    await openCommunities();
    return true;
  }
  if (place.kind === "community_post" && typeof openCommunities === "function") {
    await openCommunities();
    if (typeof openCommunityPostByCode === "function") await openCommunityPostByCode(place.code);
    return true;
  }
  if (place.kind === "server" && place.server && typeof openServer === "function") {
    const iconEl = document.querySelector(`.server-icon[data-server-id="${place.id}"]`);
    await openServer(place.id, iconEl, null, place.server);
    return true;
  }
  if (place.kind === "dm" && typeof openDirectMessage === "function") {
    await openDirectMessage(place.id, place.name || place.other_username || "", place);
    return true;
  }
  if (place.kind === "party" && typeof openParty === "function") {
    await openParty(place.id, place.name || place.party_name || "", place);
    return true;
  }
  if (place.kind === "profile" && place.profile && typeof openUserProfile === "function") {
    await openUserProfile(place.id, place.profile);
    return true;
  }
  return false;
}

function readyPlaceQuery() {
  const search = new URLSearchParams(window.location.search);
  if (search.get("join_type") || search.get("connection")) return null;
  const qs = new URLSearchParams();
  qs.set("path", window.location.pathname || "");
  return qs;
}

async function bootRails() {
  try {
    const qs = readyPlaceQuery();
    const url = qs ? `https://${serverAddress}/ready?${qs.toString()}` : `https://${serverAddress}/ready`;
    const response = await fetch(url, { credentials: "include" });
    if (!response.ok) throw new Error("ready");
    const data = await response.json();
    applyReadyPayload(data);
    if (!qs) return false;
    return applyReadyPlace(data.place);
  } catch (e) {
    if (typeof loadBlockedUserIds === "function") await loadBlockedUserIds();
    await Promise.all([
      typeof refreshFriendsView === "function" ? refreshFriendsView() : Promise.resolve(),
      typeof loadConversations === "function" ? loadConversations() : Promise.resolve(),
      typeof loadServers === "function" ? loadServers() : Promise.resolve(),
    ]);
    if (typeof loadFeedAlerts === "function") await loadFeedAlerts();
    return false;
  }
}

function enterApp() {
  const shown = myDisplayName || myUsername || "(existing session)";
  document.getElementById("footer-username").textContent = shown;
  document.getElementById("footer-avatar-letter").textContent = avatarLetter(shown);
  if (typeof paintOwnFooterAvatar === "function") paintOwnFooterAvatar();
  if (typeof syncAdminTab === "function") syncAdminTab();
  document.getElementById("server-sidebar-body").addEventListener("contextmenu", showServerAreaContextMenu);
  const serverHeader = document.getElementById("server-sidebar-header");
  serverHeader.addEventListener("click", showServerHeaderMenu);
  serverHeader.addEventListener("contextmenu", showServerHeaderMenu);
  bootRails().then((usedPlace) => {
    handleJoinDeepLink();
    handleConnectionDeepLink();
    if (!usedPlace && typeof applyAppAddress === "function") applyAppAddress();
    if (typeof offerAccountRecoveryPrompts === "function") offerAccountRecoveryPrompts();
  });
}

// Handles arriving fresh from invite.html after accepting an invite
// there. Strips the query params via replaceState so a manual refresh
// doesn't re-navigate to the same place.
function handleConnectionDeepLink() {
  const params = new URLSearchParams(window.location.search);
  const connection = params.get("connection");
  if (!connection) return;
  const error = params.get("error") || "";
  const pick = params.get("pick") || "";
  history.replaceState({}, "", window.location.pathname);
  window.connectionLinkNotice = { provider: connection, error: error, pick: pick };
  if (typeof openSettings !== "function") return;
  Promise.resolve(openSettings()).then(() => {
    if (typeof jumpToSettings === "function") jumpToSettings("connections");
  });
}

function handleJoinDeepLink() {
  const params = new URLSearchParams(window.location.search);
  const joinType = params.get("join_type");
  const joinId = params.get("join_id");
  if (!joinType || !joinId) return;

  history.replaceState({}, "", window.location.pathname);

  if (joinType === "party") {
    openParty(Number(joinId), params.get("join_name") || "");
  } else if (joinType === "server") {
    const iconEl = document.querySelector(`.server-icon[data-server-id="${joinId}"]`);
    openServer(joinId, iconEl);
  }
}
