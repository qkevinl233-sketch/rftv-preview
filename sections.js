"use strict";

const rolesCN = { top: "上单", jungle: "打野", mid: "中单", bot: "下路", support: "辅助" };
const icons = {
  rank: '<path d="M6 3h12v5c0 5-3 7-6 7s-6-2-6-7zM6 5H2c0 5 2 6 5 6m11-6h4c0 5-2 6-5 6m-5 4v5m-5 1h10"/>',
  date: '<rect x="3" y="5" width="18" height="16"/><path d="M7 2v6m10-6v6M3 11h18M7 16h3m4 0h3"/>',
  games: '<path d="M3 3l4 1 13 14-2 2L4 7zM14 20l6-6M21 3l-4 1-4 5m-4 4-5 5 2 2 5-5m4-4 5-4zM4 14l6 6"/>',
  results: '<path d="M4 9a9 9 0 1 1 0 7M4 3v6h6m2-2v6l4 2"/>',
  news:'<path d="M3 4h15v16H3zM18 8h3v12h-3M6 8h9M6 12h9m-9 4h5"/>',
  arrow:'<path d="m9 5 7 7-7 7"/>',
  plus:'<path d="M12 4v16M4 12h16"/>'
};
function icon(name) {
  return `<svg class="symbol" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">${icons[name]}</svg>`;
}
function box(title, glyph, body, action="") {
  return `<section class="panel module"><div class="module-head"><h2>${icon(glyph)}${title}</h2>${action}</div>${body}</section>`;
}
function more(href,label="全部") {
  return `<a class="more" href="${href}">${label}${icon("arrow")}</a>`;
}
function rankings() {
  return box("全球战力榜","rank",`<div class="rank-list">${catalog.rankings.slice(0,10).map(row=>`<a href="${teams[row.team]?`/teams/${row.team}`:`/players?q=${encodeURIComponent(row.team.toUpperCase())}`}" class="rank-line"><b>${row.rank}</b>${emblem(row.team)}<strong>${escapeHtml(teams[row.team]?.short||row.team)}</strong><span>${escapeHtml(row.league)}</span><em>${row.score}</em></a>`).join("")}</div><div class="module-end">全球排名更新于 <time>${escapeHtml(catalog.rankings[0]?.date)}</time></div>`,'<span class="head-code">GPR</span>');
}
function miniEvents() {
  const list=catalog.events.filter(e=>!e.demo&&e.status==="upcoming");
  return box("后续赛事","date",list.map(e=>`<a class="next-event" href="/events/${escapeHtml(e.id)}"><strong>${escapeHtml(e.short)}</strong><small>${escapeHtml(e.date_label)}</small>${icon("arrow")}</a>`).join("") || '<div class="no-game">无</div>',more("/events"));
}
function shortMatch(m) {
  const [a,b]=m.teams;
  const date=dateParts(m.start);
  const sA=m.score?m.score[0]:null, sB=m.score?m.score[1]:null;
  const winA=sA!==null&&sA>sB, winB=sB!==null&&sB>sA;
  return `<a class="short-match stacked" href="/matches/${escapeHtml(m.id)}"><div class="sm-meta"><span>${escapeHtml(events[m.event_id].short)}</span><time>${m.score?date.monthDay:date.monthDay+" "+date.time}</time></div><div class="sm-team ${winA?"won":""}">${emblem(a)}<strong>${escapeHtml(teams[a].short)}</strong>${teams[a].event_id===lgc.event_id?`<small>${escapeHtml(teams[a].captain)}</small>`:""}<b class="sm-score">${sA!==null?sA:"–"}</b></div><div class="sm-team ${winB?"won":""}">${emblem(b)}<strong>${escapeHtml(teams[b].short)}</strong>${teams[b].event_id===lgc.event_id?`<small>${escapeHtml(teams[b].captain)}</small>`:""}<b class="sm-score">${sB!==null?sB:"–"}</b></div></a>`;
}
function rail() {
  const active=catalog.matches.filter(m=>!m.demo);
  const today=dateParts(Date.now());
  const games=sortMatches(active.filter(m=>dateParts(m.start).date===today.date&&["scheduled","live","finished"].includes(m.status)));
  const next=sortMatches(active.filter(m=>m.status==="scheduled"&&Date.parse(m.start)>Date.now()))[0];
  const recent=sortMatches(active.filter(m=>m.status==="finished"),true).slice(0,6);
  const topBox=games.length
    ? box("今日比赛","games",games.map(shortMatch).join(""),more("/matches",today.monthDay))
    : next
      ? box("下一场","date",shortMatch(next),more("/matches","赛程"))
      : box("今日比赛","games",'<div class="no-game">今日无赛</div>',more("/matches",today.monthDay));
  return `<aside class="home-rail">${topBox}${box("近期赛果","results",recent.map(shortMatch).join("")||'<div class="no-game">无</div>',more("/results"))}</aside>`;
}
let featureIndex=0;
function feature(){
 const pages=[
  {href:'/events/lgc-s4',title:'老头杯 · 传奇杯 S4',label:'2026 虎牙传奇杯',tag:'瑞士轮 · 8 队争夺 4 席'},
  {href:'/events/worlds-2026#swiss',title:'2026 世界赛 · 瑞士轮战绩表',label:'全球总决赛',tag:'16 支战队 · 五轮全记录'}
 ];
 const arrow=(step,title)=>`<button type="button" data-turn="${step}" aria-label="${title}"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><path d="${step<0?'M15 4l-8 8 8 8':'M9 4l8 8-8 8'}"/></svg></button>`;
 return `<div class="feature" role="region" aria-label="首页专题">${pages.map((item,i)=>`<a href="${item.href}" class="feature-page ${i===0?'legends-art':''}" ${i===featureIndex?'':'hidden'}>
 ${i===0?legendCover():'<img alt="" src="/rftv-preview/assets/news/cup.jpg">'}
 <div class="feature-title"><small>${item.label}<i></i>${item.tag}</small><h1>${item.title}</h1></div></a>`).join('')}
 <div class="feature-controls">${pages.map((page,i)=>`<button aria-label="${page.title}" data-feature="${i}" aria-pressed="${i===featureIndex}"></button>`).join("")}</div>
 ${arrow(-1,'上一个专题')}${arrow(1,'下一个专题')}</div>`;
}
function newsRows(news) {
  return news.map(n=>{
    const cls = n.category==="全球总决赛"?"hot":n.category==="国际赛事"?"good":"";
    return `<a class="news-row dense" href="/news/${escapeHtml(n.id)}"><span class="sq-tag ${cls}">${escapeHtml(n.category)}</span><span class="news-title">${escapeHtml(n.title)}</span><span class="news-meta"><span>${dateParts(n.date).monthDay}</span></span></a>`;
  }).join("");
}
function homeCommunity(){}
let activeNewsCat = "";
function recentNews(items, now=Date.now()) {
  // 北京时间含今天的 21 个自然日。
  const today=dateParts(now).date;
  const start=dateParts(now-20*86400000).date;
  const recent=[],older=[];
  for(const item of items){
    const day=dateParts(item.date).date;
    if(day>today)continue;
    (day>=start?recent:older).push(item);
  }
  const rows=newsRows(recent)||'<div class="portal-empty">近三周暂无资讯</div>';
  if(!older.length)return rows;
  return rows+`<details class="news-more"><summary><span>查看更多</span><span>收起早期资讯</span></summary>${newsRows(older)}</details>`;
}
function frontPage() {
  document.title="RFTV 峡谷赛程 · 英雄联盟赛事档案";
  const all=[...catalog.news].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
  const cats=["",...new Set(all.map(n=>n.category))];
  const filtered=activeNewsCat?all.filter(n=>n.category===activeNewsCat):all;
  const tabs=`<div class="sub-tabs" role="tablist">${cats.map(c=>`<button type="button" class="${c===activeNewsCat?"active":""}" data-news-cat="${escapeHtml(c)}">${escapeHtml(c||"全部资讯")}</button>`).join("")}</div>`;
  main.innerHTML=`<div class="front"><aside class="home-left"><div class="masthead"><a href="/" class="mast-logo"><img src="/rftv-preview/assets/mark.svg" alt="" width="46" height="46"><b>RFTV</b></a></div>${rankings()}<div id="hot-ratings"></div>${miniEvents()}</aside><div class="news-center">${feature()}${box("最新资讯","news",tabs+recentNews(filtered))}<div id="hot-posts"></div></div>${rail()}</div>`;
  homeCommunity();
}
document.addEventListener("click",e=>{
  const tab=e.target.closest("[data-news-cat]");
  if(!tab)return;
  activeNewsCat=tab.dataset.newsCat||"";
  frontPage();
  document.querySelector(".sub-tabs .active")?.scrollIntoView({block:"nearest",inline:"nearest"});
});
function storyPage(id) {
  const story=catalog.news.find(n=>n.id===id);
  if(!story)return notFound();
  document.title=story.title+" · 峡谷赛程";
  const match=catalog.matches.find(m=>m.id===story.match);
  main.innerHTML=`<div class="back-row"><a class="back-link" href="/">返回资讯</a></div><div class="page-grid"><article class="panel story"><small>${escapeHtml(story.category)}　${dateParts(story.date).date}</small><h1>${escapeHtml(story.title)}</h1>${story.cover?`<img class="story-photo" data-remove-broken src="${escapeHtml(story.cover)}" alt="">`:""}<div class="prose">${escapeHtml(story.body)}</div>${match?matchRow(match):""}${story.event?more("/events/"+story.event,"查看世界赛专题"):""}</article>${rail()}</div>`;
}
document.addEventListener("submit", e=>{
  if(!e.target.matches(".quick-search"))return;
  e.preventDefault();
  navigate(routeUrl("/players",new URLSearchParams(new FormData(e.target))));
});
document.addEventListener("click",e=>{
  const slide=e.target.closest("[data-feature],[data-turn]");
  if(slide){
    const root=slide.closest(".feature"),pages=root.querySelectorAll(".feature-page");
    featureIndex=slide.hasAttribute("data-turn")?(featureIndex+Number(slide.dataset.turn)+pages.length)%pages.length:Number(slide.dataset.feature);
    pages.forEach((page,i)=>page.hidden=i!==featureIndex);
    root.querySelectorAll("[data-feature]").forEach((b,i)=>b.setAttribute("aria-pressed",String(i===featureIndex)));
  }

});


document.addEventListener("click",e=>{
  const bp=e.target.closest("[data-bp-game]");
  if(bp){
    const open=document.getElementById("draft")?.open;
    const query=new URLSearchParams(location.search);
    query.set("game",bp.dataset.bpGame);
    if(query.has("stats"))query.set("stats",bp.dataset.bpGame);
    navigate(routeUrl(location.pathname,query),{replace:true,keepScroll:true});
    if(open)document.getElementById("draft").open=true;
  }
  const tab=e.target.closest("[data-stats-scope]");
  if(tab){
    const m=catalog.matches.find(x=>x.id===tab.dataset.matchId);
    const url=new URL(location.href);
    url.searchParams.set("stats",tab.dataset.statsScope);
    history.replaceState(history.state,"",url);
    document.getElementById("stats").outerHTML=matchStats(m,tab.dataset.statsScope);
  }
});
function profileLink(p) {
  const id=p.profileId||catalog.rosters?.current?.[p.player?.toLowerCase()];
  return id?`<a href="/players/${id}">${escapeHtml(p.player)}</a>`:escapeHtml(p.player);
}
function renderItemButtons(items) {
  const ids=(items||[]).map(Number).filter(id=>id&&catalog.items[id]);
  if (!ids.length) return "";
  return `<div class="hltv-main-gear">${ids.map(id => `<button type="button" class="hg-slot" data-item="${id}" aria-label="${escapeHtml(catalog.items[id])}" title="${escapeHtml(catalog.items[id])}"><img src="/rftv-preview/assets/items/${id}.png" alt="${escapeHtml(catalog.items[id])}" loading="lazy"></button>`).join("")}</div>`;
}
function matchStats(m,scope="all") {
  const played=m.games.filter(g=>g.kills&&g.lineups);
  if(!played.length)return "";
  const isAll=scope==="all"||!played.some(g=>String(g.number)===String(scope));
  const activeGame=isAll?null:played.find(g=>String(g.number)===String(scope));

  const tabs=`<div class="stats-tabs" role="tablist">
    <button type="button" class="st-tab ${isAll?"active":""}" data-stats-scope="all" data-match-id="${escapeHtml(m.id)}">全部（${played.length}局汇总）</button>
    ${played.map(g=>`<button type="button" class="st-tab ${!isAll&&activeGame?.number===g.number?"active":""}" data-stats-scope="${g.number}" data-match-id="${escapeHtml(m.id)}">第 ${g.number} 局</button>`).join("")}
  </div>`;

  const roleOrder=["top","jungle","mid","bot","support"];
  const fmtK=n=>n>=1000?(n/1000).toFixed(1)+"k":String(n);
  const seriesPom=isAll&&typeof RFTVAnalytics!=="undefined"?RFTVAnalytics.getSeriesPom(m):null;
  const buildTeamTable=teamId=>{
    let rows=[];
    let sideBadge="";
    let winBadge="";
    if(isAll){
      const map=new Map();
      for(const g of played){
        for(const p of (g.lineups[teamId]||[])){
          const key=p.profileId||(p.player||p.role).toLowerCase();
          if(!map.has(key))map.set(key,{profileId:p.profileId,player:p.player,role:p.role,champion:null,k:0,d:0,a:0,rixSum:0,rixN:0,hStdSum:0,items:null});
          const rec=map.get(key);
          rec.k+=Number(p.kda?.[0]||0);
          rec.d+=Number(p.kda?.[1]||0);
          rec.a+=Number(p.kda?.[2]||0);
          const rt=typeof RFTVAnalytics!=="undefined"?RFTVAnalytics.getGamePlayerRating(g.id,p.player,m.event_id):null;
          if(rt){rec.rixSum+=rt.rix;rec.hStdSum+=rt.heroStd;rec.rixN++;}
        }
      }
      rows=[...map.values()].sort((a,b)=>roleOrder.indexOf(a.role)-roleOrder.indexOf(b.role));
    }else{
      const g=activeGame;
      const isBlue=teamId===g.blue;
      sideBadge=`<span class="st-side ${isBlue?"blue":"red"}">${isBlue?"蓝方":"红方"}</span>`;
      if(teamId===g.winner)winBadge=`<span class="st-win">获胜</span>`;
      rows=[...(g.lineups[teamId]||[])].sort((a,b)=>roleOrder.indexOf(a.role)-roleOrder.indexOf(b.role)).map(p=>{
        const rt=typeof RFTVAnalytics!=="undefined"?RFTVAnalytics.getGamePlayerRating(g.id,p.player,m.event_id):null;
        return {
          profileId:p.profileId,player:p.player,role:p.role,champion:p.champion,k:p.kda?.[0]??0,d:p.kda?.[1]??0,a:p.kda?.[2]??0,
          rixSum:rt?rt.rix:0,rixN:rt?1:0,hStdSum:rt?rt.heroStd:0,dim100:rt?.dim100||null,dimDelta:rt?.dimDelta||null,rtStats:rt?.stats||null,won:rt?.won,items:p.items
        };
      });
    }
    const teamTotalKills=(isAll?played:[activeGame]).reduce((s,g)=>s+Number(g.kills?.[teamId]||0),0);
    const parseDurMins=dur=>{
      const ps=String(dur||"").split(":").map(Number);
      return ps.length===2&&Number.isFinite(ps[0])&&Number.isFinite(ps[1])?Math.max(1,ps[0]+ps[1]/60):30;
    };
    return `<table class="hltv-stats-table ${isAll?"mode-all":"mode-game"}">
      <thead>
        <tr>
          <th class="col-player"><div class="st-team-head"><a class="match-club" href="/teams/${encodeURIComponent(teamId)}">${emblem(teamId)}<strong>${escapeHtml(teams[teamId].short)}</strong></a>${sideBadge}${winBadge}</div></th>
          <th class="col-num">击杀</th>
          <th class="col-num">死亡</th>
          <th class="col-num">助攻</th>
          <th class="col-num">分均补刀(补刀)</th>
          <th class="col-num">分均经济(经济)</th>
          <th class="col-num">分均伤害(伤害)</th>
          <th class="col-num col-extra" title="参团率 = (击杀 + 助攻) ÷ 全队总击杀">参团%</th>
          <th class="col-num col-extra" title="伤害转化率 = 对英雄伤害 ÷ 经济（吃草挤奶效率）">伤转</th>
          <th class="col-num">RIX</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map((r,rIdx)=>{
          const playerGames=(isAll?played:[activeGame]).filter(g=>g.lineups[teamId].some(p=>p.player===r.player));
          const stats=playerGames.map(g=>g.advanced?.players.find(v=>v.player===r.player));
          const totalMins=playerGames.reduce((s,g)=>s+parseDurMins(g.duration),0);
          const sumOf=key=>stats.length&&stats.every(p=>Number.isFinite(p?.[key]))?stats.reduce((sum,p)=>sum+p[key],0):null;
          const csVal=sumOf("cs"),goldVal=sumOf("gold"),dmgVal=sumOf("damage");
          const csmVal=csVal!=null&&totalMins>0?(csVal/totalMins):null;
          const gpmVal=goldVal!=null&&totalMins>0?(goldVal/totalMins):null;
          const dpmVal=dmgVal!=null&&totalMins>0?(dmgVal/totalMins):null;
          const kpVal=!isAll&&r.rtStats?.kp!=null?Math.round(r.rtStats.kp):(teamTotalKills>0?Math.min(100,Math.round(((r.k+r.a)*100)/teamTotalKills)):null);
          const dmgConv=(goldVal&&dmgVal!=null)?Math.round((dmgVal*100)/goldVal):null;
          const totals=`<td class="col-num" data-value="${csmVal!=null?csmVal.toFixed(2):""}">${csmVal!=null?`${csmVal.toFixed(1)} <small class="st-sub">(${csVal})</small>`:"—"}</td><td class="col-num" data-value="${gpmVal!=null?Math.round(gpmVal):""}">${gpmVal!=null?`${Math.round(gpmVal)} <small class="st-sub">(${fmtK(goldVal)})</small>`:"—"}</td><td class="col-num" data-value="${dpmVal!=null?Math.round(dpmVal):""}">${dpmVal!=null?`${Math.round(dpmVal)} <small class="st-sub">(${fmtK(dmgVal)})</small>`:"—"}</td><td class="col-num col-extra" data-value="${kpVal??""}">${kpVal!=null?kpVal+"%":"—"}</td><td class="col-num col-extra" data-value="${dmgConv??""}">${dmgConv!=null?dmgConv+"%":"—"}</td>`;
          const rixVal=r.rixN?(r.rixSum/r.rixN):null;
          const hStdVal=r.rixN?(r.hStdSum/r.rixN):null;
          const rixCls=rixVal!=null&&typeof RFTVAnalytics!=="undefined"?RFTVAnalytics.rixClass(rixVal):"muted";
          const isPog=!isAll&&activeGame&&typeof RFTVAnalytics!=="undefined"&&RFTVAnalytics.isGamePog(activeGame.id,r.player,m.event_id);
          const isPom=isAll&&seriesPom&&seriesPom.nameLower===String(r.player||"").toLowerCase()&&seriesPom.team===teamId;
          const pogBadge=isPog?'<span class="pog-badge" title="本局胜方最高 RIX (POG)">★ POG</span>':"";
          const pomBadge=isPom?'<span class="pom-badge" title="本场系列赛最佳选手 (POM)">POM</span>':"";
          const subId=`rix-sub-${teamId}-${rIdx}`;
          const rixCell=rixVal!=null
            ?(r.dimDelta||r.dim100
              ?`<button type="button" class="rix-cell-btn ${rixCls}" data-rix-expand="${subId}" title="点击查看 RIX 贡献拆解">${rixVal.toFixed(2)}<i>▾</i></button>`
              :`<b class="${rixCls}" title="系列赛均分 | 英雄发挥 ${hStdVal>=0?"+":""}${hStdVal.toFixed(2)}">${rixVal.toFixed(2)}</b>`)
            :`<span class="muted">—</span>`;
          if (isAll) {
            return `<tr class="${isPom?"mvp-row":""}">
              <td class="col-player"><strong class="st-player-name">${profileLink(r)}${pomBadge}</strong></td>
              <td class="col-num">${r.k}</td><td class="col-num">${r.d}</td><td class="col-num">${r.a}</td>
              ${totals}<td class="col-num" data-value="${rixVal??""}">${rixCell}</td></tr>`;
          }
          const st=r.rtStats||{};
          const fmtDiffG=v=>v==null?"—":`${v>0?"+":"-"}${Math.abs(v)>=1000?(Math.abs(v)/1000).toFixed(1)+"k":Math.abs(v)}`;
          const breakdownItems=[
            ["输出火力", st.dpm!=null?`${st.dpm}/m · ${Math.round(st.dmgPct||0)}%`:"—", r.dimDelta?.combat, r.dim100?.combat],
            ["伤害转化", dmgConv!=null?`伤转 ${dmgConv}%`:(st.resEff!=null?`效能 ${st.resEff}`:"—"), r.dimDelta?.efficiency, r.dim100?.efficiency],
            ["对线压制", st.diffGold!=null?`对位 ${fmtDiffG(st.diffGold)}`:"—", r.dimDelta?.matchup, r.dim100?.matchup],
            ["参团视野", kpVal!=null?`参团 ${kpVal}%${st.vpm!=null?` · 视野 ${st.vpm}/m`:""}`:"—", r.dimDelta?.utility, r.dim100?.utility],
            ["胜负手", r.won?"胜局影响":"逆风承压", r.dimDelta?.impact, r.dim100?.impact],
          ];
          const breakdownRow=(r.dimDelta||r.dim100)?`<tr id="${subId}" class="rix-sub-row" hidden><td colspan="10"><div class="rix-sub-head"><span>1.00 同位置职业基准 → 本局 RIX <b class="${rixCls}">${rixVal.toFixed(2)}</b> 贡献拆解</span><span class="muted">正值加分 · 负值扣分</span></div><div class="rix-sub-grid">
            ${breakdownItems.map(([lbl,meta,delta,d100])=>{
              if(delta!=null){
                const cls=delta>0.005?"pos":delta<-0.005?"neg":"muted";
                const pct=Math.min(50,Math.round((Math.abs(delta)/0.22)*50));
                const dir=delta>=0?"right":"left";
                return `<div class="rsg-item"><div class="rsg-meta"><strong>${lbl}</strong><small>${meta}</small></div><div class="rsg-mid-bar"><i class="rsg-fill ${dir} ${cls}" style="width:${pct}%"></i></div><b class="${cls}">${delta>=0?"+":""}${delta.toFixed(2)}</b></div>`;
              }
              return `<div class="rsg-item"><div class="rsg-meta"><strong>${lbl}</strong><small>${meta}</small></div><div class="rsg-bar"><i style="width:${d100||50}%"></i></div><b>${d100??"—"}</b></div>`;
            }).join("")}
            <div class="rsg-std"><div><strong>英雄发挥</strong><small>相对该英雄均分</small></div><b class="${hStdVal>=0.04?"pos":hStdVal<=-0.04?"neg":""}">${hStdVal>=0?"+":""}${hStdVal.toFixed(2)}</b></div>
          </div></td></tr>`:"";
          return `<tr class="${isPog?"mvp-row":""}">
            <td class="col-player">
              <div class="st-player-row">
                <a class="st-champ-wrap" href="/champions/${encodeURIComponent(r.champion)}" title="查看 ${escapeHtml(catalog.champions[r.champion]?.name||r.champion)} 英雄档案">${championAvatar(r.champion)}</a>
                <strong class="st-player-name">${profileLink(r)}${pogBadge}</strong>
                ${renderItemButtons(r.items)}
              </div>
            </td>
            <td class="col-num">${r.k}</td><td class="col-num">${r.d}</td><td class="col-num">${r.a}</td>
            ${totals}<td class="col-num" data-value="${rixVal??""}">${rixCell}</td></tr>${breakdownRow}`;
        }).join("")}
      </tbody>
    </table>`;
  };

  const objStrip=!isAll&&activeGame&&typeof RFTVAnalytics!=="undefined"?RFTVAnalytics.renderObjectivesStrip(m,activeGame):"";
  const laneDiff=typeof RFTVAnalytics!=="undefined"&&typeof RFTVAnalytics.renderLaneDiffPanel==="function"?RFTVAnalytics.renderLaneDiffPanel(m,isAll?null:activeGame):"";
  return `<section id="stats" class="panel">
    <div class="panel-heading"><h2><span class="section-mark"></span>比赛数据</h2><div class="an-head-actions">${typeof RFTVAnalytics!=="undefined"?RFTVAnalytics.rixHelpBtn():""}<span class="muted">${isAll?"全场累计 · 胜方 POM":`第 ${activeGame.number} 局`}</span><button type="button" class="an-act-btn primary" data-share-card="match" data-sc-mid="${escapeHtml(m.id)}" data-sc-scope="${escapeHtml(String(isAll?"all":activeGame.number))}">生成战报图</button></div></div>
    ${tabs}
    ${objStrip}
    <div class="hltv-stats-stack">${m.teams.map(buildTeamTable).join("")}</div>${laneDiff}${activeGame?advancedStats(activeGame):""}
  </section>`;
}
document.addEventListener("click",e=>{
  const item=e.target.closest("[data-item]");
  if(item)toast(catalog.items[item.dataset.item]);
});

let directoryData;
let directoryRequest;
const stateCN={suspended:"停赛","passed away":"已故",acive:"现役",active:"现役",retired:"退役",inactive:"非活跃",banned:"禁赛",deceased:"已故"};
function position(p) {
  return (p.roles||p.role||"").split(",").map(r=>({adc:"bot",ad:"bot",jgl:"jungle",jg:"jungle",sup:"support",utility:"support"}[r.trim().toLowerCase()]||r.trim().toLowerCase())).filter(Boolean);
}
function rosterTeam(id) {
  return directoryData.records[id]?.team;
}
function initDirectory(data) {
  Object.assign(data.details['70299']??={}, {photo:'/rftv-preview/assets/players/70299-blg.jpg',photo_source:'https://www.ithome.com/1/045/941.htm'});
  for(const [club,squad] of Object.entries(activeSquads)){
    for(const id of Object.values(squad.roles).flat()) (data.details[id]??={}).team=teams[club].name;
  }
  const records={};
  for(const match of sortMatches(catalog.matches.filter(m=>m.event_id==="worlds-2026"||m.event_id==="msi-2026"),true)){
    for(const g of match.games)for(const [t,line] of Object.entries(g.lineups||{}))for(const p of line){
      const id=catalog.rosters.current[p.player.toLowerCase()];
      if(!id)continue;
      const record=records[id]??={team:t,code:p.gol_id,matches:[]};
      if(!record.matches.includes(match))record.matches.push(match);
    }
  }
  for(const [id,info] of Object.entries(data.details)){
    if(info.photo&&!playerImages[id]&&!info.photo.startsWith('/rftv-preview/assets/'))delete info.photo;
  }
  for(const [id,url] of Object.entries(playerImages)){
    if(!data.players[id])continue;
    const cur=data.details[id]?.photo||"";
    const hasOriginalPortrait=cur.startsWith('/rftv-preview/assets/players/')&&!cur.includes('/official/');
    if(url.includes('/official/')&&hasOriginalPortrait)continue;
    (data.details[id]??={}).photo=url;
  }
  directoryData={...data,records};
  const teamRegions=new Map(catalog.rankings.map(r=>[r.team,r.league]));
  const membership=new Map(Object.entries(activeSquads).flatMap(([club,s])=>Object.values(s.roles).flat().map(id=>[id,club])));
  directoryData.entries=Object.entries(data.players).map(([id,p])=>{
    const world=teams[rosterTeam(id)];
    const club=data.details[id]?.team||p.team;
    const declared=club?Object.values(teams).find(c=>[c.short,c.name].some(v=>normalizeSearch(v)===normalizeSearch(club))):null;
    const link=data.clubs?.[id];
    const t=data.clubs?teams[link?.current]:teams[membership.get(id)]||(!activeSquads[declared?.id]?declared:null);
    const seasonClubs=link?.season||[];
    const region=teamRegions.get(t?.id)||'unknown';
    const seasonRegions=[...new Set((catalog.rosters.history[id]||[]).map(([ev])=>ev.split('/')).filter(([k,y])=>leagueOrder.includes(k)&&y==='2026').map(([k])=>k))];
    const aliases={"70299":"南大根 迪亚布尔","1971":"李相赫 飞科 大魔王","35381":"左手","52625":"阿宾"};
    const effClubs=t?[t]:seasonClubs.map(cid=>teams[cid]).filter(Boolean);
    const terms=[p.id,aliases[id],data.details?.[id]?.handle,p.title,p.name,p.romanized_name,...effClubs.flatMap(c=>[c.short,c.name])].filter(Boolean).join(" ").toLowerCase();
    const compact=terms.split(" ").map(normalizeSearch).join("|");
    const names=[p.id,aliases[id],data.details?.[id]?.handle,p.name,p.romanized_name,p.title].filter(Boolean).map(normalizeSearch).join("|");
    return {id,p,terms,t,world,region,seasonRegions,seasonClubs,names,compact:compact+"|"+names};
  }).sort((a,b)=>(records[b.id]?.matches.length||0)-(records[a.id]?.matches.length||0)||a.p.id.localeCompare(b.p.id));
}
function playersPage(id) {
  if(!directoryData){
    main.innerHTML='<div class="loading">正在载入选手资料…</div>';
    const origin=currentUrl();
    loadPlayers().then(()=>{
      if(currentUrl()!==origin)return;
      playersPage(id);
      Scout.mount(id?"/players/"+id:"/players");
      
      requestAnimationFrame(()=>window.scrollTo({top:Number(storageGet("scroll:"+origin)||0),behavior:"instant"}));
    }).catch(()=>{
      directoryRequest=null;
      if(currentUrl()===origin)main.innerHTML=panel("选手资料",emptyState("选手资料暂时无法加载","请稍后重试。","/players","重试"));
    });
    return;
  }
  if(id)return playerPage(id);
  const query=new URLSearchParams(location.search);
  const val=k=>query.get(k)||"";
  const countriesList=[...new Set(directoryData.entries.map(x=>countryInfo(x.p.country).label))].sort((a,b)=>a.localeCompare(b,'zh'));
  const select=(key,label,values)=>`<select aria-label="${label}" name="${key}">${option('',label,val(key))}${values.map(([k,v])=>option(k,v,val(key))).join('')}</select>`;
  const filtered=matchingPlayers(directoryData.entries,normalizeSearch(val('q').trim())).filter(({p})=>{
    const a=val('age')?clubAge(p.birth_date):null;
    return (!val('role')||position(p).includes(val('role'))) &&
      (!val('status')||(p.status||'').toLowerCase()===val('status')) &&
      (!val('country')||countryInfo(p.country).label===countryInfo(val('country')).label) &&
      (!val('age')||a!=null&&(val('age')==='u20'?a<20:val('age')==='20'?a>=20&&a<25:a>=25));
  });
  const leagues=new Map(catalog.rankings.map(r=>[r.team,r.league]));
  const records=filtered.map(r=>{
    const ids=r.t?.id?[r.t.id]:(r.seasonClubs||[]);
    const regions=ids.length?[...new Set(ids.map(k=>leagues.get(k)).filter(Boolean))]:(r.seasonRegions||[]);
    const hasMatch=!!(directoryData.records[r.id]?.matches?.length);
    return {...r,ids,regions,hasMatch};
  }).filter(r=>r.regions.some(rg=>leagueOrder.includes(rg)));
  const entries=records.filter(r=>(!val('club')||r.ids.includes(val('club')))&&(!val("region")||r.regions.includes(val("region"))));
  const activeLeagues=val('region')?[val('region')]:leagueOrder;
  const clubSelectHtml=`<select aria-label="全部战队" name="club">${option('','全部战队',val('club'))}${activeLeagues.map(lg=>{
    const items=catalog.rankings.filter(r=>r.league===lg);
    if(!items.length)return '';
    return `<optgroup label="${escapeHtml(lg)} · ${escapeHtml(leagueNames[lg]||lg)}">${items.map(r=>option(r.team,teams[r.team]?.short||r.team.toUpperCase(),val('club'))).join('')}</optgroup>`;
  }).join('')}</select>`;
  const order=directoryOrder(query,entries,{id:["选手 ID",x=>x.p.id],name:["姓名",x=>x.p.name||x.p.romanized_name||null],country:["国家或地区",x=>x.p.country?countryInfo(x.p.country).label:null]});
  const pages=Math.max(1,Math.ceil(entries.length/30));
  const page=Math.min(pages,Math.max(1,parseInt(val("page"))||1));
  const href=n=>{const params=new URLSearchParams(query);params.set("page",n);return routeUrl("/players",params);};
  document.title="选手 · 峡谷赛程";
  main.innerHTML=`<div class="page-heading page-heading-flex"><div><h1>职业选手</h1><span class="muted small">${entries.length} 人</span></div><div class="ph-actions"><a class="an-act-btn primary" href="/compare">1v1 雷达对比</a><a class="an-act-btn" href="/players?compare=1">同位置小局对比</a></div></div><div class="page-grid"><section class="panel">${regionTabs('/players',query,records,true)}<form class="player-filter scout"><input type="hidden" name="region" value="${escapeHtml(val('region'))}"><input name="q" aria-label="搜索选手" placeholder="游戏 ID、姓名、现役战队（输入即搜）" value="${escapeHtml(val('q'))}">
    ${select("role","全部位置",Object.entries(rolesCN))}<a class="scout-reset" href="/players">重置</a>
    ${select("status","全部状态",Object.entries(stateCN).filter(([k])=>!['acive','passed away'].includes(k)))}
    ${'<select name="country" aria-label="国家和地区">'+option('',"国家和地区",val('country'))+countriesList.map(k=>option(k,k,val('country')?countryInfo(val('country')).label:'')).join('')+'</select>'}${clubSelectHtml}
    ${select('age','全部年龄',[['u20','20 岁以下'],['20','20–24 岁'],['25','25 岁及以上']])}</form>
    ${order}<div class="scout-grid">${entries.slice((page-1)*30,page*30).map(r=>{const {p,id}=r;return `<a class="scout-card" href="/players/${id}">${portrait(id)}<strong>${escapeHtml(p.id)}</strong><small>${escapeHtml(p.name||p.romanized_name||'—')}</small><small>${nationality(p.country)}</small></a>`}).join("")}</div>${entries.length?'':emptyState("未找到选手","可更换选手 ID 或清除筛选。","/players","全部选手")}
    <div class="pagination">${page>1?`<a href="${href(page-1)}">上一页</a>`:""}<span>${page} / ${pages}</span>${page<pages?`<a href="${href(page+1)}">下一页</a>`:""}</div></section><aside class="sidebar">${rankings()}</aside></div>`;
}
function applyPlayerFilter(form, keepFocus){
  const params=new URLSearchParams(new FormData(form));
  for(const key of [...params.keys()])if(!params.get(key))params.delete(key);
  navigate(routeUrl("/players",params),{replace:true,keepScroll:true});
  if(keepFocus){
    const inp=document.querySelector('.player-filter input[name="q"]');
    if(inp){inp.focus({preventScroll:true});inp.setSelectionRange(inp.value.length,inp.value.length);}
  }
}
document.addEventListener("submit",e=>{
  if(!e.target.matches(".player-filter"))return;
  e.preventDefault();
  applyPlayerFilter(e.target,false);
});
document.addEventListener("change",e=>{
  const form=e.target.closest(".player-filter");
  if(form)applyPlayerFilter(form,false);
});
let playerSearchTimer=0;
document.addEventListener("input",e=>{
  if(!e.target.matches('.player-filter input[name="q"]'))return;
  const form=e.target.closest(".player-filter");
  clearTimeout(playerSearchTimer);
  playerSearchTimer=setTimeout(()=>applyPlayerFilter(form,true),240);
});
function careerLine(team, entries) {
  const years=new Map();
  for(const ev of entries) {
    const year=ev.match(/20\d{2}/)?.[0];
    if(!year)continue;
    if(!years.has(year))years.set(year,[]);
    years.get(year).push(ev);
  }
  const links=entries.map(ev=>{
    const label=ev.replace("World Championship/","世界赛 ").replace("Mid-Season Invitational/","MSI ").replaceAll("/"," ");
    return ev==="World Championship/2026"?`<a href="/events/worlds-2026">${escapeHtml(label)}</a>`:ev==="Mid-Season Invitational/2026"?`<a href="/events/msi-2026">${escapeHtml(label)}</a>`:`<span>${escapeHtml(label)}</span>`;
  });
  return `<details class="team-history"><summary><strong>${escapeHtml(team)}</strong><span>${[...years.keys()].join(" · ")}</span>${icon("arrow")}</summary><div>${links.join("")}</div></details>`;
}
function playerPage(id) {
  const p=Object.hasOwn(directoryData.players,id)&&directoryData.players[id];
  if(!p)return notFound();
  const rec=directoryData.records[id];
  const matches=rec?.matches||[];
  const hist=catalog.rosters.history[id]||[];
  const pro=directoryData.career[rec?.code];
  const finals=(pro?.finals||[]).filter(row=>!/regional finals|qualifier|promotion|play.in|gauntlet/i.test(row[0]));
  const isWorld=t=>/\bworlds\b|world championship|全球总决赛/i.test(t);
  const ranks=directoryData.ladder[id]||[];
  const verified=directoryData.details?.[id]?.trophies;
  const trophies=verified?.map(v=>v.event.includes(String(v.year))?v.event:v.year+" "+v.event)??finals.filter(row=>row[2]==="WIN").map(row=>row[0].replace(/^Season 3 World Championship$/,"2013 全球总决赛"));
  for(const [cup,date] of p.cups||[]){
    if(cup.startsWith("World Championship/")&&!trophies.some(v=>isWorld(v)&&v.includes(date.slice(0,4))))trophies.push(date.slice(0,4)+" 全球总决赛");
  }
  const status=stateCN[p.status?.toLowerCase()]||"";
  const news=catalog.news.filter(n=>n.players?.some(k=>k.toLowerCase()===p.id.toLowerCase())||n.title.toLowerCase().split(/[\s,，、]+/).includes(p.id.toLowerCase()));
  const tiers={CHALLENGER:"最强王者",GRANDMASTER:"傲世宗师",MASTER:"超凡大师",DIAMOND:"钻石",EMERALD:"翡翠",PLATINUM:"铂金",GOLD:"黄金",SILVER:"白银",BRONZE:"青铜",IRON:"黑铁"};

  const career=new Map();
  for(const [event,team] of hist){
    if(!career.has(team))career.set(team,[]);
    career.get(team).push(event);
  }
  const row=(name,content)=>`<div class="bio-line"><strong>${escapeHtml(name)}</strong><span>${content}</span></div>`;
  const vacant=msg=>`<p class="placeholder">${msg}</p>`;
  const hasOrigin=history.state?.from;
  document.title=p.id+" · 峡谷赛程";

  const extra=directoryData.details?.[id]||{};
  const current=extra.team||p.team;
  const currentTeam=directoryData.entries.find(r=>r.id===id)?.t;
  const profileDate=p.birth_date;
  const today=dateParts(Date.now()).date;
  const age=/^\d{4}-\d{2}-\d{2}$/.test(profileDate)?Number(today.slice(0,4))-Number(profileDate.slice(0,4))-Number(today.slice(5)<profileDate.slice(5)):null;
  const stats={games:0,wins:0,kda:[0,0,0]};
  for(const match of matches)for(const game of match.games){
    const player=game.lineups?.[rec.team]?.find(v=>catalog.rosters.current[v.player.toLowerCase()]===id);
    if(!player)continue;
    stats.games++;
    stats.wins+=Number(game.winner===rec.team);
    player.kda.forEach((value,i)=>stats.kda[i]+=value);
  }

  const back=hasOrigin?.url||"/players";
  const label=back.startsWith("/matches/")?"返回比赛":back.startsWith("/events/")?"返回赛事":back.startsWith("/teams/")?"返回战队":"返回选手列表";
  const socialLinks=[["bilibili","B 站"],["weibo","微博"]].filter(([key])=>extra[key]).map(([key,name])=>{
    const raw=String(extra[key]).trim();
    const url=raw.startsWith("http")?safeUrl(raw):(key==="bilibili"?`https://space.bilibili.com/${encodeURIComponent(raw)}`:`https://weibo.com/u/${encodeURIComponent(raw)}`);
    return `<a class="social-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${name} ↗</a>`;
  });
  const social=socialLinks.length?socialLinks.join(""):`<span class="muted">暂未收录公开社媒</span>`;
  const rixMedals=typeof RFTVAnalytics!=="undefined"?RFTVAnalytics.getPlayerHonors(id):[];
  const inlineMedals=rixMedals.length?`<span class="player-honor-pills">${rixMedals.map(md=>{
    const isMvp=md.kind==="mvp";
    const evShort=md.eventName.replace("2026 ","");
    const desc=`${md.eventName} · RIX ${isMvp?"赛事 MVP":`EVP #${md.rank}`} · 全赛 ${md.rix.toFixed(2)}${md.koRix?` / 淘汰赛 ${md.koRix.toFixed(2)}`:""}`;
    return `<span class="player-honor-pill ${isMvp?"gold":"silver"}" title="${escapeHtml(desc)}">${isMvp?"★ ":""}${escapeHtml(evShort)} ${isMvp?"MVP":"EVP"}</span>`;
  }).join("")}</span>`:"";
  const playerCard=`<section class="panel bio player-card">
    <div class="player-portrait">${extra.photo?`<img src="${escapeHtml(extra.photo)}" alt="${escapeHtml(p.id)} 选手肖像" data-fallback="/rftv-preview/assets/player-placeholder.svg" decoding="sync" fetchpriority="high">`:`<img class="portrait-fallback" src="/rftv-preview/assets/player-placeholder.svg" alt="${escapeHtml(p.id)} 默认肖像">`}<small>${escapeHtml(position(p).map(v=>rolesCN[v]).filter(Boolean).join(" / ")||status)}</small></div>
    <header class="player-name-head"><div class="player-name-row"><h1>${escapeHtml(p.id)}</h1>${inlineMedals}</div><span>${escapeHtml([...new Set([p.name,p.romanized_name].filter(Boolean))].join(" · "))}</span></header>
    <div class="socials">${social}</div>
    ${row("年龄",age!==null&&age>=0?`${age} 岁 · ${profileDate}`:"—")}
    ${row("国家和地区",nationality(p.country))}
    ${row("目前战队",currentTeam?teamLink(currentTeam.id):escapeHtml(current||"—"))}
    ${rec?row("2026 世界赛",teamLink(rec.team)):""}
    ${row("状态",escapeHtml(status||"—"))}
    ${row("累计奖金（估算）",money(extra.earnings_usd))}
  </section>`;
  const trophyMeta=t=>{
    const yr=Number(t.match(/20\d\d/)?.[0]||0);
    if(isWorld(t))return {src:yr&&yr<=2021?"/rftv-preview/assets/trophies/worlds-classic.png":"/rftv-preview/assets/trophies/worlds-tiffany.png",cls:"world-title"};
    if(/\bmsi\b|mid-season invitational/i.test(t))return {src:"/rftv-preview/assets/trophies/msi.png",cls:"major-title"};
    if(/esports world cup|\bewc\b/i.test(t))return {src:"/rftv-preview/assets/trophies/ewc.png",cls:"major-title"};
    if(/first stand/i.test(t))return {src:"/rftv-preview/assets/trophies/first-stand.png",cls:"major-title"};
    if(/\blpl\b/i.test(t))return {src:"/rftv-preview/assets/trophies/lpl.png",cls:"region-title"};
    if(/\blck\b|champions korea/i.test(t))return {src:"/rftv-preview/assets/trophies/lck.png",cls:"region-title"};
    if(/\blec\b|eu lcs/i.test(t))return {src:"/rftv-preview/assets/trophies/lec.png",cls:"region-title"};
    if(/\blcs\b|\blta\b|americas/i.test(t))return {src:"/rftv-preview/assets/trophies/lcs.png",cls:"region-title"};
    return {src:"/rftv-preview/assets/trophies/regional.png",cls:"region-title"};
  };
  const trophyList=trophies.sort((a,b)=>Number(b.match(/20\d\d/)?.[0]||0)-Number(a.match(/20\d\d/)?.[0]||0));
  const cabinet=trophyList.map(t=>{
    const m=trophyMeta(t);
    return `<button type="button" class="cup ${m.cls}" title="${escapeHtml(t)} 冠军" aria-label="${escapeHtml(t)} 冠军" data-cup="${escapeHtml(t)}"><img class="cup-img" src="${m.src}" alt="" width="48" height="58" decoding="sync">${isWorld(t)?'<span class="cup-star" aria-hidden="true">★</span>':""}</button>`;
  }).join("");
  const totalCabinet=trophies.length;
  const statsBlock=stats.games?`<div class="profile-stats">${[["出场",stats.games+" 局"],["胜 / 负",stats.wins+" / "+(stats.games-stats.wins)],["胜率",(stats.wins*100/stats.games).toFixed(1)+"%"],["击杀 / 死亡 / 助攻",stats.kda.join(" / ")]].map(([k,v])=>`<div><small>${k}</small><strong>${v}</strong></div>`).join("")}</div>`:vacant("暂无已收录的大赛出场数据");
  const analyticsHtml=typeof RFTVAnalytics!=="undefined"?RFTVAnalytics.renderPlayerSection(id):"";
  const topAnalytics=analyticsHtml||panel("选手数据",statsBlock,"/events/worlds-2026?tab=stats","赛事数据");
  const pEvList=typeof RFTVAnalytics!=="undefined"?RFTVAnalytics.getPlayerEvents(id):[];
  const defaultEvId=pEvList[0]?.id||"worlds-2026";
  const champPoolHtml=typeof RFTVAnalytics!=="undefined"?RFTVAnalytics.renderPlayerChampMatrix(id,"all","","desc",defaultEvId):"";

  const pTabs={champions:"英雄",teams:"战队",matches:"比赛",achievements:"成就",trophies:"奖杯"+(totalCabinet?` (${totalCabinet})`:""),news:"新闻"};
  const pQuery=new URLSearchParams(location.search);
  const rawTab=pQuery.get("tab")||"champions";
  const activeTab=Object.hasOwn(pTabs,rawTab)?rawTab:"champions";
  const showAllMatches=pQuery.get("all")==="1";

  function renderPlayerMatchesTab(){
    const upcoming=matches.filter(m=>m.status!=="finished");
    const finished=matches.filter(m=>m.status==="finished");
    const upHtml=panel(`即将进行的比赛 · ${escapeHtml(p.id)}`,upcoming.length?groupedMatches(upcoming):`<div class="pm-empty">暂无即将进行的已排期比赛，赛程更新后将自动显示。</div>`);
    if(!finished.length)return upHtml+panel(`近期赛果 · ${escapeHtml(p.id)}`,vacant("本站尚未收录该选手的已完赛记录"));
    const shown=showAllMatches?finished:finished.slice(0,10);
    const byEv=[];
    for(const m of shown){
      const evName=events[m.event_id]?.name||m.event_id||"其他赛事";
      let grp=byEv.find(x=>x.evName===evName);
      if(!grp){grp={evName,items:[]};byEv.push(grp);}
      grp.items.push(m);
    }
    const rowsHtml=byEv.map(grp=>`
      <div class="pm-ev-banner">${escapeHtml(grp.evName)}</div>
      ${grp.items.map(m=>{
        const [a,b]=m.teams;
        const win=winnerOf(m);
        const sa=m.score?.[0]??"–",sb=m.score?.[1]??"–";
        return `<div class="pm-row">
          <span class="pm-date">${dateParts(m.start).date}</span>
          <div class="pm-duel">
            <span class="pm-team left ${win===a?"win":"lose"}"><b>${escapeHtml(teams[a]?.short||a)}</b>${emblem(a)}</span>
            <span class="pm-score"><b class="${win===a?"win":""}">${sa}</b><i>:</i><b class="${win===b?"win":""}">${sb}</b></span>
            <span class="pm-team right ${win===b?"win":"lose"}">${emblem(b)}<b>${escapeHtml(teams[b]?.short||b)}</b></span>
          </div>
          <a class="pm-stats-btn" href="/matches/${encodeURIComponent(m.id)}">战报</a>
        </div>`;
      }).join("")}
    `).join("");
    const footBtn=finished.length>10&&!showAllMatches?`<a class="pm-more-btn" href="/players/${encodeURIComponent(id)}?tab=matches&all=1">查看 ${escapeHtml(p.id)} 全部 ${finished.length} 场赛果</a>`:"";
    return upHtml+panel(`近期赛果 · ${escapeHtml(p.id)}`, `<div class="pm-table"><div class="pm-head"><span>日期</span><span>对阵与比分</span><span>数据</span></div>${rowsHtml}</div>${footBtn}`);
  }

  const tabBody={
    champions:()=>champPoolHtml||panel("英雄池矩阵",vacant("暂无已收录的赛事英雄出场数据")),
    teams:()=>`<div id="player-teams-timeline">${hist.length||currentTeam?"":panel("生涯轨迹",vacant("暂无已核实的效力队伍记录"))}</div>`,
    matches:()=>renderPlayerMatchesTab(),
    achievements:()=>panel("赛事成就",finals.map(([title,versus,result])=>row(title,escapeHtml(versus)+" · "+(result==="WIN"?"冠军":"亚军"))).join("")||vacant("暂无已核实的决赛记录")),
    trophies:()=>panel("冠军奖杯"+(cabinet?" · "+totalCabinet:""),cabinet?`<div class="cabinet">${cabinet}</div><div class="cup-caption" aria-live="polite">★ 全球总决赛冠军</div>`:vacant("暂无已核实的冠军记录")),
    news:()=>panel("相关新闻",newsRows(news)||vacant("暂无相关新闻")),
  }[activeTab]();

  const ladderPanel=panel("单排 / 双排",ranks.map(r=>{
    const inner=`<small>${escapeHtml(r.region)} · ${escapeHtml(r.name)}${r.url?' <em>OP.GG ↗</em>':''}</small><strong>${escapeHtml(tiers[r.tier]||r.tier)} ${["MASTER","GRANDMASTER","CHALLENGER"].includes(r.tier)?"":r.division}　${r.lp} LP</strong><small>${escapeHtml(r.date)}</small>`;
    return r.url?`<a class="ladder" href="${escapeHtml(safeUrl(r.url))}" target="_blank" rel="noopener noreferrer">${inner}</a>`:`<div class="ladder">${inner}</div>`;
  }).join("")||vacant("未匹配到可核实的排位账号"));

  main.innerHTML=`<div class="back-row"><a class="back-link" ${hasOrigin?"data-return":""} href="${escapeHtml(back)}">${label}</a></div>
  <div class="player-hero-grid">
    <aside class="player-hero-left">${playerCard}${mvpLine(id)}${ladderPanel}</aside>
    <div class="content-stack player-hero-right">
      ${topAnalytics}
      <nav class="club-tabs player-tabs" aria-label="选手资料栏目">${Object.entries(pTabs).map(([k,lbl])=>`<a href="/players/${encodeURIComponent(id)}${k==="champions"?"":"?tab="+k}" ${activeTab===k?'aria-current="page"':""}>${lbl}</a>`).join("")}</nav>
      ${tabBody}
    </div>
  </div>`;
}
document.addEventListener("click",e=>{
  const cup=e.target.closest("[data-cup],[data-cup-note]");
  if(!cup)return;
  document.querySelectorAll("[data-cup],[data-cup-note]").forEach(el=>el.classList.toggle("selected",el===cup));
  document.querySelector(".cup-caption").textContent=cup.dataset.cupNote||(cup.dataset.cup+" · 冠军");
});

function loadPlayers(){
  return directoryRequest??=fetch("/rftv-preview/players.json?v=6cdef898f120fa2a").then(r=>{if(!r.ok)throw Error();return r.json();}).then(initDirectory);
}


function advancedStats(g){
  if(!g.advanced)return "";
  const {players,objectives}=g.advanced;
  return `<details class="advanced"><summary>详细数据 · 经济、伤害、视野与地图资源</summary>${["blue","red"].map(color=>{
    const team=g[color],o=objectives[color];
    return `<div class="resource-line"><b>${escapeHtml(teams[team].short)}</b> 经济 ${o.gold_total?.toLocaleString()??"—"}　塔 ${o.towers??"—"}　小龙 ${o.dragons??"—"}　巢虫 ${o.grubs??"—"}　大龙 ${o.barons??"—"}</div>
    <table><thead><tr>${["选手","补刀","金币","伤害","视野","参团率"].map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${g.lineups[team].map(p=>{
      const r=players.find(v=>v.player===p.player);
      return `<tr><td>${profileLink(p)}</td>${[r.cs,r.gold,r.damage,r.vision,r.kp_pct==null?"—":r.kp_pct+"%"].map(v=>`<td>${v??"—"}</td>`).join("")}</tr>`;
    }).join("")}</tbody></table>`;
  }).join("")}</details>`;
}
function normalizeSearch(value){
  return String(value||"").normalize("NFKC").toLowerCase().replace(/[\s._·-]+/g,"");
}
function matchingPlayers(entries,q){
  if(!q)return entries;
  const names=entries.filter(r=>r.names.includes(q));
  const club=Object.values(teams).find(t=>normalizeSearch(t.short)===q||normalizeSearch(t.name)===q);
  let matches=names;
  if(club&&activeSquads[club.id]){
    const roster=new Set(Object.values(activeSquads[club.id].roles).flat());
    matches=entries.filter(r=>roster.has(r.id));
  }else if(club)matches=entries.filter(r=>r.t?.id===club.id||normalizeSearch(r.p.id)===q||normalizeSearch(directoryData.details?.[r.id]?.team)===normalizeSearch(club.name));
  if(!matches.length)matches=entries.filter(r=>r.compact.includes(q));
  return matches.sort((a,b)=>searchRank(a,q)-searchRank(b,q));
}
function searchRank({p,t},q){
  const value=normalizeSearch(q),id=normalizeSearch(p.id);
  if(id===value||normalizeSearch(p.name)===value)return 0;
  if(normalizeSearch(t?.short)===value)return 1;
  return id.startsWith(value)?2:3;
}
function initSearch(){
  const form=document.querySelector(".quick-search"), input=form.elements.q;
  form.querySelector("button").addEventListener("click",e=>{
    if(matchMedia("(max-width:540px)").matches&&!input.value){e.preventDefault();input.focus()}
  });
  input.autocomplete="off";
  const menu=document.createElement("div");
  menu.className="search-menu";menu.hidden=true;
  menu.id="suggestions";input.setAttribute("aria-controls",menu.id);
  input.setAttribute("aria-expanded","false");
  form.append(menu);
  let index=-1,seq=0;
  function close(){seq++;index=-1;menu.hidden=true;input.setAttribute("aria-expanded","false");input.removeAttribute("aria-activedescendant")}
  async function update(){
    const q=normalizeSearch(input.value);
    close();
    if(!catalog||!q)return;
    const token=seq;
    const links=[];
    function add(href,label,type){
      links.push(`<a id="suggest-${links.length}" href="${escapeHtml(href)}"><strong>${escapeHtml(label)}</strong><small>${escapeHtml(type)}</small></a>`);
    }
    const clubs=catalog.teams.filter(t=>!["summit","harbor"].includes(t.id)&&[t.short,t.name].some(n=>normalizeSearch(n).includes(q))).sort((a,b)=>Number(normalizeSearch(b.short)===q)-Number(normalizeSearch(a.short)===q));
    const eventsFound=catalog.events.filter(e=>!e.demo&&normalizeSearch([e.id,e.name,e.short,e.id==="worlds-2026"?"S16":""].join(" ")).includes(q));
    try{await loadPlayers()}catch{directoryRequest=null}
    if(token!==seq||!form.contains(document.activeElement))return;
    const people=matchingPlayers(directoryData?.entries||[],q);
    const player=r=>add("/players/"+r.id,[r.p.id,r.p.name].filter(Boolean).join(" · "),"选手"+(r.t?" / "+r.t.short:""));
    const exact=people.filter(r=>searchRank(r,q)===0).slice(0,2);
    exact.forEach(player);
    clubs.slice(0,2).forEach(t=>add("/teams/"+t.id,t.short+" · "+t.name,"战队"));
    eventsFound.slice(0,2).forEach(e=>add("/events/"+e.id,e.name,"赛事"));
    people.filter(r=>!exact.includes(r)).slice(0,Math.max(1,7-links.length)).forEach(player);
    add("/players?q="+encodeURIComponent(input.value.trim()),people.length?"查看全部匹配选手":"搜索选手目录",people.length+" 条");
    menu.innerHTML=links.join("");menu.hidden=false;input.setAttribute("aria-expanded","true");
  }
  input.addEventListener("input",update);
  input.addEventListener("focus",update);
  input.addEventListener("keydown",e=>{
    if(e.isComposing)return;
    if(e.key==="Escape"){close();return}
    if(menu.hidden||!["ArrowUp","ArrowDown"].includes(e.key))return;
    e.preventDefault();
    const rows=[...menu.children];
    index=index<0?(e.key==="ArrowDown"?0:rows.length-1):(index+(e.key==="ArrowDown"?1:-1)+rows.length)%rows.length;
    rows.forEach((a,i)=>a.classList.toggle("chosen",i===index));
    input.setAttribute("aria-activedescendant",rows[index].id);
    rows[index].scrollIntoView({block:"nearest"});
  });
  form.addEventListener("submit",async e=>{
    e.preventDefault();e.stopPropagation();
    const value=input.value.trim();
    if(value&&menu.hidden){
      const pending=update(),token=seq;
      await pending;
      if(token!==seq)return;
    }
    if(!menu.hidden&&menu.children.length>1){
      const href=menu.children[Math.max(0,index)].getAttribute("href");
      close();input.blur();navigate(href);
    }else{
      close();input.blur();navigate(value?"/players?q="+encodeURIComponent(value):"/players");
    }
  });
  menu.addEventListener("click",close);
  form.addEventListener("focusout",e=>{if(!form.contains(e.relatedTarget))close()});
  document.addEventListener("pointerdown",e=>{if(!form.contains(e.target))close()});
}
initSearch();
