const PROFILE_PHONE_COLS = 26;
const PROFILE_PHONE_CUT = 3;
const PROFILE_PHONE_SAFE_LO = 3;
const PROFILE_PHONE_SAFE_HI = 29;
const PROFILE_PHONE_MID = 16;

let profilePhoneFaceMap = null;

function profileBoardPhoneView() {
  if (typeof oneiraIsPhone !== "function" || !oneiraIsPhone()) return false;
  if (typeof profileBoardIsEditing === "function" && profileBoardIsEditing()) return false;
  if (typeof isServerWidgetBoard === "function" && isServerWidgetBoard()) return false;
  const board = typeof profileBoardElement === "function" ? profileBoardElement() : null;
  if (board && board.classList.contains("is-mini-profile-page")) return false;
  return true;
}

function profilePhoneMinW(tile) {
  if (typeof profileTileBounds === "function") {
    const bounds = profileTileBounds(tile.type, tile);
    return Math.max(1, Number(bounds && bounds.minW) || 1);
  }
  return 1;
}

function profilePhoneRectsOverlap(a, b) {
  return !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
}

function profilePhoneContained(outer, inner) {
  if (!outer || !inner || outer.id === inner.id) return false;
  if (inner.x < outer.x || inner.y < outer.y || inner.x + inner.w > outer.x + outer.w || inner.y + inner.h > outer.y + outer.h) return false;
  const innerArea = inner.w * inner.h;
  const outerArea = outer.w * outer.h;
  if (innerArea > outerArea) return false;
  if (innerArea === outerArea && String(inner.id) <= String(outer.id)) return false;
  return true;
}

function profilePhoneInCut(face) {
  return face.x < PROFILE_PHONE_SAFE_LO || face.x + face.w > PROFILE_PHONE_SAFE_HI;
}

function profilePhoneSafe(face) {
  return face.x >= PROFILE_PHONE_SAFE_LO && face.x + face.w <= PROFILE_PHONE_SAFE_HI;
}

function profilePhoneSitsMid(face) {
  return face.ox < PROFILE_PHONE_MID && face.ox + face.ow > PROFILE_PHONE_MID || face.ox + face.ow === PROFILE_PHONE_MID || face.ox === PROFILE_PHONE_MID;
}

function profilePhoneRootId(face, byId) {
  let id = face.id;
  let guard = 0;
  while (byId[id] && byId[id].parent && guard < 40) {
    id = byId[id].parent;
    guard += 1;
  }
  return id;
}

function profilePhoneMembers(root, faces, byId) {
  return faces.filter((face) => profilePhoneRootId(face, byId) === root.id);
}

function profilePhoneAllied(a, b, links, byId) {
  if (profilePhoneRootId(a, byId) === profilePhoneRootId(b, byId)) return true;
  return links.some((link) => (link.hanger === a.id && link.base === b.id) || (link.hanger === b.id && link.base === a.id));
}

function profilePhoneSetBox(root, nx, nw, faces, byId) {
  const members = profilePhoneMembers(root, faces, byId);
  const ox = root.x;
  const ow = Math.max(1, root.w);
  members.forEach((member) => {
    if (member.id === root.id) return;
    const relX = (member.x - ox) / ow;
    const relW = member.w / ow;
    member.x = nx + Math.round(relX * nw);
    member.w = Math.max(member.minW, Math.round(relW * nw));
    if (member.x < nx) member.x = nx;
    if (member.x + member.w > nx + nw) {
      member.w = Math.max(member.minW, nx + nw - member.x);
      if (member.x + member.w > nx + nw) member.x = Math.max(nx, nx + nw - member.w);
    }
  });
  root.x = nx;
  root.w = Math.max(root.minW, nw);
}

function profilePhoneHits(unit, nx, nw, faces, byId, links) {
  const probe = { x: nx, y: unit.y, w: nw, h: unit.h };
  return faces.some((other) => {
    if (other.id === unit.id) return false;
    if (profilePhoneAllied(unit, other, links, byId)) return false;
    if (other.parent) return false;
    return profilePhoneRectsOverlap(probe, other);
  });
}

function profilePhoneMaxNudge(unit, dir, amount) {
  if (amount <= 0) return 0;
  if (profilePhoneSitsMid(unit)) return 0;
  if (dir > 0 && unit.ox + unit.ow <= PROFILE_PHONE_MID) {
    return Math.min(amount, Math.max(0, PROFILE_PHONE_MID - unit.w - unit.x));
  }
  if (dir < 0 && unit.ox >= PROFILE_PHONE_MID) {
    return Math.min(amount, Math.max(0, unit.x - PROFILE_PHONE_MID));
  }
  return amount;
}

function profilePhoneNudge(unit, dir, amount, faces, byId, links, seen) {
  const step = profilePhoneMaxNudge(unit, dir, amount);
  if (step <= 0) return false;
  if (seen[unit.id]) return false;
  const nextSeen = Object.assign({}, seen);
  nextSeen[unit.id] = true;
  const nx = unit.x + dir * step;
  const blockers = faces.filter((other) => {
    if (other.id === unit.id || other.parent) return false;
    if (profilePhoneAllied(unit, other, links, byId)) return false;
    return profilePhoneRectsOverlap({ x: nx, y: unit.y, w: unit.w, h: unit.h }, other);
  });
  for (let i = 0; i < blockers.length; i++) {
    const blocker = blockers[i];
    const clear = dir > 0 ? nx + unit.w - blocker.x : blocker.x + blocker.w - nx;
    if (!profilePhoneNudge(blocker, dir, clear, faces, byId, links, nextSeen)) return false;
  }
  if (profilePhoneHits(unit, nx, unit.w, faces, byId, links)) return false;
  profilePhoneSetBox(unit, nx, unit.w, faces, byId);
  return true;
}

function profilePhoneSlideToOpen(unit, faces, byId, links) {
  if (profilePhoneSitsMid(unit)) return false;
  let lo;
  let hi;
  let nx;
  if (unit.ox + unit.ow <= PROFILE_PHONE_MID) {
    lo = PROFILE_PHONE_SAFE_LO;
    hi = PROFILE_PHONE_MID - unit.w;
    for (nx = lo; nx <= hi; nx++) {
      if (profilePhoneHits(unit, nx, unit.w, faces, byId, links)) continue;
      profilePhoneSetBox(unit, nx, unit.w, faces, byId);
      return profilePhoneSafe(unit);
    }
    return false;
  }
  if (unit.ox >= PROFILE_PHONE_MID) {
    lo = PROFILE_PHONE_MID;
    hi = PROFILE_PHONE_SAFE_HI - unit.w;
    for (nx = hi; nx >= lo; nx--) {
      if (profilePhoneHits(unit, nx, unit.w, faces, byId, links)) continue;
      profilePhoneSetBox(unit, nx, unit.w, faces, byId);
      return profilePhoneSafe(unit);
    }
    return false;
  }
  return false;
}

function profilePhoneTryMoveOut(unit, faces, byId, links) {
  const needL = Math.max(0, PROFILE_PHONE_SAFE_LO - unit.x);
  const needR = Math.max(0, unit.x + unit.w - PROFILE_PHONE_SAFE_HI);
  if (needL && needR) return false;
  if (needL) profilePhoneNudge(unit, 1, needL, faces, byId, links, {});
  else if (needR) profilePhoneNudge(unit, -1, needR, faces, byId, links, {});
  if (profilePhoneSafe(unit)) return true;
  return profilePhoneSlideToOpen(unit, faces, byId, links);
}

function profilePhoneTryShrinkOut(unit, faces, byId) {
  while (unit.x < PROFILE_PHONE_SAFE_LO && unit.w > unit.minW) {
    profilePhoneSetBox(unit, unit.x + 1, unit.w - 1, faces, byId);
  }
  while (unit.x + unit.w > PROFILE_PHONE_SAFE_HI && unit.w > unit.minW) {
    profilePhoneSetBox(unit, unit.x, unit.w - 1, faces, byId);
  }
  return profilePhoneSafe(unit);
}

function profilePhoneLastResort(unit, faces, byId) {
  unit.visualOverlap = true;
  if (unit.w > PROFILE_PHONE_COLS && unit.w > unit.minW) {
    const nextW = Math.max(unit.minW, PROFILE_PHONE_COLS);
    const eat = unit.w - nextW;
    const left = Math.min(Math.max(0, PROFILE_PHONE_SAFE_LO - unit.x), eat);
    profilePhoneSetBox(unit, unit.x + left, unit.w - eat, faces, byId);
  }
  if (unit.x < PROFILE_PHONE_SAFE_LO) profilePhoneSetBox(unit, PROFILE_PHONE_SAFE_LO, unit.w, faces, byId);
  if (unit.x + unit.w > PROFILE_PHONE_SAFE_HI) {
    profilePhoneSetBox(unit, PROFILE_PHONE_SAFE_HI - unit.w, unit.w, faces, byId);
  }
}

function profilePhonePrepare(tiles) {
  const faces = (tiles || []).filter(Boolean).map((tile) => {
    const x = Number(tile.x) || 0;
    const w = Math.max(1, Number(tile.w) || 1);
    return {
      id: tile.id,
      type: tile.type,
      props: tile.props,
      x: x,
      y: Number(tile.y) || 0,
      w: w,
      h: Math.max(1, Number(tile.h) || 1),
      minW: profilePhoneMinW(tile),
      ox: x,
      ow: w,
      parent: null,
      visualOverlap: false
    };
  });
  const byId = {};
  faces.forEach((face) => { byId[face.id] = face; });
  faces.forEach((inner) => {
    let best = null;
    faces.forEach((outer) => {
      if (!profilePhoneContained(outer, inner)) return;
      if (!best || outer.w * outer.h < best.w * best.h) best = outer;
    });
    inner.parent = best ? best.id : null;
  });
  const links = [];
  for (let i = 0; i < faces.length; i++) {
    for (let j = i + 1; j < faces.length; j++) {
      const a = faces[i];
      const b = faces[j];
      if (!profilePhoneRectsOverlap(a, b)) continue;
      if (profilePhoneContained(a, b) || profilePhoneContained(b, a)) continue;
      const aLeft = a.x < b.x;
      const aRight = a.x + a.w > b.x + b.w;
      const bLeft = b.x < a.x;
      const bRight = b.x + b.w > a.x + a.w;
      const aThrough = aLeft && aRight;
      const bThrough = bLeft && bRight;
      let hanger = a;
      let base = b;
      let leftOh = b.x - a.x;
      let rightOh = a.x + a.w - (b.x + b.w);
      if (bThrough && !aThrough) {
        hanger = b;
        base = a;
        leftOh = a.x - b.x;
        rightOh = b.x + b.w - (a.x + a.w);
      } else if (!aThrough && !bThrough && (bLeft || bRight) && !aLeft && !aRight) {
        hanger = b;
        base = a;
        leftOh = a.x - b.x;
        rightOh = b.x + b.w - (a.x + a.w);
      }
      const ovL = Math.max(hanger.x, base.x);
      const ovR = Math.min(hanger.x + hanger.w, base.x + base.w);
      links.push({
        hanger: hanger.id,
        base: base.id,
        leftOh: leftOh,
        rightOh: rightOh,
        through: hanger === a ? aThrough : bThrough,
        overlapW: Math.max(0, ovR - ovL)
      });
    }
  }
  return { faces: faces, byId: byId, links: links };
}

function profilePhoneThinThrough(link) {
  if (!link || !link.through) return false;
  if (link.leftOh < 1 || link.rightOh < 1) return false;
  return link.leftOh <= 2 && link.rightOh <= 2;
}

function profilePhoneRestoreLinks(faces, byId, links) {
  links.forEach((link) => {
    if (!profilePhoneThinThrough(link)) return;
    const hanger = byId[link.hanger];
    const base = byId[link.base];
    if (!hanger || !base) return;
    const nextW = Math.max(hanger.minW, base.w + link.leftOh + link.rightOh);
    hanger.x = base.x - link.leftOh;
    hanger.w = nextW;
  });
}

function profilePhoneResolve(unit, faces, byId, links) {
  if (!profilePhoneInCut(unit)) return;
  if (profilePhoneTryMoveOut(unit, faces, byId, links)) return;
  if (profilePhoneTryShrinkOut(unit, faces, byId)) return;
  if (profilePhoneTryMoveOut(unit, faces, byId, links)) return;
  profilePhoneLastResort(unit, faces, byId);
}

function profilePhoneDropEnds(faces) {
  faces.forEach((face) => {
    face.x -= PROFILE_PHONE_CUT;
    if (face.x < 0) {
      face.w += face.x;
      face.x = 0;
    }
    if (face.w < 1) face.w = 1;
    if (face.x + face.w > PROFILE_PHONE_COLS) face.w = PROFILE_PHONE_COLS - face.x;
    if (face.w < 1) {
      face.w = 1;
      face.x = Math.max(0, PROFILE_PHONE_COLS - 1);
    }
    if (face.x < 0) face.x = 0;
  });
}

function profilePhoneConvertTiles(tiles) {
  const prepared = profilePhonePrepare(tiles);
  const faces = prepared.faces;
  const byId = prepared.byId;
  const links = prepared.links;
  faces.filter((face) => !face.parent).forEach((root) => {
    profilePhoneResolve(root, faces, byId, links);
  });
  profilePhoneRestoreLinks(faces, byId, links);
  faces.filter((face) => !face.parent).forEach((root) => {
    if (profilePhoneInCut(root)) profilePhoneLastResort(root, faces, byId);
  });
  profilePhoneRestoreLinks(faces, byId, links);
  profilePhoneDropEnds(faces);
  const map = {};
  faces.forEach((face) => {
    map[face.id] = { x: face.x, y: face.y, w: face.w, h: face.h, visualOverlap: face.visualOverlap };
  });
  return map;
}

function profilePhoneBindTiles(tiles) {
  profilePhoneFaceMap = profileBoardPhoneView() ? profilePhoneConvertTiles(tiles) : null;
  return profilePhoneFaceMap;
}

function profilePhonePaintTile(tile) {
  if (!profilePhoneFaceMap || !tile || !tile.id || !profilePhoneFaceMap[tile.id]) return tile;
  const face = profilePhoneFaceMap[tile.id];
  return Object.assign({}, tile, { x: face.x, y: face.y, w: face.w, h: face.h });
}

function profilePhonePaintOverlap(tile) {
  return !!(profilePhoneFaceMap && tile && tile.id && profilePhoneFaceMap[tile.id] && profilePhoneFaceMap[tile.id].visualOverlap);
}

function profileBoardDisplayCols() {
  return profileBoardPhoneView() ? PROFILE_PHONE_COLS : PROFILE_COLS;
}

function applyProfileBoardDisplayGrid(board) {
  if (!board) return;
  if (profileBoardPhoneView()) {
    board.style.gridTemplateColumns = "repeat(" + PROFILE_PHONE_COLS + ", " + PROFILE_ROW_H + "px)";
    board.style.width = "calc(" + PROFILE_PHONE_COLS + " * " + PROFILE_ROW_H + "px)";
    return;
  }
  board.style.gridTemplateColumns = "";
  board.style.width = "";
}
