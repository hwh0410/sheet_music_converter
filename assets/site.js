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
  // Windows standalone EXE is a prerelease; GitHub /releases/latest excludes it.
  // Show Windows download only after a real standalone .exe asset is published.
  fetch('https://api.github.com/repos/'+repo+'/releases?per_page=15',{headers:{Accept:'application/vnd.github+json'}})
    .then(r=>{if(!r.ok)throw new Error('Release lookup unavailable');return r.json();})
    .then(releases=>{
      const match=(Array.isArray(releases)?releases:[])
        .filter(release=>!release.draft)
        .map(release=>({release,asset:(release.assets||[]).find(a=>a.name==='Piano-Score-Studio-Windows-x64.exe')}))
        .find(item=>item.asset);
      if(!match)return;
      const actions=document.querySelector('.download-actions');
      if(!actions)return;
      const existing=document.getElementById('windows-download-link');
      const win=existing||document.createElement('a');
      win.id='windows-download-link';
      win.className='button button-outline';
      win.href=match.asset.browser_download_url;
      win.target='_blank';
      win.rel='noopener noreferrer';
      win.textContent='下載 Windows 單檔版 (x64) '+(match.release.prerelease?'Beta ':'')+'↘';
      if(!existing)actions.insertBefore(win,actions.lastElementChild);
    }).catch(()=>{});
  function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
})();
