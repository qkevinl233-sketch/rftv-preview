"use strict";
const legendRosters={
 "tsn": [
  "Wayward",
  "Xiaopeng",
  "Lzq",
  "Lpc",
  "Reheal"
 ],
 "pe": [
  "Ale",
  "Kui",
  "Wuming",
  "Zwuji",
  "Savoki"
 ],
 "ko": [
  "Aliez",
  "Haoye",
  "Captain",
  "Vasilii",
  "Yaoyao"
 ],
 "bgm": [
  "PandaC",
  "Avoidless",
  "Dream",
  "Wink",
  "Baolan"
 ],
 "op": [
  "Xiyang",
  "Ning",
  "Qing",
  "Smlz",
  "Fireloli"
 ],
 "oig": [
  "AmazingJ",
  "Moyan（汪鑫）",
  "Mole",
  "Xiaoyueji",
  "Sora"
 ],
 "zt": [
  "Fearness",
  "Can",
  "Corn",
  "Mint",
  "Killua"
 ],
 "7h": [
  "Driver",
  "Youdang",
  "neny",
  "Puff",
  "Duan"
 ]
};
function legendCover(){
 return `<div class="legend-cover" aria-hidden="true"><div class="legend-sun"></div><div class="legend-cup"><svg viewBox="0 0 170 172" fill="none" stroke="currentColor" stroke-width="5"><path d="M39 24H8l10 41 32 19M131 24h31l-10 41-32 19M35 10h100l-15 75-35 34-35-34zM85 118v27m-29 9h58M43 164h84"/><path fill="currentColor" stroke="none" d="m85 25 8 19 21 1-16 14 6 21-19-12-19 12 6-21-16-14 21-1z"/></svg></div><div class="legend-word">LEGEND<br>CUP <em>S4</em></div></div>`;
}
function legendGameRows(records){
 return records.map(r=>{
  const [a,b]=r.teams.map(id=>teams[id]);
  const state=displayStatus(r),status=statuses[state];
  const time=dateParts(r.start);
  const original=["awaiting","postponed","cancelled"].includes(state);
  const when=(original?"原定 ":"")+time.monthDay+" "+time.time;
  const score=r.score?r.score.join(" : "):"VS";
  const label=[r.round,time.date,original?"原定":"",time.time,a.short,score,b.short,status,"比赛详情"].filter(Boolean).join(" ");
  return `<div class="media-deck"><div class="lg-match" data-state="${state}">
   <small>${escapeHtml(when)}</small>${legendTeamLink(a.localId)}
   <a class="lg-detail" href="/matches/${encodeURIComponent(r.id)}" aria-label="${escapeHtml(label)}"><b>${score}</b></a>
   ${legendTeamLink(b.localId)}
   <div class="lg-action"><small>${status}</small>${r.bvid?mediaLink('https://www.bilibili.com/video/'+r.bvid+'/','回放'):""}</div>
  </div></div>`;
 }).join("");
}
function legendSchedule(games,q){
 const team=lgc.standings.find(t=>t.id===q.get("team"))?.id||"";
 const pool=team?games.filter(m=>m.teams.includes(lgc.event_id+"-"+team)):games;
 const now=Date.now();
 const states=[...new Set(games.map(m=>displayStatus(m,now)))];
 const status=states.includes(q.get("status"))?q.get("status"):"";
 const filtered=key=>key?pool.filter(m=>displayStatus(m,now)===key):pool;
 const rows=filtered(status);
 const path="/events/lgc-s4?tab=matches";
 const invalid=(q.get("team")&&!team)||(q.get("status")&&!status);
 const filters=`<form class="lg-filters panel" data-filters>
   <label>组队<select id="lg-team" name="team">${option("","全部组队",team)}${lgc.standings.map(t=>option(t.id,t.short+" · "+t.captain,team)).join("")}</select></label>
   <label>状态<select id="lg-state" name="status">${["",...states].map(k=>option(k,(statuses[k]||"全部正赛")+" · "+filtered(k).length+" 场",status)).join("")}</select></label>
   <a href="${path}">重置</a>
   ${invalid?'<small role="status">已忽略不适用的筛选条件</small>':""}</form>`;
 const groups=[...new Set(rows.map(m=>m.round))].map(round=>{
   const items=rows.filter(m=>m.round===round);
   const formats=[...new Set(items.map(m=>m.best_of).filter(Boolean))].map(n=>"BO"+n);
   return panel([escapeHtml(round),...formats,items.length+" 场"].join(" · "),legendGameRows(items));
 });
 return filters+(groups.join("")||emptyState("暂无符合条件的正赛","可切换组队或比赛状态。",path,"全部正赛"));
}
function legendBack(){
 const from=history.state?.from?.url||"";
 const label=from.startsWith("/events/lgc-s4?")&&new URL(from,location.origin).searchParams.get("tab")==="compare"?"对阵分析":
   /^\/events\/lgc-s4\/?(?:[?#]|$)/.test(from)?"老头杯 S4":
   /^\/results\/?(?:[?#]|$)/.test(from)?"赛果":/^\/matches\/?(?:[?#]|$)/.test(from)?"赛程":
   from.startsWith("/teams/lgc-s4-")?"组队":from.startsWith("/matches/lgc-s4-")?"比赛":"";
 return label?`<a class="back-link" data-return href="${escapeHtml(from)}">返回${label}</a>`:'<a class="back-link" href="/events/lgc-s4">返回老头杯 S4</a>';
}
function legendCompareUrl(a,b){
 return routeUrl("/events/lgc-s4",{tab:"compare",a,b});
}
function legendCompare(q,games){
 const choices=lgc.standings;
 const find=id=>choices.find(t=>t.id===id);
 const a=find(q.get("a"))||find("op");
 const b=[find(q.get("b")),find("7h"),find("op")].find(t=>t&&t!==a);
 const invalid=(q.has("a")&&q.get("a")!==a.id)||(q.has("b")&&q.get("b")!==b.id);
 const select=(side,current,other)=>`<label>队伍 ${side?"B":"A"}<select data-compare="${side}">
   ${choices.map(t=>`<option value="${escapeHtml(t.id)}" ${t===current?"selected":""} ${t===other?"disabled":""}>${escapeHtml(t.short+" · "+t.captain)}</option>`).join("")}
 </select></label>`;
 const controls=`<div class="lg-pair">${select(0,a,b)}<button type="button" data-lg-swap aria-label="交换两队">交换</button>${select(1,b,a)}</div>
   ${invalid?'<p class="club-note" role="status">队伍无效或重复，已切换为可比较的组合。</p>':""}`;
 const pair=lgc.matchup_matrix[[a.id,b.id].sort().join("_vs_")];
 if(!pair)return panel("对阵分析",controls+emptyState("暂未收录这组预测"));
 const pct=pair.win_prob[pair.teams.indexOf(a.id)];
 const other=pair.win_prob[pair.teams.indexOf(b.id)];
 const summary=t=>`<section>${legendTeamLink(t.id)}<strong>${t.official[0]} 胜 ${t.official[1]} 负</strong>
   <small>正赛 ${t.official[0]+t.official[1]} 场 · 小局 ${t.games.join(" : ")}</small></section>`;
 const key=t=>lgc.event_id+"-"+t.id;
 const meetings=games.filter(m=>m.status==="finished"&&m.score&&m.teams.includes(key(a))&&m.teams.includes(key(b))).reverse();
 const history=meetings.map(m=>{
   const score=[a,b].map(t=>m.score[m.teams.indexOf(key(t))]).join(" : ");
   return `<a href="/matches/${encodeURIComponent(m.id)}"><span>${escapeHtml(m.date)} · ${escapeHtml(m.round)}</span><b>${escapeHtml(a.short)} ${score} ${escapeHtml(b.short)}</b></a>`;
 }).join("");
 return panel("对阵分析",controls+`
   <div class="lg-model" role="status" aria-atomic="true">
    <div><b>${escapeHtml(a.short)} ${pct}%</b><small>模型预测</small><b>${other}% ${escapeHtml(b.short)}</b></div>
    <div class="lg-bar" aria-hidden="true"><span style="width:${Number(pct)}%"></span></div>
   </div>
   <div class="lg-samples">${summary(a)}${summary(b)}</div>
   <div class="lg-history"><h3>本届正赛交手</h3>${history||'<p>暂无已收录的正赛交手</p>'}</div>
   <p class="club-note">${escapeHtml(lgc.model.name)} · 截至 ${escapeHtml(lgc.updated_at)}，模型样本含 ${lgc.summary.official_matches} 场正赛、${lgc.summary.scrim_matches} 场训练赛。综合 Elo、交手和近期表现估算。样本有限，已结束的比赛也会计入模型。</p>`);
}
function bindLegendCompare(){
 const selects=[...main.querySelectorAll("[data-compare]")];
 function change(a,b,focus){
  navigate(legendCompareUrl(a,b),{replace:true,keepScroll:true});
  main.querySelector(focus)?.focus({preventScroll:true});
 }
 selects.forEach((el,i)=>el.onchange=()=>change(selects[0].value,selects[1].value,`[data-compare="${i}"]`));
 main.querySelector("[data-lg-swap]").onclick=()=>change(selects[1].value,selects[0].value,"[data-lg-swap]");
}
function legendsPage(){
 document.title='老头杯 · 2026 传奇杯 S4 | RFTV';
 const q=new URLSearchParams(location.search);
 const nav={overview:'总览',matches:'赛程与赛果',scrims:'训练赛',compare:'对阵分析',videos:'录像'};
 const tab=Object.hasOwn(nav,q.get("tab"))?q.get("tab"):"overview";
 if(tab==="compare")document.title="对阵分析 · "+document.title;
 const intro=`<div class="back-row"><a class="back-link" href="${escapeHtml(history.state?.eventList||'/events')}">返回赛事</a><small>北京时间 · 资料更新于 ${escapeHtml(lgc.updated_at)}</small></div><section class="panel"><div class="lg-banner">${legendCover()}<div><small>虎牙传奇杯 · 第四届</small><h1>老头杯 S4</h1><span>2026.12.24 — 2027.01.17</span></div></div>
 <nav class="event-tabs" aria-label="老头杯栏目">${Object.entries(nav).map(([k,v])=>`<a href="/events/lgc-s4?tab=${k}" aria-current="${k===tab}">${v}</a>`).join('')}</nav></section>`;
 const standings=lgc.standings;
 const table=`<div class="stat-scroll"><table class="club-table"><thead><tr><th>战队</th><th>队长</th><th>正赛胜负</th><th>小局</th><th>胜率</th></tr></thead><tbody>${standings.map(t=>`<tr><td>${legendTeamLink(t.id)}</td><td>${escapeHtml(t.captain)}</td><td>${t.official.join(' – ')}</td><td>${lgc.records.filter(r=>r.type==='official'&&r.teams.includes(t.id)).reduce((s,r)=>s.map((v,i)=>v+r.score[(i+r.teams.indexOf(t.id))%2]),[0,0]).join(' – ')}</td><td>${t.official_winrate==null?'—':t.official_winrate+'%'}</td></tr>`).join('')}</tbody></table></div>`;
 const games=eventMatches(lgc.event_id);
 let content;
 if(tab==='scrims'){
  content=legendScrims();
 }else if(tab==='videos'){
  content=panel('赛事录像 · 社区录播',legendGameRows(games.filter(r=>r.bvid).reverse())+`<div class="media-deck"><div class="vod-card">${mediaLink('https://www.bilibili.com/video/BV1L7UxzqEw9/','选人大会 · 组队回顾')}</div></div>`);
 }else if(tab==='matches'){
  content=legendSchedule(games,q);
 }else if(tab==='compare'){
  content=legendCompare(q,games);
 }else{
  content=`<div class="lg-grid"><div>${panel('瑞士轮 · 正赛战绩',table,'/events/lgc-s4?tab=compare','对阵分析')}</div><div>${panel('未决对阵',legendGameRows(games.filter(r=>!r.score))||emptyState('暂无已确认对阵'))}${panel('近期赛果',legendGameRows(games.filter(r=>r.score).reverse().slice(0,4)),'/events/lgc-s4?tab=matches','全部')}</div></div>`+panel('赛事安排','<div class="lg-dates"><div><b>12 月 20 日</b>选人大会 · 8 位队长组队</div><div><b>12 月 24 日至 1 月 5 日</b>线上特殊瑞士轮 · 8 进 4</div><div><b>1 月 16 日至 17 日</b>北京线下淘汰赛 · BO5 单败</div></div>')+panel('相关资讯',newsRows(catalog.news.filter(n=>n.id==='legend-cup-s4-2026')));
 }
 main.innerHTML=`<div class="event-stack">${intro}${content}</div>`;
 if(tab==='compare')bindLegendCompare();
}
function registerLegendMatches(data){
 const event_id=lgc.event_id;
 for(const t of lgc.standings){
  const id=event_id+'-'+t.id;
  teams[id]={...t,id,event_id,name:t.short+' · '+t.captain+'队',localId:t.id};
 }
 const existing=new Set(data.matches.map(m=>m.id));
 for(const r of lgc.schedule){
  if(r.type==='scrim'||existing.has(r.id))continue;
  data.matches.push({...r,event_id,start:r.date+'T'+r.time+':00+08:00',
   round:r.stage,stage:r.stage.includes('瑞士')?'swiss':'knockout',
   status:r.score?'finished':'scheduled',teams:r.teams.map(id=>event_id+'-'+id)});
 }
}
function legendTeamLink(id){
 return `<a class="lg-link" href="/teams/lgc-s4-${id}">${escapeHtml(teams['lgc-s4-'+id].short)}</a>`;
}
function legendRoster(t){
 const roles=['上单','打野','中单','下路','辅助'];
 const rows=legendRosters[t.localId].map((name,i)=>`<a href="/players?q=${encodeURIComponent(name.split('（')[0])}" title="在选手库搜索"><span>${roles[i]}</span><strong>${escapeHtml(name)}</strong></a>`).join('');
 return panel(`${teamLink(t.id)}　队长 · ${escapeHtml(t.captain)}`,`<div class="lg-roster">${rows}</div>`);
}
function legendScrims(id){
 const clips=[
  {sides:['oig','zt'],published:'2026-12-21',note:'Sask 队约 14 分钟取胜（单局）',url:'https://www.huya.com/video/play/1137807808.html'},
  {sides:['zt','op'],published:'2026-12-22',note:'宁王队约 19 分钟取胜（单局）',url:'https://www.huya.com/video/play/1137880598.html'}];
 const rows=clips.filter(c=>!id||c.sides.includes(id)).map(c=>`<div class="side-info">${c.sides.map(legendTeamLink).join('　vs　')}<p>${c.note}</p><a href="${c.url}" target="_blank" rel="noopener noreferrer">虎牙片段 ↗</a>　发布于 ${c.published}</div>`).join('');
 if(!rows)return panel('训练赛记录',emptyState('暂无可核实的训练赛记录'),'/events/lgc-s4?tab=scrims','本届训练赛');
 return panel('训练赛记录',rows+'<p class="club-note">仅展示有来源的训练赛片段。未确认比赛日期和系列赛比分的片段不计入胜率或预测。</p>');
}
function legendTeamPage(t){
 document.title=t.name+' · 老头杯 S4 | RFTV';
 const all=eventMatches(t.event_id).filter(m=>m.teams.includes(t.id));
 const upcoming=all.filter(m=>!m.score),finished=all.filter(m=>m.score).reverse();
 main.innerHTML=`<div class="event-stack">${legendBack()}
 ${pageHeading(t.name,'正赛 '+t.official[0]+' 胜 '+t.official[1]+' 负 · 组队名单仅适用于本届赛事','老头杯 S4')}
 ${legendRoster(t)}
 ${panel('赛程',upcoming.length?groupedMatches(upcoming):emptyState('暂无已确认的后续对阵'),'/matches?event=lgc-s4','本届赛程')}
 ${panel('赛果',finished.length?groupedMatches(finished):emptyState('暂无赛果'),'/results?event=lgc-s4','本届赛果')}
 ${legendScrims(t.localId)}</div>`;
}
function legendMatchPage(id){
 const m=catalog.matches.find(x=>x.id===id);
 if(!m)return notFound();
 const [a,b]=m.teams.map(key=>teams[key]);
 document.title=a.short+' vs '+b.short+' · 老头杯 S4 | RFTV';
 const video=m.bvid?`<div class="media-deck"><div class="vod-card">${mediaLink('https://www.bilibili.com/video/'+m.bvid+'/','社区录播')}</div></div>`:'';
 const back=legendBack();
 const source=safeUrl(m.source)==="#"?"":mediaLink(m.source,"查看来源 ↗");
 const original=["awaiting","cancelled","postponed"].includes(displayStatus(m))?"原定 ":"";
 main.innerHTML=`<div class="event-stack"><div class="back-row">${back}<a href="${m.score?'/results':'/matches'}?event=lgc-s4">本届${m.score?'赛果':'赛程'} →</a></div>
 ${panel(escapeHtml(m.round)+' · BO'+m.best_of,`<div class="lg-score">${teamLink(a.id)}<strong>${m.score?m.score.join(' : '):'VS'}</strong>${teamLink(b.id)}</div><p class="club-note">${original}${dateParts(m.start).long} 北京时间 · ${statuses[displayStatus(m)]}</p><p class="club-note">资料更新于 ${escapeHtml(lgc.updated_at)}　${source}</p>${video}`)}
 ${!m.score?`<a class="lg-preview" href="${escapeHtml(legendCompareUrl(a.localId,b.localId))}">查看双方对阵分析 →</a>`:""}
 <h2>组队名单</h2><div class="lg-grid">${legendRoster(a)}${legendRoster(b)}</div></div>`;
}
