(()=>{
const $=id=>document.getElementById(id),root=document.documentElement,params=new URLSearchParams(location.search),reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
let current=null,fontData=null,fontFace=null,fontRequest=0,etag='',previewMode=params.has('embed')||window.DECL_EMBEDDED;
const animations={},timers={},set=(key,value)=>root.style.setProperty('--'+key,value);
// Minecraftia's capitals occupy 0.625em to 1.5em above the baseline.
// Match the ascent to their combined bounds so the visible letters are centred.
if(window.DECL_ASSETS?.font){const face=new FontFace('DECL Pixel','url('+DECL_ASSETS.font+')',{ascentOverride:'212.5%',descentOverride:'0%',lineGapOverride:'0%'});face.load().then(f=>{document.fonts.add(f);fitAll();}).catch(()=>{});}
function rgba(hex,opacity){return 'rgba('+[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).join(',')+','+opacity/100+')';}
function fit(id,max){const e=$(id);e.style.fontSize=max+'px';let n=max,bound=id.endsWith('Score')?e.parentElement.clientWidth-12:e.clientWidth;while(e.scrollWidth>bound&&n>10)e.style.fontSize=(--n)+'px';}
function fitAll(){if(!current)return;for(const side of ['left','right']){fit(side+'Name',current.nameSize);const score=$(side+'Score'),visible=score.textContent;score.textContent=String(Math.max(Number(visible)||0,current[side+'Score']));fit(side+'Score',current.scoreSize);score.textContent=visible;}}
async function loadFont(s){if(fontData===s.customFontData)return;fontData=s.customFontData;const request=++fontRequest;if(!fontData){if(fontFace)document.fonts.delete(fontFace);fontFace=null;return;}try{const face=await new FontFace('DECL Custom','url('+s.customFontData+')').load();if(request!==fontRequest)return;if(fontFace)document.fonts.delete(fontFace);fontFace=face;document.fonts.add(face);fitAll();}catch{if(request===fontRequest)window.parent.postMessage({type:'decl-font-error'},'*');}}
function style(s){
 set('left',s.leftColor);set('right',s.rightColor);set('text',s.textColor);set('muted',s.mutedColor);set('panel',rgba(s.panelColor,s.opacity));set('brand',s.brandColor);set('brand-text',s.brandTextColor);
 const fonts={'Minecraft':"'DECL Pixel',monospace",'Impact':"Impact,'Arial Narrow',sans-serif",'Arial Narrow':"'Arial Narrow',Arial,sans-serif",'Bahnschrift':"Bahnschrift,Arial,sans-serif",'Segoe UI':"'Segoe UI',Arial,sans-serif",'Arial':'Arial,sans-serif','Trebuchet MS':"'Trebuchet MS',Arial,sans-serif",'Verdana':'Verdana,sans-serif','Courier New':"'Courier New',monospace",'Custom':"'DECL Custom','DECL Pixel',sans-serif"};set('font',fonts[s.font]);loadFont(s);
 for(const[key,field]of Object.entries({'name-size':'nameSize','score-size':'scoreSize','label-size':'labelSize','detail-size':'detailSize','spacing':'letterSpacing','word-spacing':'wordSpacing','height':'height','center':'centerWidth','score-width':'scoreWidth','radius':'radius','accent':'accentWidth','popup-size':'popupSize','popup-gap':'popupGap'}))set(key,s[field]+'px');set('weight',s.fontWeight);set('popup-duration',s.popupSeconds+'s');
 const board=$('board');board.style.width=s.width+'px';board.style.left=s.x+'%';board.style.top=s.anchor==='top'?s.y+'px':'auto';board.style.bottom=s.anchor==='bottom'?s.y+'px':'auto';board.style.transform='translateX(-50%) scale('+s.scale/100+')';board.style.transformOrigin=s.anchor+' center';board.classList.toggle('bottom',s.anchor==='bottom');board.classList.toggle('color-scores',s.coloredScores);
 const image=$('logoImage'),logo=s.logoData||(window.DECL_ASSETS?.logo||'');if(image.getAttribute('src')!==logo){if(logo)image.src=logo;else image.removeAttribute('src');}image.hidden=!(s.showLogo&&s.centerContent==='logo'&&logo);$('brand').classList.toggle('floating',s.centerStyle==='floating');image.style.width=s.logoScale+'%';image.style.height=s.showFormat?'calc('+s.logoScale+'% - 16px)':s.logoScale+'%';
 $('logoText').textContent=s.logoText;$('logoText').hidden=(s.centerContent==='logo'&&!!logo)||!s.showLogo;$('formatText').textContent=s.formatText;$('formatText').hidden=!s.showFormat;
 document.querySelectorAll('.kicker').forEach(e=>e.hidden=!s.showLabels);document.querySelectorAll('.points-label').forEach(e=>e.textContent=s.pointsText);
 if(!s.showPopup)for(const side of ['left','right']){$(side+'Delta').classList.remove('show');clearTimeout(timers[side]);}
}
function updateScore(side,from,to,s,animate=true){
 const score=$(side+'Score'),delta=$(side+'Delta');if(animations[side])cancelAnimationFrame(animations[side]);const visible=Number(score.textContent),start=performance.now();
 if(animate&&s.animateScores&&s.countMs&&!reduced){const tick=now=>{const t=Math.min(1,(now-start)/s.countMs);score.textContent=Math.round(visible+(to-visible)*(1-Math.pow(1-t,3)));if(t<1)animations[side]=requestAnimationFrame(tick);else fit(side+'Score',s.scoreSize);};animations[side]=requestAnimationFrame(tick);}else score.textContent=to;
 if(!animate)return;const diff=to-from;if(!diff)return;
 if(s.showPopup){delta.textContent=(diff>0?'+':'')+diff;delta.classList.remove('show');void delta.offsetWidth;delta.classList.add('show');clearTimeout(timers[side]);timers[side]=setTimeout(()=>delta.classList.remove('show'),s.popupSeconds*1000);}
 if(s.flashScores){score.classList.remove('flash');void score.offsetWidth;score.classList.add('flash');}
}
function render(input,{animate=true}={}){
 const s=DECL.validate({...DECL.defaults,...input});style(s);
 for(const side of ['left','right']){$(side+'Name').textContent=s.uppercase?s[side+'Name'].toUpperCase():s[side+'Name'];if(!current)$(side+'Score').textContent=s[side+'Score'];else if(current[side+'Score']!==s[side+'Score'])updateScore(side,current[side+'Score'],s[side+'Score'],s,animate);}
 $('game').textContent=(s.gameText+' '+s.game).trim();$('game').hidden=!s.showGame;$('map').textContent=s.uppercase?s.map.toUpperCase():s.map;$('map').hidden=!(s.showMap&&s.map.trim());$('divider').hidden=$('map').hidden||$('game').hidden;$('details').hidden=$('map').hidden&&$('game').hidden;current={...s};fitAll();
}
function demo(){if(!current)return;for(const side of ['left','right']){const n=current[side+'Score'],gain=side==='left'?12:16;$(side+'Score').textContent=Math.max(0,n-gain);updateScore(side,n-gain,n,current,true);}}
window.addEventListener('resize',fitAll);
window.addEventListener('message',event=>{if(event.source!==window.parent||window.parent===window)return;if(event.data?.type==='decl-preview'){previewMode=true;try{render(event.data.state,{animate:event.data.animate!==false});}catch{}}if(event.data?.type==='decl-demo')demo();});
window.DECLOverlay={render,demo};render(DECL.defaults);
if(previewMode)window.parent.postMessage({type:'decl-ready'},'*');
else if(params.has('demo')){current=null;render({...DECL.defaults,leftScore:84,rightScore:56,game:6,map:'Into the Jungle'});setTimeout(demo,900);}
else{current=null;async function poll(){try{const r=await fetch('/api/state',{cache:'no-store',headers:etag?{'If-None-Match':etag}:{}});if(r.ok){const s=await r.json();etag=r.headers.get('ETag')||'';render(s);}}catch{}finally{setTimeout(poll,250);}}poll();}
})();
