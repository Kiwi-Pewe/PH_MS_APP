# Database table definitions (User, Message, etc.) go here.
from app.database import Base
from sqlalchemy import Column, String, Integer, Boolean, ForeignKey, func, DateTime, Float, Index, UniqueConstraint

class UserInfo(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key = True)
    username = Column(String, unique= True, nullable= False)
    hashed_password = Column(String, nullable= False)
    recovery_hash = Column(String, nullable= True)
    recovery_reset_pending = Column(Boolean, default= False)
    display_name = Column(String, nullable= True)
    email = Column(String, nullable= True)
    phone = Column(String, nullable= True)
    mfa_enabled = Column(Boolean, default= False)
    mfa_secret = Column(String, nullable= True)
    mfa_challenge = Column(String, nullable= True)
    mfa_challenge_until = Column(DateTime, nullable= True)
    profile_visibility = Column(String, nullable= True)
    friend_req_everyone = Column(Boolean, default= True)
    friend_req_friends_of_friends = Column(Boolean, default= True)
    friend_req_server_members = Column(Boolean, default= True)
    allow_server_dms = Column(Boolean, default= True)
    dm_access = Column(String, nullable= True)
    notify_sound_message = Column(Boolean, default= True)
    notify_sound_current = Column(Boolean, default= False)
    notify_sound_ring = Column(Boolean, default= True)
    notify_sound_mute_all = Column(Boolean, default= False)
    notify_reactions = Column(String, nullable= True)
    appearance_theme = Column(String, nullable= True)
    appearance_brightness = Column(String, nullable= True)
    appearance_color_bg = Column(String, nullable= True)
    appearance_color_surface = Column(String, nullable= True)
    appearance_color_accent = Column(String, nullable= True)
    appearance_color_highlight = Column(String, nullable= True)
    appearance_color_text = Column(String, nullable= True)
    appearance_presets = Column(String, nullable= True)
    appearance_show_link_media = Column(Boolean, default= True)
    appearance_show_uploads = Column(Boolean, default= True)
    appearance_show_embeds = Column(Boolean, default= True)
    appearance_show_reactions = Column(Boolean, default= True)
    appearance_show_send = Column(Boolean, default= False)
    appearance_show_bubbles = Column(Boolean, default= True)
    appearance_self_side = Column(String, nullable= True)
    appearance_search = Column(String, nullable= True)
    accessibility_prefs = Column(String, nullable= True)
    language_time_prefs = Column(String, nullable= True)
    feed_alert_prefs = Column(String, nullable= True)
    profile_layout = Column(String, nullable= True)
    profile_status = Column(String, nullable= True)
    profile_pronouns = Column(String, nullable= True)
    display_name_history = Column(String, nullable= True)
    created_at = Column(DateTime, server_default= func.now())
    banned_until = Column(DateTime, nullable=True)
    ban_reason = Column(String, nullable=True)

class Message(Base):
    __tablename__ = "messages"

    id = Column(Integer, primary_key = True)
    sender_id = Column(Integer, ForeignKey("users.id"))
    receiver_id = Column(Integer, ForeignKey("users.id"))
    content = Column(String)
    attachment = Column(String, nullable=True)
    timestamp = Column(DateTime, server_default=func.now())
    read = Column(Boolean, default= False)
    deletion_state = Column(String, nullable=True)
    deletion_requested_at = Column(DateTime, nullable=True)
    edited = Column(Boolean, default= False)
    is_system = Column(Boolean, default= False)
    reply_to_id = Column(Integer, nullable=True)

class Active_Sessions(Base):
    __tablename__ = "sessions"

    session_id = Column(String, primary_key = True)
    account_id = Column(Integer, ForeignKey("users.id"))
    last_active = Column(DateTime, server_default= func.now())
    created_at = Column(DateTime, server_default= func.now())
    user_agent = Column(String, nullable= True)
    ip_address = Column(String, nullable= True)
    location = Column(String, nullable= True)
    device_label = Column(String, nullable= True)
    client_label = Column(String, nullable= True)

class Friend_request(Base):
    __tablename__ = "friend"

    id = Column(Integer,primary_key= True)
    user_1 = Column(Integer, ForeignKey("users.id"))
    user_2 = Column(Integer, ForeignKey("users.id"))
    date_created = Column(DateTime, server_default= func.now())
    pending = Column(Boolean)
    from_phone = Column(Boolean, nullable=False, default=False, server_default="0")

class Block_user(Base):
    __tablename__ = "blocked"
 
    id = Column(Integer,primary_key= True)
    initiated_by = Column(Integer, ForeignKey("users.id"))
    blocked_user = Column(Integer, ForeignKey("users.id"))
    date_created = Column(DateTime, server_default= func.now())

class Conversations(Base):
    __tablename__ = "conversations"
    id = Column(Integer, primary_key=True)
    user_1 = Column(Integer, ForeignKey("users.id"))
    user_2 = Column(Integer, ForeignKey("users.id"))
    last_message_at = Column(DateTime)
    closed_by_user_1 = Column(Boolean, default=False)
    closed_by_user_2 = Column(Boolean, default=False)
    muted_until_user_1 = Column(DateTime, nullable=True)
    muted_until_user_2 = Column(DateTime, nullable=True)

class Message_request(Base):
    __tablename__ = "message_requests"
    id = Column(Integer, primary_key=True)
    sender_id = Column(Integer, ForeignKey("users.id"))
    receiver_id = Column(Integer, ForeignKey("users.id"))
    status = Column(String)
    created_at = Column(DateTime, server_default=func.now())
    __table_args__ = (UniqueConstraint("sender_id", "receiver_id", name="uq_message_request_pair"),)

class Parties(Base):
    __tablename__ = "parties"
    id = Column(Integer, primary_key=True) 
    party_name = Column(String)
    icon_key = Column(String)
    created_by_id = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, server_default=func.now())
    friends_only = Column(Boolean, default=True)
    allow_friends_of_friends = Column(Boolean, default=False)

class Party_members(Base):
    __tablename__ = "party_members"
    id = Column(Integer, primary_key=True)
    party_id = Column(Integer, ForeignKey("parties.id"))
    user_id = Column(Integer, ForeignKey("users.id"))
    joined_at = Column(DateTime, server_default=func.now())
    last_activity = Column(DateTime, server_default=func.now())
    muted_until = Column(DateTime, nullable=True)

class Party_messages(Base):
    __tablename__ = "party_messages"
    id = Column(Integer, primary_key=True)
    party_id = Column(Integer, ForeignKey("parties.id"))
    sender_id = Column(Integer, ForeignKey("users.id"))
    content = Column(String)
    attachment = Column(String, nullable=True)
    timestamp = Column(DateTime, server_default=func.now())
    deletion_state = Column(String, nullable=True)
    deletion_requested_at = Column(DateTime, nullable=True)
    edited = Column(Boolean, default= False)
    reply_to_id = Column(Integer, nullable=True)

class Servers(Base):
    __tablename__ = "servers"
    id = Column(String(10), primary_key=True)  # 10-char code, doubles as PK
    name = Column(String)
    owner_id = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, server_default=func.now())
    icon_key = Column(String)
    banner_key = Column(String)
    banner_color = Column(String)
    about = Column(String)
    url_slug = Column(String)
    server_type = Column(String)
    timezone = Column(String)
    default_notifications = Column(String)
    privacy_mode = Column(String)
    discoverable = Column(Boolean, default=False)
    explicit = Column(Boolean, default=False)
    tags = Column(String)
    applications_enabled = Column(Boolean, default=False)
    application_form = Column(String)
    show_members_in_channel_list = Column(Boolean, default=False)
    custom_sections = Column(String)

class Server_votes(Base):
    __tablename__ = "server_votes"
    id = Column(Integer, primary_key=True)
    server_id = Column(String(10), ForeignKey("servers.id"))
    user_id = Column(Integer, ForeignKey("users.id"))
    value = Column(Integer)
    __table_args__ = (UniqueConstraint("server_id", "user_id", name="uq_server_vote"),)

class Profile_votes(Base):
    __tablename__ = "profile_votes"
    id = Column(Integer, primary_key=True)
    owner_id = Column(Integer, ForeignKey("users.id"))
    user_id = Column(Integer, ForeignKey("users.id"))
    value = Column(Integer)
    __table_args__ = (UniqueConstraint("owner_id", "user_id", name="uq_profile_vote"),)

class Server_applications(Base):
    __tablename__ = "server_applications"
    id = Column(Integer, primary_key=True)
    server_id = Column(String(10), ForeignKey("servers.id"))
    user_id = Column(Integer, ForeignKey("users.id"))
    submitted_at = Column(DateTime, server_default=func.now())
    status = Column(String, default="pending")
    answers = Column(String)
    reviewed_at = Column(DateTime, nullable=True)
    reviewer_id = Column(Integer, ForeignKey("users.id"), nullable=True)

class Server_webhooks(Base):
    __tablename__ = "server_webhooks"
    id = Column(Integer, primary_key=True)
    server_id = Column(String(10), ForeignKey("servers.id"))
    channel_id = Column(Integer, ForeignKey("server_channels.id"))
    creator_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    name = Column(String)
    token = Column(String, unique=True)
    created_at = Column(DateTime, server_default=func.now())

class Server_members(Base):
    __tablename__ = "server_members"
    id = Column(Integer, primary_key=True)
    server_id = Column(String(10), ForeignKey("servers.id"))
    user_id = Column(Integer, ForeignKey("users.id"))
    joined_at = Column(DateTime, server_default=func.now())
    position = Column(Integer)
    timeout_until = Column(DateTime, nullable=True)
    timeout_reason = Column(String, nullable=True)
    muted = Column(Boolean, default=False)
    suppress_pings = Column(Boolean, default=False)
    suppress_roles = Column(Boolean, default=False)
    mute_events = Column(Boolean, default=False)
    notify_level = Column(String, nullable=True)
    nickname = Column(String, nullable=True)
    last_channel_id = Column(Integer, nullable=True)
    server_muted = Column(Boolean, default=False)
    server_deafened = Column(Boolean, default=False)

class Server_notifications(Base):
    __tablename__ = "server_notifications"
    id = Column(Integer, primary_key=True)
    server_id = Column(String(10), ForeignKey("servers.id"))
    channel_id = Column(Integer, ForeignKey("server_channels.id"))
    user_id = Column(Integer, ForeignKey("users.id"))
    muted = Column(Boolean, default=False)
    suppress_pings = Column(Boolean, default=False)
    suppress_roles = Column(Boolean, default=False)
    mute_events = Column(Boolean, default=False)
    notify_level = Column(String, nullable=True)
    __table_args__ = (UniqueConstraint("channel_id", "user_id", name="uq_server_channel_notify"),)

class Server_bans(Base):
    __tablename__ = "server_bans"
    id = Column(Integer, primary_key=True)
    server_id = Column(String(10), ForeignKey("servers.id"))
    user_id = Column(Integer, ForeignKey("users.id"))
    actor_id = Column(Integer, ForeignKey("users.id"))
    reason = Column(String)
    created_at = Column(DateTime, server_default=func.now())
    expires_at = Column(DateTime, nullable=True)
    __table_args__ = (UniqueConstraint("server_id", "user_id", name="uq_server_ban"),)

class Server_roles(Base):
    __tablename__ = "server_roles"
    id = Column(Integer, primary_key=True)
    server_id = Column(String(10), ForeignKey("servers.id"))
    name = Column(String)
    color = Column(String)
    color_2 = Column(String, nullable=True)
    position = Column(Integer)
    mentionable = Column(Boolean, default=False)
    hoist = Column(Boolean, default=False)
    name_color = Column(Boolean, default=False)
    self_assignable = Column(Boolean, default=False)
    is_members = Column(Boolean, default=False)
    permissions = Column(String)
    created_at = Column(DateTime, server_default=func.now())

class Server_role_members(Base):
    __tablename__ = "server_role_members"
    id = Column(Integer, primary_key=True)
    role_id = Column(Integer, ForeignKey("server_roles.id"))
    user_id = Column(Integer, ForeignKey("users.id"))
    __table_args__ = (UniqueConstraint("role_id", "user_id"),)

class Server_channel_role_perms(Base):
    __tablename__ = "server_channel_role_perms"
    id = Column(Integer, primary_key=True)
    channel_id = Column(Integer, ForeignKey("server_channels.id"))
    role_id = Column(Integer, ForeignKey("server_roles.id"))
    permissions = Column(String)
    __table_args__ = (UniqueConstraint("channel_id", "role_id", name="uq_channel_role_perms"),)

class Server_category_role_perms(Base):
    __tablename__ = "server_category_role_perms"
    id = Column(Integer, primary_key=True)
    category_id = Column(Integer, ForeignKey("server_categories.id"))
    role_id = Column(Integer, ForeignKey("server_roles.id"))
    permissions = Column(String)
    __table_args__ = (UniqueConstraint("category_id", "role_id", name="uq_category_role_perms"),)

class User_notes(Base):
    __tablename__ = "user_notes"
    id = Column(Integer, primary_key=True)
    author_id = Column(Integer, ForeignKey("users.id"))
    subject_id = Column(Integer, ForeignKey("users.id"))
    text = Column(String)
    __table_args__ = (UniqueConstraint("author_id", "subject_id", name="uq_user_note"),)

class Dm_server_pref(Base):
    __tablename__ = "dm_server_prefs"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    server_id = Column(String(10), ForeignKey("servers.id"))
    allow_dms = Column(Boolean, default=True)
    __table_args__ = (UniqueConstraint("user_id", "server_id"),)

class Server_notify_prefs(Base):
    __tablename__ = "server_notify_prefs"
    id = Column(Integer, primary_key=True)
    server_id = Column(String(10), ForeignKey("servers.id"))
    user_id = Column(Integer, ForeignKey("users.id"))
    muted = Column(Boolean, default=False)
    notify_level = Column(String)  # all | mentions | nothing
    suppress_everyone = Column(Boolean, default=False)
    __table_args__ = (UniqueConstraint("server_id", "user_id", name="uq_server_notify_pref"),)

class Server_categories(Base):
    __tablename__ = "server_categories"
    id = Column(Integer, primary_key=True)
    server_id = Column(String(10), ForeignKey("servers.id"))
    name = Column(String)
    position = Column(Integer)
    is_private = Column(Boolean, default=False)

class Server_channels(Base):
    __tablename__ = "server_channels"
    id = Column(Integer, primary_key=True)
    category_id = Column(Integer, ForeignKey("server_categories.id"))
    name = Column(String)
    channel_type = Column(String)
    position = Column(Integer)
    is_private = Column(Boolean, default=False)
    topic = Column(String, nullable=True)
    slowmode = Column(Integer, default=0)
    user_limit = Column(Integer, default=10)
    forum_guidelines = Column(String, nullable=True)
    forum_require_tags = Column(Boolean, default=False)
    forum_default_reaction = Column(String, nullable=True)
    forum_layout = Column(String, nullable=True)
    announce_public = Column(Boolean, default=False)
    blog_enabled = Column(Boolean, default=False)
    explicit = Column(Boolean, default=False)

class Channel_messages(Base):
    __tablename__ = "channel_messages"
    id = Column(Integer, primary_key=True)
    channel_id = Column(Integer,ForeignKey("server_channels.id"))
    sender_id = Column(Integer, ForeignKey("users.id"))
    content = Column(String)
    attachment = Column(String, nullable=True)
    timestamp = Column(DateTime, server_default=func.now())
    edited = Column(Boolean, default= False)
    reply_to_id = Column(Integer, nullable=True)
    webhook_id = Column(Integer, nullable=True)
    webhook_name = Column(String, nullable=True)

class Invite_model(Base):
    __tablename__ = "invites"
    id = Column(Integer, primary_key=True)
    code = Column(String(8), unique= True)
    type = Column(String)
    creator_id = Column(Integer, ForeignKey("users.id"))
    server_id = Column(String(10), ForeignKey("servers.id"), nullable= True)
    channel_id = Column(Integer, ForeignKey("server_channels.id"), nullable=True)
    party_id = Column(Integer, ForeignKey("parties.id"), nullable= True)
    use_count = Column(Integer, default= 0)
    created_at = Column(DateTime, server_default=func.now())

class Announcement_post(Base):
    __tablename__ = "announcements"
    id = Column(Integer, primary_key=True)
    channel_id = Column(Integer, ForeignKey("server_channels.id"))
    title = Column(String)
    body = Column(String)
    sender_id = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, server_default=func.now())
    comment_count = Column(Integer, default= 0)
    attachment = Column(String, nullable=True)
    edited = Column(Boolean, default= False)
    is_public = Column(Boolean, default=False)
    followed_from_id = Column(Integer, nullable=True)
    published_at = Column(DateTime, nullable=True)
    comments_open = Column(Boolean, default=True)
    highlighted = Column(Boolean, default=False)
    highlighted_at = Column(DateTime, nullable=True)

class List_item(Base):
    __tablename__ = "list_items"
    id = Column(Integer, primary_key=True)
    channel_id = Column(Integer, ForeignKey("server_channels.id"))
    title = Column(String)
    body = Column(String, nullable=True)
    sender_id = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, server_default=func.now())
    position = Column(Integer, default=100)
    note = Column(String, nullable=True)
    note_sender_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    note_at = Column(DateTime, nullable=True)
    completed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    completed_at = Column(DateTime, nullable=True)


class List_check(Base):
    __tablename__ = "list_checks"
    id = Column(Integer, primary_key=True)
    item_id = Column(Integer, ForeignKey("list_items.id"))
    user_id = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, server_default=func.now())
    __table_args__ = (UniqueConstraint("item_id", "user_id", name="uq_list_check"),)


class Calendar_event(Base):
    __tablename__ = "calendar_events"
    id = Column(Integer, primary_key=True)
    channel_id = Column(Integer, ForeignKey("server_channels.id"))
    name = Column(String)
    starts_at = Column(DateTime)
    color = Column(Integer, default=14910017)
    sender_id = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, server_default=func.now())
    description = Column(String, nullable=True)
    repeat_kind = Column(String, default="once")
    is_private = Column(Boolean, default=False)
    rsvp_enabled = Column(Boolean, default=True)
    rsvp_limit = Column(Integer, nullable=True)
    role_ids = Column(String, nullable=True)
    cancelled_at = Column(DateTime, nullable=True)
    ends_at = Column(DateTime, nullable=True)


class Calendar_event_rsvp(Base):
    __tablename__ = "calendar_event_rsvps"
    id = Column(Integer, primary_key=True)
    event_id = Column(Integer, ForeignKey("calendar_events.id"))
    user_id = Column(Integer, ForeignKey("users.id"))
    occurrence_at = Column(DateTime)
    status = Column(String)
    invited_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime, server_default=func.now())
    __table_args__ = (UniqueConstraint("event_id", "user_id", "occurrence_at", name="uq_calendar_rsvp"),)


class Calendar_event_comment(Base):
    __tablename__ = "calendar_event_comments"
    id = Column(Integer, primary_key=True)
    event_id = Column(Integer, ForeignKey("calendar_events.id"))
    user_id = Column(Integer, ForeignKey("users.id"))
    content = Column(String)
    created_at = Column(DateTime, server_default=func.now())


class Schedule_block(Base):
    __tablename__ = "schedule_blocks"
    id = Column(Integer, primary_key=True)
    channel_id = Column(Integer, ForeignKey("server_channels.id"))
    user_id = Column(Integer, ForeignKey("users.id"))
    starts_at = Column(DateTime)
    ends_at = Column(DateTime)
    x_ratio = Column(Float, default=0.5)


class Doc_entry(Base):
    __tablename__ = "doc_entries"
    id = Column(Integer, primary_key=True)
    channel_id = Column(Integer, ForeignKey("server_channels.id"))
    title = Column(String)
    body = Column(String, nullable=True)
    sender_id = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, nullable=True)
    text_align = Column(String, nullable=True)
    text_scale = Column(String, nullable=True)
    title_align = Column(String, nullable=True)


class Doc_comment(Base):
    __tablename__ = "doc_comments"
    id = Column(Integer, primary_key=True)
    doc_id = Column(Integer, ForeignKey("doc_entries.id"))
    sender_id = Column(Integer, ForeignKey("users.id"))
    content = Column(String)
    created_at = Column(DateTime, server_default=func.now())


class Media_item(Base):
    __tablename__ = "media_items"
    id = Column(Integer, primary_key=True)
    channel_id = Column(Integer, ForeignKey("server_channels.id"))
    title = Column(String)
    description = Column(String, nullable=True)
    kind = Column(String, default="image")
    url = Column(String)
    width = Column(Integer, default=0)
    height = Column(Integer, default=0)
    sender_id = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, nullable=True)


class Media_comment(Base):
    __tablename__ = "media_comments"
    id = Column(Integer, primary_key=True)
    item_id = Column(Integer, ForeignKey("media_items.id"))
    sender_id = Column(Integer, ForeignKey("users.id"))
    content = Column(String)
    created_at = Column(DateTime, server_default=func.now())


class List_thread_message(Base):
    __tablename__ = "list_thread_messages"
    id = Column(Integer, primary_key=True)
    item_id = Column(Integer, ForeignKey("list_items.id"))
    sender_id = Column(Integer, ForeignKey("users.id"))
    content = Column(String)
    created_at = Column(DateTime, server_default=func.now())


class Channel_follow(Base):
    __tablename__ = "channel_follows"
    id = Column(Integer, primary_key=True)
    source_channel_id = Column(Integer, ForeignKey("server_channels.id"))
    dest_channel_id = Column(Integer, ForeignKey("server_channels.id"))
    created_by = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, server_default=func.now())
    __table_args__ = (UniqueConstraint("source_channel_id", "dest_channel_id", name="uq_channel_follow"),)


class Profile_comment(Base):
    __tablename__ = "profile_comments"
    id = Column(Integer, primary_key=True)
    owner_id = Column(Integer, ForeignKey("users.id"))
    sender_id = Column(Integer, ForeignKey("users.id"))
    content = Column(String)
    created_at = Column(DateTime, server_default=func.now())
    edited = Column(Boolean, default=False)
    __table_args__ = (Index("ix_profile_comments_owner_created", "owner_id", "created_at"),)


class Profile_chat(Base):
    __tablename__ = "profile_chats"
    id = Column(Integer, primary_key=True)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    sender_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    content = Column(String)
    attachment = Column(String, nullable=True)
    created_at = Column(DateTime, server_default=func.now())
    __table_args__ = (Index("ix_profile_chats_owner_created", "owner_id", "created_at", "id"),)


class Profile_comment_watch(Base):
    __tablename__ = "profile_comment_watches"
    id = Column(Integer, primary_key=True)
    owner_id = Column(Integer, ForeignKey("users.id"))
    user_id = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, server_default=func.now())
    __table_args__ = (UniqueConstraint("owner_id", "user_id", name="uq_profile_comment_watch"),)


class Profile_comment_notice(Base):
    __tablename__ = "profile_comment_notices"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    owner_id = Column(Integer, ForeignKey("users.id"))
    comment_id = Column(Integer, ForeignKey("profile_comments.id"))
    created_at = Column(DateTime, server_default=func.now())
    read = Column(Boolean, default=False)
    __table_args__ = (Index("ix_profile_comment_notices_user", "user_id", "read"),)


class Announcement_comment(Base):
    __tablename__= "announcement_comments"
    id = Column(Integer, primary_key = True)
    post_id = Column(Integer, ForeignKey("announcements.id"))
    sender_id = Column(Integer, ForeignKey("users.id"))
    content = Column(String)
    created_at = Column(DateTime, server_default=func.now())
    edited = Column(Boolean, default=False)

class Forum_post(Base):
    __tablename__ = "forum_posts"
    id = Column(Integer, primary_key=True)
    channel_id = Column(Integer, ForeignKey("server_channels.id"))
    author_id = Column(Integer, ForeignKey("users.id"))
    title = Column(String)
    body = Column(String)
    tags = Column(String)
    message_count = Column(Integer, default=0)
    last_activity_at = Column(DateTime, server_default=func.now())
    created_at = Column(DateTime, server_default=func.now())
    attachment = Column(String, nullable=True)
    edited = Column(Boolean, default= False)
    sticky = Column(Boolean, default=False)
    locked = Column(Boolean, default=False)

class Forum_tag(Base):
    __tablename__ = "forum_tags"
    id = Column(Integer, primary_key=True)
    channel_id = Column(Integer, ForeignKey("server_channels.id"))
    name = Column(String)
    emoji = Column(String, nullable=True)
    position = Column(Integer, default=100)

class Forum_messages(Base):
    __tablename__ = "forum_messages"
    id = Column(Integer, primary_key=True)
    post_id = Column(Integer, ForeignKey("forum_posts.id"))
    author_id = Column(Integer, ForeignKey("users.id"))
    content = Column(String)
    attachment = Column(String, nullable=True)
    created_at = Column(DateTime, server_default=func.now())
    edited = Column(Boolean, default= False)
    reply_to_id = Column(Integer, nullable=True)

class Doc_page(Base):
    __tablename__ = "doc_pages"
    id = Column(Integer, primary_key=True)
    channel_id = Column(Integer, ForeignKey("server_channels.id"), unique=True)
    content = Column(String, default="")
    updated_at = Column(DateTime, server_default=func.now())
    updated_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    editor_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    author_id = Column(Integer, ForeignKey("users.id"), nullable=True)

class Message_reaction(Base):
    __tablename__ = "message_reactions"
    id = Column(Integer, primary_key = True)
    kind = Column(String)
    message_id = Column(Integer)
    user_id = Column(Integer, ForeignKey("users.id"))
    emoji = Column(String)
    created_at = Column(DateTime, server_default=func.now())
    __table_args__ = (UniqueConstraint("kind", "message_id", "user_id", "emoji", name= "uq_message_reaction"),)

class Message_pin(Base):
    __tablename__ = "message_pins"
    id = Column(Integer, primary_key=True)
    scope_kind = Column(String)
    scope_id = Column(Integer)
    message_kind = Column(String)
    message_id = Column(Integer)
    pinned_by = Column(Integer, ForeignKey("users.id"))
    pinned_at = Column(DateTime, server_default=func.now())
    __table_args__ = (
        UniqueConstraint("scope_kind", "scope_id", "message_kind", "message_id", name="uq_message_pin"),
        Index("ix_message_pins_scope_pinned", "scope_kind", "scope_id", "pinned_at"),
    )

class Feedback_report(Base):
    __tablename__ = "feedback_reports"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    username = Column(String)
    display_name = Column(String, nullable=True)
    feedback_type = Column(String)
    report_kind = Column(String, nullable=True)
    report_score = Column(Integer, nullable=True)
    report = Column(String)
    attachments = Column(String, nullable=True)
    status = Column(String, default="new")
    context_view = Column(String, nullable=True)
    server_id = Column(String(10), nullable=True)
    server_name = Column(String, nullable=True)
    channel_id = Column(Integer, nullable=True)
    channel_name = Column(String, nullable=True)
    channel_type = Column(String, nullable=True)
    target_user_id = Column(Integer, nullable=True)
    assign_id = Column(Integer, nullable=True)
    urgency = Column(String, nullable=True)
    alert_user = Column(Boolean, nullable=False, default=False, server_default="0")
    requests_info = Column(Boolean, nullable=False, default=False, server_default="0")
    report_mode = Column(String, nullable=True)
    created_at = Column(DateTime, server_default=func.now())
    delete_after = Column(DateTime, nullable=True)


class Feedback_event(Base):
    __tablename__ = "feedback_events"
    id = Column(Integer, primary_key=True)
    report_id = Column(Integer, ForeignKey("feedback_reports.id"), nullable=False)
    actor_id = Column(Integer, nullable=True)
    actor_username = Column(String, nullable=True)
    kind = Column(String, nullable=False)
    text = Column(String, nullable=True)
    created_at = Column(DateTime, server_default=func.now())


class Admin_user_note(Base):
    __tablename__ = "admin_user_notes"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, nullable=False)
    actor_id = Column(Integer, nullable=True)
    actor_username = Column(String, nullable=True)
    text = Column(String, nullable=False)
    created_at = Column(DateTime, server_default=func.now())


class Community_lock(Base):
    __tablename__ = "community_locks"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, nullable=False)
    kind = Column(String, nullable=False)
    permanent = Column(Boolean, nullable=False, default=False)
    lift_at = Column(DateTime, nullable=True)
    actor_id = Column(Integer, nullable=True)
    actor_username = Column(String, nullable=True)
    created_at = Column(DateTime, server_default=func.now())
    __table_args__ = (UniqueConstraint("user_id", "kind", name="uq_community_lock"),)


class Server_lock(Base):
    __tablename__ = "server_locks"
    id = Column(Integer, primary_key=True)
    server_id = Column(String(10), nullable=False)
    kind = Column(String, nullable=False)
    permanent = Column(Boolean, nullable=False, default=False)
    lift_at = Column(DateTime, nullable=True)
    actor_id = Column(Integer, nullable=True)
    actor_username = Column(String, nullable=True)
    created_at = Column(DateTime, server_default=func.now())
    __table_args__ = (UniqueConstraint("server_id", "kind", name="uq_server_lock"),)


class Audit_log(Base):
    __tablename__ = "audit_logs"
    id = Column(Integer, primary_key = True)
    server_id = Column(String(10), ForeignKey("servers.id"))
    actor_id = Column(Integer, ForeignKey("users.id"))
    action = Column(String)
    target_type = Column(String)
    target_id = Column(Integer)
    detail = Column(String)
    created_at = Column(DateTime, server_default=func.now())

class Feed_alert(Base):
    __tablename__ = "feed_alerts"
    id = Column(Integer, primary_key=True)
    receiver_id = Column(Integer, ForeignKey("users.id"))
    sender_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    alert_family = Column(String)
    alert_type = Column(String)
    server_id = Column(String(10), nullable=True)
    reason = Column(String, nullable=True)
    duration_seconds = Column(Integer, nullable=True)
    context = Column(String, nullable=True)
    created_at = Column(DateTime, server_default=func.now())

class Perma_ban(Base):
    __tablename__ = "perma_bans"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, unique=True)
    username = Column(String, unique=True)
    display_name = Column(String, nullable=True)
    reason = Column(String, nullable=True)
    actor_id = Column(Integer)
    actor_username = Column(String)
    created_at = Column(DateTime, server_default=func.now())

class Account_warn(Base):
    __tablename__ = "account_warns"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer)
    actor_id = Column(Integer)
    actor_username = Column(String)
    reason = Column(String)
    created_at = Column(DateTime, server_default=func.now())

class Site_ban(Base):
    __tablename__ = "site_bans"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer)
    actor_id = Column(Integer)
    actor_username = Column(String)
    reason = Column(String, nullable=True)
    created_at = Column(DateTime, server_default=func.now())
    expires_at = Column(DateTime, nullable=True)

class Admin_audit(Base):
    __tablename__ = "admin_audits"
    id = Column(Integer, primary_key=True)
    actor_id = Column(Integer)
    actor_username = Column(String)
    action = Column(String)
    target_user_id = Column(Integer, nullable=True)
    target_username = Column(String, nullable=True)
    detail = Column(String, nullable=True)
    created_at = Column(DateTime, server_default=func.now())

class Channel_last_viewed(Base):
    __tablename__ = "channel_last_viewed"
    id = Column(Integer, primary_key = True)
    channel_id = Column(Integer, ForeignKey("server_channels.id"))
    user_id = Column(Integer, ForeignKey("users.id"))
    last_viewed_at = Column(DateTime, server_default=func.now())
    __table_args__ = (UniqueConstraint("channel_id", "user_id", name= "uq_channel_last_viewed"),)

class Message_mention(Base):
    __tablename__ = "message_mentions"
    id = Column(Integer, primary_key = True)
    kind = Column(String)
    message_id = Column(Integer)
    server_id = Column(String(10), nullable= True)
    channel_id = Column(Integer, nullable= True)
    party_id = Column(Integer, nullable= True)
    user_id = Column(Integer, ForeignKey("users.id"))
    source = Column(String, nullable=True)
    created_at = Column(DateTime, server_default=func.now())

class Server_emojis(Base):
    __tablename__ = "server_emojis"
    id = Column(Integer, primary_key=True)
    server_id = Column(String(10), ForeignKey("servers.id"))
    name = Column(String)
    image_key = Column(String)
    uploader_id = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, server_default=func.now())
    __table_args__ = (UniqueConstraint("server_id", "name", name="uq_server_emoji_name"),)


class Server_stickers(Base):
    __tablename__ = "server_stickers"
    id = Column(Integer, primary_key=True)
    server_id = Column(String(10), ForeignKey("servers.id"))
    name = Column(String)
    image_key = Column(String)
    uploader_id = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, server_default=func.now())
    __table_args__ = (UniqueConstraint("server_id", "name", name="uq_server_sticker_name"),)

class Account_connection(Base):
    __tablename__ = "account_connections"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    provider = Column(String, nullable=False)
    external_id = Column(String, nullable=False)
    display_name = Column(String, nullable=True)
    avatar_url = Column(String, nullable=True)
    profile_url = Column(String, nullable=True)
    parts = Column(String, nullable=True)
    cache = Column(String, nullable=True)
    access_token = Column(String, nullable=True)
    refresh_token = Column(String, nullable=True)
    token_expires_at = Column(DateTime, nullable=True)
    linked_at = Column(DateTime, server_default=func.now())
    refreshed_at = Column(DateTime, nullable=True)
    __table_args__ = (
        UniqueConstraint("user_id", "provider", name="uq_account_connection_user_provider"),
        UniqueConstraint("provider", "external_id", name="uq_account_connection_provider_external"),
    )

class Community_post(Base):
    __tablename__ = "community_posts"
    id = Column(Integer, primary_key=True)
    code = Column(String(10), unique=True, nullable=False)
    author_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    body = Column(String, nullable=False)
    topics = Column(String, nullable=True)
    attachments = Column(String, nullable=True)
    likes = Column(Integer, nullable=False, default=0, server_default="0")
    dislikes = Column(Integer, nullable=False, default=0, server_default="0")
    explicit = Column(Boolean, nullable=False, default=False, server_default="0")
    followers_only = Column(Boolean, nullable=False, default=False, server_default="0")
    created_at = Column(DateTime, server_default=func.now())


class Community_comment(Base):
    __tablename__ = "community_comments"
    id = Column(Integer, primary_key=True)
    post_id = Column(Integer, ForeignKey("community_posts.id"), nullable=False)
    author_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    body = Column(String, nullable=False)
    created_at = Column(DateTime, server_default=func.now())


class Community_edge(Base):
    __tablename__ = "community_edges"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    kind = Column(String, nullable=False)
    target_id = Column(Integer, nullable=False, default=0)
    label = Column(String, nullable=False, default="")
    mode = Column(String, nullable=True)
    created_at = Column(DateTime, server_default=func.now())
    __table_args__ = (UniqueConstraint("user_id", "kind", "target_id", "label", name="uq_community_edge"),)


class Community_room(Base):
    __tablename__ = "community_rooms"
    id = Column(Integer, primary_key=True)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    name = Column(String, nullable=False)
    about = Column(String, nullable=True)
    topics = Column(String, nullable=True)
    created_at = Column(DateTime, server_default=func.now())
    active_at = Column(DateTime, server_default=func.now())


class Community_room_member(Base):
    __tablename__ = "community_room_members"
    id = Column(Integer, primary_key=True)
    room_id = Column(Integer, ForeignKey("community_rooms.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    joined_at = Column(DateTime, server_default=func.now())
    __table_args__ = (UniqueConstraint("room_id", "user_id", name="uq_community_room_member"),)


class Community_room_message(Base):
    __tablename__ = "community_room_messages"
    id = Column(Integer, primary_key=True)
    room_id = Column(Integer, ForeignKey("community_rooms.id"), nullable=False)
    author_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    content = Column("body", String, nullable=False)
    attachment = Column(String, nullable=True)
    reply_to_id = Column(Integer, nullable=True)
    created_at = Column(DateTime, server_default=func.now())


class Community_phone_wait(Base):
    __tablename__ = "community_phone_waits"
    user_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    started_at = Column(DateTime, nullable=False)


class Community_phone_call(Base):
    __tablename__ = "community_phone_calls"
    id = Column(Integer, primary_key=True)
    user_a = Column(Integer, ForeignKey("users.id"), nullable=False)
    user_b = Column(Integer, ForeignKey("users.id"), nullable=False)
    started_at = Column(DateTime, nullable=False)
    active_at = Column(DateTime, nullable=False)
    status = Column(String, nullable=False)
    ping_a = Column(Boolean, default=True)
    ping_b = Column(Boolean, default=True)
    unread_a = Column(Integer, default=0)
    unread_b = Column(Integer, default=0)


class Community_phone_message(Base):
    __tablename__ = "community_phone_messages"
    id = Column(Integer, primary_key=True)
    call_id = Column(Integer, ForeignKey("community_phone_calls.id"), nullable=False)
    author_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    content = Column(String, nullable=False)
    attachment = Column(String, nullable=True)
    reply_to_id = Column(Integer, nullable=True)
    created_at = Column(DateTime, nullable=False)


class Community_phone_notice(Base):
    __tablename__ = "community_phone_notices"
    user_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    text = Column(String, nullable=False)


class News_post(Base):
    __tablename__ = "news_posts"
    id = Column(Integer, primary_key=True)
    title = Column(String)
    body = Column(String)
    sender_id = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, server_default=func.now())
    comment_count = Column(Integer, default=0)
    attachment = Column(String, nullable=True)
    edited = Column(Boolean, default=False)
    comments_open = Column(Boolean, default=True)
    title_align = Column(String, default="left")
    body_align = Column(String, default="left")
    event_name = Column(String, nullable=True)
    event_starts = Column(DateTime, nullable=True)
    event_ends = Column(DateTime, nullable=True)
    event_description = Column(String, nullable=True)
    event_color = Column(String, nullable=True)


class News_comment(Base):
    __tablename__ = "news_comments"
    id = Column(Integer, primary_key=True)
    post_id = Column(Integer, ForeignKey("news_posts.id"))
    sender_id = Column(Integer, ForeignKey("users.id"))
    content = Column(String)
    created_at = Column(DateTime, server_default=func.now())
    edited = Column(Boolean, default=False)


class News_seen(Base):
    __tablename__ = "news_seen"
    user_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    seen_at = Column(DateTime, nullable=False)


class News_settings(Base):
    __tablename__ = "news_settings"
    id = Column(Integer, primary_key=True)
    broadcast = Column(String, nullable=True)


class News_broadcast(Base):
    __tablename__ = "news_broadcasts"
    id = Column(Integer, primary_key=True)
    kind = Column(String, nullable=False)
    message = Column(String, nullable=False)
    color = Column(String, nullable=True)
    event_post_id = Column(Integer, nullable=True)
    event_name = Column(String, nullable=True)
    event_starts = Column(DateTime, nullable=True)
    starts_at = Column(DateTime, nullable=False)
    ends_at = Column(DateTime, nullable=True)
    cleared_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, server_default=func.now())
    created_by = Column(Integer, ForeignKey("users.id"), nullable=True)


class Automod_settings(Base):
    __tablename__ = "automod_settings"
    id = Column(Integer, primary_key=True)
    enabled = Column(Boolean, nullable=False, default=True, server_default="1")
    blacklist = Column(String, nullable=True)
    watchlist = Column(String, nullable=True)
    surfaces = Column(String, nullable=True)


class Community_policy(Base):
    __tablename__ = "community_policy"
    id = Column(Integer, primary_key=True)
    post_body_max = Column(Integer, nullable=False, default=1500)
    post_emoji_max = Column(Integer, nullable=False, default=50)
    post_topic_max = Column(Integer, nullable=False, default=4)
    post_topic_len = Column(Integer, nullable=False, default=40)
    room_name_max = Column(Integer, nullable=False, default=15)
    room_about_max = Column(Integer, nullable=False, default=500)
    room_topic_max = Column(Integer, nullable=False, default=3)
    room_own_max = Column(Integer, nullable=False, default=3)
    room_join_max = Column(Integer, nullable=False, default=5)
    room_cap = Column(Integer, nullable=False, default=15)
    phone_find_minutes = Column(Integer, nullable=False, default=5)
    phone_idle_minutes = Column(Integer, nullable=False, default=15)
    listing_tag_max = Column(Integer, nullable=False, default=5)


class Site_rules(Base):
    __tablename__ = "site_rules"
    id = Column(Integer, primary_key=True)
    tos = Column(String, nullable=True)
    guidelines = Column(String, nullable=True)
    privacy = Column(String, nullable=True)
    reserved_names = Column(String, nullable=True)


class Gif_settings(Base):
    __tablename__ = "gif_settings"
    id = Column(Integer, primary_key=True)
    api_key = Column(String, nullable=True)
    connected_at = Column(DateTime, nullable=True)


class Kofi_settings(Base):
    __tablename__ = "kofi_settings"
    id = Column(Integer, primary_key=True)
    verification_token = Column(String, nullable=True)
    page_url = Column(String, nullable=True)
    disclaimer = Column(String, nullable=True)
    connected_at = Column(DateTime, nullable=True)
    last_webhook_at = Column(DateTime, nullable=True)
    last_webhook_ok = Column(Boolean, default=False)


class Kofi_payment(Base):
    __tablename__ = "kofi_payments"
    id = Column(Integer, primary_key=True)
    message_id = Column(String, unique=True)
    transaction_id = Column(String, nullable=True)
    kind = Column(String, nullable=False)
    from_name = Column(String, nullable=True)
    amount = Column(String, nullable=True)
    currency = Column(String, nullable=True)
    is_public = Column(Boolean, default=True)
    paid_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, server_default=func.now())
    tier_name = Column(String, nullable=True)


class Connection_nonce(Base):
    __tablename__ = "connection_nonces"
    nonce = Column(String, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, nullable=False)
    payload = Column(String, nullable=True)

Index(
    "ix_forum_post_activity",
    Forum_post.channel_id,
    Forum_post.last_activity_at,
    Forum_post.id,
)

Index(
    "ix_feed_alert_receiver_created",
    Feed_alert.receiver_id,
    Feed_alert.created_at,
    Feed_alert.id,
)

Index(
    "ix_community_post_feed",
    Community_post.created_at,
    Community_post.id,
)

Index(
    "ix_community_room_message",
    Community_room_message.room_id,
    Community_room_message.created_at,
    Community_room_message.id,
)