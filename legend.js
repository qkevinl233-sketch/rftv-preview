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
function legendsPage(){
 document.title='老头杯 · 2026 传奇杯 S4 | RFTV';
 const q=new URLSearchParams(location.search),tab=q.get('tab')||'overview';
 const nav={overview:'总览',matches:'赛程与赛果',scrims:'训练赛',compare:'对阵分析',videos:'录像'};
 const intro=`<div class="back-row"><a class="back-link" href="/events">返回赛事</a><a class="more" href="/events/lgc-s4?analysis=1">胜率分析与阵容 →</a><small>北京时间 · 资料更新于 ${escapeHtml(lgc.updated_at)}</small></div><section class="panel"><div class="lg-banner">${legendCover()}<div><small>虎牙传奇杯 · 第四届</small><h1>老头杯 S4</h1><span>2026.12.24 — 2027.01.17</span></div></div>
 <nav class="event-tabs" aria-label="老头杯栏目">${Object.entries(nav).map(([k,v])=>`<a href="/events/lgc-s4?tab=${k}" aria-current="${k===tab}">${v}</a>`).join('')}</nav></section>`;
 const standings=lgc.standings;
 const gameRows=records=>records.map(r=>`<div class="media-deck"><div class="lg-match"><small>${escapeHtml(r.date.slice(5))}　${escapeHtml(r.time||'')}</small>${legendTeamLink(teams[r.teams[0]].localId)}<a href="/matches/${r.id}" aria-label="比赛详情"><b>${r.score?r.score.join(' : '):'VS'}</b></a>${legendTeamLink(teams[r.teams[1]].localId)}${r.bvid?biliButton('https://www.bilibili.com/video/'+r.bvid+'/','回放'):`<small>${r.score?'已结束':'待开赛'}</small>`}</div><div class="media-screen"></div></div>`).join('');
 const table=`<div class="stat-scroll"><table class="club-table"><thead><tr><th>战队</th><th>队长</th><th>正赛胜负</th><th>小局</th><th>胜率</th></tr></thead><tbody>${standings.map(t=>`<tr><td>${legendTeamLink(t.id)}</td><td>${escapeHtml(t.captain)}</td><td>${t.official.join(' – ')}</td><td>${lgc.records.filter(r=>r.type==='official'&&r.teams.includes(t.id)).reduce((s,r)=>s.map((v,i)=>v+r.score[(i+r.teams.indexOf(t.id))%2]),[0,0]).join(' – ')}</td><td>${t.official_winrate==null?'—':t.official_winrate+'%'}</td></tr>`).join('')}</tbody></table></div>`;
 const games=eventMatches(lgc.event_id);
 let content;
 if(tab==='scrims'){
  content=legendScrims();
 }else if(tab==='videos'){
  content=panel('赛事录像 · 社区录播',gameRows(games.filter(r=>r.bvid).reverse())+`<div class="media-deck"><div class="vod-card">选人大会 · 组队回顾 ${biliButton('https://www.bilibili.com/video/BV1L7UxzqEw9/','播放')}</div><div class="media-screen"></div></div>`);
 }else if(tab==='matches'){
  content=[...new Set(games.map(r=>r.round))].map(stage=>panel(escapeHtml(stage)+' · BO'+games.find(r=>r.round===stage).best_of,gameRows(games.filter(r=>r.round===stage)))).join('');
 }else if(tab==='compare'){
  const select=(label,side,id)=>`<label>${label}<select data-compare="${side}">${standings.map(t=>option(t.id,t.short+' · '+t.captain,id)).join('')}</select></label>`;
  content=panel('对阵分析',`<div class="lg-pair">${select('队伍 A',0,'op')}${select('队伍 B',1,'7h')}</div><div class="lg-model" aria-live="polite"></div><p class="club-note">基于 ${lgc.summary.official_matches} 场正赛和 ${lgc.summary.scrim_matches} 场训练赛，结合 Elo、交手记录和近期表现估算。样本较少，预测与实际胜率分开统计。</p>`);
 }else{
  content=`<div class="lg-grid"><div>${panel('瑞士轮 · 正赛战绩',table,'/events/lgc-s4?tab=compare','对阵分析')}</div><div>${panel('待赛对阵',gameRows(games.filter(r=>!r.score))||emptyState('暂无已确认对阵'))}${panel('近期赛果',gameRows(games.filter(r=>r.score).reverse().slice(0,4)),'/events/lgc-s4?tab=matches','全部')}</div></div>`+panel('赛事安排','<div class="lg-dates"><div><b>12 月 20 日</b>选人大会 · 8 位队长组队</div><div><b>12 月 24 日至 1 月 5 日</b>线上特殊瑞士轮 · 8 进 4</div><div><b>1 月 16 日至 17 日</b>北京线下淘汰赛 · BO5 单败</div></div>')+panel('相关资讯',newsRows(catalog.news.filter(n=>n.id==='legend-cup-s4-2026')));
 }
 main.innerHTML=`<div class="event-stack">${intro}${content}</div>`;
 if(tab==='compare'){
  const sels=[...main.querySelectorAll('[data-compare]')];
  const refresh=()=>{
   const [a,b]=sels.map(x=>x.value),pair=lgc.matchup_matrix[[a,b].sort().join('_vs_')];
   const el=main.querySelector('.lg-model');
   if(!pair){el.textContent='请选两支不同的战队';return}
   const pos=pair.teams.indexOf(a),pct=pair.win_prob[pos];
   el.innerHTML=`<div><b>${a.toUpperCase()}　${pct}%</b><small>模型预测</small><b>${pair.win_prob[1-pos]}%　${b.toUpperCase()}</b></div><div class="lg-bar"><span style="width:${Number(pct)}%"></span></div>历史交手　${pair.h2h[pos]} : ${pair.h2h[1-pos]}`;
  };
  sels.forEach(s=>s.onchange=refresh);refresh();
 }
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
 main.innerHTML=`<div class="event-stack"><a class="back-link" href="/events/lgc-s4">返回老头杯 S4</a>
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
 const video=m.bvid?`<div class="media-deck"><div class="vod-card">社区录播 ${biliButton('https://www.bilibili.com/video/'+m.bvid+'/','播放回放')}</div><div class="media-screen"></div></div>`:'';
 main.innerHTML=`<div class="event-stack"><div class="back-row"><a class="back-link" href="/events/lgc-s4">老头杯 S4</a><a href="${m.score?'/results':'/matches'}?event=lgc-s4">本届${m.score?'赛果':'赛程'} →</a></div>
 ${panel(escapeHtml(m.round)+' · BO'+m.best_of,`<div class="lg-score">${teamLink(a.id)}<strong>${m.score?m.score.join(' : '):'VS'}</strong>${teamLink(b.id)}</div><p class="club-note">${dateParts(m.start).long} 北京时间 · ${statuses[m.status]}</p>${video}`)}
 <h2>组队名单</h2><div class="lg-grid">${legendRoster(a)}${legendRoster(b)}</div></div>`;
}
