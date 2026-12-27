/*! See NOTICES.txt for third-party terms. */
var a=`<canvas aria-label="3D \u76F4\u7EBF\u6D4B\u8BD5\u573A"></canvas>
<header>
  <a class="logo" style="text-decoration:none" href="./" aria-label="\u56DE\u5230\u4E3B\u83DC\u5355"><i></i><div>\u5947\u8DA3\u98DE\u8F66<small>WONDER KART</small></div></a>
  <button id="room"><svg viewBox="0 0 24 24"><path d="M3 9Q12 1 21 9M6 13Q12 7 18 13M9 17Q12 14 15 17M12 20h.01"/></svg>\u8054\u673A\u6D4B\u8BD5</button>
  <button id="again" aria-label="\u91CD\u65B0\u8BD5\u8F66" title="\u91CD\u65B0\u8BD5\u8F66 (R)"><svg viewBox="0 0 24 24"><path d="M4 5v6h6M4 10a8 8 0 1 1 2 8"/></svg></button>
</header>
<section id="meter" tabindex="0" role="button" aria-label="\u5E27\u7387\u7EDF\u8BA1" title="\u67E5\u770B\u5E27\u7387\u7EDF\u8BA1">
  <div><b id="speed">0</b> KM/H</div>
  <div class="bar"><i></i></div>
  <span id="distance">0</span> / 180 m <em>\xB7</em> <span id="fps">\u2013</span> FPS
  <div class="meterLabel">\u70B9\u51FB\u67E5\u770B\u6027\u80FD</div>
</section>
<div id="hint" role="status">\u6309\u4F4F\u6CB9\u95E8\uFF0C\u5F00\u59CB\u76F4\u7EBF\u8BD5\u8F66</div>
<div class="controls">
  <button data-act="left" aria-label="\u5DE6\u8F6C"><svg viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg></button>
  <button data-act="right" aria-label="\u53F3\u8F6C"><svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button>
  <button data-act="brake">\u5239\u8F66</button><button data-act="drive">\u6CB9\u95E8</button>
</div>
<footer><span>\u4E3B\u83DC\u5355 \u2196 \xB7 R1 \u76F4\u7EBF\u6D4B\u8BD5 &nbsp; / &nbsp; <span id="mode">\u5355\u8F66</span></span> <span class="keys">\u2190 \u2192 \u8F6C\u5411\u3000\u2191 \u52A0\u901F\u3000\u2193 \u5236\u52A8\u3000R \u91CD\u8BD5</span></footer>
<dialog id="network"></dialog>
<dialog id="performance"></dialog>
`;new URLSearchParams(location.search).get("lab")==="1"?(document.body.className="",document.body.innerHTML=a,document.title="\u5947\u8DA3\u98DE\u8F66 \xB7 R1 \u76F4\u7EBF\u4E0E\u901A\u4FE1\u6D4B\u8BD5",import("./wk-H4NK32VE.js").then(()=>{if(location.hostname.endsWith(".github.io")){let t=document.getElementById("room");t.disabled=!0,t.textContent="\u4EC5\u5355\u673A",document.getElementById("pass").disabled=!0}})):import("./wk-KNCFQYB7.js").catch(()=>{document.getElementById("loading").textContent="\u65E0\u6CD5\u542F\u52A8 3D \u573A\u666F\uFF0C\u8BF7\u4F7F\u7528\u652F\u6301 WebGL 2 \u7684\u6D4F\u89C8\u5668\u5E76\u5237\u65B0\u3002",document.getElementById("loading").hidden=!1});
