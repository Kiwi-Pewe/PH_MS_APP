function oneiraIsPhone() {
  return document.documentElement.classList.contains("oneira-phone");
}

function mobileHasMembersRail() {
  var grid = document.getElementById("main-grid");
  return !!(grid && grid.classList.contains("has-member-list"));
}

function mobileOnEventPage() {
  var page = document.getElementById("event-page");
  return !!(page && page.style.display === "flex");
}

function mobileHasRightDrawer() {
  return mobileOnEventPage() || mobileHasMembersRail();
}

function mobileFitViewport() {
  if (!oneiraIsPhone()) return;
  var icb = document.documentElement.clientHeight || 0;
  var vv = window.visualViewport;
  var vis = vv && vv.height ? vv.height : (window.innerHeight || icb);
  var h = vis;
  if (icb > 0) h = Math.min(h, icb);
  h = Math.round(h);
  if (h < 1) return;
  document.documentElement.style.setProperty("--oneira-vh", h + "px");
}

var mobileLeft = 0;
var mobileRight = 0;
var mobilePages = 0;
var mobileDrag = null;
var mobilePending = null;
var mobileLong = null;
var mobileTick = null;
var MOBILE_CLAIM = 12;
var MOBILE_COMMIT = 0.4;
var MOBILE_HOLD = 480;
var mobileHoldClickEat = false;

function mobileSet(which, value) {
  value = Math.max(0, Math.min(1, Number(value) || 0));
  if (which === "left") {
    mobileLeft = value;
    if (value < 0.5 && typeof mailTrayOpen !== "undefined" && mailTrayOpen && typeof closeMailTray === "function") closeMailTray();
  }
  if (which === "right") mobileRight = mobileHasRightDrawer() ? value : 0;
  if (which === "pages") mobilePages = value;
  if (mobileLeft < 0.02) mobilePages = 0;
  var onEvent = mobileOnEventPage();
  var root = document.documentElement;
  root.style.setProperty("--mobile-left", String(mobileLeft));
  root.style.setProperty("--mobile-right", String(mobileRight));
  root.style.setProperty("--mobile-pages", String(mobilePages));
  root.classList.toggle("oneira-phone-left", mobileLeft > 0.02);
  root.classList.toggle("oneira-phone-right", !onEvent && mobileRight > 0.02);
  root.classList.toggle("oneira-phone-event", onEvent);
  root.classList.toggle("oneira-phone-event-rail", onEvent && mobileRight > 0.02);
  root.classList.toggle("oneira-phone-pages", mobilePages > 0.02);
}

function syncMobileEventPage() {
  if (!oneiraIsPhone()) return;
  var on = mobileOnEventPage();
  var root = document.documentElement;
  var was = root.classList.contains("oneira-phone-event");
  if (on !== was) mobileSet("right", 0);
  else mobileSet("right", mobileRight);
}

function mobileCommitOpen(start, now) {
  var delta = now - start;
  if (delta > MOBILE_COMMIT) return true;
  if (delta < -MOBILE_COMMIT) return false;
  return start >= 0.5;
}

function mobileSettle(which, open) {
  if (which === "left" && open && typeof paintVoiceRails === "function") paintVoiceRails();
  var from = which === "left" ? mobileLeft : which === "right" ? mobileRight : mobilePages;
  var to = open ? 1 : 0;
  var start = performance.now();
  function step(now) {
    var t = Math.min(1, (now - start) / 180);
    var eased = 1 - (1 - t) * (1 - t);
    mobileSet(which, from + (to - from) * eased);
    if (t < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

function mobileCloseDrawers() {
  mobileSettle("pages", false);
  mobileSettle("left", false);
  mobileSettle("right", false);
}

function mobileControlOpen(el) {
  if (!el) return false;
  if (el.hidden) return false;
  if (el.style.display === "none") return false;
  return true;
}

function mobileClickOpenControl(id) {
  var el = document.getElementById(id);
  if (!mobileControlOpen(el)) return false;
  el.click();
  return true;
}

function mobileLeaveChannelSection() {
  if (typeof mobileSearchScreenOpen === "function" && mobileSearchScreenOpen()) {
    if (typeof closeMobileSearch === "function") closeMobileSearch();
    return true;
  }
  var overlay = document.getElementById("calendar-event-overlay");
  if (mobileControlOpen(overlay) && typeof closeCalendarEvent === "function") {
    closeCalendarEvent();
    return true;
  }
  var mediaForm = document.getElementById("media-channel-form");
  if (mobileControlOpen(mediaForm) && typeof closeMediaForm === "function") {
    closeMediaForm();
    return true;
  }
  var gate = document.getElementById("explicit-channel-gate");
  if (mobileControlOpen(gate) && typeof leaveExplicitChannel === "function") {
    leaveExplicitChannel();
    return true;
  }
  if (mobileClickOpenControl("forum-back-btn")) return true;
  if (mobileClickOpenControl("event-page-back")) return true;
  if (mobileClickOpenControl("doc-channel-back")) return true;
  if (mobileClickOpenControl("media-channel-back")) return true;
  return false;
}

function mobilePlaceBack() {
  if (mobilePages > 0.5 || mobileLeft > 0.5 || mobileRight > 0.5) {
    mobileCloseDrawers();
    return;
  }
  if (mobileLeaveChannelSection()) {
    syncMobilePlaceBar();
    return;
  }
  mobileSettle("left", true);
}

function paintMobilePlacePins(viewId) {
  var btn = document.getElementById("mobile-place-pins");
  if (!btn) return;
  var show = false;
  if (viewId === "view-chat") {
    show = openChatType === "dm" || openChatType === "party";
  } else if (viewId === "view-channel") {
    var type = typeof currentChannelType !== "undefined" ? String(currentChannelType || "") : "";
    show = !!type && type !== "voice" && type !== "scheduling" && type !== "media" && type !== "docs" && type !== "doc";
  }
  btn.hidden = !show;
}

function syncMobilePlaceBar() {
  if (!oneiraIsPhone()) return;
  var title = document.getElementById("mobile-place-title");
  var meta = document.getElementById("mobile-place-meta");
  if (!title) return;
  var view = document.querySelector(".main-view.active");
  var id = view ? view.id : "";
  var label = "Feed";
  var extra = "";
  if (id === "view-feed") label = "Feed";
  else if (id === "view-friends") label = "Friends";
  else if (id === "view-inventory") label = "Inventory";
  else if (id === "view-settings") label = "Settings";
  else if (id === "view-community") label = "Communities";
  else if (id === "view-news") label = "News";
  else if (id === "view-profile") {
    var owner = document.getElementById("profile-owner-label");
    label = (owner && owner.textContent.trim()) || "Profile";
  } else if (id === "view-chat") {
    var chat = document.getElementById("chat-header-title");
    label = (chat && chat.textContent.trim()) || "Chat";
    var chatDesc = document.getElementById("chat-header-desc");
    extra = chatDesc && !chatDesc.hidden ? String(chatDesc.textContent || "").trim() : "";
  } else if (id === "view-channel") {
    var chan = document.getElementById("channel-header-title");
    label = (chan && chan.textContent.trim()) || "Chat";
    var chanDesc = document.getElementById("channel-header-desc");
    extra = chanDesc && !chanDesc.hidden ? String(chanDesc.textContent || "").trim() : "";
  }
  title.textContent = label;
  if (meta) meta.textContent = extra;
  var bar = document.getElementById("mobile-place-bar");
  if (bar) bar.classList.toggle("has-place-meta", !!extra);
  paintMobilePlacePins(id);
  syncMobileEventPage();
  if (!mobileHasRightDrawer() && mobileRight > 0.02) mobileSettle("right", false);
  document.querySelectorAll("#mobile-pages-rail .mobile-page-btn").forEach(function (btn) {
    var page = btn.getAttribute("data-page");
    var top = document.querySelector('#topbar .tab[data-tab="' + page + '"]');
    btn.classList.toggle("active", !!(top && top.classList.contains("active")));
  });
  ["community-phone-tab-badge", "news-tab-badge"].forEach(function (idName) {
    var src = document.getElementById(idName);
    var dst = document.getElementById("mobile-" + idName);
    if (!src || !dst) return;
    dst.hidden = src.hidden;
    dst.textContent = src.textContent;
  });
}

function mobileOpenPage(page) {
  mobileCloseDrawers();
  if (page === "messages") {
    if (typeof goHome === "function") goHome();
    return;
  }
  if (page === "profile" && typeof openOwnProfile === "function") {
    openOwnProfile();
    return;
  }
  if (page === "settings" && typeof openSettings === "function") {
    openSettings();
    return;
  }
  if (page === "communities" && typeof openCommunities === "function") {
    openCommunities();
    return;
  }
  if (page === "news" && typeof openNews === "function") {
    openNews();
  }
}

function mobileFireContext(x, y, target) {
  if (!target) return;
  var ev = new MouseEvent("contextmenu", {
    bubbles: true,
    cancelable: true,
    view: window,
    clientX: x,
    clientY: y
  });
  target.dispatchEvent(ev);
  mobileHoldClickEat = true;
}

function mobileCancelDrawerClaim() {
  mobilePending = null;
  mobileDrag = null;
  mobileLong = null;
  if (mobileTick) {
    clearTimeout(mobileTick);
    mobileTick = null;
  }
}

function mobileSwipeLocked(target) {
  if (!target || !target.closest) return false;
  return !!target.closest("#calendar-event-overlay, #calendar-info-overlay, #media-channel-form, #emoji-picker, #mini-profile, #mini-profile-phone-handle, #mini-profile-phone-options, .identity-overlay, #explicit-channel-gate, #mail-tray, #mobile-search-screen, .settings-form-overlay, input, textarea, select");
}

function mobileSwipeLayer() {
  if (mobilePages > 0.5) return "pages";
  if (mobileLeft > 0.5) return "left";
  if (mobileRight > 0.5) return "right";
  return "main";
}

function mobileClaimKind(layer, dx) {
  if (layer === "pages") {
    if (dx < 0) return "pages-close";
    return "";
  }
  if (layer === "left") {
    if (dx > 0) return "pages-open";
    if (dx < 0) return "left-close";
    return "";
  }
  if (layer === "right") {
    if (dx > 0) return "right-close";
    return "";
  }
  if (dx > 0) return "left-open";
  if (dx < 0 && mobileHasRightDrawer()) return "right-open";
  return "";
}

function mobileOnStart(e) {
  if (!oneiraIsPhone() || e.touches.length !== 1) return;
  var t = e.touches[0];
  mobileDrag = null;
  if (mobileTick) {
    clearTimeout(mobileTick);
    mobileTick = null;
  }
  mobileLong = { x: t.clientX, y: t.clientY, at: Date.now(), target: e.target };
  mobileTick = setTimeout(function () {
    if (!mobileLong) return;
    mobileFireContext(mobileLong.x, mobileLong.y, mobileLong.target);
    mobileLong = null;
    mobilePending = null;
  }, MOBILE_HOLD);
  if (mobileSwipeLocked(e.target)) {
    mobilePending = null;
    return;
  }
  mobilePending = {
    layer: mobileSwipeLayer(),
    kind: null,
    x: t.clientX,
    y: t.clientY,
    left0: mobileLeft,
    right0: mobileRight,
    pages0: mobilePages
  };
}

function mobileOnMove(e) {
  if (!oneiraIsPhone()) return;
  var t = e.touches[0];
  if (!t) return;
  if (!mobileDrag && mobilePending) {
    var pdx = t.clientX - mobilePending.x;
    var pdy = t.clientY - mobilePending.y;
    if (Math.abs(pdx) >= MOBILE_CLAIM || Math.abs(pdy) >= MOBILE_CLAIM) {
      if (Math.abs(pdx) >= Math.abs(pdy)) {
        var kind = mobileClaimKind(mobilePending.layer, pdx);
        if (kind) {
          mobilePending.kind = kind;
          mobileDrag = mobilePending;
          mobilePending = null;
          mobileLong = null;
          if (mobileTick) {
            clearTimeout(mobileTick);
            mobileTick = null;
          }
        } else {
          mobilePending = null;
        }
      } else {
        mobilePending = null;
      }
    }
  }
  if (!mobileDrag) {
    if (mobileLong) {
      if (Math.abs(t.clientX - mobileLong.x) > 10 || Math.abs(t.clientY - mobileLong.y) > 10) {
        mobileLong = null;
        if (mobileTick) {
          clearTimeout(mobileTick);
          mobileTick = null;
        }
      }
    }
    return;
  }
  var dx = t.clientX - mobileDrag.x;
  var w = window.innerWidth || 1;
  var kind = mobileDrag.kind;
  if (kind === "left-open") mobileSet("left", dx / w);
  else if (kind === "left-close") mobileSet("left", mobileDrag.left0 + dx / w);
  else if (kind === "right-open") mobileSet("right", -dx / 260);
  else if (kind === "right-close") mobileSet("right", mobileDrag.right0 - dx / 260);
  else if (kind === "pages-open") mobileSet("pages", dx / 220);
  else if (kind === "pages-close") mobileSet("pages", mobileDrag.pages0 + dx / 220);
  e.preventDefault();
}

function mobileOnEnd() {
  if (mobileTick) {
    clearTimeout(mobileTick);
    mobileTick = null;
  }
  mobileLong = null;
  mobilePending = null;
  if (!mobileDrag) return;
  var kind = mobileDrag.kind;
  var left0 = mobileDrag.left0;
  var right0 = mobileDrag.right0;
  var pages0 = mobileDrag.pages0;
  mobileDrag = null;
  if (kind === "left-open" || kind === "left-close") mobileSettle("left", mobileCommitOpen(left0, mobileLeft));
  else if (kind === "right-open" || kind === "right-close") mobileSettle("right", mobileCommitOpen(right0, mobileRight));
  else mobileSettle("pages", mobileCommitOpen(pages0, mobilePages));
}

function bindMobileShell() {
  if (!oneiraIsPhone()) return;
  document.addEventListener("touchstart", function (e) {
    mobileOnStart(e);
    if (mobileDrag) e.preventDefault();
  }, { capture: true, passive: false });
  document.addEventListener("touchmove", mobileOnMove, { capture: true, passive: false });
  document.addEventListener("touchend", mobileOnEnd, { capture: true, passive: true });
  document.addEventListener("touchcancel", mobileOnEnd, { capture: true, passive: true });
  document.addEventListener("click", function (e) {
    if (!mobileHoldClickEat) return;
    mobileHoldClickEat = false;
    e.preventDefault();
    e.stopPropagation();
  }, true);
  var scrim = document.getElementById("mobile-scrim");
  if (scrim) {
    scrim.addEventListener("click", function () {
      if (mobilePages > 0.5) mobileSettle("pages", false);
      else mobileCloseDrawers();
    });
  }
  var eventScrim = document.getElementById("event-page-scrim");
  if (eventScrim) {
    eventScrim.addEventListener("click", function () {
      mobileSettle("right", false);
    });
  }
  var back = document.getElementById("mobile-place-back");
  if (back) {
    back.addEventListener("click", function () {
      mobilePlaceBack();
    });
  }
  var search = document.getElementById("mobile-place-search");
  if (search) {
    search.addEventListener("click", function () {
      var view = document.querySelector(".main-view.active");
      if (view && view.id === "view-feed") {
        var filter = document.getElementById("feed-filter-btn");
        if (filter) filter.click();
        return;
      }
      if (view && view.id === "view-community") {
        var posts = document.getElementById("community-pane-posts");
        if (posts && !posts.hidden) {
          var shell = document.getElementById("community-post-search-shell");
          var input = document.getElementById("community-post-search");
          if (shell) shell.classList.add("is-open");
          if (input) input.focus();
          if (typeof communitySearchMenu === "function") communitySearchMenu("post", true);
          return;
        }
      }
      if (typeof mobileSearchCanOpen === "function" && mobileSearchCanOpen() && typeof openMobileSearch === "function") {
        openMobileSearch();
        return;
      }
      var chatSearch = document.getElementById("chat-search-input") || document.getElementById("rail-search-input");
      if (chatSearch) chatSearch.focus();
    });
  }
  var pagesBtn = document.getElementById("mobile-pages-btn");
  if (pagesBtn) {
    pagesBtn.addEventListener("click", function () {
      mobileSettle("pages", mobilePages < 0.5);
    });
  }
  var mailBtn = document.getElementById("mobile-mail-btn");
  if (mailBtn) {
    mailBtn.addEventListener("click", function () {
      if (typeof toggleMailTray === "function") toggleMailTray();
    });
  }
  var feedbackBtn = document.getElementById("mobile-feedback-btn");
  if (feedbackBtn) {
    feedbackBtn.addEventListener("click", function () {
      mobileCloseDrawers();
      if (typeof openFeedbackCard === "function") openFeedbackCard();
    });
  }
  document.querySelectorAll("#mobile-pages-rail .mobile-page-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      mobileOpenPage(btn.getAttribute("data-page"));
    });
  });
  var cols = document.getElementById("mobile-left-cols");
  if (cols) {
    cols.addEventListener("click", function (e) {
      if (e.target.closest("#home-icon, #server-list, #dm-rows, #secondary-nav, #category-list, .channel-row, .dm-item, .nav-item, .rail-icon")) {
        mobileCloseDrawers();
      }
    });
  }
  syncMobilePlaceBar();
  mobileFitViewport();
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", mobileFitViewport);
    window.visualViewport.addEventListener("scroll", mobileFitViewport);
  }
  window.addEventListener("resize", mobileFitViewport);
  window.addEventListener("orientationchange", mobileFitViewport);
  window.addEventListener("pageshow", mobileFitViewport);
}

mobileFitViewport();
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bindMobileShell);
} else {
  bindMobileShell();
}
