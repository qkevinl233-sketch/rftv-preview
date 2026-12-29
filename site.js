"use strict";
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
