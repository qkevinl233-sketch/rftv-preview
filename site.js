"use strict";
// Umami's public website ID is shared by the preview and the production host.
const recordRftvView = (() => {
  const website = "8d868d93-89b7-456a-aa31-0d5ce8cac37f";
  const productionHost = "";
  const preview = location.hostname === "qkevinl233-sketch.github.io" &&
    location.pathname.startsWith("/rftv-preview/");
  let previous;
  return path => {
    if (!website || location.protocol !== "https:" ||
        (!preview && location.hostname !== productionHost) ||
        navigator.doNotTrack === "1" || navigator.globalPrivacyControl) return;
    if (!/^\/(?:$|(?:players|teams|matches|events|news|champions|games|results|compare|live)(?:\/[^/?#]+)?$)/.test(path)) {
      previous = undefined;
      return;
    }
    if (path === previous) return;
    const referrer = !previous && /^https?:\/\//.test(document.referrer)
      ? new URL(document.referrer).origin : "";
    previous = path;
    const payload = {website, hostname: location.hostname, url: path, referrer,
      language: navigator.language, tag: preview ? "preview" : "production"};
    fetch("https://gateway.umami.is/api/send", {
      method: "POST", credentials: "omit", referrerPolicy: "no-referrer", keepalive: true,
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({type: "event", payload})
    }).catch(() => {});
  };
})();
try{if(localStorage.getItem("rftv:theme")==="dark")document.documentElement.dataset.theme="dark";}catch(e){}
document.addEventListener('error',event=>{
 const img=event.target;
 if(!(img instanceof HTMLImageElement))return;
 if(img.hasAttribute('data-remove-broken'))img.remove();
 const fallback=img.dataset.fallback;
 if(fallback?.startsWith('/rftv-preview/assets/')){
  delete img.dataset.fallback;
  if(img.closest('.event-gallery'))img.alt='本地配图';
  img.src=fallback;
 }
},true);
document.addEventListener('DOMContentLoaded',()=>{
    (function(){
      const root=document.documentElement,btn=document.getElementById('theme-toggle');
      function syncTheme(){
        const dark=root.dataset.theme==='dark';
        btn.dataset.mode=dark?'dark':'light';
        btn.title=dark?'切换到浅色模式':'切换到深色模式';
        btn.setAttribute('aria-label',btn.title);
      }
      btn.onclick=()=>{
        root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';
        try{localStorage.setItem('rftv:theme',root.dataset.theme)}catch{}
        syncTheme();
      };
      syncTheme();
    })();
  });
