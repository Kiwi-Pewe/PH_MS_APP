# FastAPI app entry point — routers live in app/routers (one file per subject).
from pathlib import Path
from fastapi import FastAPI, Depends, WebSocket, WebSocketDisconnect, HTTPException, Cookie, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException
from sqlalchemy.orm import Session
from app.models import Parties, Party_members, Servers, Server_members, Server_categories, Server_channels, Forum_post, Message, Party_messages, Channel_messages, Forum_messages
from app.schemas import Attachment_in, Message_schema, Party_message_schema, Server_message, Forum_message_create
from app.database import get_db, Base, engine, ensure_attachment_columns, ensure_deletion_columns, ensure_edited_columns, ensure_reply_columns, ensure_account_columns, ensure_server_columns, ensure_channel_columns, ensure_invite_columns, ensure_list_columns, ensure_calendar_columns, ensure_schedule_columns, ensure_role_columns, ensure_moderation_columns, ensure_forum_columns, ensure_doc_columns, ensure_feedback_columns, ensure_feed_alert_columns, ensure_dm_request_columns, ensure_conversation_mute_columns, ensure_party_icon_column, ensure_party_option_columns, ensure_community_columns, ensure_webhook_columns, ensure_connection_columns, ensure_news_tables, ensure_automod_tables, ensure_community_policy_tables, ensure_site_rules_tables, ensure_kofi_tables, ensure_gif_tables, ensure_sticker_tables, ensure_profile_vote_tables, ensure_load_indexes
from app.auth import validate_session
from app.r2 import attachment_public
from app.routers import account, boot, messages, friends, parties, servers, invites, announcements, forums, docs, embeds, uploads, deletion, editing, reactions, mentions, messaging_settings, appearance, accessibility, language_time, profile, roles, mini_profiles, moderation, feedback, admin, emojis, notify_prefs, audit, feed, pins, search, lists, calendar, doc_entries, media_items, schedule, voice, connections, youtube_link, channel_follows, communities, webhooks, news, kofi, gifs, stickers
from app import automod, community_policy, site_rules
from pydantic import ValidationError
from app.routers.realtime import active_connections, drop_profile_chat_viewer, heartbeat, notify_presence, notify_status_line, presence_status, remember_presence_choice, safe_send_json, set_user_presence, set_viewer_focus, unwatch_profile_chat, watch_profile_chat
from app.routers.messages import send_message
from app.routers.parties import message_party, leave_party
from app.routers.servers import message_server_channel
from app.routers.forums import send_forum_message
from app.routers.docs import release_doc_locks
from app.routers.voice import drop_voice_user, fanout_voice, notify_watchers, relay_voice_signal, relay_voice_speaking, set_voice_share, set_voice_watch
from app.routers.invites import check_invites, release_temporary_members
from app.routers.connections import check_steam_playing
from app.routers.admin import sweep_completed_feedback
from app.routers.news import sweep_news_broadcasts
from app.routers.mentions import mentioned_user_ids, mentioned_sources, mention_allowed, mention_user_map, mention_role_map, live_reply_to
from app.routers.deletion import sweep_pending_deletes
from app.routers.typing import relay_typing
from app.routers.profile import STATUS_MAX, clip_text, public_avatar, public_display_name
from app.routers.community_posts import router as community_posts_router
from app.routers.community_rooms import router as community_rooms_router, save_community_room_message, fanout_room_message
from app.routers.community_phone import router as community_phone_router, save_community_phone_message, fanout_phone_message

import asyncio

def ws_attachment(data):
    raw = data.get("attachment")
    if not raw:
        return None
    try:
        return Attachment_in.model_validate(raw)
    except ValidationError:
        raise HTTPException(status_code=400, detail="Invalid attachment")


app = FastAPI()
Base.metadata.create_all(engine)
ensure_attachment_columns()
ensure_deletion_columns()
ensure_edited_columns()
ensure_reply_columns()
ensure_account_columns()
ensure_server_columns()
ensure_channel_columns()
ensure_invite_columns()
ensure_list_columns()
ensure_calendar_columns()
ensure_schedule_columns()
ensure_role_columns()
ensure_moderation_columns()
ensure_forum_columns()
ensure_doc_columns()
ensure_feedback_columns()
ensure_feed_alert_columns()
ensure_dm_request_columns()
ensure_conversation_mute_columns()
ensure_party_icon_column()
ensure_party_option_columns()
ensure_community_columns()
ensure_webhook_columns()
ensure_connection_columns()
ensure_news_tables()
ensure_automod_tables()
ensure_community_policy_tables()
ensure_site_rules_tables()
ensure_kofi_tables()
ensure_gif_tables()
ensure_sticker_tables()
ensure_profile_vote_tables()
ensure_load_indexes()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://oneira.cc"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/static", StaticFiles(directory="frontend", html=True), name="frontend")

app.include_router(account.router)
app.include_router(boot.router)
app.include_router(messaging_settings.router)
app.include_router(appearance.router)
app.include_router(accessibility.router)
app.include_router(language_time.router)
app.include_router(profile.router)
app.include_router(messages.router)
app.include_router(friends.router)
app.include_router(parties.router)
app.include_router(servers.router)
app.include_router(communities.router)
app.include_router(community_posts_router)
app.include_router(community_rooms_router)
app.include_router(community_phone_router)
app.include_router(roles.router)
app.include_router(mini_profiles.router)
app.include_router(moderation.router)
app.include_router(invites.router)
app.include_router(emojis.router)
app.include_router(stickers.router)
app.include_router(notify_prefs.router)
app.include_router(audit.router)
app.include_router(feed.router)
app.include_router(announcements.router)
app.include_router(channel_follows.router)
app.include_router(webhooks.router)
app.include_router(forums.router)
app.include_router(docs.router)
app.include_router(feedback.router)
app.include_router(admin.router)
app.include_router(news.router)
app.include_router(kofi.router)
app.include_router(gifs.router)
app.include_router(automod.router)
app.include_router(community_policy.router)
app.include_router(site_rules.router)
app.include_router(embeds.router)
app.include_router(uploads.router)
app.include_router(deletion.router)
app.include_router(editing.router)
app.include_router(reactions.router)
app.include_router(mentions.router)
app.include_router(pins.router)
app.include_router(search.router)
app.include_router(lists.router)
app.include_router(calendar.router)
app.include_router(schedule.router)
app.include_router(doc_entries.router)
app.include_router(media_items.router)
app.include_router(voice.router)
app.include_router(connections.router)
app.include_router(youtube_link.router)

@app.on_event("startup")
async def interval_tasks():
    asyncio.create_task(check_invites())
    asyncio.create_task(check_steam_playing())
    asyncio.create_task(sweep_pending_deletes())
    asyncio.create_task(sweep_completed_feedback())
    asyncio.create_task(sweep_news_broadcasts())

@app.websocket("/ws")
async def connect_user(socket: WebSocket, session_id: str = Cookie(None), database: Session = Depends(get_db)):

    current_user = validate_session(session_id, database)
    if not current_user:
        await socket.close(code=1008)
        return

    await socket.accept()
    was_online = current_user.id in active_connections
    active_connections[current_user.id] = socket
    own_mode = remember_presence_choice(current_user)
    await safe_send_json(socket, {"type": "presence_self", "status": own_mode}, current_user.id)
    if not was_online:
        await notify_presence(database, current_user.id, presence_status(current_user.id))
    heartbeat_task = asyncio.create_task(heartbeat(socket))
    try:
        while True:
            data = await socket.receive_json()

            if data["type"] == "message":
                try:
                    new_message = Message_schema(
                    sender_id = current_user.id,
                    receiver_id = data["receiver_id"],
                    content= data.get("content") or "",
                    attachment= ws_attachment(data),
                    reply_to_id= data.get("reply_to_id"))
                    new_message = await send_message(message=new_message, database=database, current_user=current_user)
                except HTTPException as e:
                    await socket.send_json({"type": "error", "detail": e.detail, "temp_id": data.get("temp_id")})
                    continue

                await socket.send_json({
                    "type": "message_ack",
                    "kind": "dm",
                    "id": new_message.id,
                    "temp_id": data.get("temp_id"),
                })
                await safe_send_json(active_connections.get(data["receiver_id"]), {
                    "type": "message",
                    "id": new_message.id,
                    "username": current_user.username,
                    "display_name": public_display_name(current_user),
                    "status": clip_text(current_user.profile_status, STATUS_MAX).strip(),
                    "sender_id": current_user.id,
                    "content": data.get("content") or "",
                    "attachment": attachment_public(new_message.attachment),
                    "timestamp": str(new_message.timestamp),
                    "reply_to": live_reply_to(database, Message, new_message.reply_to_id),
                    "avatar": public_avatar(current_user),
                }, data["receiver_id"])
            elif data["type"] == "party_message":
                try:
                    new_party_message = Party_message_schema(
                    sender_id= current_user.id,
                    party_id= data["party_id"],
                    content= data.get("content") or "",
                    attachment= ws_attachment(data),
                    reply_to_id= data.get("reply_to_id"),
                    )
                    new_party_message = await message_party(party_msg= new_party_message,database=database, current_user=current_user)
                except HTTPException as e:
                    await socket.send_json({"type": "error", "detail": e.detail, "temp_id": data.get("temp_id")})
                    continue
                await socket.send_json({
                    "type": "message_ack",
                    "kind": "party",
                    "id": new_party_message.id,
                    "temp_id": data.get("temp_id"),
                })
                party_info = database.query(Parties).filter(Parties.id == data["party_id"]).first()
                all_members = database.query(Party_members).filter(Party_members.party_id == data["party_id"]).all()
                pinged_ids = mentioned_user_ids(database, "party", new_party_message.id)
                users_map = mention_user_map(database, new_party_message.content)
                reply_to = live_reply_to(database, Party_messages, new_party_message.reply_to_id)

                for member in all_members:
                    if member.user_id != current_user.id:
                        await safe_send_json(active_connections.get(member.user_id), {
                            "type": "party_message",
                            "id": new_party_message.id,
                            "party_name": party_info.party_name,
                            "party_id": data["party_id"],
                            "sender_id": current_user.id,
                            "username": current_user.username,
                            "content": new_party_message.content,
                            "attachment": attachment_public(new_party_message.attachment),
                            "timestamp": str(new_party_message.timestamp),
                            "mentioned": member.user_id in pinged_ids,
                            "mention_users": users_map,
                            "reply_to": reply_to,
                            "avatar": public_avatar(current_user)
                        }, member.user_id)
            elif data["type"] == "room_message":
                try:
                    room_message = save_community_room_message(
                        database,
                        current_user,
                        data.get("room_id"),
                        data.get("content") or "",
                        ws_attachment(data),
                        data.get("reply_to_id"),
                    )
                except HTTPException as e:
                    await socket.send_json({"type": "error", "detail": e.detail, "temp_id": data.get("temp_id")})
                    continue
                await socket.send_json({
                    "type": "message_ack",
                    "kind": "room",
                    "id": room_message.id,
                    "temp_id": data.get("temp_id"),
                })
                await fanout_room_message(database, room_message, current_user)
            elif data["type"] == "phone_message":
                try:
                    phone_message = save_community_phone_message(
                        database,
                        current_user,
                        data.get("content") or "",
                        ws_attachment(data),
                        data.get("reply_to_id"),
                    )
                except HTTPException as e:
                    await socket.send_json({"type": "error", "detail": e.detail, "temp_id": data.get("temp_id")})
                    continue
                await socket.send_json({
                    "type": "message_ack",
                    "kind": "phone",
                    "id": phone_message.id,
                    "temp_id": data.get("temp_id"),
                })
                await fanout_phone_message(database, phone_message, current_user)
            elif data["type"] == "leave_party":
                    
                try:
                    leave_notice = await leave_party(party_id= data["party_id"], database= database, current_user= current_user)
                except HTTPException as e:
                    await socket.send_json({"type": "error", "detail": e.detail, "temp_id": data.get("temp_id")})
                    continue
                remaining_members = database.query(Party_members).filter(Party_members.party_id == data["party_id"]).all()

                if remaining_members:
                    party_info = database.query(Parties).filter(Parties.id == data["party_id"]).first()
                    account_ids = list({member.user_id for member in remaining_members})

                    for id in account_ids:
                        await safe_send_json(active_connections.get(id), {
                            "type": "party_message",
                            "party_name": party_info.party_name,
                            "party_id": data["party_id"],
                            "sender_id": None,
                            "username": "",
                            "content": leave_notice["message"].content,
                            "timestamp": str(leave_notice["message"].timestamp)
                        }, id)
            elif data["type"] == "channel_message":
                try:
                    new_server_msg = Server_message(
                    sender_id= current_user.id,
                    channel_id= data["channel_id"],
                    content = data.get("content") or "",
                    attachment= ws_attachment(data),
                    reply_to_id= data.get("reply_to_id"),
                    )
                    new_server_msg = await message_server_channel(server_msg= new_server_msg, database=database, current_user=current_user)
                except HTTPException as e:
                    await socket.send_json({"type": "error", "detail": e.detail, "temp_id": data.get("temp_id")})
                    continue

                await socket.send_json({
                    "type": "message_ack",
                    "kind": "channel",
                    "id": new_server_msg.id,
                    "temp_id": data.get("temp_id"),
                })
                channel = database.query(Server_channels).filter(Server_channels.id == data["channel_id"]).first()
                category = database.query(Server_categories).filter(Server_categories.id == channel.category_id).first()
                server = database.query(Servers).filter(Servers.id == category.server_id).first()

                all_members = database.query(Server_members).filter(Server_members.server_id == server.id).all()
                pinged_ids = mentioned_sources(database, "channel", new_server_msg.id)
                users_map = mention_user_map(database, new_server_msg.content)
                roles_map = mention_role_map(database, new_server_msg.content)
                reply_to = live_reply_to(database, Channel_messages, new_server_msg.reply_to_id)
                from app.routers.roles import name_color_role_for_user
                name_role = name_color_role_for_user(database, server.id, current_user.id)
                sender_nick = ""
                for row in all_members:
                    if row.user_id == current_user.id:
                        sender_nick = (getattr(row, "nickname", None) or "").strip()
                        break
                for member in all_members:
                    if member.user_id != current_user.id:
                        await safe_send_json(active_connections.get(member.user_id), {
                            "type": "channel_message",
                            "id": new_server_msg.id,
                            "server_id": server.id,
                            "channel_id": channel.id,
                            "sender_id": current_user.id,
                            "username": current_user.username,
                            "nickname": sender_nick,
                            "content": new_server_msg.content,
                            "attachment": attachment_public(new_server_msg.attachment),
                            "timestamp": str(new_server_msg.timestamp),
                            "mentioned": member.user_id in pinged_ids and mention_allowed(database, server, channel.id, member.user_id, pinged_ids.get(member.user_id)),
                            "mention_users": users_map,
                            "mention_roles": roles_map,
                            "reply_to": reply_to,
                            "avatar": public_avatar(current_user),
                            "name_role": name_role,
                        }, member.user_id)
            elif data["type"] == "forum_message":
                try:
                    new_forum_msg = Forum_message_create(
                    post_id = data["post_id"],
                    content = data.get("content") or "",
                    attachment= ws_attachment(data),
                    reply_to_id= data.get("reply_to_id"),
                    )
                    new_forum_msg = await send_forum_message(forum_message= new_forum_msg, database=database, current_user=current_user)
                except HTTPException as e:
                    await socket.send_json({"type": "error", "detail": e.detail, "temp_id": data.get("temp_id")})
                    continue

                await socket.send_json({
                    "type": "message_ack",
                    "kind": "forum",
                    "id": new_forum_msg["id"],
                    "temp_id": data.get("temp_id"),
                })
                post = database.query(Forum_post).filter(Forum_post.id == data["post_id"]).first()
                channel = database.query(Server_channels).filter(Server_channels.id == post.channel_id).first()
                category = database.query(Server_categories).filter(Server_categories.id == channel.category_id).first()
                server = database.query(Servers).filter(Servers.id == category.server_id).first()

                all_members = database.query(Server_members).filter(Server_members.server_id == server.id).all()
                pinged_ids = mentioned_sources(database, "forum", new_forum_msg["id"])
                users_map = mention_user_map(database, new_forum_msg.get("content") or "")
                roles_map = mention_role_map(database, new_forum_msg.get("content") or "")
                from app.routers.roles import name_color_role_for_user
                name_role = name_color_role_for_user(database, server.id, current_user.id)
                sender_nick = ""
                for row in all_members:
                    if row.user_id == current_user.id:
                        sender_nick = (getattr(row, "nickname", None) or "").strip()
                        break
                for member in all_members:
                    if member.user_id != current_user.id:
                        await safe_send_json(active_connections.get(member.user_id), {
                            "type": "forum_message",
                            "post_id": post.id,
                            "channel_id": channel.id,
                            "server_id": server.id,
                            "id": new_forum_msg["id"],
                            "sender_id": current_user.id,
                            "username": current_user.username,
                            "nickname": sender_nick,
                            "content": new_forum_msg.get("content") or "",
                            "attachment": new_forum_msg.get("attachment"),
                            "timestamp": new_forum_msg["timestamp"],
                            "mentioned": member.user_id in pinged_ids and mention_allowed(database, server, channel.id, member.user_id, pinged_ids.get(member.user_id)),
                            "mention_users": users_map,
                            "mention_roles": roles_map,
                            "reply_to": new_forum_msg.get("reply_to"),
                            "avatar": public_avatar(current_user),
                            "name_role": name_role,
                        }, member.user_id)
            elif data["type"] == "typing":
                await relay_typing(data, current_user, database)
            elif data["type"] == "voice_signal":
                await relay_voice_signal(current_user.id, data.get("target_user_id"), data.get("payload") or {})
            elif data["type"] == "voice_speaking":
                await relay_voice_speaking(current_user.id, bool(data.get("speaking")))
            elif data["type"] == "voice_stream":
                voice_server_id = await set_voice_share(current_user.id, bool(data.get("sharing")))
                if voice_server_id:
                    await fanout_voice(database, voice_server_id)
            elif data["type"] == "voice_watch":
                await set_voice_watch(current_user.id, bool(data.get("watching")))
            elif data["type"] == "focus":
                raw = data.get("channel_id")
                try:
                    focused = int(raw) if raw else None
                except (TypeError, ValueError):
                    focused = None
                set_viewer_focus(current_user.id, focused)
            elif data["type"] == "status_line":
                database.refresh(current_user)
                await notify_status_line(
                    database,
                    current_user.id,
                    clip_text(current_user.profile_status, STATUS_MAX).strip(),
                )
            elif data["type"] == "presence":
                database.refresh(current_user)
                public = set_user_presence(database, current_user, data.get("status"))
                await notify_presence(database, current_user.id, public)
            elif data["type"] == "profile_chat_view":
                watch_profile_chat(data.get("owner_id"), current_user.id)
            elif data["type"] == "profile_chat_leave":
                unwatch_profile_chat(data.get("owner_id"), current_user.id)

    except WebSocketDisconnect:
        pass
    finally:
        heartbeat_task.cancel()
        try:
            await heartbeat_task
        except (asyncio.CancelledError, Exception):
            pass
        await release_doc_locks(current_user.id, database)
        left_voice, voice_notices = drop_voice_user(current_user.id)
        await notify_watchers(voice_notices)
        for voice_server_id in set(left_voice):
            await fanout_voice(database, voice_server_id)
        if active_connections.get(current_user.id) is socket:
            del active_connections[current_user.id]
            set_viewer_focus(current_user.id, None)
            drop_profile_chat_viewer(current_user.id)
            await notify_presence(database, current_user.id, "offline")
            asyncio.create_task(release_temporary_members(current_user.id))

FRONTEND_DIR = Path("frontend")
APP_HTML = FRONTEND_DIR / "main" / "app.html"
INVITE_HTML = FRONTEND_DIR / "invite.html"


@app.exception_handler(StarletteHTTPException)
async def html_app_fallback(request: Request, exc: StarletteHTTPException):
    if exc.status_code == 404 and request.method == "GET":
        accept = request.headers.get("accept") or ""
        leaf = request.url.path.rsplit("/", 1)[-1]
        if "text/html" in accept and "." not in leaf:
            target = INVITE_HTML if request.url.path.startswith("/invite") else APP_HTML
            if target.is_file():
                return FileResponse(target, headers={"Cache-Control": "no-store"})
    return JSONResponse({"detail": exc.detail}, status_code=exc.status_code)

app.mount("/", StaticFiles(directory="frontend", html=True), name="frontend_root")

