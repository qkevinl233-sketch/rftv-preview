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
const statuses = { scheduled: "待开赛", live: "进行中", finished: "已结束", postponed: "已改期", cancelled: "已取消", tbd: "待公布" };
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
  if (!value) return { date: "日期待公布", time: "待定", monthDay: "待公布", long: "开赛时间待公布" };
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

function matchRow(match) {
  const time = dateParts(match.start);
  const event = events[match.event_id];
  let result = `<span class="match-status ${match.status === "live" ? "live" : ""}">${statuses[match.status]}</span>`;
  if (match.score && ["finished", "live"].includes(match.status)) {
    result = `<span class="match-score">${match.score.map((score, index) => `<span class="${match.score[index] > match.score[1 - index] ? "win" : ""}">${score}</span>`).join(' <span class="muted">:</span> ')}</span>`;
  }
  return `<article class="match-row ${match.status}" id="match-${escapeHtml(match.id)}">
    <div class="match-time">${time.time}<small>${match.status === "live" ? "进行中" : time.monthDay}</small></div>
    <a class="match-teams" href="/matches/${encodeURIComponent(match.id)}" aria-label="${escapeHtml(teams[match.teams[0]].short)} 对阵 ${escapeHtml(teams[match.teams[1]].short)} 比赛详情">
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
  return [...matches].sort((a, b) => ((a.start ? Date.parse(a.start) : Infinity) - (b.start ? Date.parse(b.start) : Infinity)) * (descending ? -1 : 1));
}

function option(value, label, selected) {
  return `<option value="${escapeHtml(value)}" ${value === selected ? "selected" : ""}>${escapeHtml(label)}</option>`;
}

function filters(query, schedule) {
  const eventOptions = catalog.events.filter(event => !event.demo || query.get("demo") === "1");
  return `<section class="panel filter-panel"><div class="panel-heading"><h2>筛选比赛</h2></div><form class="form-stack" data-filters>
    <div class="form-field"><label for="event-filter">赛事</label><select id="event-filter" name="event">${option("", "全部赛事", query.get("event") || "")}${eventOptions.map(event => option(event.id, event.name, query.get("event"))).join("")}</select></div>
    <div class="form-field"><label for="stage-filter">比赛阶段</label><select id="stage-filter" name="stage">${option("", "全部阶段", query.get("stage") || "")}${Object.entries(stages).map(([key, name]) => option(key, name, query.get("stage"))).join("")}</select></div>
    <div class="form-field"><label for="date-filter">比赛日期</label><input id="date-filter" name="date" type="date" value="${escapeHtml(query.get("date") || "")}"></div>
    ${schedule ? `<div class="form-field"><label for="status-filter">状态</label><select id="status-filter" name="status">${option("", "全部状态", query.get("status") || "")}${["scheduled", "live", "postponed", "cancelled", "tbd"].map(status => option(status, statuses[status], query.get("status"))).join("")}</select></div>` : ""}
    <button type="button" class="reset-button" data-reset-filters>清除筛选</button>
  </form></section>`;
}

function listPage(schedule) {
  const query = new URLSearchParams(location.search);
  const title = schedule ? "赛程" : "赛果";
  document.title = `${title} · 峡谷赛程`;
  const showDemo = query.get("demo") === "1";
  let matches = catalog.matches.filter(match => (showDemo || !match.demo) && (schedule ? match.status !== "finished" : match.status === "finished"));
  for (const field of ["event", "stage", "status", "date"]) {
    const value = query.get(field);
    if (!value) continue;
    matches = matches.filter(match => (field === "date" ? dateParts(match.start).date : field === "event" ? match.event_id : match[field]) === value);
  }
  matches = sortMatches(matches, !schedule);
  const group = schedule && query.get("group") === "event" ? "event" : "date";
  const toggle = "";
  const sort = schedule ? `<div class="segmented" aria-label="赛程分组"><button data-group="event" aria-pressed="${group === "event"}">按赛事</button><button data-group="time" aria-pressed="${group === "date"}">按时间</button></div>` : `<span class="small">按比赛日期倒序</span>`;
  main.innerHTML = `${pageHeading(title, "", schedule ? "SCHEDULE" : "RESULTS")}
    <div class="page-grid listing-layout"><div><div class="toolbar">${sort}${toggle}</div>
      ${panel(schedule ? "即将进行的比赛" : "已结束的比赛", matches.length ? groupedMatches(matches, group) : emptyState(schedule ? "暂无已确认赛程" : "没有符合条件的比赛", "可调整右侧筛选，或查看其他比赛。", schedule ? "/results" : "/results", "查看全部赛果"))}
      <p class="active-filter">共 ${matches.length} 场 · 日期按北京时间分组${showDemo ? " · 含演示数据" : ""}</p>
    </div><aside class="sidebar">${filters(query, schedule)}${spotlight()}</aside></div>`;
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
  return `<div class="lineup"><h3>最终上场阵容</h3><div class="lineup-grid">${[game.blue, game.red].filter(Boolean).map(teamId => `<div class="lineup-team"><strong class="small">${escapeHtml(teams[teamId].short)}</strong>${Object.keys(roles).map(role => {
    const member = game.lineups[teamId]?.find(item => item.role === role);
    return member ? `<div class="lineup-member"><span class="muted">${roles[role]}</span>${championAvatar(member.champion, true)}<span>${escapeHtml(member.player || catalog.champions[member.champion]?.name || "")}</span></div>` : "";
  }).join("")}</div>`).join("")}</div></div>`;
}

function horizontalDraft(game) {
  const actions = game.actions || [];
  if (!actions.length || !game.blue || !game.red) return "";
  const side = (teamId, color) => {
    const picks = actions.filter(action => action.team === teamId && action.kind === "pick");
    const bans = actions.filter(action => action.team === teamId && action.kind === "ban");
    const cards = Array.from({ length: 5 }, (_, index) => {
      const action = picks[index];
      if (!action) return `<div class="draft-pick-slot vacant"><span class="slot-order">选用 ${index + 1}</span><span class="vacant-hero">?</span><span class="slot-name">待确认</span></div>`;
      const champion = catalog.champions[action.champion];
      const art = champion?.portrait || champion?.image;
      return `<div class="draft-pick-slot" title="第 ${action.sequence} 步 · ${escapeHtml(teams[teamId].short)} 选用 ${escapeHtml(champion?.name || action.champion)}"><span class="slot-order">${String(action.sequence).padStart(2, "0")} · 第 ${index + 1} 手</span>${art ? `<img class="pick-portrait" src="${escapeHtml(art)}" alt="" loading="lazy" data-remove-broken>` : ""}<span class="slot-name">${escapeHtml(champion?.name || action.champion)}</span></div>`;
    }).join("");
    const banSlots = Array.from({ length: 5 }, (_, index) => {
      const action = bans[index];
      if (!action) return '<span class="board-ban vacant" aria-label="禁用待确认">?</span>';
      const champion = catalog.champions[action.champion];
      return `<span class="board-ban" title="第 ${action.sequence} 步 · 禁用 ${escapeHtml(champion?.name || action.champion)}">${championAvatar(action.champion, true)}<span>${String(action.sequence).padStart(2, "0")}</span></span>`;
    }).join("");
    return `<section class="draft-board-side ${color}" aria-label="${escapeHtml(teams[teamId].short)} ${color === "blue" ? "蓝方" : "红方"}禁选"><div class="board-side-heading"><strong>${escapeHtml(teams[teamId].short)}</strong><span>${color === "blue" ? "蓝方" : "红方"}${game.first_pick === teamId ? " · 先手" : " · 后手"}</span></div><div class="draft-picks">${cards}</div><div class="board-bans"><span class="board-bans-label">禁用</span>${banSlots}</div></section>`;
  };
  const flow = Object.entries(phases).map(([phase, label]) => {
    const steps = actions.filter(action => action.phase === phase);
    if (!steps.length) return "";
    return `<section class="draft-flow-phase"><h3>${label}</h3><div class="draft-flow-steps">${steps.map(action => `<div class="flow-step ${action.side} ${action.kind}"><span class="flow-step-meta"><b>${String(action.sequence).padStart(2, "0")}</b> ${escapeHtml(teams[action.team].short)}</span><span class="flow-champion">${championAvatar(action.champion, true)}<span>${escapeHtml(catalog.champions[action.champion]?.name || action.champion)}</span></span><span class="flow-kind">${action.kind === "ban" ? "⊘ 禁用" : "+ 选用"}${action.order_group ? " · 同轮双选" : ""}</span></div>`).join("")}</div></section>`;
  }).join("");
  return `<div class="desktop-draft"><div class="draft-board">${side(game.blue, "blue")}<span class="draft-board-vs" aria-hidden="true">VS</span>${side(game.red, "red")}</div><div class="draft-flow"><p class="draft-flow-title">BP 操作顺序</p>${flow}</div></div>`;
}

function draftHtml(match, game) {
  if (!game) return panel("逐局 BP", emptyState("BP 待公布", "本场尚未有可展示的逐局记录。"));
  const actions = game.actions || [];
  const context = game.blue && game.red ? `<div class="draft-context"><span class="side-name blue">${emblem(game.blue)}${escapeHtml(teams[game.blue].short)} <span class="pill blue">蓝方</span></span><span class="first-pick">${game.first_pick ? `先手 ${escapeHtml(teams[game.first_pick].short)}` : "先手待确认"}${game.patch ? ` · ${escapeHtml(game.patch)}` : ""}</span><span class="side-name red">${escapeHtml(teams[game.red].short)}${emblem(game.red)}<span class="pill red">红方</span></span></div>` : '<div class="status-explanation">本局选边与先手记录待补充</div>';
  let body = "";
  if (actions.length) {
    body = Object.entries(phases).map(([phase, label]) => {
      const items = actions.filter(action => action.phase === phase);
      return items.length ? `<section class="draft-phase"><h3 class="draft-phase-title">${label}</h3>${items.map(draftAction).join("")}</section>` : "";
    }).join("");
  } else {
    body = emptyState(game.draft_status === "pending" ? "BP 待公布" : "BP 顺序暂缺", "已收录的回放可以在上方打开。");
  }
  return `<section id="draft" class="panel draft-panel"><div class="panel-heading"><h2>第 ${game.number} 局 BP ${demoPill(match)}</h2><a href="#overview" data-overview>回到比赛概览</a></div>
    <div class="draft-toolbar"><div class="segmented" aria-label="选择 BP 局次">${match.games.map(item => `<button data-game="${item.number}" aria-pressed="${item.number === game.number}">第 ${item.number} 局</button>`).join("")}</div><button class="text-button" data-share>复制本局 BP 链接</button></div>
    ${context}${fearlessHtml(match, game)}${game.draft_status === "partial" ? '<p class="draft-missing">BP 记录不完整 · 下方仅展示已确认的动作，序号保留原顺序。</p>' : ""}${horizontalDraft(game)}<div class="mobile-draft-timeline">${body}</div>${game.lineups ? `<details class="roster-fold"><summary>最终阵容</summary>${lineupHtml(game)}</details>` : ""}
    </section>`;
}


function matchPage(matchId) {
  const match = catalog.matches.find(item => item.id === matchId);
  if (!match) return notFound();
  const query = new URLSearchParams(location.search);
  const game = match.games.find(item => item.number === Number(query.get("game"))) || match.games[0];
  const source = history.state?.from;
  const returnUrl = source?.url || eventLink(match);
  const returnLabel = source ? source.url.startsWith("/results") ? "返回赛果" : source.url.startsWith("/events") ? "返回赛事" : source.url.startsWith("/teams/") ? "返回战队" : source.url.startsWith("/players/") ? "返回选手" : source.url.startsWith("/news/") ? "返回资讯" : source.url.startsWith("/matches/") ? "返回上场比赛" : source.url.startsWith("/matches") ? "返回赛程" : "返回首页" : "查看赛事";
  document.title = `${match.teams.map(id => teams[id].short).join(" vs ")} · 峡谷赛程`;
  const related = sortMatches(catalog.matches.filter(item => item.event_id === match.event_id && item.stage === match.stage && item.id !== match.id)).slice(0, 6);
  const teamBlock = teamId => `<a class="series-team" href="/teams/${encodeURIComponent(teamId)}" aria-label="查看 ${escapeHtml(teams[teamId].name)} 战队">${emblem(teamId)}<strong>${escapeHtml(teams[teamId].short)}</strong><small>${escapeHtml(teams[teamId].name)}</small></a>`;
  let center = `<div class="series-score">${escapeHtml(dateParts(match.start).time)}</div>`;
  if (match.score && ["finished", "live"].includes(match.status)) center = `<div class="series-score">${match.score[0]}<span class="colon">:</span>${match.score[1]}</div>`;
  const gameCards = gameIndex(match,game);
  main.innerHTML = `<div class="back-row"><a class="back-link" href="${escapeHtml(returnUrl)}" ${source ? "data-return" : ""}>${returnLabel}</a><span class="breadcrumbs"><a href="/events/${escapeHtml(match.event_id)}">${escapeHtml(events[match.event_id].short)}</a> / ${escapeHtml(match.round || stages[match.stage])}</span></div>
    <div class="page-grid"><div class="content-stack"><section id="overview" class="panel"><div class="series-header"><a class="series-event" href="${eventLink(match)}">${escapeHtml(events[match.event_id].name)} · ${escapeHtml(match.round || stages[match.stage])}</a><div class="series-versus">${teamBlock(match.teams[0])}<div>${center}<p class="series-state">${statuses[match.status]} · Bo${match.best_of}</p></div>${teamBlock(match.teams[1])}</div><p class="series-date">${dateParts(match.start).long} · 北京时间 ${match.demo ? " · 演示数据" : ""}</p></div><div class="series-round">${escapeHtml(match.round || stages[match.stage])} · ${game?.kills ? "各局击杀比（时长）" : match.fearless ? "无畏征召" : "职业赛事"}</div>${gameCards ? `<div class="game-index">${gameCards}</div>` : '<div class="status-explanation">比赛开始后将在这里展示实际进行的各局。</div>'}</section>
    ${matchStats(match, game)}${vodHtml(match, game)}${draftHtml(match, game)}
    </div><aside class="sidebar">${panel("同阶段比赛", related.length ? `<div class="side-list">${related.map(item => `<a class="side-item" href="/matches/${escapeHtml(item.id)}">${item.teams.map(id => escapeHtml(teams[id].short)).join(" vs ")}<small>${escapeHtml(item.round || stages[item.stage])} · ${dateParts(item.start).monthDay} ${item.score ? item.score.join(" : ") : statuses[item.status]}</small></a>`).join("")}</div>` : emptyState("暂无其他比赛"))}
${spotlight()}</aside></div>`;
}

function notFound() {
  document.title = "未找到赛事记录 · 峡谷赛程";
  main.innerHTML = `<section class="panel error-panel"><h1>未找到这条赛事记录</h1><p>链接可能已更改，可以从赛事列表重新查找。</p><a class="primary-button" href="/events">查看赛事</a></section>`;
}

function render() {
  const path = decodeURIComponent(sitePath(location.pathname).replace(/\/$/, "") || "/");
  document.querySelectorAll("[data-nav]").forEach(link => {
    const active = path === "/" ? "news" : path.startsWith("/matches/") && catalog.matches.some(m=>m.id===path.slice(9)&&m.status==="finished") ? "results" : path.split("/")[1];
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
  else if (path === "/live") livePage();
  else if (path === "/teams") teamsPage();
  else if (path.startsWith("/teams/") && teams[path.slice(7)]?.event_id===lgc.event_id) legendTeamPage(teams[path.slice(7)]);
  else if (path.startsWith("/teams/")) teamPage(path.slice(7));
  else if (path === "/events") eventsPage();
  else if (path.startsWith("/events/")) eventPage(path.slice(8));
  else if (path.startsWith("/matches/lgc-s4-")) legendMatchPage(path.slice(9));
  else if (path.startsWith("/matches/")) matchPage(path.slice(9));
  else notFound();
  
}

function navigate(target, { replace = false, restore = false, keepScroll = false } = {}) {
  const url = new URL(target, location.origin);
  url.pathname = sitePath(url.pathname);
  if (!restore) {
    saveScroll();
    const from = { url: currentUrl(), scroll: window.scrollY };
    const isDetail = /^\/(?:matches|players|teams|news)\/[^/]+/.test(url.pathname);
    const state = { from: isDetail ? from : null };
    if (sitePath(location.pathname)===url.pathname && url.pathname.startsWith('/teams/'))replace=true;
    if (replace) state.from = history.state?.from || null;
    history[replace ? "replaceState" : "pushState"](state, "", siteBase + url.pathname + url.search + url.hash);
  }
  const previousScroll = window.scrollY;
  render();
  requestAnimationFrame(() => {
    if (restore) window.scrollTo({ top: Number(storageGet(`scroll:${currentUrl()}`) || 0), behavior: "instant" });
    else if (keepScroll) window.scrollTo({ top: previousScroll, behavior: "instant" });
    else if (url.hash) document.getElementById(url.hash.slice(1))?.scrollIntoView({ behavior: "instant" });
    else window.scrollTo({ top: 0, behavior: "instant" });
  });
}

function updateQuery(updates) {
  const query = new URLSearchParams(location.search);
  for (const [key, value] of Object.entries(updates)) {
    if (value) query.set(key, value); else query.delete(key);
  }
  navigate(routeUrl(sitePath(location.pathname), query), { replace: true });
}

function selectGame(number) {
  const query = new URLSearchParams(location.search);
  query.set("game", number);
  navigate(`${routeUrl(sitePath(location.pathname), query)}#draft`, { replace: true });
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
    const query = new URLSearchParams(location.search);
    if (!query.has("game")) query.set("game", "1");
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
  const groupButton = event.target.closest("[data-group]");
  if (groupButton) { updateQuery({ group: groupButton.dataset.group }); return; }
  if (event.target.closest("[data-reset-filters]")) { navigate(sitePath(location.pathname), { replace: true }); return; }
  if (event.target.closest("[data-retry]")) { load(); return; }
  const anchor = event.target.closest("a[href]");
  if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
  const url = new URL(anchor.href, location.origin);
  if (url.origin !== location.origin) return;
  url.pathname = sitePath(url.pathname);
  if (!/^\/(?:(?:matches|players|teams|news|events|live|results)(?:\/|$)|$)/.test(url.pathname)) return;
  event.preventDefault();
  if (anchor.hasAttribute("data-return") && history.state?.from) {
    saveScroll();
    history.back();
    return;
  }
  navigate(url.href);
});

document.addEventListener("change", event => {
  if (event.target.matches("[data-demo-toggle]")) { updateQuery({ demo: event.target.checked ? "1" : "" }); return; }
  const form = event.target.closest("[data-filters]");
  if (form) updateQuery(Object.fromEntries(new FormData(form)));
});
document.addEventListener("submit", event => { if (event.target.matches("[data-filters]")) event.preventDefault(); });
window.addEventListener("popstate", () => navigate(currentUrl(), { restore: true }));
window.addEventListener("pagehide", saveScroll);
history.scrollRestoration = "manual";

async function load() {
  const attempt = ++requestNumber;
  main.innerHTML = '<div class="loading" role="status">正在载入赛事档案…</div>';
  try {
    const response = await fetch("/rftv-preview/catalog.json", { signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error("API unavailable");
    const data = await response.json();
    if (attempt !== requestNumber) return;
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
  } catch {
    if (attempt !== requestNumber) return;
    main.innerHTML = '<section class="panel error-panel"><h1>赛事记录暂时加载失败</h1><p>请检查网络连接后重试。</p><button class="primary-button" data-retry>重新加载</button></section>';
  }
}

load();
