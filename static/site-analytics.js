/* Counts anonymous interactions only; never reads form contents or creates visitor identifiers. */
(() => {
  if (navigator.globalPrivacyControl === true || navigator.doNotTrack === "1" || window.doNotTrack === "1") return;
  const endpoint="/.netlify/functions/analytics";
  const path=location.pathname;
  const property=path.startsWith("/properties/")?path.split("/")[2]:path.startsWith("/carter_creek")?"carter-creek":"general";
  function count(event,id){
    const payload=JSON.stringify({event,property:id||"general"});
    try {
      if(navigator.sendBeacon && navigator.sendBeacon(endpoint,new Blob([payload],{type:"text/plain;charset=UTF-8"}))) return;
      fetch(endpoint,{method:"POST",body:payload,headers:{"Content-Type":"text/plain;charset=UTF-8"},keepalive:true,credentials:"omit"}).catch(()=>{});
    } catch {}
  }
  document.addEventListener("click",e=>{
    const a=e.target.closest?.("a[href]"); if(!a||e.defaultPrevented||!e.isTrusted)return;
    const custom=a.dataset.analyticsEvent;
    if(custom){count(custom,a.dataset.analyticsProperty||property);return;}
    try{
      const u=new URL(a.href,location.href);
      if(u.protocol==="mailto:"||(u.origin===location.origin&&/^\/contact(?:\.html)?\/?$/.test(u.pathname)))count("contact",property);
    }catch{}
  },{passive:true});
  document.querySelector('form[name="contact"]')?.addEventListener("submit",e=>{if(e.isTrusted)count("form_submit","general");},{passive:true});
})();