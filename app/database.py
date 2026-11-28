import json
from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import sessionmaker, declarative_base

engine = create_engine(
    "sqlite:///./app.db",
    connect_args={"check_same_thread": False},
)

@event.listens_for(engine, "connect")
def sqlite_connect(dbapi_connection, connection_record):
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.execute("PRAGMA busy_timeout=5000")
    cursor.execute("PRAGMA synchronous=NORMAL")
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.execute("PRAGMA cache_size=-64000")
    cursor.close()

SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)
Base = declarative_base()

def get_db():
    db = SessionLocal()

    try:
        yield db
    finally:
        db.close()


# create_all never alters existing tables. Add attachment if the live
# .db predates this column. Chat tables plus announcement/forum posts.
def ensure_attachment_columns():
    tables = (
        "messages",
        "party_messages",
        "channel_messages",
        "forum_messages",
        "announcements",
        "forum_posts",
        "profile_chats",
    )
    with engine.connect() as conn:
        for table in tables:
            try:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN attachment VARCHAR"))
                conn.commit()
            except Exception:
                conn.rollback()


def ensure_edited_columns():
    tables = ("messages", "party_messages", "channel_messages", "announcements", "forum_posts", "forum_messages")
    with engine.connect() as conn:
        for table in tables:
            try:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN edited BOOLEAN DEFAULT 0"))
                conn.commit()
            except Exception:
                conn.rollback()


def ensure_reply_columns():
    tables = ("messages", "party_messages", "channel_messages", "forum_messages")
    with engine.connect() as conn:
        for table in tables:
            try:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN reply_to_id INTEGER"))
                conn.commit()
            except Exception:
                conn.rollback()


# Same reason as attachment: create_all will not add these to a live
# .db that already has the chat tables. Pending-delete only lives on
# DMs and parties — server messages are wiped immediately.
def ensure_deletion_columns():
    adds = (
        ("messages", "deletion_state", "VARCHAR"),
        ("messages", "deletion_requested_at", "DATETIME"),
        ("party_messages", "deletion_state", "VARCHAR"),
        ("party_messages", "deletion_requested_at", "DATETIME"),
    )
    with engine.connect() as conn:
        for table, column, coltype in adds:
            try:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {coltype}"))
                conn.commit()
            except Exception:
                conn.rollback()


def ensure_account_columns():
    adds = (
        ("users", "display_name", "VARCHAR"),
        ("users", "email", "VARCHAR"),
        ("users", "phone", "VARCHAR"),
        ("users", "mfa_enabled", "BOOLEAN"),
        ("users", "mfa_secret", "VARCHAR"),
        ("users", "mfa_challenge", "VARCHAR"),
        ("users", "mfa_challenge_until", "DATETIME"),
        ("sessions", "user_agent", "VARCHAR"),
        ("sessions", "ip_address", "VARCHAR"),
        ("sessions", "location", "VARCHAR"),
        ("sessions", "device_label", "VARCHAR"),
        ("sessions", "client_label", "VARCHAR"),
        ("users", "profile_visibility", "VARCHAR"),
        ("users", "friend_req_everyone", "BOOLEAN"),
        ("users", "friend_req_friends_of_friends", "BOOLEAN"),
        ("users", "friend_req_server_members", "BOOLEAN"),
        ("users", "allow_server_dms", "BOOLEAN"),
        ("users", "dm_access", "VARCHAR"),
        ("users", "notify_sound_message", "BOOLEAN"),
        ("users", "notify_sound_current", "BOOLEAN"),
        ("users", "notify_sound_ring", "BOOLEAN"),
        ("users", "notify_sound_mute_all", "BOOLEAN"),
        ("users", "notify_reactions", "VARCHAR"),
        ("users", "appearance_theme", "VARCHAR"),
        ("users", "appearance_brightness", "VARCHAR"),
        ("users", "appearance_color_bg", "VARCHAR"),
        ("users", "appearance_color_surface", "VARCHAR"),
        ("users", "appearance_color_accent", "VARCHAR"),
        ("users", "appearance_color_highlight", "VARCHAR"),
        ("users", "appearance_color_text", "VARCHAR"),
        ("users", "appearance_presets", "VARCHAR"),
        ("users", "appearance_show_link_media", "BOOLEAN"),
        ("users", "appearance_show_uploads", "BOOLEAN"),
        ("users", "appearance_show_embeds", "BOOLEAN"),
        ("users", "appearance_show_reactions", "BOOLEAN"),
        ("users", "appearance_show_send", "BOOLEAN"),
        ("users", "appearance_show_bubbles", "BOOLEAN"),
        ("users", "appearance_self_side", "VARCHAR"),
        ("users", "appearance_search", "VARCHAR"),
        ("users", "accessibility_prefs", "VARCHAR"),
        ("users", "language_time_prefs", "VARCHAR"),
        ("users", "feed_alert_prefs", "VARCHAR"),
        ("users", "profile_layout", "VARCHAR"),
        ("users", "profile_status", "VARCHAR"),
        ("users", "profile_pronouns", "VARCHAR"),
        ("users", "display_name_history", "VARCHAR"),
        ("users", "created_at", "DATETIME"),
        ("users", "banned_until", "DATETIME"),
        ("users", "ban_reason", "VARCHAR"),
        ("users", "recovery_hash", "VARCHAR"),
        ("users", "recovery_reset_pending", "BOOLEAN"),
    )
    with engine.connect() as conn:
        for table, column, coltype in adds:
            try:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {coltype}"))
                conn.commit()
            except Exception:
                conn.rollback()
        try:
            conn.execute(text("UPDATE users SET display_name = username WHERE display_name IS NULL OR display_name = ''"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("UPDATE users SET mfa_enabled = 0 WHERE mfa_enabled IS NULL"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("UPDATE users SET profile_visibility = 'public' WHERE profile_visibility IS NULL OR profile_visibility = ''"))
            conn.commit()
        except Exception:
            conn.rollback()
        for column in ("friend_req_everyone", "friend_req_friends_of_friends", "friend_req_server_members", "allow_server_dms"):
            try:
                conn.execute(text(f"UPDATE users SET {column} = 1 WHERE {column} IS NULL"))
                conn.commit()
            except Exception:
                conn.rollback()
        try:
            conn.execute(text("UPDATE users SET dm_access = 'request' WHERE dm_access IS NULL OR dm_access = ''"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("UPDATE users SET notify_sound_message = 1 WHERE notify_sound_message IS NULL"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("UPDATE users SET notify_sound_current = 0 WHERE notify_sound_current IS NULL"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("UPDATE users SET notify_sound_ring = 1 WHERE notify_sound_ring IS NULL"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("UPDATE users SET notify_sound_mute_all = 0 WHERE notify_sound_mute_all IS NULL"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("UPDATE users SET notify_reactions = 'all' WHERE notify_reactions IS NULL OR notify_reactions = ''"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("UPDATE users SET appearance_theme = 'midnight-purple' WHERE appearance_theme IS NULL OR appearance_theme = ''"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("UPDATE users SET appearance_brightness = 'dark' WHERE appearance_brightness IS NULL OR appearance_brightness = ''"))
            conn.commit()
        except Exception:
            conn.rollback()
        for column in ("appearance_show_link_media", "appearance_show_uploads", "appearance_show_embeds", "appearance_show_reactions"):
            try:
                conn.execute(text(f"UPDATE users SET {column} = 1 WHERE {column} IS NULL"))
                conn.commit()
            except Exception:
                conn.rollback()
        try:
            conn.execute(text("UPDATE users SET appearance_show_send = 0 WHERE appearance_show_send IS NULL"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("UPDATE users SET appearance_show_bubbles = 1 WHERE appearance_show_bubbles IS NULL"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("UPDATE users SET appearance_self_side = 'right' WHERE appearance_self_side IS NULL OR appearance_self_side = ''"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("UPDATE users SET appearance_search = 'auto' WHERE appearance_search IS NULL OR appearance_search = ''"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("UPDATE users SET appearance_presets = '[]' WHERE appearance_presets IS NULL OR appearance_presets = ''"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("UPDATE users SET accessibility_prefs = '{}' WHERE accessibility_prefs IS NULL OR accessibility_prefs = ''"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("UPDATE users SET language_time_prefs = '{}' WHERE language_time_prefs IS NULL OR language_time_prefs = ''"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("UPDATE users SET feed_alert_prefs = '{}' WHERE feed_alert_prefs IS NULL OR feed_alert_prefs = ''"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("UPDATE users SET profile_layout = '{}' WHERE profile_layout IS NULL OR profile_layout = ''"))
            conn.commit()
        except Exception:
            conn.rollback()
        erase_placeholder_profile_pages()
        try:
            conn.execute(text(
                "UPDATE users SET created_at = ("
                "SELECT MIN(sessions.created_at) FROM sessions WHERE sessions.account_id = users.id"
                ") WHERE created_at IS NULL"
            ))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("UPDATE users SET created_at = CURRENT_TIMESTAMP WHERE created_at IS NULL"))
            conn.commit()
        except Exception:
            conn.rollback()


def erase_placeholder_profile_pages():
    drop = {"servers", "friends", "applications", "events"}
    with engine.connect() as conn:
        try:
            rows = conn.execute(text("SELECT id, profile_layout FROM users WHERE profile_layout IS NOT NULL AND profile_layout != ''")).fetchall()
        except Exception:
            conn.rollback()
            return
        changed = False
        for uid, raw in rows:
            try:
                data = json.loads(raw or "{}")
            except (TypeError, ValueError):
                continue
            if not isinstance(data, dict):
                continue
            pages = data.get("pages")
            if not isinstance(pages, list):
                continue
            kept = []
            removed = False
            for page in pages:
                pid = str((page or {}).get("id") or "").strip().lower() if isinstance(page, dict) else ""
                if pid in drop:
                    removed = True
                    continue
                kept.append(page)
            if not removed:
                continue
            data["pages"] = kept
            conn.execute(text("UPDATE users SET profile_layout = :layout WHERE id = :uid"), {"layout": json.dumps(data), "uid": uid})
            changed = True
        if changed:
            conn.commit()
        else:
            conn.rollback()


def ensure_server_columns():
    with engine.connect() as conn:
        try:
            conn.execute(text("ALTER TABLE servers ADD COLUMN icon_key VARCHAR"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("ALTER TABLE servers ADD COLUMN banner_key VARCHAR"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("ALTER TABLE servers ADD COLUMN banner_color VARCHAR"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("ALTER TABLE servers ADD COLUMN about VARCHAR"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("ALTER TABLE servers ADD COLUMN url_slug VARCHAR"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("ALTER TABLE servers ADD COLUMN server_type VARCHAR"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("ALTER TABLE servers ADD COLUMN timezone VARCHAR"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("ALTER TABLE servers ADD COLUMN default_notifications VARCHAR"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("ALTER TABLE servers ADD COLUMN privacy_mode VARCHAR"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("ALTER TABLE servers ADD COLUMN discoverable BOOLEAN DEFAULT 0"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("ALTER TABLE servers ADD COLUMN explicit BOOLEAN DEFAULT 0"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("ALTER TABLE servers ADD COLUMN tags VARCHAR"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("ALTER TABLE servers ADD COLUMN applications_enabled BOOLEAN DEFAULT 0"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("ALTER TABLE servers ADD COLUMN application_form VARCHAR"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("ALTER TABLE servers ADD COLUMN show_members_in_channel_list BOOLEAN DEFAULT 0"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("ALTER TABLE servers ADD COLUMN custom_sections VARCHAR"))
            conn.commit()
        except Exception:
            conn.rollback()


def ensure_channel_columns():
    adds = (
        ("server_channels", "topic", "VARCHAR"),
        ("server_channels", "forum_guidelines", "VARCHAR"),
        ("server_channels", "forum_require_tags", "BOOLEAN DEFAULT 0"),
        ("server_channels", "forum_default_reaction", "VARCHAR"),
        ("server_channels", "slowmode", "INTEGER DEFAULT 0"),
        ("server_channels", "user_limit", "INTEGER DEFAULT 10"),
        ("server_channels", "announce_public", "BOOLEAN DEFAULT 0"),
        ("server_channels", "blog_enabled", "BOOLEAN DEFAULT 0"),
        ("server_channels", "forum_layout", "VARCHAR"),
        ("server_channels", "explicit", "BOOLEAN DEFAULT 0"),
        ("announcements", "is_public", "BOOLEAN DEFAULT 0"),
        ("announcements", "followed_from_id", "INTEGER"),
        ("announcements", "published_at", "DATETIME"),
        ("announcements", "comments_open", "BOOLEAN DEFAULT 1"),
        ("announcements", "highlighted", "BOOLEAN DEFAULT 0"),
        ("announcements", "highlighted_at", "DATETIME"),
        ("announcement_comments", "edited", "BOOLEAN DEFAULT 0"),
    )
    with engine.connect() as conn:
        for table, column, coltype in adds:
            try:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {coltype}"))
                conn.commit()
            except Exception:
                conn.rollback()


def ensure_invite_columns():
    adds = (
        ("invites", "channel_id", "INTEGER"),
    )
    with engine.connect() as conn:
        for table, column, coltype in adds:
            try:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {coltype}"))
                conn.commit()
            except Exception:
                conn.rollback()


def ensure_list_columns():
    adds = (
        ("list_items", "note", "VARCHAR"),
        ("list_items", "note_sender_id", "INTEGER"),
        ("list_items", "note_at", "DATETIME"),
        ("list_items", "completed_by", "INTEGER"),
        ("list_items", "completed_at", "DATETIME"),
    )
    with engine.connect() as conn:
        for table, column, coltype in adds:
            try:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {coltype}"))
                conn.commit()
            except Exception:
                conn.rollback()


def ensure_calendar_columns():
    adds = (
        ("calendar_events", "description", "VARCHAR"),
        ("calendar_events", "repeat_kind", "VARCHAR"),
        ("calendar_events", "is_private", "BOOLEAN DEFAULT 0"),
        ("calendar_events", "rsvp_enabled", "BOOLEAN DEFAULT 1"),
        ("calendar_events", "rsvp_limit", "INTEGER"),
        ("calendar_events", "role_ids", "VARCHAR"),
        ("calendar_events", "cancelled_at", "DATETIME"),
        ("calendar_events", "ends_at", "DATETIME"),
        ("calendar_event_rsvps", "invited_by_id", "INTEGER"),
    )
    with engine.connect() as conn:
        for table, column, coltype in adds:
            try:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {coltype}"))
                conn.commit()
            except Exception:
                conn.rollback()


def ensure_schedule_columns():
    with engine.connect() as conn:
        try:
            conn.execute(text("ALTER TABLE schedule_blocks ADD COLUMN x_ratio FLOAT DEFAULT 0.5"))
            conn.commit()
        except Exception:
            conn.rollback()


def ensure_role_columns():
    with engine.connect() as conn:
        try:
            conn.execute(text("ALTER TABLE server_roles ADD COLUMN self_assignable BOOLEAN DEFAULT 0"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("ALTER TABLE server_roles ADD COLUMN color_2 VARCHAR"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text(
                "CREATE TABLE IF NOT EXISTS server_category_role_perms ("
                "id INTEGER PRIMARY KEY, "
                "category_id INTEGER, "
                "role_id INTEGER, "
                "permissions VARCHAR, "
                "CONSTRAINT uq_category_role_perms UNIQUE (category_id, role_id))"
            ))
            conn.commit()
        except Exception:
            conn.rollback()


def ensure_doc_columns():
    with engine.connect() as conn:
        try:
            conn.execute(text("ALTER TABLE doc_pages ADD COLUMN author_id INTEGER"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("UPDATE doc_pages SET author_id = updated_by WHERE author_id IS NULL AND updated_by IS NOT NULL"))
            conn.commit()
        except Exception:
            conn.rollback()
        for column, coltype in (
            ("text_align", "VARCHAR"),
            ("text_scale", "VARCHAR"),
            ("title_align", "VARCHAR"),
        ):
            try:
                conn.execute(text(f"ALTER TABLE doc_entries ADD COLUMN {column} {coltype}"))
                conn.commit()
            except Exception:
                conn.rollback()
        try:
            conn.execute(text("ALTER TABLE doc_entries DROP COLUMN line_gap"))
            conn.commit()
        except Exception:
            conn.rollback()


def ensure_forum_columns():
    adds = (
        ("forum_posts", "sticky", "BOOLEAN DEFAULT 0"),
        ("forum_posts", "locked", "BOOLEAN DEFAULT 0"),
    )
    with engine.connect() as conn:
        for table, column, coltype in adds:
            try:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {coltype}"))
                conn.commit()
            except Exception:
                conn.rollback()
        try:
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS forum_tags (
                    id INTEGER PRIMARY KEY,
                    channel_id INTEGER,
                    name VARCHAR,
                    emoji VARCHAR,
                    position INTEGER DEFAULT 100
                )
            """))
            conn.commit()
        except Exception:
            conn.rollback()


def ensure_feedback_columns():
    adds = (
        ("feedback_reports", "delete_after", "DATETIME"),
        ("feedback_reports", "report_kind", "VARCHAR"),
        ("feedback_reports", "report_score", "INTEGER"),
        ("feedback_reports", "target_user_id", "INTEGER"),
        ("feedback_reports", "assign_id", "INTEGER"),
        ("feedback_reports", "urgency", "VARCHAR"),
        ("feedback_reports", "alert_user", "BOOLEAN NOT NULL DEFAULT 0"),
        ("feedback_reports", "requests_info", "BOOLEAN NOT NULL DEFAULT 0"),
        ("feedback_reports", "report_mode", "VARCHAR"),
    )
    with engine.connect() as conn:
        for table, column, coltype in adds:
            try:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {coltype}"))
                conn.commit()
            except Exception:
                conn.rollback()
        try:
            conn.execute(text(
                "CREATE TABLE IF NOT EXISTS feedback_events ("
                "id INTEGER PRIMARY KEY, "
                "report_id INTEGER NOT NULL, "
                "actor_id INTEGER, "
                "actor_username VARCHAR, "
                "kind VARCHAR NOT NULL, "
                "text VARCHAR, "
                "created_at DATETIME)"
            ))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text(
                "CREATE TABLE IF NOT EXISTS admin_user_notes ("
                "id INTEGER PRIMARY KEY, "
                "user_id INTEGER NOT NULL, "
                "actor_id INTEGER, "
                "actor_username VARCHAR, "
                "text VARCHAR NOT NULL, "
                "created_at DATETIME)"
            ))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text(
                "CREATE TABLE IF NOT EXISTS community_locks ("
                "id INTEGER PRIMARY KEY, "
                "user_id INTEGER NOT NULL, "
                "kind VARCHAR NOT NULL, "
                "permanent BOOLEAN NOT NULL DEFAULT 0, "
                "lift_at DATETIME, "
                "actor_id INTEGER, "
                "actor_username VARCHAR, "
                "created_at DATETIME, "
                "CONSTRAINT uq_community_lock UNIQUE (user_id, kind))"
            ))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text(
                "CREATE TABLE IF NOT EXISTS server_locks ("
                "id INTEGER PRIMARY KEY, "
                "server_id VARCHAR(10) NOT NULL, "
                "kind VARCHAR NOT NULL, "
                "permanent BOOLEAN NOT NULL DEFAULT 0, "
                "lift_at DATETIME, "
                "actor_id INTEGER, "
                "actor_username VARCHAR, "
                "created_at DATETIME, "
                "CONSTRAINT uq_server_lock UNIQUE (server_id, kind))"
            ))
            conn.commit()
        except Exception:
            conn.rollback()


def ensure_feed_alert_columns():
    adds = (
        ("feed_alerts", "alert_family", "VARCHAR"),
        ("feed_alerts", "server_id", "VARCHAR(10)"),
        ("feed_alerts", "reason", "VARCHAR"),
        ("feed_alerts", "duration_seconds", "INTEGER"),
    )
    with engine.connect() as conn:
        for table, column, coltype in adds:
            try:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {coltype}"))
                conn.commit()
            except Exception:
                conn.rollback()


def ensure_moderation_columns():
    adds = (
        ("server_members", "timeout_until", "DATETIME"),
        ("server_members", "timeout_reason", "VARCHAR"),
        ("server_members", "muted", "BOOLEAN DEFAULT 0"),
        ("server_members", "suppress_pings", "BOOLEAN DEFAULT 0"),
        ("server_members", "notify_level", "VARCHAR"),
        ("server_members", "nickname", "VARCHAR"),
        ("server_members", "last_channel_id", "INTEGER"),
        ("server_members", "suppress_roles", "BOOLEAN DEFAULT 0"),
        ("server_members", "mute_events", "BOOLEAN DEFAULT 0"),
        ("server_members", "server_muted", "BOOLEAN DEFAULT 0"),
        ("server_members", "server_deafened", "BOOLEAN DEFAULT 0"),
        ("server_notifications", "notify_level", "VARCHAR"),
        ("server_notifications", "suppress_roles", "BOOLEAN DEFAULT 0"),
        ("server_notifications", "mute_events", "BOOLEAN DEFAULT 0"),
        ("message_mentions", "source", "VARCHAR"),
    )
    with engine.connect() as conn:
        for table, column, coltype in adds:
            try:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {coltype}"))
                conn.commit()
            except Exception:
                conn.rollback()


def ensure_party_icon_column():
    with engine.connect() as conn:
        try:
            conn.execute(text("ALTER TABLE parties ADD COLUMN icon_key VARCHAR"))
            conn.commit()
        except Exception:
            conn.rollback()


def ensure_party_option_columns():
    with engine.connect() as conn:
        for column, coltype in (
            ("friends_only", "BOOLEAN DEFAULT 1"),
            ("allow_friends_of_friends", "BOOLEAN DEFAULT 0"),
        ):
            try:
                conn.execute(text(f"ALTER TABLE parties ADD COLUMN {column} {coltype}"))
                conn.commit()
            except Exception:
                conn.rollback()


def ensure_conversation_mute_columns():
    with engine.connect() as conn:
        for table, column, coltype in (
            ("conversations", "muted_until_user_1", "DATETIME"),
            ("conversations", "muted_until_user_2", "DATETIME"),
            ("party_members", "muted_until", "DATETIME"),
            ("friend", "from_phone", "BOOLEAN NOT NULL DEFAULT 0"),
        ):
            try:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {coltype}"))
                conn.commit()
            except Exception:
                conn.rollback()


def ensure_dm_request_columns():
    with engine.connect() as conn:
        try:
            conn.execute(text("ALTER TABLE messages ADD COLUMN is_system BOOLEAN DEFAULT 0"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("UPDATE messages SET is_system = 0 WHERE is_system IS NULL"))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text(
                "CREATE TABLE IF NOT EXISTS message_requests ("
                "id INTEGER PRIMARY KEY, "
                "sender_id INTEGER, "
                "receiver_id INTEGER, "
                "status VARCHAR, "
                "created_at DATETIME, "
                "CONSTRAINT uq_message_request_pair UNIQUE (sender_id, receiver_id))"
            ))
            conn.commit()
        except Exception:
            conn.rollback()


def ensure_community_columns():
    with engine.connect() as conn:
        for column, coltype in (
            ("likes", "INTEGER DEFAULT 0"),
            ("dislikes", "INTEGER DEFAULT 0"),
            ("explicit", "BOOLEAN NOT NULL DEFAULT 0"),
            ("followers_only", "BOOLEAN NOT NULL DEFAULT 0"),
        ):
            try:
                conn.execute(text(f"ALTER TABLE community_posts ADD COLUMN {column} {coltype}"))
                conn.commit()
            except Exception:
                conn.rollback()
        try:
            conn.execute(text(
                "CREATE TABLE IF NOT EXISTS community_comments ("
                "id INTEGER PRIMARY KEY, "
                "post_id INTEGER NOT NULL, "
                "author_id INTEGER NOT NULL, "
                "body VARCHAR NOT NULL, "
                "created_at DATETIME)"
            ))
            conn.commit()
        except Exception:
            conn.rollback()
        columns = [row[1] for row in conn.execute(text("PRAGMA table_info(community_posts)")).fetchall()]
        if "parent_id" in columns:
            try:
                conn.execute(text(
                    "INSERT INTO community_comments (post_id, author_id, body, created_at) "
                    "SELECT parent_id, author_id, body, created_at FROM community_posts "
                    "WHERE parent_id IS NOT NULL"
                ))
                conn.execute(text("DELETE FROM community_posts WHERE parent_id IS NOT NULL"))
                conn.execute(text("DROP INDEX IF EXISTS ix_community_post_feed"))
                conn.commit()
            except Exception:
                conn.rollback()
            try:
                conn.execute(text("ALTER TABLE community_posts DROP COLUMN parent_id"))
                conn.commit()
            except Exception:
                conn.rollback()
        try:
            conn.execute(text(
                "CREATE INDEX IF NOT EXISTS ix_community_post_feed ON community_posts (created_at, id)"
            ))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text("ALTER TABLE community_rooms ADD COLUMN about VARCHAR"))
            conn.commit()
        except Exception:
            conn.rollback()
        for column, coltype in (
            ("attachment", "VARCHAR"),
            ("reply_to_id", "INTEGER"),
        ):
            try:
                conn.execute(text(f"ALTER TABLE community_room_messages ADD COLUMN {column} {coltype}"))
                conn.commit()
            except Exception:
                conn.rollback()
        try:
            conn.execute(text(
                "CREATE INDEX IF NOT EXISTS ix_community_room_message ON community_room_messages (room_id, created_at, id)"
            ))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text(
                "CREATE TABLE IF NOT EXISTS server_applications ("
                "id INTEGER PRIMARY KEY, "
                "server_id VARCHAR(10) NOT NULL, "
                "user_id INTEGER NOT NULL, "
                "submitted_at DATETIME, "
                "status VARCHAR, "
                "answers VARCHAR, "
                "reviewed_at DATETIME, "
                "reviewer_id INTEGER)"
            ))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text(
                "CREATE INDEX IF NOT EXISTS ix_server_applications_server ON server_applications (server_id, submitted_at)"
            ))
            conn.commit()
        except Exception:
            conn.rollback()


def ensure_webhook_columns():
    with engine.connect() as conn:
        try:
            conn.execute(text(
                "CREATE TABLE IF NOT EXISTS server_webhooks ("
                "id INTEGER PRIMARY KEY, "
                "server_id VARCHAR(10) NOT NULL, "
                "channel_id INTEGER NOT NULL, "
                "creator_id INTEGER, "
                "name VARCHAR, "
                "token VARCHAR, "
                "created_at DATETIME)"
            ))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text(
                "CREATE UNIQUE INDEX IF NOT EXISTS ix_server_webhooks_token ON server_webhooks (token)"
            ))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text(
                "CREATE INDEX IF NOT EXISTS ix_server_webhooks_server ON server_webhooks (server_id, id)"
            ))
            conn.commit()
        except Exception:
            conn.rollback()
        for column, coltype in (
            ("webhook_id", "INTEGER"),
            ("webhook_name", "VARCHAR"),
        ):
            try:
                conn.execute(text(f"ALTER TABLE channel_messages ADD COLUMN {column} {coltype}"))
                conn.commit()
            except Exception:
                conn.rollback()


def ensure_connection_columns():
    with engine.connect() as conn:
        for column, coltype in (
            ("access_token", "VARCHAR"),
            ("refresh_token", "VARCHAR"),
            ("token_expires_at", "DATETIME"),
        ):
            try:
                conn.execute(text(f"ALTER TABLE account_connections ADD COLUMN {column} {coltype}"))
                conn.commit()
            except Exception:
                conn.rollback()
        try:
            conn.execute(text("ALTER TABLE connection_nonces ADD COLUMN payload VARCHAR"))
            conn.commit()
        except Exception:
            conn.rollback()


def ensure_news_tables():
    with engine.connect() as conn:
        try:
            conn.execute(text(
                "CREATE TABLE IF NOT EXISTS news_posts ("
                "id INTEGER PRIMARY KEY, "
                "title VARCHAR, "
                "body VARCHAR, "
                "sender_id INTEGER, "
                "created_at DATETIME, "
                "comment_count INTEGER DEFAULT 0, "
                "attachment VARCHAR, "
                "edited BOOLEAN DEFAULT 0, "
                "comments_open BOOLEAN DEFAULT 1, "
                "title_align VARCHAR DEFAULT 'left', "
                "body_align VARCHAR DEFAULT 'left', "
                "event_name VARCHAR, "
                "event_starts DATETIME, "
                "event_ends DATETIME, "
                "event_description VARCHAR, "
                "event_color VARCHAR)"
            ))
            conn.commit()
        except Exception:
            conn.rollback()
        for statement in (
            "ALTER TABLE news_posts ADD COLUMN title_align VARCHAR DEFAULT 'left'",
            "ALTER TABLE news_posts ADD COLUMN body_align VARCHAR DEFAULT 'left'",
            "ALTER TABLE news_posts ADD COLUMN event_name VARCHAR",
            "ALTER TABLE news_posts ADD COLUMN event_starts DATETIME",
            "ALTER TABLE news_posts ADD COLUMN event_ends DATETIME",
            "ALTER TABLE news_posts ADD COLUMN event_description VARCHAR",
            "ALTER TABLE news_posts ADD COLUMN event_color VARCHAR",
        ):
            try:
                conn.execute(text(statement))
                conn.commit()
            except Exception:
                conn.rollback()
        try:
            conn.execute(text(
                "CREATE TABLE IF NOT EXISTS news_comments ("
                "id INTEGER PRIMARY KEY, "
                "post_id INTEGER, "
                "sender_id INTEGER, "
                "content VARCHAR, "
                "created_at DATETIME, "
                "edited BOOLEAN DEFAULT 0)"
            ))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text(
                "CREATE TABLE IF NOT EXISTS news_seen ("
                "user_id INTEGER PRIMARY KEY, "
                "seen_at DATETIME NOT NULL)"
            ))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text(
                "CREATE TABLE IF NOT EXISTS news_settings ("
                "id INTEGER PRIMARY KEY, "
                "broadcast VARCHAR)"
            ))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text(
                "CREATE TABLE IF NOT EXISTS news_broadcasts ("
                "id INTEGER PRIMARY KEY, "
                "kind VARCHAR NOT NULL, "
                "message VARCHAR NOT NULL, "
                "color VARCHAR, "
                "event_post_id INTEGER, "
                "event_name VARCHAR, "
                "event_starts DATETIME, "
                "starts_at DATETIME NOT NULL, "
                "ends_at DATETIME, "
                "cleared_at DATETIME, "
                "created_at DATETIME, "
                "created_by INTEGER)"
            ))
            conn.commit()
        except Exception:
            conn.rollback()


def ensure_automod_tables():
    with engine.connect() as conn:
        try:
            conn.execute(text(
                "CREATE TABLE IF NOT EXISTS automod_settings ("
                "id INTEGER PRIMARY KEY, "
                "enabled BOOLEAN NOT NULL DEFAULT 1, "
                "blacklist VARCHAR, "
                "watchlist VARCHAR, "
                "surfaces VARCHAR)"
            ))
            conn.commit()
        except Exception:
            conn.rollback()


def ensure_profile_vote_tables():
    with engine.connect() as conn:
        try:
            conn.execute(text(
                "CREATE TABLE IF NOT EXISTS profile_votes ("
                "id INTEGER PRIMARY KEY, "
                "owner_id INTEGER, "
                "user_id INTEGER, "
                "value INTEGER, "
                "CONSTRAINT uq_profile_vote UNIQUE (owner_id, user_id))"
            ))
            conn.commit()
        except Exception:
            conn.rollback()


def ensure_community_policy_tables():
    with engine.connect() as conn:
        try:
            conn.execute(text(
                "CREATE TABLE IF NOT EXISTS community_policy ("
                "id INTEGER PRIMARY KEY, "
                "post_body_max INTEGER NOT NULL DEFAULT 1500, "
                "post_emoji_max INTEGER NOT NULL DEFAULT 50, "
                "post_topic_max INTEGER NOT NULL DEFAULT 4, "
                "post_topic_len INTEGER NOT NULL DEFAULT 40, "
                "room_name_max INTEGER NOT NULL DEFAULT 15, "
                "room_about_max INTEGER NOT NULL DEFAULT 500, "
                "room_topic_max INTEGER NOT NULL DEFAULT 3, "
                "room_own_max INTEGER NOT NULL DEFAULT 3, "
                "room_join_max INTEGER NOT NULL DEFAULT 5, "
                "room_cap INTEGER NOT NULL DEFAULT 15, "
                "phone_find_minutes INTEGER NOT NULL DEFAULT 5, "
                "phone_idle_minutes INTEGER NOT NULL DEFAULT 15, "
                "listing_tag_max INTEGER NOT NULL DEFAULT 5)"
            ))
            conn.commit()
        except Exception:
            conn.rollback()


def ensure_site_rules_tables():
    with engine.connect() as conn:
        try:
            conn.execute(text(
                "CREATE TABLE IF NOT EXISTS site_rules ("
                "id INTEGER PRIMARY KEY, "
                "tos VARCHAR, "
                "guidelines VARCHAR, "
                "privacy VARCHAR, "
                "reserved_names VARCHAR)"
            ))
            conn.commit()
        except Exception:
            conn.rollback()
        for column in ("guidelines", "privacy"):
            try:
                conn.execute(text("ALTER TABLE site_rules ADD COLUMN " + column + " VARCHAR"))
                conn.commit()
            except Exception:
                conn.rollback()


def ensure_sticker_tables():
    with engine.connect() as conn:
        try:
            conn.execute(text(
                "CREATE TABLE IF NOT EXISTS server_stickers ("
                "id INTEGER PRIMARY KEY, "
                "server_id VARCHAR(10), "
                "name VARCHAR, "
                "image_key VARCHAR, "
                "uploader_id INTEGER, "
                "created_at DATETIME DEFAULT CURRENT_TIMESTAMP)"
            ))
            conn.commit()
        except Exception:
            conn.rollback()
        try:
            conn.execute(text(
                "CREATE UNIQUE INDEX IF NOT EXISTS uq_server_sticker_name "
                "ON server_stickers (server_id, name)"
            ))
            conn.commit()
        except Exception:
            conn.rollback()


def ensure_gif_tables():
    with engine.connect() as conn:
        try:
            conn.execute(text(
                "CREATE TABLE IF NOT EXISTS gif_settings ("
                "id INTEGER PRIMARY KEY, "
                "api_key VARCHAR, "
                "connected_at DATETIME)"
            ))
            conn.commit()
        except Exception:
            conn.rollback()


def ensure_kofi_tables():
    with engine.connect() as conn:
        try:
            conn.execute(text(
                "CREATE TABLE IF NOT EXISTS kofi_settings ("
                "id INTEGER PRIMARY KEY, "
                "verification_token VARCHAR, "
                "page_url VARCHAR, "
                "disclaimer VARCHAR, "
                "connected_at DATETIME, "
                "last_webhook_at DATETIME, "
                "last_webhook_ok BOOLEAN DEFAULT 0)"
            ))
            conn.commit()
        except Exception:
            conn.rollback()
        for column, coltype in (
            ("last_webhook_at", "DATETIME"),
            ("last_webhook_ok", "BOOLEAN"),
        ):
            try:
                conn.execute(text("ALTER TABLE kofi_settings ADD COLUMN " + column + " " + coltype))
                conn.commit()
            except Exception:
                conn.rollback()
        try:
            conn.execute(text(
                "CREATE TABLE IF NOT EXISTS kofi_payments ("
                "id INTEGER PRIMARY KEY, "
                "message_id VARCHAR UNIQUE, "
                "transaction_id VARCHAR, "
                "kind VARCHAR NOT NULL, "
                "from_name VARCHAR, "
                "amount VARCHAR, "
                "currency VARCHAR, "
                "is_public BOOLEAN DEFAULT 1, "
                "paid_at DATETIME, "
                "created_at DATETIME, "
                "tier_name VARCHAR)"
            ))
            conn.commit()
        except Exception:
            conn.rollback()


def ensure_load_indexes():
    statements = (
        "CREATE INDEX IF NOT EXISTS ix_channel_messages_channel_id ON channel_messages (channel_id, id)",
        "CREATE INDEX IF NOT EXISTS ix_party_messages_party_id ON party_messages (party_id, id)",
        "CREATE INDEX IF NOT EXISTS ix_messages_pair ON messages (sender_id, receiver_id, id)",
        "CREATE INDEX IF NOT EXISTS ix_messages_inbox ON messages (receiver_id, read, id)",
        "CREATE INDEX IF NOT EXISTS ix_forum_messages_post_id ON forum_messages (post_id, id)",
        "CREATE INDEX IF NOT EXISTS ix_announcements_channel_id ON announcements (channel_id, id)",
        "CREATE INDEX IF NOT EXISTS ix_feed_alerts_receiver ON feed_alerts (receiver_id, id)",
        "CREATE INDEX IF NOT EXISTS ix_message_mentions_user_channel ON message_mentions (user_id, channel_id, created_at)",
        "CREATE INDEX IF NOT EXISTS ix_channel_last_viewed_user ON channel_last_viewed (user_id, channel_id)",
        "CREATE INDEX IF NOT EXISTS ix_party_members_user ON party_members (user_id, party_id)",
        "CREATE INDEX IF NOT EXISTS ix_party_members_party ON party_members (party_id)",
        "CREATE INDEX IF NOT EXISTS ix_message_mentions_party ON message_mentions (kind, party_id, user_id, created_at)",
        "CREATE INDEX IF NOT EXISTS ix_server_notifications_user ON server_notifications (user_id, server_id)",
        "CREATE INDEX IF NOT EXISTS ix_server_members_user ON server_members (user_id, position)",
        "CREATE INDEX IF NOT EXISTS ix_message_requests_receiver ON message_requests (receiver_id, status)",
    )
    with engine.connect() as conn:
        for statement in statements:
            conn.execute(text(statement))
            conn.commit()