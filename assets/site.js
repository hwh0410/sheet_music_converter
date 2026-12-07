(() => {
  'use strict';
  const toggle=document.getElementById('menu-toggle');
  const menu=document.getElementById('mobile-nav');
  if(toggle&&menu) {
    toggle.addEventListener('click',()=>{
      const open=toggle.getAttribute('aria-expanded')!=='true';
      toggle.setAttribute('aria-expanded',String(open));
      menu.hidden=!open;
    });
    menu.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{
      menu.hidden=true;toggle.setAttribute('aria-expanded','false');
    }));
  }
  const year=document.getElementById('year');
  if(year)year.textContent=String(new Date().getFullYear());
  // Public GitHub Releases: no token, sign-in, or private repo access needed.
  const button=document.getElementById('download-link');
  const status=document.getElementById('release-status');
  const repo='hwh0410/sheet_music_converter';
  const fallback='https://github.com/'+repo+'/releases';
  fetch('https://api.github.com/repos/'+repo+'/releases/latest',{headers:{Accept:'application/vnd.github+json'}})
    .then(r=>{if(!r.ok)throw new Error('Release not published');return r.json();})
    .then(release=>{
      const assets=Array.isArray(release.assets)?release.assets:[];
      const windows=assets.find(a=>a.name==='Piano-Score-Studio-Windows-x64.zip');
      const actions=document.querySelector('.download-actions');
      if(windows&&actions) {
        const win=document.createElement('a');
        win.className='button button-outline';
        win.href=windows.browser_download_url;
        win.target='_blank';
        win.rel='noopener noreferrer';
        win.textContent='下載 Windows 版 (x64) ↘';
        actions.insertBefore(win,actions.lastElementChild);
      }
      const zip=assets.find(a=>a.name==='Piano-Score-Studio-macOS-arm64.zip');
      if(!zip)throw new Error('Release has no macOS asset');
      button.href=zip.browser_download_url;
      button.innerHTML='下載 Mac 版 '+escapeHtml(release.tag_name||'')+' <span aria-hidden="true">↘</span>';
      const mb=(zip.size/1048576).toFixed(0);
      status.textContent='公開版本：'+(release.tag_name||'最新')+' · '+mb+' MB · Apple Silicon (arm64)';
    })
    .catch(()=>{
      button.href=fallback;
      button.innerHTML='查看公開發行版本 <span aria-hidden="true">↗</span>';
      status.textContent='請至 GitHub Releases 查看目前可下載的版本。';
    });
  function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
})();
