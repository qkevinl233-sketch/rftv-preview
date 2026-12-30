"use strict";

const siteBase = "/rftv-preview";
const sitePath = path => path.startsWith(siteBase + "/") ? path.slice(siteBase.length) : path;
// Keep generated links usable in new tabs as well as in the SPA.
new MutationObserver(() => {
  for (const a of document.querySelectorAll('a[href^="/"]:not([href^="//"]):not([href^="/rftv-preview/"])')) {
    a.setAttribute("href", siteBase + a.getAttribute("href"));
  }
}).observe(document.body, {childList:true, subtree:true});
const main = document.querySelector("#main");
const phases = { ban1: "第一轮禁用", pick1: "第一轮选用", ban2: "第二轮禁用", pick2: "第二轮选用" };
const stages = { regular: "常规赛", playin: "入围赛", swiss: "瑞士轮", knockout: "淘汰赛" };
const statuses = { scheduled: "待开赛", awaiting: "赛况待更新", live: "进行中", finished: "已结束", postponed: "已改期", cancelled: "已取消", tbd: "待公布" };
let catalog;
let teams;
let events;
let toastTimer;
let requestNumber = 0;

function escapeHtml(value = "") {
  return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? escapeHtml(url.href) : "#";
  } catch {
    return "#";
  }
}

function storageGet(key) {
  try { return sessionStorage.getItem(key); } catch { return null; }
}

function storageSet(key, value) {
  try { sessionStorage.setItem(key, value); } catch { /* Browsing still works when storage is unavailable. */ }
}

function currentUrl() {
  return sitePath(location.pathname) + location.search + location.hash;
}

function saveScroll() {
  storageSet(`scroll:${currentUrl()}`, String(window.scrollY));
}

function routeUrl(path, params) {
  const query = params instanceof URLSearchParams ? params.toString() : new URLSearchParams(params).toString();
  return path + (query ? `?${query}` : "");
}

function dateParts(value) {
  if (value==null || !Number.isFinite(new Date(value).getTime())) return { date: "日期待公布", time: "待定", monthDay: "待公布", long: "开赛时间待公布" };
  const parts = Object.fromEntries(new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(new Date(value)).map(item => [item.type, item.value]));
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    monthDay: `${parts.month}.${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
    long: `${parts.year} 年 ${parts.month} 月 ${parts.day} 日 ${parts.hour}:${parts.minute}`
  };
}

function emblem(teamId) {
  const team = teams[teamId];
  if (!team || team.event_id===lgc.event_id) return "";
  const image = team.logo ? `<img src="${escapeHtml(team.logo)}" alt="" decoding="sync" fetchpriority="high" data-remove-broken>` : "";
  return `<span class="team-emblem" style="--team-color:${escapeHtml(team.color || "#5378a7")}">${image || escapeHtml(team.short)}</span>`;
}

function demoPill(record) {
  return record.demo ? '<span class="pill demo">演示数据</span>' : "";
}

function emptyState(title, description = "", href = "", label = "查看赛果") {
  return `<div class="empty-state"><span class="empty-icon" aria-hidden="true">—</span><h3>${escapeHtml(title)}</h3>${description ? `<p>${escapeHtml(description)}</p>` : ""}${href ? `<a href="${escapeHtml(href)}">${escapeHtml(label)}</a>` : ""}</div>`;
}

function panel(title, content, link = "", label = "查看全部") {
  return `<section class="panel"><div class="panel-heading"><h2><span class="section-mark" aria-hidden="true"></span>${title}</h2>${link.startsWith("/") && !link.startsWith("//") ? `<a href="${escapeHtml(link)}">${label}</a>` : ""}</div>${content}</section>`;
}

function pageHeading(title, subtitle, eyebrow = "赛事档案") {
  return `<div class="page-heading"><div><p class="eyebrow">${escapeHtml(eyebrow)}</p><h1>${escapeHtml(title)}</h1>${subtitle ? `<p class="page-subtitle">${escapeHtml(subtitle)}</p>` : ""}</div><span class="time-note"><i class="clock-symbol" aria-hidden="true"></i>北京时间 UTC+8</span></div>`;
}

function eventLink(match) {
  if (match.event_id === lgc.event_id) return "/events/lgc-s4?tab=matches";
  if (match.status !== "finished") return `/events/${encodeURIComponent(match.event_id)}`;
  return `/events/${encodeURIComponent(match.event_id)}?stage=${encodeURIComponent(match.stage)}`;
}

function displayStatus(match, now=Date.now()) {
  if (match.status !== "scheduled") return match.status;
  const start = Date.parse(match.start);
  if (!Number.isFinite(start)) return "tbd";
  return start <= now ? "awaiting" : "scheduled";
}

function matchRow(match) {
  const state = displayStatus(match);
  const original = ["postponed","cancelled"].includes(state) && Number.isFinite(Date.parse(match.start));
  const time = dateParts(match.start);
  const event = events[match.event_id];
  let result = `<span class="match-status ${match.status === "live" ? "live" : ""}">${statuses[state]}</span>`;
  if (match.score && ["finished", "live"].includes(match.status)) {
    result = `<span class="match-score">${match.score.map((score, index) => `<span class="${match.score[index] > match.score[1 - index] ? "win" : ""}">${score}</span>`).join(' <span class="muted">:</span> ')}</span>`;
  }
  return `<article class="match-row ${match.status}" data-state="${state}" id="match-${escapeHtml(match.id)}">
    <div class="match-time">${original?"原定 ":""}${time.time}<small>${match.status === "live" ? "进行中" : time.monthDay}</small></div>
    <a class="match-teams" href="/matches/${encodeURIComponent(match.id)}" aria-label="${escapeHtml(teams[match.teams[0]].short)} 对阵 ${escapeHtml(teams[match.teams[1]].short)}，${statuses[state]}，${original?"原定 ":""}${time.long} 比赛详情">
      <span class="match-team"><span class="team-label">${escapeHtml(teams[match.teams[0]].short)}</span>${emblem(match.teams[0])}</span>${match.score && ["live","finished"].includes(match.status) ? result : '<span class="versus">VS</span>'}
      <span class="match-team">${emblem(match.teams[1])}<span class="team-label">${escapeHtml(teams[match.teams[1]].short)}</span></span>
    </a>
    <span class="match-format">Bo${match.best_of}</span>
    <a class="match-event" href="${eventLink(match)}">${escapeHtml(event.short)}<small>${escapeHtml(match.round || stages[match.stage])}${match.demo ? '<span class="demo-indicator">演示</span>' : ""}</small></a>
    ${match.score && ["live","finished"].includes(match.status) ? "" : result}
  </article>`;
}

function groupedMatches(matches, group = "date") {
  const buckets = new Map();
  for (const match of matches) {
    const key = group === "event" ? match.event_id : group === "round" ? match.round : dateParts(match.start).date;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(match);
  }
  return [...buckets.entries()].map(([key, list]) => {
    const title = group === "event" ? `<a href="/events/${escapeHtml(key)}">${escapeHtml(events[key].name)}</a>` : escapeHtml(key.replace(/^(\d{4})-(\d\d)-(\d\d)$/, "$1 年 $2 月 $3 日"));
    return `<div class="match-group"><div class="group-bar">${title}<span class="group-count">${list.length} 场比赛</span></div>${list.map(matchRow).join("")}</div>`;
  }).join("");
}

function spotlight() {
  return panel("赛事专题", `<div class="topic-links"><a href="/events/lgc-s4">老头杯 S4 <span>赛程与战绩 →</span></a><a href="/events/worlds-2026">2026 全球总决赛 <span>逐局 BP →</span></a></div>`);
}

function archiveNote() {
  return panel("档案更新", `<div class="side-info"><p>赛果来自 LoL Esports，官方回放使用 B 站。BP 逐局保存来源，缺少的记录会在对应比赛标明。</p><p>数据核对 ${escapeHtml(catalog.updated_at?.slice(0, 10))}</p></div>`);
}

function sortMatches(matches, descending = false) {
  return [...matches].sort((a,b)=>{
    const x=Date.parse(a.start), y=Date.parse(b.start);
    if (!Number.isFinite(x)||!Number.isFinite(y)) return Number(!Number.isFinite(x))-Number(!Number.isFinite(y));
    return (x-y)*(descending?-1:1);
  });
}

function option(value, label, selected) {
  return `<option value="${escapeHtml(value)}" ${value === selected ? "selected" : ""}>${escapeHtml(label)}</option>`;
}

function filters(query, schedule, pool) {
  const values = (key, ids) => [...new Set([...ids, query.get(key)].filter(Boolean))];
  const eventIds = values("event", pool.map(m => m.event_id));
  const eventOptions = catalog.events.filter(event => eventIds.includes(event.id) && (!event.demo || query.get("demo") === "1"));
  const teamName = id => teams[id]?.short || id;
  const teamIds = values("team", pool.flatMap(m => m.teams)).sort((a,b) => teamName(a).localeCompare(teamName(b)));
  const formats = values("bo", pool.filter(m => m.best_of).map(m => String(m.best_of))).sort((a,b) => Number(a)-Number(b));
  const expanded = !!history.state?.filtersOpen;
  return `<section class="panel filter-panel"><div class="panel-heading"><h2>筛选比赛</h2>
    <button type="button" data-filter-toggle aria-controls="match-filters" aria-expanded="${expanded}">${expanded ? "收起" : "展开"}筛选</button></div>
    <form id="match-filters" class="form-stack" data-filters>
    <div class="form-field"><label for="event-filter">赛事</label><select id="event-filter" name="event">${option("", "全部赛事", query.get("event") || "")}${eventOptions.map(event => option(event.id, event.name, query.get("event"))).join("")}</select></div>
    <div class="form-field"><label for="team-filter">战队</label><select id="team-filter" name="team">${option("", "全部战队", query.get("team") || "")}${teamIds.map(id => option(id, teamName(id), query.get("team"))).join("")}</select></div>
    <div class="form-field"><label for="bo-filter">赛制</label><select id="bo-filter" name="bo">${option("", "全部赛制", query.get("bo") || "")}${formats.map(n => option(n, "BO" + n, query.get("bo"))).join("")}</select></div>
    <div class="form-field"><label for="stage-filter">比赛阶段</label><select id="stage-filter" name="stage">${option("", "全部阶段", query.get("stage") || "")}${Object.entries(stages).map(([key, name]) => option(key, name, query.get("stage"))).join("")}</select></div>
    <div class="form-field"><label for="date-filter">比赛日期</label><input id="date-filter" name="date" type="date" value="${escapeHtml(query.get("date") || "")}"></div>
    ${schedule ? `<div class="form-field"><label for="status-filter">状态</label><select id="status-filter" name="status">${option("", "全部状态", query.get("status") || "")}${["scheduled", "live", "awaiting", "postponed", "cancelled", "tbd"].map(status => option(status, statuses[status], query.get("status"))).join("")}</select></div>` : ""}
    <button type="button" class="reset-button" data-reset-filters>清除筛选</button>
  </form></section>`;
}

function listPage(schedule) {
  const query = new URLSearchParams(location.search);
  const title = schedule ? "赛程" : "赛果";
  document.title = `${title} · 峡谷赛程`;
  const showDemo = query.get("demo") === "1";
  const pool = catalog.matches.filter(match => (showDemo || !match.demo) && (schedule ? match.status !== "finished" : match.status === "finished"));
  const fields = ["event", "stage", "date", "team", "bo"];
  if (schedule) fields.push("status");
  const now=Date.now();
  let matches = pool;
  for (const field of fields) {
    const value = query.get(field);
    if (!value) continue;
    if (field === "team") matches = matches.filter(match => match.teams.includes(value));
    else if (field === "status") matches = matches.filter(match => displayStatus(match,now) === value);
    else if (field === "bo") matches = matches.filter(match => String(match.best_of) === value);
    else matches = matches.filter(match => (field === "date" ? dateParts(match.start).date : field === "event" ? match.event_id : match[field]) === value);
  }
  matches = sortMatches(matches, !schedule);
  const group = query.get("group") === "event" ? "event" : "date";
  function listing(){
    if (!matches.length) return blank;
    if (!schedule || query.get("status")) return groupedMatches(matches,group);
    const buckets=new Map();
    for(const match of matches){
      const state=displayStatus(match,now);
      if(!buckets.has(state))buckets.set(state,[]);
      buckets.get(state).push(match);
    }
    return ["live","scheduled","tbd","awaiting","postponed","cancelled"].map(state=>{
      const rows=buckets.get(state);
      if(!rows)return "";
      const heading=buckets.size>1?`<h3 class="schedule-state">${statuses[state]} · ${rows.length} 场</h3>`:"";
      return heading+groupedMatches(rows,group);
    }).join("");
  }
  const toggle = "";
  const sort = `<div class="segmented" aria-label="比赛分组"><button data-group="event" aria-pressed="${group === "event"}">按赛事</button><button data-group="time" aria-pressed="${group === "date"}">按时间</button></div>`;
  const clearQuery = new URLSearchParams(query);
  const chips = fields.filter(key => query.get(key)).map(key => {
    clearQuery.delete(key);
    const value = query.get(key);
    const label = ({event: events[value]?.short, team: teams[value]?.short, bo: "BO" + value,
      stage: stages[value], status: statuses[value]})[key] || value;
    return `<button type="button" data-remove-filter="${key}" aria-label="移除筛选 ${escapeHtml(label)}">${escapeHtml(label)} ×</button>`;
  }).join("");
  const clearUrl = routeUrl(schedule ? "/matches" : "/results", clearQuery);
  const blank = chips
    ? emptyState("没有符合条件的比赛", "", clearUrl, "清除筛选")
    : schedule ? emptyState("暂无已确认赛程", "", "/results", "查看全部赛果") : emptyState("暂无赛果");
  main.innerHTML = `${pageHeading(title, "", schedule ? "SCHEDULE" : "RESULTS")}
    <div class="page-grid listing-layout"><div><div class="toolbar">${sort}${toggle}</div>
      ${chips ? `<div class="match-chips">${chips}</div>` : ""}
      ${panel(`${title} · ${matches.length} 场`, listing())}
      <p class="active-filter">北京时间 UTC+8${showDemo ? " · 含演示数据" : ""}</p>
    </div><aside class="sidebar">${filters(query, schedule, pool)}${spotlight()}</aside></div>`;
}

function championAvatar(championId, mini = false) {
  const hero = catalog.champions[championId];
  const name = hero?.name || championId || "待确认";
  return `<span class="${mini ? "champion-mini" : "hero-avatar"}" title="${escapeHtml(name)}"><span aria-hidden="true">${escapeHtml(name.slice(0, 2))}</span>${hero?.image ? `<img src="${escapeHtml(hero.image)}" alt="${escapeHtml(name)}" loading="lazy" data-remove-broken>` : ""}</span>`;
}

function draftAction(action) {
  const hero = catalog.champions[action.champion];
  return `<div class="draft-row" data-sequence="${action.sequence}"><div class="step-number"><span>${String(action.sequence).padStart(2, "0")}</span></div><div class="draft-action ${action.side} ${action.kind}">${championAvatar(action.champion)}<span class="action-info"><strong>${escapeHtml(hero?.name || action.champion)}</strong><small>${escapeHtml(teams[action.team].short)} · ${action.side === "blue" ? "蓝方" : "红方"}${action.order_group ? " · 同轮双选" : ""}</small></span><span class="action-kind">${action.kind === "ban" ? "⊘ 禁用" : "+ 选用"}</span></div></div>`;
}

function fearlessHtml(match, game) {
  if (!match.fearless || game.number === 1) return "";
  const previous = match.games.filter(item => item.number < game.number);
  const missing = previous.some(item => !item.lineups && item.draft_status !== "complete");
  const rows = previous.map(previousGame => {
    const picks = previousGame.lineups ? Object.values(previousGame.lineups).flat() : previousGame.actions.filter(action => action.kind === "pick");
    if (!picks.length) return "";
    return `<div class="fearless-line"><a href="/matches/${escapeHtml(match.id)}?game=${previousGame.number}#draft" data-game="${previousGame.number}">第 ${previousGame.number} 局</a><div class="champion-strip">${picks.map(action => championAvatar(action.champion, true)).join("")}</div></div>`;
  }).join("");
  return `<div class="fearless"><p class="fearless-title">前几局已选 · 本局不可选 <span class="pill">无畏征召</span></p>${rows || '<p class="small muted">前局选用记录待补充</p>'}${missing ? '<p class="small muted">累计列表仅含已核实的前局选用。</p>' : ""}</div>`;
}

function lineupHtml(game) {
  if (!game.lineups || !Object.keys(game.lineups).length) return "";
  const roles = { top: "上单", jungle: "打野", mid: "中单", bot: "下路", support: "辅助" };
  const renderTeam = (teamId, side) => {
    const cards = Object.keys(roles).map(role => {
      const member = game.lineups[teamId]?.find(item => item.role === role);
      if (!member) return `<div class="lineup-card empty"><span class="lc-top">${roles[role]}</span></div>`;
      const hero = catalog.champions[member.champion];
      const champName = hero?.name || member.champion || "";
      const art = hero?.portrait || hero?.image || "";
      const playerName = member.player || "";
      const pid = member.profileId || catalog.rosters?.current?.[playerName.toLowerCase()];
      const tag = pid ? "a" : "div";
      const hrefAttr = pid ? ` href="/players/${encodeURIComponent(pid)}"` : "";
      return `<${tag}${hrefAttr} class="lineup-card ${side}" title="${escapeHtml(`${roles[role]} · ${playerName} (${champName})`)}">
        <span class="lc-top">${roles[role]}</span>
        ${art ? `<img src="${escapeHtml(art)}" alt="${escapeHtml(champName)}" decoding="sync" data-remove-broken>` : ""}
        <div class="lc-bot">
          <strong class="lc-player">${escapeHtml(playerName || champName)}</strong>
          ${playerName && champName ? `<span class="lc-champ">${escapeHtml(champName)}</span>` : ""}
        </div>
      </${tag}>`;
    }).join("");
    return `<div class="lineup-side ${side}">
      <div class="lineup-side-head">${emblem(teamId)}<strong>${escapeHtml(teams[teamId].short)}</strong><span class="muted">${side === "blue" ? "蓝方" : "红方"}</span></div>
      <div class="lineup-cards">${cards}</div>
    </div>`;
  };
  return `<div class="lineup-showcase">
    ${game.blue ? renderTeam(game.blue, "blue") : ""}
    <div class="lineup-vs" aria-hidden="true">VS</div>
    ${game.red ? renderTeam(game.red, "red") : ""}
  </div>`;
}

function teamRegion(teamId) {
  const fromRank = catalog.rankings?.find(r => r.team === teamId)?.league;
  if (fromRank) return fromRank;
  const fallback = { gen:"LCK", t1:"LCK", hle:"LCK", dk:"LCK", kt:"LCK", blg:"LPL", tes:"LPL", al:"LPL", ig:"LPL", wbg:"LPL", g2:"LEC", fnc:"LEC", kc:"LEC", mkoi:"LEC", vit:"LEC", gx:"LEC", fly:"LCS", tl:"LCS", c9:"LCS", lyon:"LCS", cfo:"LCP", tsw:"LCP" };
  return teams[teamId]?.league || fallback[teamId] || "";
}

function horizontalDraft(game) {
  const actions = game.actions || [];
  if (!actions.length || !game.blue || !game.red) return "";

  const renderBanGroup = (teamId, color, phase, count, showHead) => {
    const list = actions.filter(a => a.team === teamId && a.phase === phase && a.kind === "ban").sort((a, b) => a.sequence - b.sequence);
    const slot = a => {
      if (!a) return `<div class="lol-ban-slot"></div>`;
      const c = catalog.champions[a.champion];
      const name = c?.name || a.champion;
      return `<div class="lol-ban-slot" title="第 ${a.sequence} 步 · 禁用 ${escapeHtml(name)}"><span class="seq-mini">${String(a.sequence).padStart(2, "0")}</span>${c?.image ? `<img src="${escapeHtml(c.image)}" alt="${escapeHtml(name)}" decoding="sync">` : ""}</div>`;
    };
    const head = showHead
      ? `<div class="lol-ban-label">${emblem(teamId)} ${escapeHtml(teams[teamId].short)} · ${color === "blue" ? "蓝方" : "红方"}${game.first_pick === teamId ? "（先手）" : ""}</div>`
      : "";
    return `<div class="lol-ban-side ${color}">${head}<div class="lol-ban-row">${Array.from({ length: count }, (_, i) => slot(list[i])).join("")}</div></div>`;
  };

  const renderPickGroup = (teamId, color, phase, count) => {
    const list = actions.filter(a => a.team === teamId && a.phase === phase && a.kind === "pick").sort((a, b) => a.sequence - b.sequence);
    const card = a => {
      if (!a) return `<div class="lol-pick-card ${color}"><div class="lol-pick-info"><small>待确认</small></div></div>`;
      const c = catalog.champions[a.champion];
      const name = c?.name || a.champion;
      const art = c?.portrait || c?.image;
      return `<div class="lol-pick-card ${color}" title="第 ${a.sequence} 步 · ${escapeHtml(teams[teamId].short)} 选用 ${escapeHtml(name)}">
        <div class="lol-pick-art"><span class="seq-mini">${String(a.sequence).padStart(2, "0")}</span>${art ? `<img src="${escapeHtml(art)}" alt="${escapeHtml(name)}" decoding="sync">` : ""}</div>
        <div class="lol-pick-info"><strong>${escapeHtml(name)}</strong></div>
      </div>`;
    };
    return `<div class="lol-pick-col">${Array.from({ length: count }, (_, i) => card(list[i])).join("")}</div>`;
  };

  return `<div class="desktop-draft"><div class="lol-draft compact">
    <div class="lol-draft-top">
      <span class="lol-patch-tag">${game.patch ? "v" + escapeHtml(game.patch) : "BP"}</span>
    </div>
    <div class="lol-phase-block">
      <div class="lol-ban-header compact">
        ${renderBanGroup(game.blue, "blue", "ban1", 3, true)}
        ${renderBanGroup(game.red, "red", "ban1", 3, true)}
      </div>
      <div class="lol-pick-grid compact">
        ${renderPickGroup(game.blue, "blue", "pick1", 3)}
        ${renderPickGroup(game.red, "red", "pick1", 3)}
      </div>
    </div>
    <div class="lol-slim-sep" aria-hidden="true"></div>
    <div class="lol-phase-block">
      <div class="lol-ban-header compact phase2">
        ${renderBanGroup(game.blue, "blue", "ban2", 2, false)}
        ${renderBanGroup(game.red, "red", "ban2", 2, false)}
      </div>
      <div class="lol-pick-grid compact">
        ${renderPickGroup(game.blue, "blue", "pick2", 2)}
        ${renderPickGroup(game.red, "red", "pick2", 2)}
      </div>
    </div>
  </div></div>`;
}

function draftHtml(match, game) {
  if (!game) return panel("逐局 BP", emptyState("BP 待公布", "本场尚未有可展示的逐局记录。"));
  const actions = game.actions || [];
  let body = "";
  if (actions.length) {
    body = Object.entries(phases).map(([phase, label]) => {
      const items = actions.filter(action => action.phase === phase);
      return items.length ? `<section class="draft-phase"><h3 class="draft-phase-title">${label}</h3>${items.map(draftAction).join("")}</section>` : "";
    }).join("");
  } else {
    body = emptyState(game.draft_status === "pending" ? "BP 待公布" : "BP 顺序暂缺", "已收录的回放可以在上方打开。");
  }
  return `<details ${location.hash==="#draft"?"open":""} id="draft" class="panel draft-panel bp-collapsible">
    <summary class="panel-heading bp-summary">
      <h2><span class="section-mark" aria-hidden="true"></span>第 ${game.number} 局 BP ${demoPill(match)}</h2>
      <span class="bp-summary-right">${game.patch ? `<span class="bp-sum-ver">v${escapeHtml(game.patch)}</span>` : ""}<span class="bp-toggle-hint">▾</span></span>
    </summary>
    <div class="bp-body">
      ${fearlessHtml(match, game)}
      ${game.draft_status === "partial" ? '<p class="draft-missing">BP 记录不完整，保留原序号。</p>' : ""}
      ${horizontalDraft(game)}
      <div class="mobile-draft-timeline">${body}</div>
      <div class="bp-foot-actions"><button class="text-button" data-share="${game.number}">复制本局 BP 链接</button></div>
    </div>
  </details>`;
}

function matchPage(matchId) {
  const match = catalog.matches.find(item => item.id === matchId);
  if (!match) return notFound();
  const query = new URLSearchParams(location.search);
  const game = match.games.find(item => item.number === Number(query.get("game"))) || match.games[0];
  const statsScope = query.get("stats") || "all";
  const source = history.state?.from;
  const returnUrl = source?.url || eventLink(match);
  const returnLabel = source ? source.url.startsWith("/results") ? "返回赛果" : source.url.startsWith("/events") ? "返回赛事" : source.url.startsWith("/teams/") ? "返回战队" : source.url.startsWith("/players/") ? "返回选手" : source.url.startsWith("/champions/") ? "返回英雄档案" : source.url.startsWith("/news/") ? "返回资讯" : source.url.startsWith("/matches/") ? "返回上场比赛" : source.url.startsWith("/matches") ? "返回赛程" : "返回首页" : "查看赛事";
  document.title = `${match.teams.map(id => teams[id].short).join(" vs ")} · 峡谷赛程`;
  const related = sortMatches(catalog.matches.filter(item => item.event_id === match.event_id && item.stage === match.stage && item.id !== match.id)).slice(0, 6);
  const reg0 = teamRegion(match.teams[0]), reg1 = teamRegion(match.teams[1]);
  const teamBlock = (teamId, reg, side) => {
    const logo = ["LCK","LPL","LEC","LCS","LCP"].includes(reg) ? `<img class="league-fade ${side}" src="/rftv-preview/assets/leagues/${reg.toLowerCase()}.png" alt="">` : "";
    return `${logo}<a class="series-team" href="/teams/${encodeURIComponent(teamId)}">${emblem(teamId)}<strong>${escapeHtml(teams[teamId].short)}</strong><small>${escapeHtml(teams[teamId].name)}</small></a>`;
  };
  let center = `<div class="series-score">${escapeHtml(dateParts(match.start).time)}</div>`;
  if (match.score && ["finished", "live"].includes(match.status)) center = `<div class="series-score">${match.score[0]}<span class="colon">:</span>${match.score[1]}</div>`;

  // 1. Non-interactive Compact Overview Cards (Left)
  const [t0, t1] = match.teams;
  const state = displayStatus(match);
  const noGames = state==="cancelled" ? "比赛已取消" : state==="awaiting" ? "已过原定开赛时间，赛况待更新" :
    state==="finished" || state==="live" ? "暂无已收录的小局数据" : "比赛开始后将在这里展示各局概览。";
  const overviewCards = match.games.length ? match.games.map(g => {
    const k0 = g.kills?.[t0] ?? "—";
    const k1 = g.kills?.[t1] ?? "—";
    const w0 = g.winner === t0 ? "win" : g.winner ? "loss" : "";
    const w1 = g.winner === t1 ? "win" : g.winner ? "loss" : "";
    const s0 = g.blue === t0 ? '<span class="ov-side blue">蓝</span>' : g.red === t0 ? '<span class="ov-side red">红</span>' : "";
    const s1 = g.blue === t1 ? '<span class="ov-side blue">蓝</span>' : g.red === t1 ? '<span class="ov-side red">红</span>' : "";
    return `<div class="ov-game-card">
      <div class="ov-banner"><span>第 ${g.number} 局${g.winner && teams[g.winner] ? " · "+escapeHtml(teams[g.winner].short)+" 胜" : ""}</span></div>
      <div class="ov-body compact">
        <div class="ov-team left">
          ${emblem(t0)}
          <span class="ov-name">${escapeHtml(teams[t0].short)}${s0}</span>
        </div>
        <div class="ov-mid">
          <div class="ov-score-line"><b class="ov-score ${w0}">${k0}</b><span class="ov-colon">:</span><b class="ov-score ${w1}">${k1}</b></div>
          ${g.duration ? `<div class="ov-dur-muted" aria-label="对局时长">${escapeHtml(g.duration)}</div>` : ""}
        </div>
        <div class="ov-team right">
          <span class="ov-name">${s1}${escapeHtml(teams[t1].short)}</span>
          ${emblem(t1)}
        </div>
      </div>
    </div>`;
  }).join("") : `<div class="hltv-info-box muted small">${noGames}</div>`;

  // 2. Information + Rewatch Column (Right)
  const infoCol = `<div class="hltv-right-col">
    <div class="hltv-block">
      <h3 class="hltv-sec-title">信息</h3>
      <div class="hltv-info-box">
        <div class="mi-title">${escapeHtml(events[match.event_id].name)}</div>
        <div class="mi-meta">
          <span class="sq-tag">BO${match.best_of}</span>
          <span class="sq-tag">${escapeHtml(match.round || stages[match.stage])}</span>
          ${match.fearless ? `<span class="sq-tag">无畏征召</span>` : ""}
        </div>
        <div class="mi-row"><span>${["postponed","cancelled"].includes(match.status)?"原定时间":"开赛时间"}</span><b>${dateParts(match.start).long}</b></div>
        <div class="mi-row"><span>状态</span><b>${statuses[state]}</b></div>
        ${game?.patch ? `<div class="mi-row"><span>游戏版本</span><b>v${escapeHtml(game.patch)}</b></div>` : ""}
      </div>
    </div>
    ${vodHtml(match, game)}
  </div>`;

  // 3. Dedicated Game Switcher Bar for BP & Final Lineup
  const bpGameBar = match.games.length ? `<div class="bp-game-bar" role="group" aria-label="选择小局查看 BP 与阵容">
    <span class="bp-game-bar-label">切换局次</span>
    <div class="bp-game-btns">${match.games.map(g => `<button type="button" class="bp-game-btn ${g.number === game?.number ? "active" : ""}" data-bp-game="${g.number}" aria-pressed="${g.number === game?.number}">第 ${g.number} 局</button>`).join("")}</div>
  </div>` : "";

  const lineupPanel = game?.lineups ? panel(`第 ${game.number} 局最终阵容`, lineupHtml(game)) : "";
  main.innerHTML = `<div class="back-row"><a class="back-link" href="${escapeHtml(returnUrl)}" ${source ? "data-return" : ""}>${returnLabel}</a><span class="breadcrumbs"><a href="/events/${escapeHtml(match.event_id)}">${escapeHtml(events[match.event_id].short)}</a> / ${escapeHtml(match.round || stages[match.stage])}</span></div>
    <div class="page-grid"><div class="content-stack">
      <section id="overview" class="panel">
        <div class="series-header"><div class="series-versus">${teamBlock(match.teams[0], reg0, "left")}<div>${center}<p class="series-state">${statuses[state]} · Bo${match.best_of}</p></div>${teamBlock(match.teams[1], reg1, "right")}</div></div>
      </section>
      <div class="match-hltv-grid">
        <div class="hltv-left-col">
          <h3 class="hltv-sec-title">小局概览 · 击杀数</h3>
          <div class="ov-game-list">${overviewCards}</div>
        </div>
        ${infoCol}
      </div>
      ${bpGameBar}
      ${draftHtml(match, game)}
      ${lineupPanel}
      ${matchStats(match, statsScope)}
      ${typeof RFTVAnalytics!=="undefined"?RFTVAnalytics.renderMatchDuelPanel(match, game, "mid"):""}
    </div><aside class="sidebar">${panel("同阶段比赛", related.length ? `<div class="side-list">${related.map(item => `<a class="side-item" href="/matches/${escapeHtml(item.id)}">${item.teams.map(id => escapeHtml(teams[id].short)).join(" vs ")}<small>${escapeHtml(item.round || stages[item.stage])} · ${dateParts(item.start).monthDay} ${item.score ? item.score.join(" : ") : statuses[displayStatus(item)]}</small></a>`).join("")}</div>` : emptyState("暂无其他比赛"))}
${spotlight()}</aside></div>`;
}

function notFound() {
  document.title = "未找到赛事记录 · 峡谷赛程";
  main.innerHTML = `<section class="panel error-panel"><h1>未找到这条赛事记录</h1><p>链接可能已更改，可以从赛事列表重新查找。</p><a class="primary-button" href="/events">查看赛事</a></section>`;
}

function render() {
  const path = decodeURIComponent(sitePath(location.pathname).replace(/\/$/, "") || "/");
  const active = path === "/compare" ? "players" : path === "/" ? "news" : path.startsWith("/matches/") && catalog.matches.some(m=>m.id===path.slice(9)&&m.status==="finished") ? "results" : path.split("/")[1];
  for(const link of document.querySelectorAll(".games-menu a")){
    if(active==="games" && link.pathname.endsWith(path))link.setAttribute("aria-current","page");
    else link.removeAttribute("aria-current");
  }
  document.querySelectorAll("[data-nav]").forEach(link => {
    const selected = active === link.dataset.nav;
    link.classList.toggle("active", selected);
    if (selected) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
  });
  document.getElementById("attribution").innerHTML=path==="/" ? `<a href="https://liquipedia.net/leagueoflegends/Category:Players" target="_blank" rel="noopener noreferrer">Liquipedia</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 3.0</a>　<a href="https://lolesports.com/" target="_blank" rel="noopener noreferrer">LoL Esports</a>` : "";
  if (path === "/" || path === "/news") frontPage();

  else if (path.startsWith("/news/")) storyPage(path.slice(6));
  else if (path === "/players" || path.startsWith("/players/")) playersPage(path.slice(9));
  else if (path === "/matches") listPage(true);
  else if (path === "/results") listPage(false);
  else if (path === "/games" || path.startsWith("/games/")) gamesPage(path.slice(7));
  else if (path === "/live") livePage();
  else if (path === "/teams") teamsPage();
  else if (path.startsWith("/teams/") && teams[path.slice(7)]?.event_id===lgc.event_id) legendTeamPage(teams[path.slice(7)]);
  else if (path.startsWith("/teams/")) teamPage(path.slice(7));
  else if (path === "/events") eventsPage();
  else if (path.startsWith("/events/")) eventPage(path.slice(8));
  else if (path === "/compare" && typeof RFTVAnalytics !== "undefined") {
    const q = new URLSearchParams(location.search);
    RFTVAnalytics.renderComparePage(q.get("a") || "", q.get("b") || "", q.get("event") || "worlds-2026");
  }
  else if (path === "/champions" && typeof RFTVAnalytics !== "undefined") {
    const q = new URLSearchParams(location.search);
    RFTVAnalytics.renderChampionsDirectory(q.get("event") || "all", q.get("role") || "all", q.get("q") || "");
  }
  else if (path.startsWith("/champions/") && typeof RFTVAnalytics !== "undefined") {
    const q = new URLSearchParams(location.search);
    RFTVAnalytics.renderChampionPage(path.slice(11), q.get("event") || "all");
  }
  else if (path.startsWith("/matches/lgc-s4-")) legendMatchPage(path.slice(9));
  else if (path.startsWith("/matches/")) matchPage(path.slice(9));
  else notFound();
  Scout.mount(path);
  if (typeof recordRftvView === "function") recordRftvView(path);
  
}

function navigate(target, { replace = false, restore = false, keepScroll = false } = {}) {
  const url = new URL(target, location.origin);
  url.pathname = sitePath(url.pathname);
  if (!restore) {
    saveScroll();
    const from = { url: currentUrl(), scroll: window.scrollY };
    const isDetail = /^\/(?:matches|players|teams|news)\/[^/]+/.test(url.pathname);
    const state = { from: isDetail ? from : null };
    const toStory=/^\/news\/[^/]+/.test(url.pathname);
    if(!replace&&/^\/(?:news\/?)?$/.test(sitePath(location.pathname))){
      const row=document.activeElement?.closest(".news-row");
      const newsFocus=toStory&&row?.pathname===url.pathname?row.pathname:null;
      if(newsFocus||history.state?.newsFocus)history.replaceState({...history.state,newsFocus},"",location.href);
      if(toStory)state.newsTrail={url:from.url,depth:1};
    }else if(toStory&&history.state?.newsTrail){
      const trail=history.state.newsTrail;
      state.newsTrail={...trail,depth:trail.depth+(replace?0:1)};
    }
    if (url.pathname.startsWith("/events/")) {
      if (/^\/events\/?(?:[?#]|$)/.test(from.url)) state.eventList = from.url;
      else if (sitePath(location.pathname) === url.pathname) state.eventList = history.state?.eventList;
    }
    if (sitePath(location.pathname)===url.pathname && url.pathname.startsWith('/teams/'))replace=true;
    if (replace) {
      state.from = history.state?.from || null;
      state.filtersOpen = !!history.state?.filtersOpen;
    }
    history[replace ? "replaceState" : "pushState"](state, "", siteBase + url.pathname + url.search + url.hash);
  }
  const previousScroll = window.scrollY;
  render();
  requestAnimationFrame(() => {
    if (restore) {
      window.scrollTo({ top: Number(storageGet(`scroll:${currentUrl()}`) || 0), behavior: "instant" });
      const target=history.state?.newsFocus;
      if(target)Array.from(main.querySelectorAll(".news-row")).find(a=>a.pathname===target)?.focus({preventScroll:true});
    }
    else if (keepScroll) window.scrollTo({ top: previousScroll, behavior: "instant" });
    else if (url.hash) document.getElementById(url.hash.slice(1))?.scrollIntoView({ behavior: "instant" });
    else window.scrollTo({ top: 0, behavior: "instant" });
  });
}

function updateQuery(updates, keepScroll = false) {
  const query = new URLSearchParams(location.search);
  for (const [key, value] of Object.entries(updates)) {
    if (value) query.set(key, value); else query.delete(key);
  }
  navigate(routeUrl(sitePath(location.pathname), query), { replace: true, keepScroll });
}

function selectGame(number, jumpToDraft = true) {
  const query = new URLSearchParams(location.search);
  query.set("game", number);
  const open = document.getElementById("draft")?.open;
  const scope = document.querySelector("[data-stats-scope].active")?.dataset.statsScope;
  if (scope && scope !== "all") query.set("stats", number);
  navigate(routeUrl(sitePath(location.pathname), query) + (jumpToDraft ? "#draft" : ""),
    {replace:true, keepScroll:!jumpToDraft});
  const draft = document.getElementById("draft");
  if (draft && open) draft.open = true;
  document.querySelector(jumpToDraft ? "#draft summary" : ".bp-game-btn.active")?.focus({preventScroll:true});
}

function toast(message) {
  const element = document.querySelector("#toast");
  element.textContent = message;
  element.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { element.hidden = true; }, 2500);
}

document.addEventListener("click", async event => {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const gameButton = event.target.closest("[data-game]");
  if (gameButton) { event.preventDefault(); selectGame(gameButton.dataset.game); return; }
  if (event.target.closest("[data-share]")) {
    const query = new URLSearchParams({game:event.target.closest("[data-share]").dataset.share});
    const url = location.origin + siteBase + routeUrl(sitePath(location.pathname), query) + "#draft";
    try { await navigator.clipboard.writeText(url); toast("本局 BP 链接已复制"); }
    catch { window.prompt("复制本局 BP 链接", url); }
    return;
  }
  if (event.target.closest("[data-overview]")) {
    event.preventDefault();
    navigate(sitePath(location.pathname) + location.search + "#overview", { replace: true });
    return;
  }
  const toggleFilters = event.target.closest("[data-filter-toggle]");
  if (toggleFilters) {
    const open = toggleFilters.getAttribute("aria-expanded") !== "true";
    history.replaceState({...history.state, filtersOpen: open}, "", location.href);
    toggleFilters.setAttribute("aria-expanded", String(open));
    toggleFilters.textContent = open ? "收起筛选" : "展开筛选";
    return;
  }
  const remove = event.target.closest("[data-remove-filter]");
  if (remove) { updateQuery({ [remove.dataset.removeFilter]: "" }); return; }
  const groupButton = event.target.closest("[data-group]");
  if (groupButton) { updateQuery({ group: groupButton.dataset.group }); return; }
  if (event.target.closest("[data-reset-filters]")) { updateQuery(Object.fromEntries([...event.target.closest("form").elements].filter(el => el.name).map(el => [el.name, ""]))); return; }
  if (event.target.closest("[data-retry]")) { location.reload(); return; }
  const anchor = event.target.closest("a[href]");
  if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
  if (anchor.matches(".skip-link")) {
    event.preventDefault();
    main.focus({preventScroll:true});
    main.scrollIntoView({block:"start",behavior:"instant"});
    return;
  }
  const url = new URL(anchor.href, location.origin);
  if (url.origin !== location.origin) return;
  url.pathname = sitePath(url.pathname);
  if (!/^\/(?:(?:matches|players|teams|news|events|live|games|results|compare|champions)(?:\/|$)|$)/.test(url.pathname)) return;
  event.preventDefault();
  if (anchor.hasAttribute("data-return") && history.state?.from) {
    saveScroll();
    if(anchor.hasAttribute("data-news-return")&&history.state.newsTrail)history.go(-history.state.newsTrail.depth);
    else history.back();
    return;
  }
  const keepScroll = !!anchor.closest(".club-tabs,.player-tabs,.event-tabs,.stage-tabs,.an-tabs,.region-bar,.pm-more-btn") || (url.pathname === sitePath(location.pathname) && url.search !== location.search);
  const keyboardPageChange = event.detail === 0 && url.pathname !== sitePath(location.pathname) && !url.hash;
  navigate(url.href, { keepScroll });
  if(anchor.closest(".player-pages"))focusPlayerResults();
  else if(event.detail===0&&anchor.closest("#champ-profile-root .an-tabs"))
    main.querySelector('#champ-profile-root .an-tab[aria-current="true"]')?.focus({preventScroll:true});
  else if(event.detail===0&&anchor.closest(".event-results .stage-tabs"))
    main.querySelector('.event-results .stage-tabs [aria-current="true"]')?.focus({preventScroll:true});
  else if(keyboardPageChange)main.focus({preventScroll:true});
});

document.addEventListener("change", event => {
  if (event.target.matches("[data-demo-toggle]")) { updateQuery({ demo: event.target.checked ? "1" : "" }); return; }
  const form = event.target.closest("[data-filters]");
  if (form) {
    updateQuery(Object.fromEntries(new FormData(form)), !!form.closest(".event-results"));
    document.getElementById(event.target.id)?.focus({preventScroll:true});
  }
});
document.addEventListener("submit", event => { if (event.target.matches("[data-filters]")) event.preventDefault(); });
window.addEventListener("popstate", () => navigate(currentUrl(), { restore: true }));
window.addEventListener("pagehide", saveScroll);
history.scrollRestoration = "manual";

async function fetchCatalog() {
  for (let i=0; i<2; i++) {
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),20000);
    try {
      const response=await fetch("/rftv-preview/catalog.json?v=ec5a425cd0ae4b7a",{signal:controller.signal,cache:i?"reload":"default"});
      if (!response.ok) throw new Error("Catalog HTTP "+response.status);
      return await response.json();
    } catch(error) {
      if(i) throw error;
    } finally {
      clearTimeout(timer);
    }
  }
}

async function load() {
  const attempt = ++requestNumber;
  main.innerHTML = '<div class="loading" role="status">正在载入赛事档案…</div>';
  let received=false;
  try {
    const data=await fetchCatalog();
    received=true;
    if (attempt !== requestNumber) return;
    data.news=data.news.filter(n=>publishedNews(n));
    catalog = data;
    const today=dateParts(Date.now()).date;
    if(!data.events.some(e=>e.id==='lgc-s4'))data.events.unshift({id:'lgc-s4',name:'2026 虎牙传奇杯 S4（老头杯）',short:'老头杯 S4',category:'传奇杯',status:today>'2027-01-17'?'finished':today<'2026-12-24'?'upcoming':'live',team_count:8,date_label:'2026.12.24 – 2027.01.17',stages:['swiss','knockout']});
    if(!data.teams.some(t=>t.id==='krx'))data.teams.push({id:'krx',short:'DRX',name:'KIWOOM DRX'});
    activeSquads=data.active_squads||{};
    const known=new Set(data.teams.map(t=>t.id));
    for(const row of data.rankings){
      if(!known.has(row.team))data.teams.push({id:row.team,short:row.team.toUpperCase(),name:row.name});
    }
    teams = Object.fromEntries(data.teams.map(team => [team.id, team]));
    registerLegendMatches(data);
    events = Object.fromEntries(data.events.map(item => [item.id, item]));
    render();
    requestAnimationFrame(() => {
      if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "instant" });
      else window.scrollTo({ top: Number(storageGet(`scroll:${currentUrl()}`) || 0), behavior: "instant" });
    });
  } catch (error) {
    if (attempt !== requestNumber) return;
    console.error(received?"赛事页面渲染失败":"赛事数据下载失败",error);
    const title=received?"赛事页面未能显示":"赛事数据下载失败";
    const hint=received?"请重新加载页面以获取最新版本。":"请检查网络连接后重试。";
    main.innerHTML = `<section class="panel error-panel"><h1>${title}</h1><p>${hint}</p><button class="primary-button" data-retry>重新加载</button></section>`;
  }
}

load();
