"use strict";
(()=>{
 const selector="table thead th,.stat-list>div:first-child>span,.prizes>.place-line.head>span";
 const collator=new Intl.Collator('zh-CN',{numeric:true});
 function key(cell,title){
  if(!cell)return null;
  if(title==="选手"&&cell.querySelector(".st-player-name"))return cell.querySelector(".st-player-name").firstChild.textContent.trim();
  const value=(cell.dataset.value??cell.textContent).trim().replaceAll(",","");
  if(!value||/^(?:—+|–|-|N\/A|暂无|待定)$/i.test(value))return null;
  if(/^(选手|战队|队伍|队长|位置|英雄|使用者|对位英雄|参赛队伍|对阵|赛事|赛果)$/.test(title))return value;
  const kda=value.match(/^(\d+)\s*[-/]\s*(\d+)\s*[-/]\s*(\d+)$/);
  if(kda&&/K.?D.?A/i.test(title))return (+kda[1]+ +kda[3])/Math.max(1,+kda[2]);
  if(title==="名次"){
   if(value==="冠军")return 1;
   if(value==="亚军")return 2;
   const rank=value.match(/^第?\s*(\d+)/);
   if(rank)return Number(rank[1]);
  }
  const clock=value.match(/^(\d+):(\d+)$/);
  if(clock&&!/战绩|胜\s*[/／]\s*负/.test(title))return +clock[1]*60 + +clock[2];
  const record=value.match(/^(\d+)\s*[–:/-]\s*(\d+)$/);
  if(record)return +record[1]*10000-record[2];
  const n=value.match(/^[¥$#￥]?\s*([+−-]?\d+(?:\.\d+)?)\s*([kKmM万亿]?)/);
  if(!n)return value;
  return Number(n[1].replace('−','-'))*({k:1000,m:1000000,万:10000,亿:100000000}[n[2].toLowerCase()]||1);
 }
 function direction(h){
  return h.tagName==="TH"?h.getAttribute("aria-sort"):h.dataset.orderDirection;
 }
 function describe(h){
  const state=direction(h);
  const action=state==="descending"?"当前降序，再次激活升序":state==="ascending"?"当前升序，再次激活恢复原序":"激活后降序";
  h.title=[h.dataset.orderHelp,action].filter(Boolean).join(" · ");
  if(h.tagName!=="TH")h.setAttribute("aria-label",h.dataset.orderLabel+"，"+action);
 }
 function prepare(root){
  for(const h of root.querySelectorAll(selector)){
   if(h.hasAttribute("data-order-label")||h.matches("[colspan],.col-player"))continue;
   const label=h.firstChild?.textContent.trim()||h.textContent.trim();
   if(!label||["战报","最近对局","操作","回放","选手","战队"].includes(label))continue;
   h.dataset.orderLabel=label;
   h.tabIndex=0;
   if(h.tagName!=="TH")h.setAttribute("role","button");
   h.dataset.orderHelp=h.title||(/K.?D.?A/i.test(label)?"按 (击杀 + 助攻) ÷ max(1, 死亡) 排序":"按"+label+"排序");
   describe(h);
  }
 }
 function order(h){
  const head=h.parentElement,table=h.closest("table");
  const index=Array.from(head.children).indexOf(h);
  const cur=direction(h);
  const next=cur==="descending"?"ascending":cur==="ascending"?null:"descending";
  const desc=next==="descending";
  for(const col of head.children){
   if(!col.hasAttribute("data-order-label"))continue;
   const attr=col.tagName==="TH"?"aria-sort":"data-order-direction";
   if(col===h&&next)col.setAttribute(attr,next);
   else col.removeAttribute(attr);
   describe(col);
  }
  if(h.matches("[data-ev-sort],[data-pcm-sort]")){
   // Keep full-dataset sorting before the analytics panel takes its top 24.
   const field=h.hasAttribute("data-ev-sort")?"evDir":"pcmDir";
   h.dataset[field]=next==="descending"?"desc":next==="ascending"?"asc":"reset";
   const list=Array.from(main.querySelectorAll("table")),pos=list.indexOf(table);
   requestAnimationFrame(()=>{
    const nextEl=main.querySelectorAll("table")[pos]?.tHead?.rows[0]?.cells[index];
    if(nextEl&&nextEl.textContent.replace(/[⇅▴▾]/g,"").trim()===h.dataset.orderLabel){
     if(next)nextEl.setAttribute("aria-sort",next);
     else nextEl.removeAttribute("aria-sort");
     describe(nextEl);
     if(document.activeElement===document.body)nextEl.focus({preventScroll:true});
    }
   });
   return;
  }
  head.querySelectorAll('.sorted').forEach(el=>el.classList.remove('sorted'));
  const body=table?table.tBodies[0]:head.parentElement;
  if(!body)return;
  const groups=[];
  for(const row of body.children){
   if(row===head)continue;
   if(row.classList.contains("rix-sub-row")){groups.at(-1)?.rows.push(row);continue}
   groups.push({rows:[row],value:key(row.children[index],h.dataset.orderLabel)});
  }
  groups.forEach((g,i)=>{
   if(!g.rows[0].dataset.origSortIdx)g.rows[0].dataset.origSortIdx=String(i);
   g.orig=Number(g.rows[0].dataset.origSortIdx);
  });
  if(!next){
   groups.sort((a,b)=>a.orig-b.orig);
  }else{
   groups.sort(({value:a,orig:oa},{value:b,orig:ob})=>{
    if(a===null||b===null)return (a===null)-(b===null)||oa-ob;
    const cmp=typeof a==="number"&&typeof b==="number"?a-b:collator.compare(a,b);
    return (desc?-1:1)*cmp||oa-ob;
   });
  }
  body.append(...groups.flatMap(g=>g.rows));
 }
 document.addEventListener("click",e=>{
  const h=e.target.closest("[data-order-label]");
  if(h&&!e.target.closest("a,button,input,select"))order(h);
 },true);
 document.addEventListener("keydown",e=>{
  if(e.target.matches("[data-order-label]")&&["Enter"," "].includes(e.key)){
   if(e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
   e.preventDefault();
   if(!e.repeat)e.target.click();
  }
 });
 const root=document.querySelector("#main");
 new MutationObserver(changes=>{
  for(const change of changes)for(const node of change.addedNodes)
   if(node.nodeType===1&&!node.matches("tr,.rix-sub-row"))prepare(node);
 }).observe(root,{childList:true,subtree:true});
 prepare(root);
})();

function directoryOrder(query,rows,fields){
 const selected=query.get("order"),asc=query.get("direction")==="asc";
 if(Object.hasOwn(fields,selected)){
  const get=fields[selected][1],collator=new Intl.Collator("zh-CN",{numeric:true});
  rows.sort((a,b)=>{
   const x=get(a),y=get(b);
   if(x==null||y==null)return (x==null)-(y==null);
   return (asc?1:-1)*(typeof x==="number"?x-y:collator.compare(x,y));
  });
 }
 return `<div class="directory-order" role="group" aria-label="排序">${Object.entries(fields).map(([key,[label]])=>{
  const active=key===selected;
  const nextDir=!active?'desc':(!asc?'asc':'reset');
  const hint=!active?"激活后降序":asc?"当前升序，再次激活恢复原序":"当前降序，再次激活升序";
  return `<button type="button" aria-label="${label}，${hint}" title="${hint}" data-list-order="${key}" aria-pressed="${active}" data-direction="${nextDir}">${label} ${active?asc?'↑':'↓':'↕'}</button>`;
 }).join("")}</div>`;
}
document.addEventListener("click",e=>{
 const b=e.target.closest("[data-list-order]");
 if(!b)return;
 const q=new URLSearchParams(location.search);
 if(b.dataset.direction==="reset"){q.delete("order");q.delete("direction");}
 else{q.set("order",b.dataset.listOrder);q.set("direction",b.dataset.direction);}
 q.delete("page");
 navigate(routeUrl(currentUrl().split(/[?#]/)[0],q),{keepScroll:true});
 document.querySelector('[data-list-order="'+CSS.escape(b.dataset.listOrder)+'"]')?.focus({preventScroll:true});
});
