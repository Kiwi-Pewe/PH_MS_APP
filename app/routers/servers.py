from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func, or_
from app.models import UserInfo, Servers, Server_members, Server_notifications, Server_categories, Server_channels, Server_channel_role_perms, Server_category_role_perms, Channel_messages, Channel_last_viewed, Announcement_post, Announcement_comment, Forum_post, Forum_messages, Doc_page, Doc_entry, Media_item, Media_comment, Message_pin, List_item, List_check, List_thread_message, Calendar_event, Calendar_event_rsvp, Calendar_event_comment, Schedule_block, Active_Sessions, Channel_follow, Audit_log
from app.schemas import Server_create, Server_message, Category_create, Channel_create, Reorder_server_rail, Reorder_category, Reorder_channel, Channel_update, Category_update, Server_icon_update, Server_banner_update, Server_name_update, Server_about_update, Server_url_update, Server_type_update, Server_tags_update, Server_timezone_update, Server_notifications_update, Server_privacy_update, Server_application_form_update, Server_members_channel_list_update, Server_custom_sections_update, Server_delete, Server_channel_memory, Server_nickname_update, Server_transfer
from app.database import get_db
from app.auth import get_current_user
from app.r2 import ALLOWED_MIME, PROFILE_IMAGE_BYTES, SERVER_KEY_RE, attachment_public, delete_attachment, delete_r2_object, normalize_mime, public_url_for, require_message_body, still_url_for, store_attachment
from app.routers.deletion import write_audit_log
from app.routers.reactions import clear_reactions, reactions_for_messages
from app.routers.pins import clear_pins
from app.routers.realtime import serialize_member, server_broadcast
from app.routers.profile import avatar_lookup
from app.routers.roles import (
    actor_highest_role,
    assigned_roles_for_user,
    channel_type_visible,
    list_server_roles,
    effective_perms_for_user,
    effective_perms_for_user_in_channel,
    can_moderate_target,
    highest_roles_by_user,
    role_ids_by_user,
    channel_role_visibility,
    channel_role_visibility_map,
    perms_for_user_in_channels,
    visible_channels_for_user_servers,
    hoist_roles_by_user,
    name_color_roles_by_user,
    nicknames_for_users,
    require_channel_perm,
    require_channel_slowmode,
    normalize_slowmode,
    require_server_member,
    require_server_perm,
    require_server_roster,
    seed_server_roles,
)
from app.routers.account import public_display_name
from app.routers.moderation import iso_dt, require_not_timed_out, timeout_until_for
from app.automod import inspect as automod_inspect, report_blacklist, report_watch
from app.community_policy import load_policy
from app.site_moderation import refuse_server_lock, refuse_server_media
from app.routers.mentions import apply_channel_mentions, decorate_history, server_notice, channel_notice, channel_notices_for, stamp_channel_view, clear_mentions, seed_channel_unread, clear_channel_mentions, accepted_reply_parent, reply_map_for
from app.routers.feed import notify_activity_reply
from app.privacy import drop_blocked_rows
import json
import random
import re

BANNER_HEX_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")
SERVER_NAME_MAX = 25
SERVER_ID_LEN = 10
SERVER_SLUG_MAX = SERVER_ID_LEN
SERVER_SLUG_RE = re.compile(
    r"^[A-Za-z](?:[A-Za-z0-9-]{0," + str(max(0, SERVER_SLUG_MAX - 2)) + r"}[A-Za-z0-9])$"
)
SERVER_TYPES = {
    "community": "Community",
    "gaming": "Gaming",
    "social": "Social",
    "chill": "Chill",
    "roleplay": "Roleplay",
    "hangout": "Hangout",
    "friends": "Friends",
    "anime": "Anime",
    "art": "Art",
    "music": "Music",
    "other": "Other",
}
SERVER_TAG_MAX = 5
SERVER_TAG_LEN = 15
SERVER_TAG_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0," + str(SERVER_TAG_LEN - 2) + r"}[a-z0-9])?$")


def clean_server_tag(value):
    text = re.sub(r"[^a-z0-9-]+", "", (value or "").strip().lower().lstrip("#"))
    text = re.sub(r"-{2,}", "-", text).strip("-")
    if not text or len(text) > SERVER_TAG_LEN or not SERVER_TAG_RE.fullmatch(text):
        return ""
    return text


def parse_server_tags(raw, tag_max=None):
    if isinstance(raw, list):
        values = raw
    else:
        text = (raw or "").strip()
        if not text:
            return []
        try:
            parsed = json.loads(text)
            values = parsed if isinstance(parsed, list) else []
        except (TypeError, ValueError):
            values = [part.strip() for part in text.split(",")]
    limit = SERVER_TAG_MAX if tag_max is None else int(tag_max)
    tags = []
    for value in values:
        tag = clean_server_tag(value)
        if tag and tag not in tags:
            tags.append(tag)
        if len(tags) >= limit:
            break
    return tags


def store_server_tags(tags, tag_max=None):
    return json.dumps(parse_server_tags(tags, tag_max))


def server_listing_texts(server, name=None, about=None, tags=None):
    shown_name = name if name is not None else (server.name or "")
    shown_about = about if about is not None else (server.about or "")
    shown_tags = tags if tags is not None else parse_server_tags(getattr(server, "tags", None))
    return [shown_name, shown_about, " ".join(shown_tags)]


def scan_public_listing(database, server, name=None, about=None, tags=None):
    texts = server_listing_texts(server, name=name, about=about, tags=tags)
    hits = automod_inspect(database, "listings", texts)
    return texts, hits


def gate_public_listing(database, user, server, texts, hits, action, public=False, server_name=""):
    report_blacklist(
        database,
        user,
        "listings",
        texts,
        hits,
        public=public,
        action=action,
        server_id=server.id,
        server_name=server_name or (server.name or ""),
        server_slug=server_url_slug(server),
    )


APPLICATION_QUESTION_TYPES = ("multi", "choice", "text", "signature")
APPLICATION_QUESTION_MAX = 5
APPLICATION_PROMPT_MAX = 200
APPLICATION_OPTION_MAX = 8
APPLICATION_OPTION_LEN = 80
APPLICATION_ID_CHARS = "234679acdefghjkmnpqrtuvwxyz"


def new_application_question_id():
    return "".join(random.choices(APPLICATION_ID_CHARS, k=8))


def empty_application_form(version=1):
    return {"version": max(1, int(version or 1)), "questions": []}


def clean_application_option(value):
    text = " ".join(str(value or "").split())
    if not text or len(text) > APPLICATION_OPTION_LEN:
        return ""
    return text


def parse_application_questions(raw):
    if isinstance(raw, dict):
        values = raw.get("questions")
    else:
        values = raw
    if not isinstance(values, list):
        return []
    questions = []
    seen = set()
    for item in values:
        if not isinstance(item, dict):
            continue
        kind = str(item.get("type") or "").strip().lower()
        if kind not in APPLICATION_QUESTION_TYPES:
            continue
        prompt = " ".join(str(item.get("prompt") or "").split())
        if not prompt or len(prompt) > APPLICATION_PROMPT_MAX:
            continue
        qid = re.sub(r"[^a-z0-9]", "", str(item.get("id") or "").lower())[:12]
        if not qid or qid in seen:
            qid = new_application_question_id()
        seen.add(qid)
        question = {"id": qid, "type": kind, "prompt": prompt}
        if kind in ("multi", "choice"):
            options = []
            for option in item.get("options") or []:
                clean = clean_application_option(option)
                if clean and clean not in options:
                    options.append(clean)
                if len(options) >= APPLICATION_OPTION_MAX:
                    break
            if len(options) < 2:
                continue
            question["options"] = options
        questions.append(question)
        if len(questions) >= APPLICATION_QUESTION_MAX:
            break
    return questions


def parse_application_form(raw, version=None):
    parsed = None
    if isinstance(raw, dict):
        parsed = raw
    else:
        text = (raw or "").strip() if isinstance(raw, str) else ""
        if text:
            try:
                loaded = json.loads(text)
                parsed = loaded if isinstance(loaded, dict) else None
            except (TypeError, ValueError):
                parsed = None
    current = 1
    if parsed and isinstance(parsed.get("version"), int):
        current = max(1, parsed.get("version"))
    if version is not None:
        try:
            current = max(1, int(version))
        except (TypeError, ValueError):
            pass
    return {"version": current, "questions": parse_application_questions(parsed if parsed is not None else raw)}


def store_application_form(form):
    return json.dumps(parse_application_form(form))


def derive_privacy_mode(discoverable, applications_enabled):
    if not discoverable:
        return "private"
    if applications_enabled:
        return "default"
    return "open"


def server_listing_tags(server):
    return parse_server_tags(getattr(server, "tags", None) if server else None)


def server_type_label(value):
    kind = (value or "").strip().lower()
    if kind in SERVER_TYPES:
        return SERVER_TYPES[kind]
    if not kind:
        return ""
    return kind.replace("-", " ").title()
SERVER_NOTIFICATIONS = ("all", "mentions")
SERVER_NOTIFICATIONS_DEFAULT = "mentions"
SERVER_PRIVACY_MODES = ("private", "default", "open")
SERVER_PRIVACY_DEFAULT = "private"
RESERVED_SERVER_SLUGS = {
    "main", "app", "login", "invite", "admin", "shared", "accessibility",
    "index", "api", "cdn", "settings", "profile", "communities", "community", "games",
    "announcements", "feedback", "messages", "home", "server", "servers", "posts",
    "about", "help", "support", "legal", "terms", "privacy", "status",
    "blog", "docs", "static", "assets", "oneira", "www", "mail",
}


def clean_server_slug(value):
    text = (value or "").strip()
    text = re.sub(r"^https?://", "", text, flags=re.I)
    text = re.sub(r"^(www\.)?oneira\.cc/", "", text, flags=re.I)
    text = text.strip().strip("/")
    return text


def server_url_slug(server):
    return (getattr(server, "url_slug", None) or "") if server else ""


SERVER_TIMEZONES = {
    "America/New_York",
    "America/Chicago",
    "America/Denver",
    "America/Phoenix",
    "America/Los_Angeles",
    "America/Anchorage",
    "America/Adak",
    "Pacific/Honolulu",
    "America/Halifax",
    "America/St_Johns",
    "Pacific/Pago_Pago",
    "Pacific/Guam",
    "America/Mexico_City",
    "America/Sao_Paulo",
    "America/Argentina/Buenos_Aires",
    "America/Santiago",
    "Europe/London",
    "Europe/Paris",
    "Europe/Bucharest",
    "Europe/Moscow",
    "Africa/Lagos",
    "Africa/Cairo",
    "Africa/Nairobi",
    "Africa/Johannesburg",
    "Asia/Jerusalem",
    "Asia/Dubai",
    "Asia/Tehran",
    "Asia/Kolkata",
    "Asia/Shanghai",
    "Asia/Tokyo",
    "Asia/Seoul",
    "Asia/Bangkok",
    "Asia/Jakarta",
    "Australia/Perth",
    "Australia/Adelaide",
    "Australia/Sydney",
    "Pacific/Auckland",
    "Pacific/Fiji",
    "UTC",
}
SERVER_TIMEZONE_ALIASES = {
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
}


def clean_server_timezone(value):
    zone = (value or "").strip().replace(" ", "_")
    if not zone:
        return ""
    if len(zone) > 64:
        return None
    if not all(ch.isalnum() or ch in "_+-/" for ch in zone):
        return None
    zone = SERVER_TIMEZONE_ALIASES.get(zone, zone)
    if zone in SERVER_TIMEZONES:
        return zone
    if zone == "UTC" or "/" in zone:
        return zone
    return None


def clean_server_notifications(value):
    kind = (value or "").strip().lower()
    if kind in SERVER_NOTIFICATIONS:
        return kind
    return None


def server_default_notifications(server):
    kind = getattr(server, "default_notifications", None) if server else None
    if kind in SERVER_NOTIFICATIONS:
        return kind
    return SERVER_NOTIFICATIONS_DEFAULT


def clean_server_privacy_mode(value):
    kind = (value or "").strip().lower()
    if kind in SERVER_PRIVACY_MODES:
        return kind
    return None


def server_privacy_fields(server):
    discoverable = bool(getattr(server, "discoverable", False)) if server else False
    applications_enabled = bool(getattr(server, "applications_enabled", False)) if server else False
    explicit = bool(getattr(server, "explicit", False)) if server else False
    return {
        "privacy_mode": derive_privacy_mode(discoverable, applications_enabled),
        "discoverable": discoverable,
        "explicit": explicit,
        "applications_enabled": applications_enabled,
        "application_form": parse_application_form(getattr(server, "application_form", None) if server else None),
    }


router = APIRouter()


def server_icon_url(server):
    key = getattr(server, "icon_key", None) if server else None
    return public_url_for(key) if key else ""


def server_icon_still_url(server):
    key = getattr(server, "icon_key", None) if server else None
    return still_url_for(key) if key else ""


def server_banner_url(server):
    key = getattr(server, "banner_key", None) if server else None
    return public_url_for(key) if key else ""


def server_banner_still_url(server):
    key = getattr(server, "banner_key", None) if server else None
    return still_url_for(key) if key else ""


def clean_banner_hex(value):
    text = (value or "").strip()
    if BANNER_HEX_RE.fullmatch(text):
        return text.lower()
    return ""


def server_banner_fields(server):
    return {
        "banner_url": server_banner_url(server),
        "banner_still_url": server_banner_still_url(server),
        "banner_color": (getattr(server, "banner_color", None) or "") if server else "",
    }


SERVER_CUSTOM_SECTION_MAX = 3
SERVER_CUSTOM_TILE_DROP = {
    "display_server", "chat_room", "phone", "connections", "featured_friend", "mutuals",
}


def parse_server_custom_sections(raw):
    if not raw:
        return []
    if isinstance(raw, list):
        return normalize_server_custom_sections(raw)
    try:
        data = json.loads(raw)
    except Exception:
        return []
    return normalize_server_custom_sections(data)


def normalize_server_custom_tile(raw):
    if not isinstance(raw, dict):
        return None
    kind = str(raw.get("type") or "").strip()
    if not kind or kind in SERVER_CUSTOM_TILE_DROP:
        return None
    if kind.startswith("steam_") or kind.startswith("youtube_"):
        return None
    tile_id = str(raw.get("id") or "").strip()[:24]
    if not tile_id:
        return None
    def cell(value, lo, hi, fallback):
        try:
            n = int(value)
        except Exception:
            n = fallback
        return max(lo, min(hi, n))
    props = raw.get("props")
    if not isinstance(props, dict):
        props = {}
    return {
        "id": tile_id,
        "type": kind,
        "x": cell(raw.get("x"), 0, 31, 0),
        "y": cell(raw.get("y"), 0, 200, 0),
        "w": cell(raw.get("w"), 1, 32, 1),
        "h": cell(raw.get("h"), 1, 81, 1),
        "allow_overlap": bool(raw.get("allow_overlap")),
        "z_index": cell(raw.get("z_index"), 0, 100, 0),
        "props": props,
    }


def normalize_server_custom_sections(raw):
    rows = raw if isinstance(raw, list) else []
    out = []
    seen = set()
    for row in rows:
        if not isinstance(row, dict):
            continue
        sid = str(row.get("id") or "").strip()[:16]
        title = str(row.get("title") or "").strip()[:32]
        if not sid or not title or sid in seen:
            continue
        seen.add(sid)
        tiles = []
        for tile in (row.get("tiles") or []):
            packed = normalize_server_custom_tile(tile)
            if packed:
                tiles.append(packed)
        view = str(row.get("view_access") or "").strip().lower()
        if view not in ("everyone", "staff", "owner"):
            if row.get("private"):
                view = "owner"
            elif row.get("admin_only"):
                view = "staff"
            else:
                view = "everyone"
        listed = True if "listed" not in row else bool(row.get("listed"))
        def pack_role_ids(raw):
            ids = []
            seen_roles = set()
            if not isinstance(raw, list):
                return ids
            for rid in raw:
                key = str(rid or "").strip()[:24]
                if not key or key in seen_roles:
                    continue
                seen_roles.add(key)
                ids.append(key)
                if len(ids) >= 80:
                    break
            return ids
        if "view_role_ids" in row:
            view_ids = pack_role_ids(row.get("view_role_ids"))
        else:
            view_ids = ["members"] if view == "everyone" else []
        view_private_ids = pack_role_ids(row.get("view_private_role_ids"))
        if "interact_role_ids" in row:
            interact_ids = pack_role_ids(row.get("interact_role_ids"))
        else:
            interact_ids = ["members"]
        edit_ids = pack_role_ids(row.get("edit_role_ids"))
        admin_only = bool(row.get("admin_only")) if "admin_only" in row else view == "staff"
        private = bool(row.get("private")) if "private" in row else view == "owner"
        if private:
            view = "owner"
        elif admin_only:
            view = "staff"
        out.append({
            "id": sid,
            "title": title,
            "about": str(row.get("about") or "").strip()[:200],
            "admin_only": admin_only,
            "private": private,
            "explicit": bool(row.get("explicit")),
            "view_access": view,
            "listed": listed,
            "view_role_ids": view_ids,
            "view_private_role_ids": view_private_ids,
            "interact_role_ids": interact_ids,
            "edit_role_ids": edit_ids,
            "tiles": tiles,
        })
        if len(out) >= SERVER_CUSTOM_SECTION_MAX:
            break
    return out

@router.post("/create_server")
def create_server(server_name: Server_create, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    server_id_chars = "234679ACDEFGHJKLMNPQRTUVWXYZ"

    while True:
        test_id = "".join(random.choices(server_id_chars, k=SERVER_ID_LEN))
        id_check = database.query(Servers).filter(Servers.id == test_id).first()
        if not id_check: break

    name = (server_name.name or "").strip() or "Server"
    if len(name) > SERVER_NAME_MAX:
        name = name[:SERVER_NAME_MAX]
    new_server = Servers(
        id = test_id,
        name = name,
        owner_id = current_user.id,
        privacy_mode = "private",
        discoverable = False,
        applications_enabled = False,
    )
    database.add(new_server)

    highest_position = database.query(func.max(Server_members.position)).filter(Server_members.user_id == current_user.id).scalar()

    new_member = Server_members(
        server_id = test_id,
        user_id = current_user.id,
        position = 100 if highest_position == None else highest_position + 100,
        notify_level = "all",
    )
    database.add(new_member)

    text_category = Server_categories(
        server_id = test_id,
        name = "Text Channels",
        position = 100,
    )
    database.add(text_category)
    database.flush() 

    text_channel = Server_channels(
        category_id = text_category.id,
        name = "general",
        channel_type = "text",
        position = 100,
    )
    database.add(text_channel)

    voice_category = Server_categories(
        server_id = test_id,
        name = "Voice Channels",
        position = 200,
    )
    database.add(voice_category)
    database.flush() 

    voice_channel = Server_channels(
        category_id = voice_category.id,
        name = "General",
        channel_type = "voice",
        position = 100,
    )
    database.add(voice_channel)

    from app.routers.roles import seed_server_roles
    seed_server_roles(database, test_id)

    database.commit()

@router.get("/get_servers")
def get_user_servers(database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):

    user_servers = database.query(Server_members).filter(Server_members.user_id == current_user.id).order_by(Server_members.position).all()
    server_ids = [row.server_id for row in user_servers]
    servers = database.query(Servers).filter(Servers.id.in_(server_ids)).all() if server_ids else []
    by_id = {row.id: row for row in servers}
    shown_by_server = visible_channels_for_user_servers(database, current_user.id, servers)
    all_channels = []
    server_of = {}
    for server_id, channels in shown_by_server.items():
        server_info = by_id.get(server_id)
        for channel in channels:
            all_channels.append(channel)
            server_of[channel.id] = server_info
    member_of = {row.server_id: row for row in user_servers}
    notices = channel_notices_for(
        database,
        current_user.id,
        all_channels,
        member_of=member_of,
        server_of=server_of,
    )

    server_list = []
    for row in user_servers:
        server_info = by_id.get(row.server_id)
        if not server_info:
            continue
        unread = False
        mention_count = 0
        for channel in shown_by_server.get(row.server_id) or []:
            notice = notices.get(channel.id) or {}
            if notice.get("unread"):
                unread = True
            mention_count += int(notice.get("mention_count") or 0)
        server_list.append({
            "type": "server",
            "id": server_info.id,
            "name": server_info.name,
            "position": row.position,
            "owner_id": server_info.owner_id,
            "unread": unread,
            "mention_count": mention_count,
            "icon_url": server_icon_url(server_info),
            "icon_still_url": server_icon_still_url(server_info),
            "url_slug": server_url_slug(server_info),
            "server_type": getattr(server_info, "server_type", None) or "",
            "tags": parse_server_tags(getattr(server_info, "tags", None)),
            "about": getattr(server_info, "about", None) or "",
            **server_banner_fields(server_info)
        })

    return {"servers": server_list}

@router.get("/get_server_contents/{server_id}")
def get_server_contents(server_id: str, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user), land: int = 0, land_channel_id: int = None):

    in_server = database.query(Server_members).filter(Server_members.server_id == server_id, Server_members.user_id == current_user.id).first()

    if not in_server:
        raise HTTPException(status_code=404, detail="Server membership not found")

    all_categories = database.query(Server_categories).filter(Server_categories.server_id == server_id).order_by(Server_categories.position).all()
    server = database.query(Servers).filter(Servers.id == server_id).first()
    is_owner = server.owner_id == current_user.id
    permissions = effective_perms_for_user(database, server, current_user.id)
    open_categories = [category for category in all_categories if category.is_private == False or is_owner]
    cat_ids = [category.id for category in open_categories]
    all_channels = database.query(Server_channels).filter(Server_channels.category_id.in_(cat_ids)).order_by(Server_channels.position).all() if cat_ids else []
    candidates = [channel for channel in all_channels if channel.is_private == False or is_owner]
    perm_map = perms_for_user_in_channels(database, server, current_user.id, candidates)
    visible_channels = [
        channel for channel in candidates
        if channel_type_visible(perm_map.get(channel.id) or {}, channel.channel_type)
    ]
    notices = channel_notices_for(database, current_user.id, visible_channels, member=in_server)
    vis_map = channel_role_visibility_map(database, server.id, visible_channels)
    live_perm_keys = (
        "manage_channels", "mention_everyone", "bypass_slowmode",
        "read_messages", "send_messages", "upload_chat_media", "manage_messages", "pin_messages",
        "view_announcements", "create_announcements", "manage_announcements",
        "read_forums", "create_topics", "create_topic_replies", "manage_topics",
        "sticky_topics", "lock_topics",
        "view_wallpaper", "create_wallpaper", "manage_wallpaper", "remove_wallpaper",
        "view_docs", "create_docs", "manage_docs", "remove_docs",
        "see_media", "create_media", "manage_media", "remove_media",
        "hear_voice", "talk_voice", "mute_members", "deafen_members", "move_voice", "voice_messages",
        "view_events", "create_events", "manage_events", "remove_events", "edit_rsvps",
        "view_schedules", "create_schedule", "delete_schedule",
        "view_list", "create_list", "manage_list", "remove_list", "complete_list", "reorder_list",
    )
    channels_by_cat = {}
    for channel in visible_channels:
        channel_perms = perm_map.get(channel.id) or {}
        notice = notices.get(channel.id) or {"unread": False, "mention_count": 0}
        channels_by_cat.setdefault(channel.category_id, []).append({
            "id": channel.id,
            "category_id": channel.category_id,
            "name": channel.name,
            "channel_type": channel.channel_type,
            "position": channel.position,
            "is_private": channel.is_private,
            "topic": getattr(channel, "topic", None) or "",
            "slowmode": int(getattr(channel, "slowmode", 0) or 0),
            "user_limit": int(getattr(channel, "user_limit", 10) or 10),
            "announce_public": bool(getattr(channel, "announce_public", False)),
            "blog_enabled": bool(getattr(channel, "blog_enabled", False)),
            "explicit": bool(getattr(channel, "explicit", False)),
            "unread": notice["unread"],
            "mention_count": notice["mention_count"],
            "can_read": bool(channel_perms.get("read_messages")),
            "can_send": bool(channel_perms.get("send_messages")),
            "permissions": {key: bool(channel_perms.get(key)) for key in live_perm_keys},
            "role_visible": vis_map.get(channel.id) or {},
        })
    server_info = []
    for category in all_categories:
        if category.is_private == False or is_owner:
            server_info.append({
                "id": category.id,
                "name": category.name,
                "position": category.position,
                "is_private": category.is_private,
                "channels": channels_by_cat.get(category.id) or [],
            })
            
    payload = {
        "type": "server",
        "categories": server_info,
        "owner": server.owner_id,
        "icon_url": server_icon_url(server),
        "icon_still_url": server_icon_still_url(server),
        "about": getattr(server, "about", None) or "",
        "url_slug": server_url_slug(server),
        "server_type": getattr(server, "server_type", None) or "",
        "tags": parse_server_tags(getattr(server, "tags", None)),
        "timezone": getattr(server, "timezone", None) or "",
        "created_at": iso_dt(getattr(server, "created_at", None)) if getattr(server, "created_at", None) else None,
        "default_notifications": server_default_notifications(server),
        "permissions": permissions,
        "highest_role": actor_highest_role(database, server, current_user.id),
        "timeout_until": iso_dt(timeout_until_for(in_server)),
        "last_channel_id": getattr(in_server, "last_channel_id", None),
        "show_members_in_channel_list": bool(getattr(server, "show_members_in_channel_list", False)),
        "custom_sections": parse_server_custom_sections(getattr(server, "custom_sections", None)),
        **server_privacy_fields(server),
        **server_banner_fields(server)
    }
    if land:
        attach_server_land(database, current_user, server, payload, land_channel_id)
    return payload


@router.post("/remember_server_channel")
def remember_server_channel(body: Server_channel_memory, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    membership = database.query(Server_members).filter(
        Server_members.server_id == body.server_id,
        Server_members.user_id == current_user.id,
    ).first()
    if not membership:
        raise HTTPException(status_code=404, detail="Server membership not found")
    channel = database.query(Server_channels).filter(Server_channels.id == body.channel_id).first()
    if not channel or channel.channel_type == "voice":
        return {"ok": True}
    category = database.query(Server_categories).filter(Server_categories.id == channel.category_id).first()
    if not category or category.server_id != body.server_id:
        raise HTTPException(status_code=404, detail="Channel not found")
    if getattr(membership, "last_channel_id", None) != channel.id:
        membership.last_channel_id = channel.id
        database.commit()
    return {"ok": True, "channel_id": channel.id}


@router.post("/update_server_nickname")
async def update_server_nickname(body: Server_nickname_update, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    server = require_server_member(database, body.server_id, current_user.id)
    target = database.query(Server_members).filter(
        Server_members.server_id == server.id,
        Server_members.user_id == body.user_id,
    ).first()
    if not target:
        raise HTTPException(status_code=404, detail="Server membership not found")
    if body.user_id == current_user.id:
        require_server_perm(database, server, current_user.id, "change_nickname", "You do not have permission to change your nickname.")
    else:
        require_server_perm(database, server, current_user.id, "manage_nicknames", "You do not have permission to manage nicknames.")
        if not can_moderate_target(database, server, current_user.id, body.user_id):
            raise HTTPException(status_code=403, detail="You can only change nicknames for members below you.")
    nick = (body.nickname or "").strip()
    if len(nick) > 32:
        nick = nick[:32]
    previous = (getattr(target, "nickname", None) or "").strip()
    if nick == previous:
        return {"ok": True, "user_id": body.user_id, "nickname": nick}
    target.nickname = nick or None
    account = database.query(UserInfo).filter(UserInfo.id == body.user_id).first()
    write_audit_log(database, server.id, current_user.id, "update_nickname", "member", body.user_id, {
        "name": account.username if account else "",
        "field": "Nickname",
        "from": previous,
        "to": nick,
    })
    database.commit()
    await server_broadcast(
        server_id=server.id,
        payload={"type": "server_nickname_updated", "server_id": server.id, "user_id": body.user_id, "nickname": nick},
        database=database,
        exclude_user_id=current_user.id,
    )
    return {"ok": True, "user_id": body.user_id, "nickname": nick}


@router.post("/update_server_icon")
async def update_server_icon(body: Server_icon_update, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    server = require_server_member(database, body.server_id, current_user.id)
    require_server_perm(database, server, current_user.id, "update_server", "You do not have permission to update this server.")

    key = (body.key or "").strip() or None
    old_key = getattr(server, "icon_key", None)
    if key:
        mime = normalize_mime(body.mime)
        if mime == "image/jpg":
            mime = "image/jpeg"
        if not SERVER_KEY_RE.match(key) or mime not in ALLOWED_MIME or ALLOWED_MIME[mime][1] != "image":
            raise HTTPException(status_code=400, detail="That is not a valid server icon.")
        if not key.endswith(ALLOWED_MIME[mime][0]):
            raise HTTPException(status_code=400, detail="That is not a valid server icon.")
        try:
            size = int(body.size or 0)
        except (TypeError, ValueError):
            size = 0
        if size < 1 or size > PROFILE_IMAGE_BYTES:
            raise HTTPException(status_code=400, detail="Server icons must be 5 MB or smaller.")
        server.icon_key = key
    else:
        server.icon_key = None

    if (old_key or None) != (getattr(server, "icon_key", None) or None):
        write_audit_log(database, server.id, current_user.id, "update_server", "server", 0, {
            "name": "Icon", "field": "Icon", "to": "Removed" if not server.icon_key else "Updated",
        })
    database.commit()
    if old_key and old_key != getattr(server, "icon_key", None):
        delete_r2_object(old_key)

    icon_url = server_icon_url(server)
    icon_still_url = server_icon_still_url(server)
    await server_broadcast(
        server_id=server.id,
        payload={"type": "server_icon_updated", "server_id": server.id, "icon_url": icon_url, "icon_still_url": icon_still_url},
        database=database,
        exclude_user_id=current_user.id,
    )
    return {"ok": True, "icon_url": icon_url, "icon_still_url": icon_still_url}


@router.post("/update_server_banner")
async def update_server_banner(body: Server_banner_update, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    server = require_server_member(database, body.server_id, current_user.id)
    require_server_perm(database, server, current_user.id, "update_server", "You do not have permission to update this server.")

    color = clean_banner_hex(body.color)
    key = (body.key or "").strip() or None
    old_key = getattr(server, "banner_key", None)
    old_color = getattr(server, "banner_color", None)
    if color:
        server.banner_color = color
        server.banner_key = None
    elif key:
        mime = normalize_mime(body.mime)
        if mime == "image/jpg":
            mime = "image/jpeg"
        if not SERVER_KEY_RE.match(key) or mime not in ALLOWED_MIME or ALLOWED_MIME[mime][1] != "image":
            raise HTTPException(status_code=400, detail="That is not a valid server banner.")
        if not key.endswith(ALLOWED_MIME[mime][0]):
            raise HTTPException(status_code=400, detail="That is not a valid server banner.")
        try:
            size = int(body.size or 0)
        except (TypeError, ValueError):
            size = 0
        if size < 1 or size > PROFILE_IMAGE_BYTES:
            raise HTTPException(status_code=400, detail="Server banners must be 5 MB or smaller.")
        server.banner_key = key
        server.banner_color = None
    else:
        server.banner_key = None
        server.banner_color = None

    if (old_key or None) != (getattr(server, "banner_key", None) or None) or (old_color or None) != (getattr(server, "banner_color", None) or None):
        write_audit_log(database, server.id, current_user.id, "update_server", "server", 0, {
            "name": "Banner", "field": "Banner", "to": "Removed" if not server.banner_key and not server.banner_color else "Updated",
        })
    database.commit()
    if old_key and old_key != getattr(server, "banner_key", None):
        delete_r2_object(old_key)

    fields = server_banner_fields(server)
    await server_broadcast(
        server_id=server.id,
        payload={"type": "server_banner_updated", "server_id": server.id, **fields},
        database=database,
        exclude_user_id=current_user.id,
    )
    return {"ok": True, **fields}


@router.post("/update_server_name")
async def update_server_name(body: Server_name_update, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    server = require_server_member(database, body.server_id, current_user.id)
    require_server_perm(database, server, current_user.id, "update_server", "You do not have permission to update this server.")

    name = (body.name or "").strip()
    if not name:
        raise HTTPException(status_code=400, detail="Server name cannot be empty.")
    if len(name) > SERVER_NAME_MAX:
        raise HTTPException(status_code=400, detail="Server name is too long.")

    listing = None
    if bool(getattr(server, "discoverable", False)):
        listing = scan_public_listing(database, server, name=name)
        texts, hits = listing
        gate_public_listing(database, current_user, server, texts, hits, "listings_edit", server_name=name)

    previous = server.name or ""
    server.name = name
    if previous != name:
        write_audit_log(database, server.id, current_user.id, "update_server", "server", 0, {
            "name": server.name, "field": "Name", "from": previous, "to": name,
        })
    database.commit()
    if listing:
        texts, hits = listing
        report_watch(
            database,
            current_user,
            "listings",
            texts,
            hits.get("watch") or [],
            server_id=server.id,
            server_name=name,
            action="listings_edit",
            server_slug=server_url_slug(server),
        )
    await server_broadcast(
        server_id=server.id,
        payload={"type": "server_name_updated", "server_id": server.id, "name": name},
        database=database,
        exclude_user_id=current_user.id,
    )
    return {"ok": True, "name": name}


@router.post("/update_server_about")
async def update_server_about(body: Server_about_update, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    server = require_server_member(database, body.server_id, current_user.id)
    require_server_perm(database, server, current_user.id, "update_server", "You do not have permission to update this server.")

    about = body.about if body.about is not None else ""
    if not isinstance(about, str):
        about = str(about)
    if len(about) > 2000:
        raise HTTPException(status_code=400, detail="About text is too long.")

    listing = None
    if bool(getattr(server, "discoverable", False)):
        listing = scan_public_listing(database, server, about=about)
        texts, hits = listing
        gate_public_listing(database, current_user, server, texts, hits, "listings_edit")

    previous = server.about or ""
    server.about = about
    if previous != about:
        write_audit_log(database, server.id, current_user.id, "update_server", "server", 0, {
            "name": "About", "field": "About", "from": previous[:200], "to": about[:200],
        })
    database.commit()
    if listing:
        texts, hits = listing
        report_watch(
            database,
            current_user,
            "listings",
            texts,
            hits.get("watch") or [],
            server_id=server.id,
            server_name=server.name or "",
            action="listings_edit",
            server_slug=server_url_slug(server),
        )
    await server_broadcast(
        server_id=server.id,
        payload={"type": "server_about_updated", "server_id": server.id, "about": about},
        database=database,
        exclude_user_id=current_user.id,
    )
    return {"ok": True, "about": about}


@router.post("/update_server_custom_sections")
async def update_server_custom_sections(body: Server_custom_sections_update, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    server = require_server_member(database, body.server_id, current_user.id)
    require_server_perm(database, server, current_user.id, "update_server", "You do not have permission to update this server.")
    sections = normalize_server_custom_sections(body.sections)
    server.custom_sections = json.dumps(sections)
    database.commit()
    await server_broadcast(
        server_id=server.id,
        payload={"type": "server_custom_sections_updated", "server_id": server.id, "custom_sections": sections},
        database=database,
        exclude_user_id=current_user.id,
    )
    return {"ok": True, "custom_sections": sections}


@router.post("/update_server_url")
async def update_server_url(body: Server_url_update, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    server = require_server_member(database, body.server_id, current_user.id)
    require_server_perm(database, server, current_user.id, "update_server", "You do not have permission to update this server.")

    slug = clean_server_slug(body.slug)
    previous = server_url_slug(server)
    if slug and previous and previous.lower() == slug.lower():
        return {"ok": True, "url_slug": previous}
    if not slug:
        server.url_slug = None
        if previous:
            write_audit_log(database, server.id, current_user.id, "update_server", "server", 0, {
                "name": "URL", "field": "URL", "from": previous, "to": "",
            })
        database.commit()
        await server_broadcast(
            server_id=server.id,
            payload={"type": "server_url_updated", "server_id": server.id, "url_slug": ""},
            database=database,
            exclude_user_id=current_user.id,
        )
        return {"ok": True, "url_slug": ""}

    if not SERVER_SLUG_RE.fullmatch(slug):
        raise HTTPException(status_code=400, detail=f"Use 2–{SERVER_SLUG_MAX} letters, numbers, or hyphens, starting with a letter.")
    if slug.lower() in RESERVED_SERVER_SLUGS:
        raise HTTPException(status_code=400, detail="That URL is reserved.")

    taken = database.query(Servers).filter(
        func.lower(Servers.url_slug) == slug.lower(),
        Servers.id != server.id,
    ).first()
    if taken:
        raise HTTPException(status_code=409, detail="That URL is already taken.")

    server.url_slug = slug
    if previous.lower() != slug.lower():
        write_audit_log(database, server.id, current_user.id, "update_server", "server", 0, {
            "name": "URL", "field": "URL", "from": previous, "to": slug,
        })
    database.commit()
    await server_broadcast(
        server_id=server.id,
        payload={"type": "server_url_updated", "server_id": server.id, "url_slug": slug},
        database=database,
        exclude_user_id=current_user.id,
    )
    return {"ok": True, "url_slug": slug}


@router.get("/server_by_slug/{slug}")
def server_by_slug(slug: str, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    text = clean_server_slug(slug)
    if not text or text.lower() in RESERVED_SERVER_SLUGS:
        raise HTTPException(status_code=404, detail="Server not found.")
    server = database.query(Servers).filter(func.lower(Servers.url_slug) == text.lower()).first()
    if not server:
        raise HTTPException(status_code=404, detail="Server not found.")
    member = database.query(Server_members).filter(
        Server_members.server_id == server.id,
        Server_members.user_id == current_user.id,
    ).first()
    if not member and server.owner_id != current_user.id:
        raise HTTPException(status_code=404, detail="Server not found.")
    return {"id": server.id, "name": server.name or "", "url_slug": server_url_slug(server)}


@router.post("/update_server_type")
async def update_server_type(body: Server_type_update, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    server = require_server_member(database, body.server_id, current_user.id)
    require_server_perm(database, server, current_user.id, "update_server", "You do not have permission to update this server.")

    kind = (body.server_type or "").strip().lower()
    previous = getattr(server, "server_type", None) or ""
    if not kind:
        server.server_type = None
    elif kind not in SERVER_TYPES:
        raise HTTPException(status_code=400, detail="That is not a server type.")
    else:
        server.server_type = kind

    saved_type = getattr(server, "server_type", None) or ""
    if previous != saved_type:
        write_audit_log(database, server.id, current_user.id, "update_server", "server", 0, {
            "name": "Type", "field": "Type", "from": previous, "to": saved_type,
        })
    database.commit()
    saved = getattr(server, "server_type", None) or ""
    await server_broadcast(
        server_id=server.id,
        payload={"type": "server_type_updated", "server_id": server.id, "server_type": saved},
        database=database,
        exclude_user_id=current_user.id,
    )
    return {"ok": True, "server_type": saved}


@router.post("/update_server_tags")
async def update_server_tags(body: Server_tags_update, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    server = require_server_member(database, body.server_id, current_user.id)
    require_server_perm(database, server, current_user.id, "update_server", "You do not have permission to update this server.")
    previous = parse_server_tags(getattr(server, "tags", None))
    tag_max = load_policy(database)["listing_tag_max"]
    tags = parse_server_tags(body.tags, tag_max)
    listing = None
    if bool(getattr(server, "discoverable", False)):
        listing = scan_public_listing(database, server, tags=tags)
        texts, hits = listing
        gate_public_listing(database, current_user, server, texts, hits, "listings_edit")
    server.tags = store_server_tags(tags, tag_max)
    if previous != tags:
        write_audit_log(database, server.id, current_user.id, "update_server", "server", 0, {
            "name": "Tags", "field": "Tags", "from": ", ".join(previous), "to": ", ".join(tags),
        })
    database.commit()
    if listing:
        texts, hits = listing
        report_watch(
            database,
            current_user,
            "listings",
            texts,
            hits.get("watch") or [],
            server_id=server.id,
            server_name=server.name or "",
            action="listings_edit",
            server_slug=server_url_slug(server),
        )
    await server_broadcast(
        server_id=server.id,
        payload={"type": "server_tags_updated", "server_id": server.id, "tags": tags},
        database=database,
        exclude_user_id=current_user.id,
    )
    return {"ok": True, "tags": tags}


@router.post("/update_server_timezone")
async def update_server_timezone(body: Server_timezone_update, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    server = require_server_member(database, body.server_id, current_user.id)
    require_server_perm(database, server, current_user.id, "update_server", "You do not have permission to update this server.")

    zone = clean_server_timezone(body.timezone)
    if zone is None:
        raise HTTPException(status_code=400, detail="That is not a timezone.")

    previous = getattr(server, "timezone", None) or ""
    saved = zone or ""
    server.timezone = saved or None
    if previous != saved:
        write_audit_log(database, server.id, current_user.id, "update_server", "server", 0, {
            "name": "Timezone", "field": "Timezone", "from": previous, "to": saved,
        })
    database.commit()
    await server_broadcast(
        server_id=server.id,
        payload={"type": "server_timezone_updated", "server_id": server.id, "timezone": saved},
        database=database,
        exclude_user_id=current_user.id,
    )
    return {"ok": True, "timezone": saved}


@router.post("/update_server_notifications")
async def update_server_notifications(body: Server_notifications_update, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    server = require_server_member(database, body.server_id, current_user.id)
    require_server_perm(database, server, current_user.id, "update_server", "You do not have permission to update this server.")

    kind = clean_server_notifications(body.default_notifications)
    if kind is None:
        raise HTTPException(status_code=400, detail="Pick All Messages or Only @mentions.")

    previous = server_default_notifications(server)
    server.default_notifications = kind
    if previous != kind:
        write_audit_log(database, server.id, current_user.id, "update_server", "server", 0, {
            "name": "Default notifications", "field": "Default notifications", "from": previous, "to": kind,
        })
    database.commit()
    await server_broadcast(
        server_id=server.id,
        payload={"type": "server_notifications_updated", "server_id": server.id, "default_notifications": kind},
        database=database,
        exclude_user_id=current_user.id,
    )
    return {"ok": True, "default_notifications": kind}


@router.post("/update_server_privacy")
async def update_server_privacy(body: Server_privacy_update, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    server = require_server_member(database, body.server_id, current_user.id)
    require_server_perm(database, server, current_user.id, "update_server", "You do not have permission to update this server.")

    discoverable = bool(body.discoverable)
    applications_enabled = bool(body.applications_enabled)
    explicit = bool(body.explicit)
    mode = derive_privacy_mode(discoverable, applications_enabled)
    previous = server_privacy_fields(server)
    going_public = discoverable and not bool(previous.get("discoverable"))
    listing = None
    if going_public:
        listing = scan_public_listing(database, server)
        texts, hits = listing
        gate_public_listing(database, current_user, server, texts, hits, "listings_public", public=True)
    server.privacy_mode = mode
    server.discoverable = discoverable
    server.applications_enabled = applications_enabled
    server.explicit = explicit
    if (
        previous.get("privacy_mode") != mode
        or bool(previous.get("discoverable")) != discoverable
        or bool(previous.get("applications_enabled")) != applications_enabled
    ):
        write_audit_log(database, server.id, current_user.id, "update_privacy", "server", 0, {
            "name": "Discovery",
            "field": "Discovery",
            "from": previous.get("privacy_mode") or "",
            "to": mode,
            "discoverable": discoverable,
            "applications": applications_enabled,
        })
    if bool(previous.get("explicit")) != explicit:
        write_audit_log(database, server.id, current_user.id, "update_privacy", "server", 0, {
            "name": "Explicit",
            "field": "Explicit",
            "from": "Yes" if previous.get("explicit") else "No",
            "to": "Yes" if explicit else "No",
        })
    database.commit()
    if listing:
        texts, hits = listing
        report_watch(
            database,
            current_user,
            "listings",
            texts,
            hits.get("watch") or [],
            server_id=server.id,
            server_name=server.name or "",
            action="listings_public",
            server_slug=server_url_slug(server),
        )
    fields = server_privacy_fields(server)
    await server_broadcast(
        server_id=server.id,
        payload={"type": "server_privacy_updated", "server_id": server.id, **fields},
        database=database,
        exclude_user_id=current_user.id,
    )
    return {"ok": True, **fields}


@router.post("/update_server_members_channel_list")
async def update_server_members_channel_list(body: Server_members_channel_list_update, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    server = require_server_member(database, body.server_id, current_user.id)
    require_server_perm(database, server, current_user.id, "update_server", "You do not have permission to update this server.")
    shown = bool(body.show_members_in_channel_list)
    previous = bool(getattr(server, "show_members_in_channel_list", False))
    server.show_members_in_channel_list = shown
    if previous != shown:
        write_audit_log(database, server.id, current_user.id, "update_server", "server", 0, {
            "name": "Show Members In Channel List",
            "field": "Show Members In Channel List",
            "from": "On" if previous else "Off",
            "to": "On" if shown else "Off",
        })
    database.commit()
    await server_broadcast(
        server_id=server.id,
        payload={
            "type": "server_members_channel_list_updated",
            "server_id": server.id,
            "show_members_in_channel_list": shown,
        },
        database=database,
        exclude_user_id=current_user.id,
    )
    return {"ok": True, "show_members_in_channel_list": shown}


@router.post("/update_server_application")
async def update_server_application(body: Server_application_form_update, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    server = require_server_member(database, body.server_id, current_user.id)
    require_server_perm(database, server, current_user.id, "update_server", "You do not have permission to update this server.")
    previous = parse_application_form(getattr(server, "application_form", None))
    next_form = parse_application_form({"questions": body.questions}, version=previous.get("version"))
    if next_form.get("questions") != previous.get("questions"):
        next_form["version"] = int(previous.get("version") or 1) + 1
    if len(body.questions or []) > APPLICATION_QUESTION_MAX:
        raise HTTPException(status_code=400, detail="You can use up to 5 questions.")
    raw_types = [str((item or {}).get("type") or "") for item in (body.questions or []) if isinstance(item, dict)]
    if any(kind and kind.lower() not in APPLICATION_QUESTION_TYPES for kind in raw_types):
        raise HTTPException(status_code=400, detail="Pick a valid question type.")
    for item in body.questions or []:
        if not isinstance(item, dict):
            continue
        kind = str(item.get("type") or "").strip().lower()
        prompt = " ".join(str(item.get("prompt") or "").split())
        if not prompt:
            raise HTTPException(status_code=400, detail="Each question needs a prompt.")
        if kind in ("multi", "choice"):
            options = []
            for option in item.get("options") or []:
                clean = clean_application_option(option)
                if clean and clean not in options:
                    options.append(clean)
            if len(options) < 2:
                raise HTTPException(status_code=400, detail="Choice questions need at least two options.")
    server.application_form = store_application_form(next_form)
    if previous.get("questions") != next_form.get("questions"):
        write_audit_log(database, server.id, current_user.id, "update_privacy", "server", 0, {
            "name": "Application",
            "field": "Application",
            "from": str(previous.get("version") or 1),
            "to": str(next_form.get("version") or 1),
        })
    database.commit()
    fields = server_privacy_fields(server)
    await server_broadcast(
        server_id=server.id,
        payload={"type": "server_privacy_updated", "server_id": server.id, **fields},
        database=database,
        exclude_user_id=current_user.id,
    )
    return {"ok": True, **fields}


def server_members_payload(database, server, server_id):
    from app.routers.roles import hoist_roles_by_user, name_color_roles_by_user
    seed_server_roles(database, server_id)
    database.commit()
    memberships = database.query(Server_members).filter(Server_members.server_id == server_id).all()
    user_ids = [row.user_id for row in memberships]
    accounts = database.query(UserInfo).filter(UserInfo.id.in_(user_ids)).all() if user_ids else []
    account_lookup = {account.id: account for account in accounts}
    hoist_map = hoist_roles_by_user(database, server_id, user_ids)
    name_map = name_color_roles_by_user(database, server_id, user_ids)
    highest_map = highest_roles_by_user(database, server_id, user_ids)
    role_id_map = role_ids_by_user(database, server_id, user_ids)
    members = []
    for row in memberships:
        account = account_lookup.get(row.user_id)
        if not account:
            continue
        members.append(serialize_member(
            account,
            account.id == server.owner_id,
            hoist_map.get(account.id),
            name_map.get(account.id),
            highest_map.get(account.id),
            iso_dt(timeout_until_for(row)),
            getattr(row, "timeout_reason", None) if timeout_until_for(row) else None,
            getattr(row, "nickname", None),
            role_ids=role_id_map.get(account.id, []),
            display_name=getattr(account, "display_name", None),
        ))
    return {"server_id": server_id, "members": members}


def land_channel_from_contents(data, channel_id):
    try:
        wanted = int(channel_id)
    except (TypeError, ValueError):
        return None
    for category in data.get("categories") or []:
        for channel in category.get("channels") or []:
            try:
                if int(channel.get("id")) == wanted:
                    return channel
            except (TypeError, ValueError):
                continue
    return None


def attach_server_land(database, current_user, server, data, land_channel_id=None):
    from app.routers.voice import roster_payload
    data["members"] = server_members_payload(database, server, server.id)["members"]
    data["roles"] = list_server_roles(database, server.id)
    data["voice"] = roster_payload(server.id)
    wanted = land_channel_id if land_channel_id is not None else data.get("last_channel_id")
    channel = land_channel_from_contents(data, wanted)
    if not channel:
        data["land"] = {"kind": "overview"}
        try:
            from app.routers.announcements import server_overview
            data["overview_posts"] = server_overview(server.id, database, current_user).get("posts") or []
        except Exception:
            data["overview_posts"] = []
        return
    kind = channel.get("channel_type") or "text"
    data["land"] = {"kind": "channel", "channel_id": channel.get("id"), "channel_type": kind}
    if kind in ("text", "voice"):
        try:
            history = channel_history_payload(database, current_user, int(channel.get("id")))
            data["land"]["messages"] = history.get("messages") or []
        except HTTPException:
            data["land"]["messages"] = []


@router.get("/get_server_members/{server_id}")
def get_server_members(server_id: str, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    in_server = database.query(Server_members).filter(Server_members.server_id == server_id, Server_members.user_id == current_user.id).first()
    if not in_server:
        raise HTTPException(status_code=404, detail="Server membership not found")
    server = database.query(Servers).filter(Servers.id == server_id).first()
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    return server_members_payload(database, server, server_id)


def join_methods_by_user(database, server_id, user_ids):
    packed = {}
    if not user_ids:
        return packed
    rows = database.query(Audit_log).filter(
        Audit_log.server_id == server_id,
        Audit_log.action == "member_joined",
        Audit_log.target_id.in_(user_ids),
    ).order_by(Audit_log.id.desc()).all()
    for row in rows:
        uid = row.target_id
        if uid in packed:
            continue
        detail = {}
        if row.detail:
            try:
                parsed = json.loads(row.detail)
                if isinstance(parsed, dict):
                    detail = parsed
            except (TypeError, ValueError):
                detail = {}
        code = str(detail.get("invite_code") or "").strip()
        source = str(detail.get("source") or "").strip().lower()
        if code:
            packed[uid] = {"join_method": "invite", "join_invite_code": code}
        elif source == "community":
            packed[uid] = {"join_method": "community"}
        else:
            packed[uid] = {"join_method": "invite"}
    return packed


@router.get("/server_settings_members/{server_id}")
def server_settings_members(server_id: str, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    server = require_server_member(database, server_id, current_user.id)
    require_server_roster(database, server, current_user.id)
    seed_server_roles(database, server_id)
    database.commit()

    memberships = database.query(Server_members).filter(Server_members.server_id == server_id).all()
    user_ids = [row.user_id for row in memberships]
    accounts = database.query(UserInfo).filter(UserInfo.id.in_(user_ids)).all() if user_ids else []
    account_lookup = {account.id: account for account in accounts}
    hoist_map = hoist_roles_by_user(database, server_id, user_ids)
    name_map = name_color_roles_by_user(database, server_id, user_ids)
    highest_map = highest_roles_by_user(database, server_id, user_ids)
    roles_by_user = {}
    for uid in user_ids:
        roles_by_user[uid] = assigned_roles_for_user(database, server_id, uid)
    last_seen = {}
    if user_ids:
        seen_rows = database.query(
            Active_Sessions.account_id,
            func.max(Active_Sessions.last_active),
        ).filter(Active_Sessions.account_id.in_(user_ids)).group_by(Active_Sessions.account_id).all()
        for account_id, stamp in seen_rows:
            last_seen[account_id] = iso_dt(stamp)
    join_map = join_methods_by_user(database, server_id, user_ids)

    members = []
    for row in memberships:
        account = account_lookup.get(row.user_id)
        if not account:
            continue
        payload = serialize_member(
            account,
            account.id == server.owner_id,
            hoist_map.get(account.id),
            name_map.get(account.id),
            highest_map.get(account.id),
            iso_dt(timeout_until_for(row)),
            getattr(row, "timeout_reason", None) if timeout_until_for(row) else None,
            getattr(row, "nickname", None),
        )
        payload["display_name"] = public_display_name(account)
        payload["joined_at"] = iso_dt(row.joined_at) if getattr(row, "joined_at", None) else None
        payload["created_at"] = iso_dt(getattr(account, "created_at", None)) if getattr(account, "created_at", None) else None
        payload["roles"] = roles_by_user.get(account.id) or []
        payload["last_active"] = last_seen.get(account.id)
        joined = join_map.get(account.id) or {}
        payload["join_method"] = joined.get("join_method") or "invite"
        if joined.get("join_invite_code"):
            payload["join_invite_code"] = joined["join_invite_code"]
        members.append(payload)
    return {"server_id": server_id, "members": members}


@router.post("/message_server_channel")
async def message_server_channel(server_msg: Server_message, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    channel = database.query(Server_channels).filter(Server_channels.id == server_msg.channel_id).first()
    category = database.query(Server_categories).filter(Server_categories.id == channel.category_id).first()
    server = database.query(Servers).filter(Servers.id == category.server_id).first()
    is_member = database.query(Server_members).filter(Server_members.server_id == server.id, Server_members.user_id == current_user.id).first()

    if not is_member:
        raise HTTPException(status_code=404, detail= "Server membership not found.")
    send_perm = "voice_messages" if channel.channel_type == "voice" else "send_messages"
    require_channel_perm(database, server, current_user.id, channel.id, send_perm, "You do not have permission to send messages in this channel.")
    if server_msg.attachment:
        require_channel_perm(database, server, current_user.id, channel.id, "upload_chat_media", "You do not have permission to upload media.")
    require_not_timed_out(is_member)
    require_channel_slowmode(database, server, current_user.id, channel)
    refuse_server_lock(database, server.id, "frozen")
    refuse_server_media(database, server.id, server_msg.content, server_msg.attachment)

    require_message_body(server_msg.content, server_msg.attachment)
    parent = None
    if server_msg.reply_to_id:
        candidate = database.query(Channel_messages).filter(Channel_messages.id == server_msg.reply_to_id, Channel_messages.channel_id == channel.id).first()
        parent = accepted_reply_parent(candidate)
    new_message = Channel_messages(
        sender_id= current_user.id,
        channel_id = channel.id,
        content= server_msg.content,
        attachment=store_attachment(server_msg.attachment, current_user),
        reply_to_id= parent.id if parent else None,
    )
    database.add(new_message)
    database.flush()
    member_ids = [row.user_id for row in database.query(Server_members).filter(Server_members.server_id == server.id).all()]
    apply_channel_mentions(database, new_message, server, member_ids, reply_author_id= parent.sender_id if parent else None)
    seed_channel_unread(database, channel.id, member_ids, current_user.id, new_message.timestamp)
    stamp_channel_view(database, channel.id, current_user.id)
    database.commit()
    database.refresh(new_message)
    if parent and parent.sender_id:
        await notify_activity_reply(
            database,
            receiver_id=parent.sender_id,
            actor_id=current_user.id,
            message_kind="channel",
            message_id=new_message.id,
            server_id=server.id,
            channel_id=channel.id,
        )
    return new_message    

def channel_history_payload(database, current_user, channel_id, before_id=None, around_id=None):
    target_channel = database.query(Server_channels).filter(Server_channels.id == channel_id).first()
    if not target_channel:
        raise HTTPException(status_code= 404, detail="Channel not found.")

    category = database.query(Server_categories).filter(Server_categories.id == target_channel.category_id).first()
    server = database.query(Servers).filter(Servers.id == category.server_id).first()
    is_member = database.query(Server_members).filter(Server_members.server_id == server.id, Server_members.user_id == current_user.id).first()

    if not is_member:
        raise HTTPException(status_code= 404, detail="Server membership not found")
    read_perm = "hear_voice" if target_channel.channel_type == "voice" else "read_messages"
    require_channel_perm(database, server, current_user.id, target_channel.id, read_perm, "You do not have permission to read messages.")

    base = database.query(Channel_messages).filter(Channel_messages.channel_id == channel_id)
    around_mode = False
    if around_id:
        target = base.filter(Channel_messages.id == around_id).first()
        if not target:
            raise HTTPException(status_code=404, detail="No message found")
        before = base.filter(Channel_messages.id < around_id).order_by(Channel_messages.timestamp.desc()).limit(12).all()
        after = base.filter(Channel_messages.id > around_id).order_by(Channel_messages.timestamp.asc()).limit(12).all()
        channel_history = list(reversed(before)) + [target] + after
        around_mode = True
    elif before_id:
        channel_history = base.filter(Channel_messages.id < before_id).order_by(Channel_messages.timestamp.desc()).limit(25).all()
    else:
        channel_history = base.order_by(Channel_messages.timestamp.desc()).limit(25).all()

    channel_history = drop_blocked_rows(database, current_user.id, channel_history)

    sender_ids = list({message.sender_id for message in channel_history})
    accounts = database.query(UserInfo).filter(UserInfo.id.in_(sender_ids)).all()
    username_lookup = {account.id: account.username for account in accounts}
    faces = avatar_lookup(accounts)
    reaction_map = reactions_for_messages(database, "channel", [message.id for message in channel_history], current_user.id)
    mention_meta = decorate_history(database, "channel", channel_history, current_user.id)
    reply_map = reply_map_for(database, Channel_messages, channel_history)
    from app.routers.roles import name_color_roles_by_user, nicknames_for_users
    name_map = name_color_roles_by_user(database, server.id, sender_ids)
    nick_map = nicknames_for_users(database, server.id, sender_ids)

    message_history = []
    for index, message in enumerate(channel_history):
        hook_name = getattr(message, "webhook_name", None) or ""
        is_hook = bool(getattr(message, "webhook_id", None) or hook_name)
        message_history.append({
            "id": message.id,
            "sender_id": message.sender_id,
            "username": hook_name if is_hook else ("" if message.sender_id == None else username_lookup.get(message.sender_id, "")),
            "nickname": "" if is_hook else nick_map.get(message.sender_id, ""),
            "content": message.content,
            "attachment": attachment_public(message.attachment),
            "timestamp": str(message.timestamp),
            "edited": bool(message.edited),
            "reactions": reaction_map.get(message.id, []),
            "mentioned": mention_meta[index]["mentioned"],
            "mention_users": mention_meta[index]["mention_users"],
            "mention_roles": mention_meta[index]["mention_roles"],
            "reply_to": reply_map.get(message.reply_to_id) if message.reply_to_id else None,
            "avatar": None if is_hook else faces.get(message.sender_id),
            "name_role": None if is_hook else name_map.get(message.sender_id),
            "is_webhook": is_hook,
            "webhook_id": getattr(message, "webhook_id", None),
            "webhook_name": hook_name,
        })

    if not around_mode:
        message_history.reverse()
    from app.site_moderation import mask_message_payloads
    mask_message_payloads(database, message_history)
    return {"server_name": server.name, "server_id": server.id, "channel_id": channel_id, "session_username": current_user.username, "messages": message_history}


@router.get("/get_channel_history/{channel_id}")
def get_channel_history(channel_id: int, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user), before_id: int = None, around_id: int = None):
    return channel_history_payload(database, current_user, channel_id, before_id, around_id)

@router.post("/create_category")
async def create_category(category_info: Category_create, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    server = require_server_member(database, category_info.server_id, current_user.id)
    require_server_perm(database, server, current_user.id, "manage_channels", "You do not have permission to manage channels.")
    
    highest_position = database.query(func.max(Server_categories.position)).filter(Server_categories.server_id == category_info.server_id).scalar()

    new_category = Server_categories(
        server_id = server.id,
        name = category_info.name,
        position = 100 if highest_position == None else highest_position + 100,
        is_private = category_info.is_private
    )
    database.add(new_category)
    database.flush()
    write_audit_log(database, server.id, current_user.id, "create_category", "category", new_category.id, {
        "name": new_category.name,
    })
    database.commit()
    database.refresh(new_category)
    payload = {
        "type": "category_created",
        "server_id": server.id,
        "category": {"id": new_category.id, "name": new_category.name, "position": new_category.position, "is_private": new_category.is_private, "channels": []}
    }
    await server_broadcast(server_id= server.id, payload= payload, database= database, exclude_user_id= current_user.id)
    return "success"

@router.post("/create_channel")
async def create_channel(channel_info: Channel_create, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    category = database.query(Server_categories).filter(Server_categories.id == channel_info.category_id).first()
    if not category:
        raise HTTPException (status_code= 404, detail= "Category not found")
    server = database.query(Servers).filter(Servers.id == category.server_id).first()
    require_server_perm(database, server, current_user.id, "manage_channels", "You do not have permission to manage channels.")
    if (channel_info.channel_type or "").lower() == "doc":
        raise HTTPException(status_code=404, detail="Channel type not found")

    highest_position = database.query(func.max(Server_channels.position)).filter(Server_channels.category_id == channel_info.category_id).scalar()

    new_channel = Server_channels(
        category_id = category.id,
        name = channel_info.name,
        channel_type = channel_info.channel_type,
        position = 100 if highest_position == None else highest_position + 100,
        is_private = channel_info.is_private,
        explicit = bool(channel_info.explicit)
    )
    database.add(new_channel)
    database.flush()
    write_audit_log(database, server.id, current_user.id, "create_channel", "channel", new_channel.id, {
        "name": new_channel.name,
        "channel_type": new_channel.channel_type,
    })
    database.commit()
    database.refresh(new_channel)
    payload = {
        "type": "channel_created",
        "server_id": server.id,
        "channel": {"channel_type": new_channel.channel_type, "id": new_channel.id, "name": new_channel.name, "position": new_channel.position, "is_private": new_channel.is_private, "topic": "", "slowmode": 0, "user_limit": int(getattr(new_channel, "user_limit", 10) or 10), "explicit": bool(getattr(new_channel, "explicit", False)), "category_id": new_channel.category_id}
    }
    await server_broadcast(server_id= server.id, payload= payload, database= database, exclude_user_id= current_user.id)
    return "success"

def gap_insert_position(neighbor_positions, insert_index):
    n = len(neighbor_positions)
    if n == 0:
        return 100, False
    if insert_index <= 0:
        after = int(neighbor_positions[0] or 0)
        candidate = after - 100
        if candidate < 1:
            return None, True
        return candidate, False
    if insert_index >= n:
        before = int(neighbor_positions[-1] or 0)
        return before + 100, False
    before = int(neighbor_positions[insert_index - 1] or 0)
    after = int(neighbor_positions[insert_index] or 0)
    mid = (before + after) // 2
    if mid <= before or mid >= after:
        return None, True
    return mid, False

def repack_row_positions(rows):
    for index, row in enumerate(rows):
        row.position = (index + 1) * 100

def insert_index_for_before(ordered_ids, before_id):
    if before_id is None:
        return len(ordered_ids)
    try:
        return ordered_ids.index(before_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Drop target not found")

@router.post("/reorder_server_rail")
def reorder_server_rail(body: Reorder_server_rail, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    memberships = (
        database.query(Server_members)
        .filter(Server_members.user_id == current_user.id)
        .order_by(Server_members.position, Server_members.id)
        .all()
    )
    moved = next((row for row in memberships if row.server_id == body.server_id), None)
    if not moved:
        raise HTTPException(status_code=404, detail="Server membership not found")
    if body.before_server_id == body.server_id:
        raise HTTPException(status_code=400, detail="Invalid drop target")
    others = [row for row in memberships if row.server_id != body.server_id]
    insert_at = insert_index_for_before([row.server_id for row in others], body.before_server_id)
    position, need_repack = gap_insert_position([row.position for row in others], insert_at)
    if need_repack or position is None:
        ordered = others[:insert_at] + [moved] + others[insert_at:]
        repack_row_positions(ordered)
    else:
        moved.position = position
    database.commit()
    refreshed = (
        database.query(Server_members)
        .filter(Server_members.user_id == current_user.id)
        .order_by(Server_members.position, Server_members.id)
        .all()
    )
    return {
        "servers": [{"id": row.server_id, "position": int(row.position or 0)} for row in refreshed]
    }

@router.post("/reorder_category")
async def reorder_category(body: Reorder_category, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    category = database.query(Server_categories).filter(Server_categories.id == body.category_id).first()
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")
    server = require_server_member(database, category.server_id, current_user.id)
    require_server_perm(database, server, current_user.id, "manage_channels", "You do not have permission to manage channels.")
    if body.before_category_id == body.category_id:
        raise HTTPException(status_code=400, detail="Invalid drop target")
    categories = (
        database.query(Server_categories)
        .filter(Server_categories.server_id == server.id)
        .order_by(Server_categories.position, Server_categories.id)
        .all()
    )
    moved = next((row for row in categories if row.id == body.category_id), None)
    if not moved:
        raise HTTPException(status_code=404, detail="Category not found")
    others = [row for row in categories if row.id != body.category_id]
    if body.before_category_id is not None:
        target = next((row for row in others if row.id == body.before_category_id), None)
        if not target:
            raise HTTPException(status_code=404, detail="Drop target not found")
    insert_at = insert_index_for_before([row.id for row in others], body.before_category_id)
    position, need_repack = gap_insert_position([row.position for row in others], insert_at)
    if need_repack or position is None:
        ordered = others[:insert_at] + [moved] + others[insert_at:]
        repack_row_positions(ordered)
    else:
        moved.position = position
    database.commit()
    refreshed = (
        database.query(Server_categories)
        .filter(Server_categories.server_id == server.id)
        .order_by(Server_categories.position, Server_categories.id)
        .all()
    )
    payload = {
        "type": "categories_reordered",
        "server_id": server.id,
        "categories": [{"id": row.id, "position": int(row.position or 0)} for row in refreshed],
    }
    await server_broadcast(server_id=server.id, payload=payload, database=database, exclude_user_id=current_user.id)
    return payload

@router.post("/reorder_channel")
async def reorder_channel(body: Reorder_channel, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    channel = database.query(Server_channels).filter(Server_channels.id == body.channel_id).first()
    if not channel:
        raise HTTPException(status_code=404, detail="Channel not found")
    source_category = database.query(Server_categories).filter(Server_categories.id == channel.category_id).first()
    if not source_category:
        raise HTTPException(status_code=404, detail="Category not found")
    target_category = database.query(Server_categories).filter(Server_categories.id == body.category_id).first()
    if not target_category:
        raise HTTPException(status_code=404, detail="Category not found")
    if source_category.server_id != target_category.server_id:
        raise HTTPException(status_code=400, detail="Categories must be in the same server")
    server = require_server_member(database, target_category.server_id, current_user.id)
    require_server_perm(database, server, current_user.id, "manage_channels", "You do not have permission to manage channels.")
    if body.before_channel_id == body.channel_id:
        raise HTTPException(status_code=400, detail="Invalid drop target")

    old_category_id = channel.category_id
    siblings = (
        database.query(Server_channels)
        .filter(Server_channels.category_id == target_category.id)
        .order_by(Server_channels.position, Server_channels.id)
        .all()
    )
    others = [row for row in siblings if row.id != body.channel_id]
    if body.before_channel_id is not None:
        target = next((row for row in others if row.id == body.before_channel_id), None)
        if not target:
            raise HTTPException(status_code=404, detail="Drop target not found")
    insert_at = insert_index_for_before([row.id for row in others], body.before_channel_id)
    channel.category_id = target_category.id
    position, need_repack = gap_insert_position([row.position for row in others], insert_at)
    if need_repack or position is None:
        ordered = others[:insert_at] + [channel] + others[insert_at:]
        repack_row_positions(ordered)
    else:
        channel.position = position
    database.commit()

    touched_ids = {old_category_id, target_category.id}
    channels_out = []
    for category_id in touched_ids:
        rows = (
            database.query(Server_channels)
            .filter(Server_channels.category_id == category_id)
            .order_by(Server_channels.position, Server_channels.id)
            .all()
        )
        for row in rows:
            channels_out.append({
                "id": row.id,
                "category_id": row.category_id,
                "position": int(row.position or 0),
            })
    payload = {
        "type": "channels_reordered",
        "server_id": server.id,
        "channels": channels_out,
    }
    await server_broadcast(server_id=server.id, payload=payload, database=database, exclude_user_id=current_user.id)
    return payload

def purge_channel_contents(database, channel):
    messages = database.query(Channel_messages).filter(Channel_messages.channel_id == channel.id).all()
    for message in messages:
        clear_reactions(database, "channel", message.id)
        clear_pins(database, "channel", message.id)
        clear_mentions(database, "channel", message.id)
        delete_attachment(message.attachment)
        database.delete(message)
    database.query(Server_channel_role_perms).filter(Server_channel_role_perms.channel_id == channel.id).delete(synchronize_session=False)
    database.query(Channel_last_viewed).filter(Channel_last_viewed.channel_id == channel.id).delete()
    database.query(Server_notifications).filter(Server_notifications.channel_id == channel.id).delete(synchronize_session=False)
    database.query(Message_pin).filter(
        Message_pin.scope_kind == "channel",
        Message_pin.scope_id == channel.id,
    ).delete(synchronize_session=False)

    posts = database.query(Announcement_post).filter(Announcement_post.channel_id == channel.id).all()
    for post in posts:
        comments = database.query(Announcement_comment).filter(Announcement_comment.post_id == post.id).all()
        for comment in comments:
            clear_reactions(database, "comment", comment.id)
            clear_pins(database, "comment", comment.id)
            clear_mentions(database, "comment", comment.id)
            database.delete(comment)
        clear_reactions(database, "announcement", post.id)
        clear_pins(database, "announcement", post.id)
        clear_mentions(database, "announcement", post.id)
        if not getattr(post, "followed_from_id", None):
            delete_attachment(post.attachment)
        database.delete(post)
    database.query(Channel_follow).filter(or_(Channel_follow.source_channel_id == channel.id, Channel_follow.dest_channel_id == channel.id)).delete(synchronize_session=False)

    forum_posts = database.query(Forum_post).filter(Forum_post.channel_id == channel.id).all()
    for post in forum_posts:
        thread_messages = database.query(Forum_messages).filter(Forum_messages.post_id == post.id).all()
        for message in thread_messages:
            clear_reactions(database, "forum", message.id)
            clear_pins(database, "forum", message.id)
            clear_mentions(database, "forum", message.id)
            delete_attachment(message.attachment)
            database.delete(message)
        clear_reactions(database, "forum_post", post.id)
        clear_pins(database, "forum_post", post.id)
        clear_mentions(database, "forum_post", post.id)
        delete_attachment(post.attachment)
        database.delete(post)

    list_items = database.query(List_item).filter(List_item.channel_id == channel.id).all()
    for item in list_items:
        database.query(List_check).filter(List_check.item_id == item.id).delete(synchronize_session=False)
        database.query(List_thread_message).filter(List_thread_message.item_id == item.id).delete(synchronize_session=False)
        database.delete(item)

    event_ids = [row.id for row in database.query(Calendar_event.id).filter(Calendar_event.channel_id == channel.id).all()]
    if event_ids:
        database.query(Calendar_event_rsvp).filter(Calendar_event_rsvp.event_id.in_(event_ids)).delete(synchronize_session=False)
        database.query(Calendar_event_comment).filter(Calendar_event_comment.event_id.in_(event_ids)).delete(synchronize_session=False)
        for event_id in event_ids:
            clear_reactions(database, "calendar_event", event_id)
    database.query(Calendar_event).filter(Calendar_event.channel_id == channel.id).delete(synchronize_session=False)
    database.query(Schedule_block).filter(Schedule_block.channel_id == channel.id).delete(synchronize_session=False)
    database.query(Doc_entry).filter(Doc_entry.channel_id == channel.id).delete(synchronize_session=False)
    media_ids = [row.id for row in database.query(Media_item.id).filter(Media_item.channel_id == channel.id).all()]
    if media_ids:
        media_comments = database.query(Media_comment).filter(Media_comment.item_id.in_(media_ids)).all()
        for comment in media_comments:
            clear_reactions(database, "media_comment", comment.id)
            clear_pins(database, "media_comment", comment.id)
            clear_mentions(database, "media_comment", comment.id)
            database.delete(comment)
    database.query(Media_item).filter(Media_item.channel_id == channel.id).delete(synchronize_session=False)

    page = database.query(Doc_page).filter(Doc_page.channel_id == channel.id).first()
    if page:
        database.delete(page)

    clear_channel_mentions(database, channel.id)
    database.delete(channel)

@router.post("/update_channel")
async def update_channel(body: Channel_update, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    channel = database.query(Server_channels).filter(Server_channels.id == body.channel_id).first()
    if not channel:
        raise HTTPException(status_code=404, detail="Channel not found")
    category = database.query(Server_categories).filter(Server_categories.id == channel.category_id).first()
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")
    server = require_server_member(database, category.server_id, current_user.id)
    require_channel_perm(database, server, current_user.id, channel.id, "manage_channels", "You do not have permission to manage this channel.")
    if body.name is None and body.is_private is None and body.topic is None and body.slowmode is None and body.user_limit is None and body.explicit is None:
        raise HTTPException(status_code=400, detail="Nothing to update")
    changes = []
    if body.name is not None:
        name = (body.name or "").strip()
        if not name:
            raise HTTPException(status_code=400, detail="Channel name is required")
        if len(name) > 100:
            name = name[:100]
        if name != (channel.name or ""):
            changes.append({"key": "name", "from": channel.name or "", "to": name})
            channel.name = name
    if body.is_private is not None:
        private = bool(body.is_private)
        if private != bool(channel.is_private):
            changes.append({"key": "private", "from": "Yes" if channel.is_private else "No", "to": "Yes" if private else "No"})
            channel.is_private = private
    if body.topic is not None:
        topic = (body.topic or "").strip()
        if len(topic) > 1024:
            topic = topic[:1024]
        next_topic = topic or None
        if (channel.topic or None) != next_topic:
            changes.append({"key": "topic", "from": channel.topic or "", "to": topic})
            channel.topic = next_topic
    if body.slowmode is not None:
        slowmode = normalize_slowmode(body.slowmode)
        if int(getattr(channel, "slowmode", 0) or 0) != int(slowmode or 0):
            changes.append({"key": "slowmode", "from": str(int(getattr(channel, "slowmode", 0) or 0)), "to": str(int(slowmode or 0))})
            channel.slowmode = slowmode
    if body.user_limit is not None:
        if channel.channel_type != "voice":
            raise HTTPException(status_code=400, detail="Only a voice channel has a user limit.")
        from app.routers.voice import normalize_voice_limit
        limit = normalize_voice_limit(body.user_limit)
        if int(getattr(channel, "user_limit", 10) or 10) != int(limit or 0):
            changes.append({"key": "user limit", "from": str(int(getattr(channel, "user_limit", 10) or 10)), "to": str(int(limit or 0))})
            channel.user_limit = limit
    if body.explicit is not None:
        explicit = bool(body.explicit)
        if bool(getattr(channel, "explicit", False)) != explicit:
            changes.append({"key": "explicit", "from": "Yes" if getattr(channel, "explicit", False) else "No", "to": "Yes" if explicit else "No"})
            channel.explicit = explicit
    if changes:
        write_audit_log(database, server.id, current_user.id, "update_channel", "channel", channel.id, {
            "name": channel.name,
            "changes": changes,
        })
    database.commit()
    database.refresh(channel)
    payload = {
        "type": "channel_updated",
        "server_id": server.id,
        "channel": {
            "id": channel.id,
            "name": channel.name,
            "channel_type": channel.channel_type,
            "position": channel.position,
            "is_private": bool(channel.is_private),
            "topic": getattr(channel, "topic", None) or "",
            "slowmode": int(getattr(channel, "slowmode", 0) or 0),
            "user_limit": int(getattr(channel, "user_limit", 10) or 10),
            "explicit": bool(getattr(channel, "explicit", False)),
            "category_id": channel.category_id,
        },
    }
    await server_broadcast(server_id=server.id, payload=payload, database=database, exclude_user_id=current_user.id)
    return payload

@router.post("/update_category")
async def update_category(body: Category_update, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    category = database.query(Server_categories).filter(Server_categories.id == body.category_id).first()
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")
    server = require_server_member(database, category.server_id, current_user.id)
    require_server_perm(database, server, current_user.id, "manage_channels", "You do not have permission to manage channels.")
    if body.name is None and body.is_private is None:
        raise HTTPException(status_code=400, detail="Nothing to update")
    changes = []
    if body.name is not None:
        name = (body.name or "").strip()
        if not name:
            raise HTTPException(status_code=400, detail="Category name is required")
        if len(name) > 100:
            name = name[:100]
        if name != (category.name or ""):
            changes.append({"key": "name", "from": category.name or "", "to": name})
            category.name = name
    if body.is_private is not None:
        private = bool(body.is_private)
        if private != bool(category.is_private):
            changes.append({"key": "private", "from": "Yes" if category.is_private else "No", "to": "Yes" if private else "No"})
            category.is_private = private
    if changes:
        write_audit_log(database, server.id, current_user.id, "update_category", "category", category.id, {
            "name": category.name,
            "changes": changes,
        })
    database.commit()
    database.refresh(category)
    payload = {
        "type": "category_updated",
        "server_id": server.id,
        "category": {
            "id": category.id,
            "name": category.name,
            "position": category.position,
            "is_private": bool(category.is_private),
        },
    }
    await server_broadcast(server_id=server.id, payload=payload, database=database, exclude_user_id=current_user.id)
    return payload

@router.post("/delete_channel/{channel_id}")
async def delete_channel(channel_id: int, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    channel = database.query(Server_channels).filter(Server_channels.id == channel_id).first()
    if not channel:
        raise HTTPException(status_code=404, detail="Channel not found")

    category = database.query(Server_categories).filter(Server_categories.id == channel.category_id).first()
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")
    server = database.query(Servers).filter(Servers.id == category.server_id).first()
    require_server_perm(database, server, current_user.id, "manage_channels", "You do not have permission to manage channels.")

    write_audit_log(database, server.id, current_user.id, "delete_channel", "channel", channel.id, {
        "name": channel.name,
        "channel_type": channel.channel_type,
        "category_id": category.id
    })
    category_id = category.id
    purge_channel_contents(database, channel)
    database.commit()
    payload = {
        "type": "channel_deleted",
        "server_id": server.id,
        "category_id": category_id,
        "channel_id": channel_id
    }
    await server_broadcast(server_id= server.id, payload= payload, database= database, exclude_user_id= current_user.id)
    return {"channel_id": channel_id, "category_id": category_id}

@router.post("/delete_category/{category_id}")
async def delete_category(category_id: int, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    category = database.query(Server_categories).filter(Server_categories.id == category_id).first()
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")

    server = database.query(Servers).filter(Servers.id == category.server_id).first()
    require_server_perm(database, server, current_user.id, "manage_channels", "You do not have permission to manage channels.")

    channels = database.query(Server_channels).filter(Server_channels.category_id == category.id).all()
    channel_ids = [channel.id for channel in channels]
    write_audit_log(database, server.id, current_user.id, "delete_category", "category", category.id, {
        "name": category.name,
        "channel_ids": channel_ids
    })
    for channel in channels:
        purge_channel_contents(database, channel)
    database.query(Server_category_role_perms).filter(Server_category_role_perms.category_id == category.id).delete(synchronize_session=False)
    database.delete(category)
    database.commit()
    payload = {
        "type": "category_deleted",
        "server_id": server.id,
        "category_id": category_id,
        "channel_ids": channel_ids
    }
    await server_broadcast(server_id= server.id, payload= payload, database= database, exclude_user_id= current_user.id)
    return {"category_id": category_id, "channel_ids": channel_ids}

@router.post("/leave_server/{server_id}")
async def leave_server(server_id: str, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    server = database.query(Servers).filter(Servers.id == server_id).first()
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    if server.owner_id == current_user.id:
        raise HTTPException(status_code=403, detail="Owner cannot leave the server")

    membership = database.query(Server_members).filter(Server_members.server_id == server_id, Server_members.user_id == current_user.id).first()
    if not membership:
        raise HTTPException(status_code=404, detail="Server membership not found")

    category = database.query(Server_categories).filter(Server_categories.server_id == server_id).order_by(Server_categories.position).first()
    channel = None
    if category:
        channel = database.query(Server_channels).filter(Server_channels.category_id == category.id).order_by(Server_channels.position).first()
    if channel:
        leave_message = Channel_messages(
            sender_id = None,
            channel_id = channel.id,
            content = f"{current_user.username} has left the server"
        )
        database.add(leave_message)

    write_audit_log(database, server_id, current_user.id, "member_left", "member", current_user.id, {
        "username": current_user.username,
    })
    database.delete(membership)
    database.commit()
    await server_broadcast(server_id= server_id, payload= {
        "type": "member_left",
        "scope": "server",
        "scope_id": server_id,
        "user_id": current_user.id
    }, database= database, exclude_user_id= current_user.id)
    return {"server_id": server_id}


@router.post("/transfer_server_owner")
async def transfer_server_owner(body: Server_transfer, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    server = database.query(Servers).filter(Servers.id == body.server_id).first()
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    if server.owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the server owner can transfer this server.")
    if body.user_id == current_user.id:
        raise HTTPException(status_code=400, detail="You already own this server.")
    member = database.query(Server_members).filter(
        Server_members.server_id == server.id,
        Server_members.user_id == body.user_id,
    ).first()
    if not member:
        raise HTTPException(status_code=404, detail="That person is not in this server.")
    target = database.query(UserInfo).filter(UserInfo.id == body.user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="That person is not in this server.")
    server.owner_id = target.id
    write_audit_log(database, server.id, current_user.id, "transfer_owner", "member", target.id, {
        "username": target.username,
        "from_username": current_user.username,
    })
    database.commit()
    await server_broadcast(
        server_id=server.id,
        payload={"type": "server_owner_updated", "server_id": server.id, "owner_id": target.id},
        database=database,
        exclude_user_id=current_user.id,
    )
    return {"ok": True, "server_id": server.id, "owner_id": target.id}


@router.post("/delete_server")
async def delete_server(body: Server_delete, database: Session = Depends(get_db), current_user: UserInfo = Depends(get_current_user)):
    server = database.query(Servers).filter(Servers.id == body.server_id).first()
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    if server.owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the server owner can delete this server.")
    typed = (body.confirm_name or "").strip()
    if typed != (server.name or ""):
        raise HTTPException(status_code=400, detail="Type the full server name to confirm.")

    server_id = server.id
    member_ids = [
        row.user_id
        for row in database.query(Server_members).filter(Server_members.server_id == server_id).all()
        if row.user_id != current_user.id
    ]
    from app.site_moderation import wipe_owned_server
    wipe_owned_server(database, server)
    database.commit()

    payload = {
        "type": "server_deleted",
        "server_id": server_id,
    }
    for uid in member_ids:
        from app.routers.deletion import notify_user
        await notify_user(uid, payload)
    return {"ok": True, "server_id": server_id}
