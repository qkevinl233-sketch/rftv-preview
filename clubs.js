"use strict";
let activeSquads={};
function clubAge(d){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return null;
 const now=clubAge.day??=dateParts(Date.now()).date;
 return Number(now.slice(0,4))-Number(d.slice(0,4))-Number(now.slice(5)<d.slice(5));
}
function portrait(id){
 const url=directoryData?.details[id]?.portrait||directoryData?.details[id]?.photo;
 return `<img loading="lazy" src="${escapeHtml(url||'/rftv-preview/assets/player-placeholder.svg')}" alt="" data-fallback="/rftv-preview/assets/player-placeholder.svg">`;
}
function worldMVP(id){
 const years=({1971:[2016,2024],24304:[2017],23998:[2018],42708:[2019],33777:[2020],24126:[2021],30129:[2022],54148:[2023],35707:[2025]})[id]||[];
 return catalog.event_details?.['worlds-2026']?.mvp?.id===id?[...years,2026]:years;
}
function mvpLine(id){
 const years=worldMVP(id);
 return `<div class="mvp-count"><span>世界赛决赛 MVP</span><b>${years.length} 次</b><small>${years.join(' · ')||'2016–2026 已收录'}</small></div>`;
}
function biliButton(url,label){
 const u=new URL(url,location.origin);
 const bv=u.pathname.match(/^\/video\/(BV\w{10})(?:\/|$)/)?.[1];
 if(!bv||!['www.bilibili.com','bilibili.com'].includes(u.hostname))return '';
 const page=Math.max(1,parseInt(u.searchParams.get('p'))||1);
 return `<button class="primary-button" data-bili="${bv}" data-part="${page}">${label}</button>`;
}
function vodHtml(match,game){
 const vod=game?.vod||match.vod;
 if(!vod)return panel('官方回放',emptyState('暂无回放入口','该场回放尚未收录。'));
 const item=(v,title)=>`<div class="vod-card"><div class="vod-main"><strong>${title}</strong><small>${escapeHtml(v.label)}</small></div>${biliButton(v.url,'▷ 站内播放')}</div>`;
 const alternate=match.id==='worlds-115660540726095133'?'<div class="vod-card"><div class="vod-main"><strong>决赛整场 · 国际转播</strong><small>LoL Esports · YouTube · 英文解说</small></div><button class="primary-button" data-worlds-feed>▷ 站内播放</button></div>':'';
 return panel('官方回放',`<div class="media-deck">${item(vod,game?.vod?'第 '+game.number+' 局官方回放':'整场回放')}${match.vod&&game?.vod&&match.vod.url!==vod.url?item(match.vod,'整场回放'):''}${alternate}<div class="media-screen"></div></div>`);
}
function swissTable(rounds){
 const rows=Swiss.teams.map(id=>{
  let w=0,l=0,k=0,d=0;
  const cells=rounds.map(round=>{
   const m=round.find(x=>x.teams.includes(id));
   if(!m||!m.winner)return '<td>—</td>';
   const i=m.teams.indexOf(id),opp=m.teams[1-i],win=m.winner===id;
   if(win)w++;else l++;
   for(const g of m.games){k+=g.kills[id];d+=g.kills[opp]}
   return `<td><a class="${win?'w':'l'}" href="/matches/${m.id}" title="${escapeHtml(teams[opp].name)}">${emblem(opp)}${escapeHtml(teams[opp].short)} <b>${m.score[i]}:${m.score[1-i]}</b></a></td>`;
  });
  return {id,w,l,k,d,cells};
 }).sort((a,b)=>b.w-a.w||a.l-b.l||b.k-b.d-a.k+a.d);
 return `<div class="stat-scroll"><table class="club-table swiss-table"><thead><tr><th>战队</th><th>场次</th><th>击杀</th><th>死亡</th><th>净差</th><th>战绩</th>${rounds.map((_,i)=>`<th>第 ${i+1} 轮</th>`).join('')}<th>结果</th></tr></thead><tbody>${rows.map(({id,w,l,k,d,cells})=>`<tr><td>${teamLink(id)}</td><td>${w+l}</td><td>${k}</td><td>${d}</td><td>${k>d?'+':''}${k-d}</td><td><b>${w}–${l}</b></td>${cells.join('')}<td class="${w===3?'w':'l'}">${w===3?'晋级':'淘汰'}</td></tr>`).join('')}</tbody></table></div>`;
}
function photos(){
 return panel('官方图集',`<div class="event-gallery">${galleries.map(([name,id,cover,fallback])=>`<div><button class="lightbox-trigger" style="background: center/cover url(/rftv-preview/assets/news/${fallback}.jpg)" aria-label="放大${name}"><img loading="lazy" referrerpolicy="no-referrer" alt="${name}" src="https://live.staticflickr.com/65535/${cover}_b.jpg" data-fallback="/rftv-preview/assets/news/${fallback}.jpg"></button><div class="album-label">${name}</div></div>`).join('')}</div>`);
}
function highlights(){
 const clips=[['决赛','Bin 快刀剪乱，穿阵无双','BV1Xtsp6UEwt','champions'],['半决赛 · 第二日','ON 炫音共振，和声齐鸣','BV1ZGWx6YER7','cup'],['瑞士轮 · 第八日','Knight 魔偶冲击，聚斩四敌','BV1mYx46REGh','fans'],['瑞士轮 · 第一日','Supa 穿梭 Q 闪，双杀入袋','BV1RpHP6bEaA','cup']];
 return panel('官方高光',`<div class="media-deck clips"><div class="media-screen"><img src="/rftv-preview/assets/news/champions.jpg" alt="">${biliButton('https://www.bilibili.com/video/'+clips[0][2]+'/','▷ 播放决赛高光')}</div><div>${clips.map(([stage,title,id,pic])=>`<div class="clip-row">${biliButton('https://www.bilibili.com/video/'+id+'/',`<img src="/rftv-preview/assets/news/${pic}.jpg" alt=""><span><small>▷ ${stage} · TOP 5</small>${title}</span>`)}</div>`).join('')}</div></div>`);
}
function mediaAction(e){
 const play=e.target.closest('[data-bili],[data-worlds-feed]');
 if(play){
  const deck=play.closest('.media-deck'),screen=deck.querySelector('.media-screen');
  if(!deck.initial&&!screen.querySelector("iframe"))deck.initial=screen.innerHTML;
  const id=play.dataset.bili,page=play.dataset.part;
  const international=play.hasAttribute("data-worlds-feed");
  if(!international&&(!/^BV\w{10}$/.test(id)||!/^\d+$/.test(page)))return;
  const src=international?'https://www.youtube-nocookie.com/embed/fFlOTEiQ9x0?autoplay=1&rel=0':`https://player.bilibili.com/player.html?bvid=${id}&page=${page}&p=${page}&autoplay=1&danmaku=0`;
  deck.querySelectorAll('[data-bili]').forEach(b=>b.classList.toggle('watching',b===play||b.dataset.bili===id&&b.dataset.part===page));
  screen.innerHTML=`<iframe title="${escapeHtml(play.textContent)}" src="${src}" sandbox="allow-scripts allow-same-origin allow-presentation" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe><div><span>站内播放</span><button data-stop>关闭播放 ×</button></div>`;
  screen.scrollIntoView({block:'nearest'});
 }
 if(e.target.matches('[data-stop]')){
  const deck=e.target.closest('.media-deck');
  deck.querySelector('.media-screen').innerHTML=deck.initial||'';
  deck.querySelectorAll('.watching').forEach(b=>b.classList.remove('watching'));
 }
 const thumb=e.target.closest('.lightbox-trigger');
 if(thumb){
  const photos=[...thumb.closest('.event-gallery').querySelectorAll('img')];
  let i=photos.indexOf(thumb.querySelector('img'));
  const d=document.createElement('dialog');
  d.className='gallery-view';document.body.append(d);
  d.innerHTML='<img alt=""><div><button>上一张</button><span></span><button>下一张</button><button>关闭 ×</button></div>';
  const show=n=>{i=(n+photos.length)%photos.length;d.firstChild.src=photos[i].src;d.querySelector('span').textContent=photos[i].alt+' · '+(i+1)+' / '+photos.length};
  const [prev,next,close]=d.querySelectorAll('button');
  prev.onclick=()=>show(i-1);next.onclick=()=>show(i+1);close.onclick=()=>d.close();
  d.onkeydown=x=>{if(x.key==='ArrowLeft')prev.click();if(x.key==='ArrowRight')next.click()};
  d.onclose=()=>d.remove();show(i);d.showModal();
 }
}
document.addEventListener('click',mediaAction);
function rankingChart(points){
 if(!points?.length)return emptyState("暂缺排名历史");
 const min=Math.min(...points.map(p=>p[1])),max=Math.max(min+2,...points.map(p=>p[1]));
 const start=Date.parse(points[0][0]),end=Date.parse(points.at(-1)[0]);
 const xy=points.map(([d,r])=>[36+730*(Date.parse(d)-start)/(end-start||1),20+(r-min)*130/(max-min)]);
 const mid=Math.round((min+max)/2);
 return `<div class="rank-track"><div><strong>${points[0][0]}　#${points[0][1]}　→　${points.at(-1)[0]}　#${points.at(-1)[1]}</strong><span>期间最高 #${min}</span></div><svg viewBox="0 0 800 185" role="img" aria-label="全球排名，越靠上排名越高">
 ${[min,mid,max].map(r=>{const y=20+(r-min)*130/(max-min);return `<path d="M36 ${y}H770" stroke="var(--line)"/><text x="0" y="${y+4}">#${r}</text>`}).join('')}
 <polyline fill="none" stroke="var(--link)" stroke-width="2.4" points="${xy.join(' ')}"/>
 ${xy.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="3.5" tabindex="0"><title>${points[i][0]} · 第 ${points[i][1]} 名</title></circle>${i%5===0||i===xy.length-1?`<text x="${x}" text-anchor="middle" y="177">${points[i][0].slice(5)}</text>`:''}`).join('')}</svg></div>`;
}
function teamNumbers(id,games){
 if(!games.length)return emptyState('暂无逐局数据');
 const seconds=games.map(g=>g.duration.split(':').reduce((a,b)=>60*a+Number(b),0));
 const avg=Math.round(seconds.reduce((a,b)=>a+b,0)/games.length);
 const total=games.reduce((a,g)=>a+g.kills[id],0);
 const mean=(values)=>values.length?(values.reduce((a,b)=>a+b,0)/values.length).toFixed(1):'—';
 const rates=['towers','dragons','barons'].map(k=>mean(games.map(g=>g.advanced?.objectives[g.blue===id?'blue':'red']?.[k]).filter(Number.isFinite)));
 return `<div class="team-kpis">${[['平均时长',Math.floor(avg/60)+':'+String(avg%60).padStart(2,'0')],['场均击杀',(total/games.length).toFixed(1)],['场均推塔',rates[0]],['场均小龙',rates[1]],['场均大龙',rates[2]]].map(([s,v])=>`<div>${s}<strong>${v}</strong></div>`).join('')}</div>
 <div class="stat-scroll"><table class="club-table"><thead><tr><th>位置</th><th>局数</th><th>击杀</th><th>死亡</th><th>助攻</th><th>参团率</th><th>补刀</th><th>伤害</th></tr></thead><tbody>
 ${Object.entries(rolesCN).map(([role,label])=>{
  const players=games.map(g=>g.lineups[id].find(p=>p.role===role));
  const adv=games.map((g,i)=>g.advanced?.players.find(x=>x.player===players[i]?.player));
  const kp=players.reduce((a,p)=>a+p.kda[0]+p.kda[2],0);
  return `<tr><td>${label}</td><td>${players.length}</td>${[0,1,2].map(i=>`<td>${mean(players.map(p=>p.kda[i]))}</td>`).join('')}<td>${total?(100*kp/total).toFixed(1)+'%':'—'}</td>${['cs','damage'].map(k=>`<td>${mean(adv.map(p=>p?.[k]).filter(Number.isFinite))}</td>`).join('')}</tr>`;
 }).join('')}</tbody></table></div><p class="club-note">按本队已收录的 ${games.length} 局统计。参团率为该位置击杀与助攻之和占全队击杀的比例。</p>`;
}
function rosterChanges(id,games){
 const previous={},changes=[];
 for(const {g,m} of games){
  for(const p of g.lineups[id]){
   if(previous[p.role]&&previous[p.role]!==p.player)changes.push(`<a href="/matches/${m.id}?game=${g.number}">${dateParts(m.start).date} · 第 ${g.number} 局　${rolesCN[p.role]}　${escapeHtml(previous[p.role])} → ${escapeHtml(p.player)}</a>`);
   previous[p.role]=p.player;
  }
 }
 return changes.join('<br>')||'已收录的比赛中未观察到换人';
}
function teamPage(id){
 const t=teams[id];
 if(!t?.id)return notFound();
 if(!directoryData){
  main.innerHTML='<div class="loading">正在载入战队阵容…</div>';
  const path=currentUrl();
  loadPlayers().then(()=>{if(currentUrl()===path)teamPage(id)}).catch(()=>{if(currentUrl()===path)main.innerHTML=emptyState('战队资料加载失败','请刷新重试')});
  return;
 }
 const from=history.state?.from;
 const matches=sortMatches(catalog.matches.filter(m=>m.teams.includes(id)&&!m.demo),true);
 const rounds=matches.slice().reverse().flatMap(m=>m.games.filter(g=>g.lineups?.[id]).map(g=>({g,m})));
 const squad=activeSquads[id];
 const roster=squad?Object.entries(squad.roles).flatMap(([role,ids])=>ids.map(profileId=>({role,profileId,player:directoryData.players[profileId].id}))):rounds.at(-1)?.g.lineups[id]||[];
 const pid=p=>p.profileId||catalog.rosters.current[p.player.toLowerCase()];
 const five=Object.keys(rolesCN).map(role=>roster.find(p=>p.role===role)).filter(Boolean);
 const ages=roster.map(p=>clubAge(directoryData.players[pid(p)]?.birth_date)).filter(Number.isFinite);
 const rank=catalog.rankings.find(r=>r.team===id);
 const stats=GPR_DATA[id];
 const country=({blg:'中国',al:'中国',tes:'中国',ig:'中国',krx:'韩国',t1:'韩国',dk:'韩国',gen:'韩国',hle:'韩国',g2:'德国',kc:'法国',mkoi:'西班牙',c9:'美国',los:'巴西',fur:'巴西',tsw:'越南',cfo:'中国台湾',vit:'法国',fnc:'英国',navi:'乌克兰',th:'西班牙',sk:'德国',loud:'巴西',red:'巴西',pain:'巴西'})[id];
 const past=matches.filter(m=>m.status==='finished'),wins=past.filter(m=>winnerOf(m)===id).length;
 const captain=({t1:'Faker'})[id];
 const contracts=({blg:{diable:['3 年','—'],bin:['2 年','2028 赛季','https://www.link-video.com/news/web/game/2026-12-24/6b2cd24149edanative.htm'],...Object.fromEntries(['xun','knight','on'].map(p=>[p,['—','2027-11-16','https://m2.zhibo8.com/news/web/game/2026-07-28/6a688b0501a42native.htm']]))},t1:{faker:['4 年','2029 赛季','https://www.koreaherald.com/article/10541247'],...Object.fromEntries(['keria','oner','peyz'].map(p=>[p,['—',p==='keria'?'2029 赛季':'2028 赛季','https://m2.zhibo8.com/news/web/other/2026-11-09/6af123fec9308native.htm']]))}})[id]||{};
 const medals=Object.entries(catalog.event_details).map(([key,d])=>[key,d.placements?.find(p=>p.team===id)]).filter(x=>x[1]);
 const news=catalog.news.filter(n=>n.teams?.includes(id)||[t.short,t.name].some(s=>new RegExp('\\b'+s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\b','i').test(n.title+' '+n.body)));
 const views={rank:'排名走势',roster:'阵容与合同',matches:'比赛',events:'赛事',awards:'成就',news:'新闻',stats:'数据'};
 const tab=new URLSearchParams(location.search).get('tab')||'rank';
 const active=Object.hasOwn(views,tab)?tab:'rank';
 const next=matches.filter(m=>m.status!=='finished').reverse();
 const contents={
  rank:()=>rankingChart(stats?.history),
  roster:()=>five.length?`<div class="stat-scroll"><table class="club-table"><thead><tr><th>位置</th><th>选手</th><th>合同长度</th><th>合同至</th></tr></thead><tbody>${roster.map(p=>{const c=contracts[p.player.toLowerCase()];return `<tr><td>${rolesCN[p.role]}</td><td>${profileLink(p)}</td><td>${c?.[0]||'—'}</td><td>${c?.[1]||'—'}</td></tr>`}).join('')}</tbody></table></div><p class="club-note">合同按公开报道标注，未核实项留空。</p>${squad?`<div class="club-change"><b>转会动态</b>${escapeHtml(squad.changes)}</div>`:''}<div class="club-change"><b>历史比赛换人</b>${rosterChanges(id,rounds)}</div>`:emptyState('暂无已确认阵容'),
  matches:()=>matches.length?(next.length?groupedMatches(next):'')+(past.length?groupedMatches(past):''):emptyState('暂无收录比赛'),
  events:()=>stats?.events.length?stats.events.map(([date,key,w,l])=>`<div class="club-event"><time>${date}</time>${key==='worlds_2026'?'<a href="/events/worlds-2026">2026 全球总决赛</a>':escapeHtml(key.replaceAll('_',' ').toUpperCase())}<b>${w} 胜 ${l} 负</b></div>`).join(''):emptyState('暂无赛事记录'),
  awards:()=>medals.map(([key,p])=>`<div class="club-event"><b>${p.rank==='1'?'冠军':p.rank==='2'?'亚军':'第 '+p.rank+' 名'}</b><a href="/events/${key}">${escapeHtml(events[key].name)}</a><strong>${money(p.usd)}</strong></div>`).join('')||emptyState('暂无已核实名次'),
  news:()=>newsRows(news)||emptyState('暂无相关新闻'),
  stats:()=>RFTVAnalytics.renderTeamSection(id)+teamNumbers(id,rounds.map(x=>x.g))
 };
 document.title=t.name+' · 峡谷赛程';
 main.innerHTML=`<div class="back-row"><a class="back-link" href="${escapeHtml(from?.url||'/teams')}" ${from?'data-return':''}>${from?.url?.startsWith('/matches/')?'返回比赛':from?'返回上一页':'全部队伍'}</a><span>${squad?'现役名单 · '+squad.date:rounds.length?escapeHtml(events[rounds.at(-1).m.event_id].short)+' · 历史出场阵容':''}</span></div>
 <section class="panel club-profile">${five.length?`<div class="five">${five.map(p=>`<div class="role-slot"><a href="/players/${pid(p)}">${captain===p.player?'<span title="队长" aria-label="队长">★</span>':''}${portrait(pid(p))}<strong>${escapeHtml(p.player)}</strong><small>${rolesCN[p.role]}</small></a>${roster.filter(x=>x.role===p.role&&x!==p).map(x=>`<a class="also" href="/players/${pid(x)}">${escapeHtml(x.player)}</a>`).join('')}</div>`).join('')}</div>`:''}
 <div class="club-info">${emblem(id)}<div><small>${country||'—'}　/　${escapeHtml(rank?.league||'—')}</small><h1>${escapeHtml(t.name)}</h1><span>全球排名 <b>${rank?'#'+rank.rank:'—'}</b>　平均年龄 <b>${ages.length?(ages.reduce((a,b)=>a+b,0)/ages.length).toFixed(1)+' 岁':'—'}</b>${ages.length&&(ages.length!==roster.length||roster.length!==5)?'（'+ages.length+' 人）':''}</span></div><div><small>历史系列赛胜率</small><strong>${past.length?(100*wins/past.length).toFixed(1)+'%':'—'}</strong>${wins} 胜 ${past.length-wins} 负</div></div></section>
 <nav class="club-tabs">${Object.entries(views).map(([k,name])=>`<a href="/teams/${id}?tab=${k}" ${active===k?'aria-current="page"':''}>${name}</a>`).join('')}</nav>
 ${panel(views[active],contents[active]())}`;
}
const leagueOrder=['LPL','LCK','LEC','LCS','LCP','CBLOL'];
const leagueNames={LPL:'中国大陆',LCK:'韩国',LEC:'欧洲、中东及非洲',LCS:'北美',LCP:'亚太',CBLOL:'巴西'};
const countryCN=new Intl.DisplayNames(['zh-CN'],{type:'region'});
const countryCodes=new Map(Object.entries({"afghanistan":"af","albania":"al","algeria":"dz","andorra":"ad","argentina":"ar","australia":"au","austria":"at","azerbaijan":"az","bd":"bd","be":"be","belarus":"by","belgium":"be","bolivia":"bo","bosnia and herzegovina":"ba","brazil":"br","bulgaria":"bg","cambodia":"kh","canada":"ca","chile":"cl","china":"cn","cl":"cl","colombia":"co","costa rica":"cr","croatia":"hr","cuba":"cu","curaçao":"cw","cyprus":"cy","cz":"cz","czech republic":"cz","czechia":"cz","denmark":"dk","dominican republic":"do","dz":"dz","ecuador":"ec","egypt":"eg","el salvador":"sv","estonia":"ee","faroe islands":"fo","finland":"fi","france":"fr","french polynesia":"pf","georgia":"ge","germany":"de","greece":"gr","guatemala":"gt","hk":"hk","honduras":"hn","hungary":"hu","iceland":"is","ie":"ie","india":"in","indonesia":"id","iran":"ir","iraq":"iq","ireland":"ie","israel":"il","it":"it","italy":"it","japan":"jp","jordan":"jo","jp":"jp","korea":"kr","kuwait":"kw","laos":"la","latvia":"lv","lebanon":"lb","lithuania":"lt","luxembourg":"lu","ma":"ma","macedonia":"mk","malaysia":"my","malta":"mt","mauritius":"mu","mexico":"mx","moldova":"md","mongolia":"mn","montenegro":"me","morocco":"ma","netherlands":"nl","new zealand":"nz","north macedonia":"mk","norway":"no","palestine":"ps","panama":"pa","peru":"pe","ph":"ph","philippines":"ph","poland":"pl","portugal":"pt","puerto rico":"pr","romania":"ro","russia":"ru","saudi arabia":"sa","serbia":"rs","singapore":"sg","slovakia":"sk","slovenia":"si","south korea":"kr","spain":"es","sri lanka":"lk","sweden":"se","switzerland":"ch","syria":"sy","th":"th","thailand":"th","trinidad and tobago":"tt","tunisia":"tn","turkey":"tr","uae":"ae","uk":"gb","ukraine":"ua","united kingdom":"gb","united states":"us","uruguay":"uy","venezuela":"ve","vietnam":"vn"}));
function countryInfo(country){
 const raw=(country||'').trim().toLowerCase();
 if(raw==='taiwan')return {label:'中国台湾',code:'cn'};
 if(raw==='hong kong'||raw==='hk')return {label:'中国香港',code:'hk'};
 if(raw==='macau'||raw==='mo')return {label:'中国澳门',code:'mo'};
 const code=countryCodes.get(raw);
 return {label:code?countryCN.of(code.toUpperCase()):country||'—',code};
}
function nationality(country){
 const {label,code}=countryInfo(country);
 return `<span class="nationality">${code?`<img loading="lazy" src="/rftv-preview/assets/flags/${code}.png" alt="" width="18" height="12">`:''}${escapeHtml(label)}</span>`;
}
function regionTabs(path,query,records,isPlayers=false){
 const link=(k,label,count)=>{
  const params=new URLSearchParams(query);
  params.delete('page');
  if(k)params.set('region',k);else params.delete('region');
  return `<a href="${escapeHtml(routeUrl(path,params))}" ${(query.get('region')||'')===k?'aria-current="page"':''}>${label} <small>${count}</small></a>`;
 };
 return `<nav class="region-bar" aria-label="按赛区筛选">${link('','全部',records.length)}${[...leagueOrder,...(isPlayers?['unknown']:[])].map(k=>link(k,k==='unknown'?'待确认':k,records.filter(r=>r.regions.includes(k)).length)).join('')}</nav>`;
}
function teamsPage(){
 const query=new URLSearchParams(location.search);
 const region=query.get('region');
 const list=catalog.rankings.map(r=>({...r,regions:[r.league]}));
 document.title='队伍 · 峡谷赛程';
 main.innerHTML=`<div class="page-heading"><h1>职业队伍</h1><span class="muted small">全球战力榜 · ${escapeHtml(list[0]?.date||'')}</span></div>
 ${regionTabs('/teams',query,list)}
 <div class="league-grid">${leagueOrder.filter(k=>!region||k===region).map(k=>{
  const rows=list.filter(r=>r.league===k);
  return panel(k+' · '+leagueNames[k],rows.map(r=>`<a class="league-row" href="/teams/${encodeURIComponent(r.team)}"><b>#${r.rank}</b>${emblem(r.team)}<strong>${escapeHtml(teams[r.team].name)}</strong><small>${r.score}</small></a>`).join('')||emptyState('暂无排名'));
 }).join('')}</div>`;
}