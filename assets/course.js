(() => {
  'use strict';
  const nav=document.querySelector('.unified-course-nav');
  const buttons=[...document.querySelectorAll('[data-course-step]')];
  const intro=document.getElementById('course-intro');
  const advanced=document.getElementById('course-advanced');
  const frame=document.querySelector('[data-course-frame]');
  const status=document.querySelector('[data-course-status]');
  const chapters=['review','edit','advanced','save','export'];
  const names=['建立專案','匯入 PDF','框選鋼琴譜表','HOMR 辨識','辨識檢查','基礎音符編輯','進階音符操作','MusicXML 預覽與儲存','驗證與匯出'];
  if(!nav||!intro||!advanced||!frame||buttons.length!==9)return;
  let active=0;
  let frameReady=false;
  let requestedChapter='review';
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  function updateActive(i){
    active=i;
    buttons.forEach((button,j)=>{
      if(j===i)button.setAttribute('aria-current','step');
      else button.removeAttribute('aria-current');
    });
    status.textContent='目前單元 '+String(i+1).padStart(2,'0')+'／09：'+names[i];
  }
  function postToEditor(type,extra={}){
    if(!frameReady||!frame.contentWindow)return;
    frame.contentWindow.postMessage({type,...extra},location.origin);
  }
  function toIntro(i,{scroll=true}={}){
    requestedChapter='review';
    postToEditor('pss-course-pause');
    advanced.hidden=true;
    intro.hidden=false;
    updateActive(i);
    window.dispatchEvent(new CustomEvent('pss-select-intro-stage',{
      detail:{stage:i,autoplay:!reduced}
    }));
    if(scroll)nav.scrollIntoView({behavior:reduced?'instant':'smooth',block:'start'});
  }
  function toAdvanced(i,{scroll=true}={}){
    window.dispatchEvent(new CustomEvent('pss-pause-intro'));
    intro.hidden=true;
    advanced.hidden=false;
    updateActive(i);
    requestedChapter=chapters[i-4];
    if(!frame.getAttribute('src')){
      frame.src=frame.dataset.src;
    }else{
      postToEditor('pss-course-select',{chapter:requestedChapter});
    }
    if(scroll)nav.scrollIntoView({behavior:reduced?'instant':'smooth',block:'start'});
  }
  function route(i,{scroll=true,remember=true}={}){
    if(!Number.isInteger(i)||i<0||i>8)return;
    if(i<4)toIntro(i,{scroll});
    else toAdvanced(i,{scroll});
    if(remember)history.replaceState(null,'','#unit-'+(i+1));
  }
  buttons.forEach(button=>button.addEventListener('click',()=>route(Number(button.dataset.courseStep))));
  document.querySelector('[data-course-back]')?.addEventListener('click',()=>route(3));
  window.addEventListener('pss-intro-stage-changed',event=>{
    const i=Number(event.detail?.stage);
    if(!intro.hidden&&Number.isInteger(i)&&i>=0&&i<4){
      updateActive(i);
      history.replaceState(null,'','#unit-'+(i+1));
    }
  });
  window.addEventListener('pss-intro-complete',()=>{
    if(!intro.hidden)route(4);
  });
  frame.addEventListener('load',()=>{
    // The embedded editor sends a ready message after its script initializes.
    // Handle load only as a fallback, never start the same demonstration twice.
    if(frameReady)return;
    frameReady=true;
    if(!advanced.hidden)postToEditor('pss-course-select',{chapter:requestedChapter});
    else postToEditor('pss-course-pause');
  });
  window.addEventListener('message',event=>{
    if(event.origin!==location.origin||event.source!==frame.contentWindow)return;
    if(!event.data||typeof event.data!=='object')return;
    if(event.data.type==='pss-course-ready'){
      frameReady=true;
      if(!advanced.hidden)postToEditor('pss-course-select',{chapter:requestedChapter});
      return;
    }
    if(event.data.type==='pss-course-chapter'&&!advanced.hidden){
      const i=chapters.indexOf(event.data.chapter);
      if(i>=0){
        updateActive(i+4);
        requestedChapter=chapters[i];
        history.replaceState(null,'','#unit-'+(i+5));
      }
    }
    if(event.data.type==='pss-course-height'){
      const h=Number(event.data.height);
      if(Number.isFinite(h)&&h>400&&h<10000)frame.style.height=Math.ceil(h+12)+'px';
    }
  });
  window.addEventListener('hashchange',()=>{
    const m=/^#unit-(\d+)$/.exec(location.hash);
    if(m)route(Number(m[1])-1,{remember:false});
  });
  const match=/^#unit-(\d+)$/.exec(location.hash);
  if(match){
    const index=Number(match[1])-1;
    if(index>=0&&index<9)route(index,{scroll:false,remember:false});
  }
})();
