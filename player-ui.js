function createCinemaPlayer(video,options={}){
 const formatRate=rate=>String(rate).replace('.',',')+'×';
 const speedOptions=playbackRates.map(rate=>'<button type="button" data-rate="'+rate+'" aria-pressed="false">'+formatRate(rate)+'</button>').join('');
 const icons={
  play:'<path d="M8 5L20 12L8 19Z" fill="currentColor" stroke="none"/>',
  centerPlay:'<path d="M5.5 3.7a1.3 1.3 0 0 1 2-1.1l14 8.3a1.3 1.3 0 0 1 0 2.2l-14 8.3a1.3 1.3 0 0 1-2-1.1Z" fill="currentColor" stroke="none"/>',
  pause:'<path d="M8 5v14M16 5v14" stroke-width="4"/>',
  back:'<path d="M4 8v-5m0 5h5M4 8a9 9 0 1 1-1 8"/><text x="12" y="16" text-anchor="middle" stroke="none" fill="currentColor" font-size="9" font-family="system-ui">10</text>',
  forward:'<path d="M20 8v-5m0 5h-5M20 8a9 9 0 1 0 1 8"/><text x="12" y="16" text-anchor="middle" stroke="none" fill="currentColor" font-size="9" font-family="system-ui">10</text>',
  volume:'<path d="m11 5-6 5H2v4h3l6 5zM15 8a6 6 0 0 1 0 8M18 4a11 11 0 0 1 0 16"/>',
  muted:'<path d="m11 5-6 5H2v4h3l6 5zM16 9l6 6m0-6-6 6"/>',
  full:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
  chevron:'<path d="m6 9 6 6 6-6"/>'
 };
 function icon(name){return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+icons[name]+'</svg>'}
 const shell=document.createElement('div');shell.className='cinema-player paused';shell.tabIndex=0;shell.setAttribute('aria-label','Видеоплеер: пробел — пауза, удержание — 2×');
 const originalParent=video.parentElement;video.controls=false;video.tabIndex=-1;originalParent.append(shell);shell.append(video);
 const overlay=document.createElement('div');overlay.className='cinema-overlay';
 overlay.innerHTML=`
  <div class="cinema-top"><span class="cinema-title"></span><span class="cinema-resolution">Загрузка видео</span></div>
  <div class="cinema-boost" aria-live="polite">2× <span>Ускорение</span></div>
  <div class="cinema-spinner" aria-hidden="true"></div>
  <button type="button" class="cinema-center" aria-label="Продолжить просмотр">${icon('centerPlay')}</button>
  <div class="cinema-controls">
   <div class="cinema-timeline">
    <span class="cinema-clock">0:00 <span>/ 0:00</span></span>
    <div class="cinema-scrubber">
     <input class="cinema-seek" type="range" min="0" max="100" step="0.1" value="0" aria-label="Позиция просмотра">
     <span class="cinema-seek-preview" aria-hidden="true" hidden></span>
    </div>
   </div>
   <div class="cinema-bottom">
    <div class="cinema-left">
     <button type="button" class="cinema-toggle" aria-label="Воспроизвести">${icon('play')}</button>
     <button type="button" class="cinema-back" aria-label="Назад на 10 секунд">${icon('back')}</button>
     <button type="button" class="cinema-forward" aria-label="Вперёд на 10 секунд">${icon('forward')}</button>
    </div>
    <div class="cinema-right">
     <div class="cinema-volume">
      <button type="button" class="cinema-mute" aria-label="Выключить звук">${icon('volume')}</button>
      <input type="range" min="0" max="1" step="0.05" class="cinema-volume-range" aria-label="Громкость">
     </div>
     <button type="button" class="cinema-quick" aria-label="Переключить скорость 2×" aria-pressed="false" title="Переключить 2×">2×</button>
     <details class="cinema-speed cinema-menu">
      <summary title="Скорость воспроизведения"><span></span>${icon('chevron')}</summary>
      <div class="cinema-speed-options" role="group" aria-label="Скорость воспроизведения">${speedOptions}</div>
     </details>
     <button type="button" class="cinema-full" aria-label="Полный экран">${icon('full')}</button>
    </div>
   </div>
  </div>`;
 shell.append(overlay);const stopAmbient=bindVideoAmbient(video,originalParent.parentElement?.querySelector('.video-ambient'));
 const q=s=>overlay.querySelector(s),seek=q('.cinema-seek'),clock=q('.cinema-clock'),speed=q('.cinema-speed');
 const speedTrigger=q('.cinema-speed summary'),speedLabel=speedTrigger.querySelector('span');
 const speedList=q('.cinema-speed-options'),speedButtons=[...speedList.querySelectorAll('[data-rate]')],quick=q('.cinema-quick');
 q('.cinema-title').textContent=options.title||'Менталист';
 const seekPreview=q('.cinema-seek-preview');
 let hideTimer=null,seeking=false,normalRate=options.rate===2?1:(options.rate||1);const listeners=[];
 const play=options.play||(()=>video.play().catch(()=>{}));
 const pointerBoost=bindPointerBoost(video,video,setBoost,play);
 function on(el,event,handler){el.addEventListener(event,handler);listeners.push(()=>el.removeEventListener(event,handler))}
 let rejectQuality;
 function bindMenu(menu,trigger,list,choose){
  function reveal(button){
   const top=button.offsetTop-4;
   const bottom=button.offsetTop+button.offsetHeight+4;
   if(top<list.scrollTop)list.scrollTop=top;
   else if(bottom>list.scrollTop+list.clientHeight)list.scrollTop=bottom-list.clientHeight;
  }
  function close(){
   menu.open=false;
   trigger.focus({preventScroll:true});
  }
  on(list,'click',event=>{
   const button=event.target.closest('button');
   if(!button)return;
   close();
   choose(button);
  });
  on(menu,'toggle',()=>{
   const selected=list.querySelector('[aria-pressed=true]');
   if(menu.open&&selected)reveal(selected);
   show();
  });
  for(const type of ['focusin','pointerdown'])on(document,type,event=>{
   if(menu.open&&!menu.contains(event.target))menu.open=false;
  });
  on(menu,'keydown',event=>{
   if(event.key==='Escape'&&menu.open){event.preventDefault();close();return}
   if(!['ArrowDown','ArrowUp'].includes(event.key))return;
   event.preventDefault();
   const buttons=[...list.querySelectorAll('button:not([hidden])')];
   const index=buttons.indexOf(document.activeElement);
   const next=index<0?buttons.findIndex(b=>b.getAttribute('aria-pressed')==='true'):index+(event.key==='ArrowDown'?1:-1);
   menu.open=true;
   const button=buttons[(next+buttons.length)%buttons.length];
   button.focus({preventScroll:true});
   reveal(button);
  });
 }
 if(options.variants?.length>1&&options.variants.some(v=>v.url===options.url)){
  const menu=document.createElement('details');
  menu.className='cinema-quality cinema-menu';
  menu.innerHTML='<summary><span></span>'+icon('chevron')+'</summary><div class="cinema-speed-options" role="group" aria-label="Качество видео"></div>';
  const trigger=menu.querySelector('summary'),list=menu.lastElementChild;
  const buttons=options.variants.map(variant=>{
   const button=document.createElement('button');
   button.type='button';
   button.textContent=variant.title;
   button.title='Номинальное качество источника: '+variant.title+'. Точное разрешение после загрузки.';
   button.setAttribute('aria-label',variant.title+', номинальное качество источника');
   list.append(button);
   return button;
  });
  let active=options.variants.findIndex(v=>v.url===options.url);
  const badge=q('.cinema-resolution');
  menu.hidden=true;
  q('.cinema-top').append(menu);
  function paint(){
   const label=buttons[active].textContent;
   trigger.firstElementChild.textContent=label;
   trigger.setAttribute('aria-label','Качество видео: '+label);
   buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===active)));
   menu.hidden=buttons.filter(b=>!b.hidden).length<2;
   badge.hidden=!menu.hidden;
  }
  function measureResolution(){
   if(video.readyState===0||(video.currentSrc&&video.currentSrc!==options.variants[active].url))return;
   if(Number.isInteger(video.videoHeight)&&video.videoHeight>0){
    const resolution=video.videoHeight+'p';
    buttons[active].textContent=resolution;
    buttons[active].title='Фактическое разрешение: '+resolution;
    buttons[active].setAttribute('aria-label',resolution+', фактическое разрешение');
   }
   paint();
  }
  on(video,'loadedmetadata',measureResolution);
  on(video,'resize',measureResolution);
  bindMenu(menu,trigger,list,button=>{
   const index=buttons.indexOf(button);
   if(index<0||active===index||video.readyState===0)return;
   // Do not move the selection if playback is already switching streams.
   if(!options.onQuality(options.variants[index]))return;
   active=index;
   paint();
  });
  rejectQuality=(failed,current)=>{
   const failedIndex=options.variants.findIndex(v=>v.url===failed);
   const currentIndex=options.variants.findIndex(v=>v.url===current);
   if(failedIndex>=0)buttons[failedIndex].hidden=true;
   if(currentIndex>=0)active=currentIndex;
   paint();
  };
 }
 function show(){shell.classList.remove('idle');clearTimeout(hideTimer);if(!video.paused)hideTimer=setTimeout(()=>{if(!q('.cinema-menu[open]')&&!q('.cinema-top').contains(document.activeElement)&&!q('.cinema-controls').contains(document.activeElement))shell.classList.add('idle')},2500)}
 function focusStage(){shell.focus({preventScroll:true});show()}
 function setBoost(active){
  shell.classList.toggle('boosting',active);
  if(active){seekPreview.hidden=true;for(const m of overlay.querySelectorAll('.cinema-menu'))m.open=false}
  show();
 }
 function previewSeek(event){
  if(event.pointerType==='touch'||shell.classList.contains('boosting'))return;
  const {left,width}=seek.getBoundingClientRect();
  const offset=Math.max(0,Math.min(width,event.clientX-left));
  const time=seekTimeAtPointer(video.duration,offset,width);
  if(time==null){seekPreview.hidden=true;return}
  seekPreview.textContent=playbackTime(time);
  seekPreview.style.setProperty('--seek-preview-x',offset+'px');
  seekPreview.hidden=false;
 }
 function toggle(){if(video.paused)play();else video.pause();focusStage()}
 function updateState(){shell.classList.toggle('paused',video.paused);q('.cinema-toggle').innerHTML=icon(video.paused?'play':'pause');q('.cinema-toggle').setAttribute('aria-label',video.paused?'Воспроизвести':'Пауза');if(!video.paused)shell.classList.remove('waiting');show()}
 function updateTime(){
  const duration=Number.isFinite(video.duration)?video.duration:0,time=video.currentTime||0;
  if(!seeking){seek.max=String(duration||100);seek.value=String(time)}
  const played=duration?100*time/duration:0;let buffered=0;
  try{for(let i=0;i<video.buffered.length;i++)if(video.buffered.start(i)<=time)buffered=Math.max(buffered,100*video.buffered.end(i)/duration)}catch{}
  seek.style.setProperty('--played',played+'%');seek.style.setProperty('--buffered',Math.min(100,Math.max(played,buffered))+'%');
  seek.setAttribute('aria-valuetext',playbackTime(time)+' из '+playbackTime(duration));clock.innerHTML=playbackTime(time)+' <span>/ '+playbackTime(duration)+'</span>';
 }
 function updateVolume(){q('.cinema-mute').innerHTML=icon(video.muted||video.volume===0?'muted':'volume');q('.cinema-mute').setAttribute('aria-label',video.muted?'Включить звук':'Выключить звук');q('.cinema-volume-range').value=video.muted?'0':String(video.volume)}
 function updateRate(){
  if(shell.classList.contains('boosting'))return;
  const rate=video.playbackRate,label=formatRate(rate);
  speedLabel.textContent=label;
  speedTrigger.setAttribute('aria-label','Скорость воспроизведения: '+label);
  for(const button of speedButtons)button.setAttribute('aria-pressed',Number(button.dataset.rate)===rate);
  quick.setAttribute('aria-pressed',rate===2);
 }
 function setRate(rate){
  video.playbackRate=rate;
  if(rate!==2)normalRate=rate;
  updateRate();
  options.onRate?.(rate);
 }
 on(q('.cinema-toggle'),'click',toggle);on(q('.cinema-center'),'click',toggle);on(video,'click',()=>{if(pointerBoost.consumeClick())return;if(shell.classList.contains('idle')){focusStage();return}toggle()});
 on(video,'dblclick',()=>q('.cinema-full').click());
 on(q('.cinema-back'),'click',()=>{video.currentTime=Math.max(0,video.currentTime-10);focusStage()});
 on(q('.cinema-forward'),'click',()=>{video.currentTime=Math.min(video.duration||0,video.currentTime+10);focusStage()});
 on(seek,'input',()=>{seeking=true;video.currentTime=Number(seek.value);updateTime();show()});
 on(seek,'change',()=>{seeking=false;updateTime();focusStage()});
 on(seek,'pointerenter',previewSeek);on(seek,'pointermove',previewSeek);
 on(seek,'pointerleave',()=>{seekPreview.hidden=true});
 bindMenu(speed,speedTrigger,speedList,button=>setRate(Number(button.dataset.rate)));
 on(quick,'click',()=>{setRate(video.playbackRate===2?normalRate:2);focusStage()});
 on(q('.cinema-mute'),'click',()=>{video.muted=!video.muted;focusStage()});
 on(q('.cinema-volume-range'),'input',e=>{video.volume=Number(e.target.value);video.muted=false;options.onVolume?.(video.volume)});
 on(q('.cinema-full'),'click',async()=>{
  if(document.fullscreenElement)await document.exitFullscreen().catch(()=>{});
  else if(shell.requestFullscreen) {
   if(!await requestCinemaFullscreen(shell)) {
    try{video.webkitEnterFullscreen?.()}catch{}
   }
  } else {
   try{video.webkitEnterFullscreen?.()}catch{}
  }
  focusStage();
 });
 on(video,'play',updateState);on(video,'pause',updateState);on(video,'ended',updateState);
 on(video,'timeupdate',updateTime);on(video,'progress',updateTime);
 on(video,'loadedmetadata',()=>{q('.cinema-resolution').textContent=video.videoWidth&&video.videoHeight?video.videoWidth+' × '+video.videoHeight:'Размер недоступен';updateTime()});
 on(video,'volumechange',updateVolume);on(video,'ratechange',updateRate);
 on(video,'waiting',()=>shell.classList.add('waiting'));on(video,'playing',()=>shell.classList.remove('waiting'));on(video,'canplay',()=>shell.classList.remove('waiting'));
 on(video,'error',()=>{shell.classList.remove('waiting');updateState()});
 on(shell,'pointermove',show);on(shell,'pointerdown',show);on(shell,'focusin',show);
 video.defaultPlaybackRate=options.rate||1;
 video.playbackRate=video.defaultPlaybackRate;
 updateRate();
 video.volume=options.volume??1;updateVolume();updateState();updateTime();
 return {setBoost,rejectQuality,destroy(){stopAmbient();pointerBoost.destroy();clearTimeout(hideTimer);listeners.forEach(remove=>remove())}};
}
