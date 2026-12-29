// Preserve old Mentalist bookmarks and Telegram deep links. The new global
// settings view uses ?view=settings, not the legacy #settings deep link.
const legacyRedirect = /^#(watch|catalog|settings|tgWebApp)/.test(location.hash) ||
  new URLSearchParams(location.search).has('tgWebAppStartParam');
if (legacyRedirect) location.replace('/mentalist/home/' + location.search + location.hash);

const systemTheme = matchMedia('(prefers-color-scheme: light)');
function storedObject(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}
let volatileAppearance = {};
function appearance() {
  const saved = {...storedObject('konfoly-appearance-v1'),...volatileAppearance};
  const legacy = storedObject('mentalist-personal-v1');
  return {theme:saved.theme ?? legacy.theme,newYear:saved.newYear ?? legacy.newYear,spoilers:saved.spoilers ?? legacy.spoilers};
}
function saveAppearance(values) {
  try {
    localStorage.setItem('konfoly-appearance-v1',JSON.stringify({...storedObject('konfoly-appearance-v1'),...volatileAppearance,...values}));
    volatileAppearance = {};
  } catch { Object.assign(volatileAppearance,values); }
}
let design = readDesign(appearance().newYear === true);
function field(id,value) {
  document.getElementById(id).value = value;
  window.refreshKinosalSelect?.(id);
}
function applyLandingTheme() {
  const {theme} = appearance();
  document.documentElement.dataset.theme = ['light','dark'].includes(theme) ? theme : systemTheme.matches ? 'light' : 'dark';
  field('theme',['light','dark'].includes(theme) ? theme : 'auto');
}
function paintLandingSettings() {
  const saved = appearance();
  for (const id of ['accent','seasonal','playerStyle']) field(id,design[id]);
  document.getElementById('effects').checked = design.effects;
  document.getElementById('spoilers').checked = saved.spoilers === true;
  applyDesign(design);
  applyLandingTheme();
}
function saveDesign() {
  try { localStorage.setItem('konfoly-design-v1',JSON.stringify(design)); } catch {}
  paintLandingSettings();
}
document.getElementById('theme-toggle').onclick = () => {
  saveAppearance({theme:document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'});
  applyLandingTheme();
};
document.getElementById('theme').onchange = event => {
  saveAppearance({theme:event.target.value});
  applyLandingTheme();
};
document.getElementById('spoilers').onchange = event => saveAppearance({spoilers:event.target.checked});
for (const id of Object.keys(appearanceDefaults)) {
  document.getElementById(id).onchange = event => {
    design[id] = id === 'effects' ? event.target.checked : event.target.value;
    saveDesign();
  };
}
document.getElementById('reset-design').onclick = () => {
  design = {...appearanceDefaults};
  saveAppearance({theme:'auto',newYear:false});
  saveDesign();
};
systemTheme.addEventListener('change',applyLandingTheme);
applyLandingTheme();

const covers = [...document.querySelectorAll('.cover')];
const restore = document.getElementById('restore');
const resumeLink = document.getElementById('landing-resume');
const shelfKey = 'konfoly-shelf-v1';
let shelf = storedObject(shelfKey);
let resume;
function refreshResume() {
  // Resume is optional: a missing/blocked progress script must not disable the catalogue or settings.
  try { resume = latestCatalogueResume(allShows,id => !!shelf[id]?.hidden); }
  catch { resume = null; }
  resumeLink.hidden = !resume;
  if (!resume) return;
  const {show,record} = resume;
  const time = playbackTime(record.time);
  resumeLink.href = show.path(record.season,record.episode);
  resumeLink.style.setProperty('--resume-accent',show.color || (show.id === 'grimm' ? '#4dbabe' : '#d0454c'));
  resumeLink.style.setProperty('--resume-fraction',Math.min(100,record.time / record.duration * 100));
  document.getElementById('resume-context').textContent = show.name + ' · ' + record.season + '×' + record.episode + ' · ' + time;
  document.getElementById('resume-series').textContent = show.name;
  document.getElementById('resume-compact').textContent = record.season + '×' + record.episode + ' · ' + time;
  const label = 'Продолжить воспроизведение: ' + show.name + ', сезон ' + record.season + ', серия ' + record.episode + ', с ' + time + (record.source === 'file' ? '. Локальный файл нужно выбрать снова.' : '');
  resumeLink.setAttribute('aria-label',label);
  resumeLink.title = label;
}
resumeLink.onclick = event => {
  if (!event.isTrusted || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  refreshResume();
  if (!resume) { event.preventDefault(); return; }
  rememberCatalogueResume(resume.record);
};
function refreshShelf() {
  for (const card of covers) {
    const state = shelf[card.dataset.id];
    card.hidden = !!state?.hidden;
    card.style.order = state?.favorite ? '-1' : '0';
    card.querySelector('.star').setAttribute('aria-pressed',String(!!state?.favorite));
  }
  restore.hidden = !covers.some(card => card.hidden);
  refreshResume();
}
function saveShelf() {
  try { localStorage.setItem(shelfKey,JSON.stringify(shelf)); } catch {}
  refreshShelf();
}
for (const card of covers) {
  const state = () => shelf[card.dataset.id] ??= {};
  card.querySelector('.star').onclick = () => { const item = state(); item.favorite = !item.favorite; saveShelf(); };
  card.querySelector('.hide-cover').onclick = () => { state().hidden = true; saveShelf(); };
}
restore.onclick = () => {
  for (const state of Object.values(shelf)) state.hidden = false;
  saveShelf();
};
const landingViews = [...document.querySelectorAll('[data-landing-view]')];
const cataloguePanel = document.getElementById('landing-catalog');
const settingsPanel = document.getElementById('settings');
let view;
function routeLanding(animate = false, report = true) {
  const next = new URLSearchParams(location.search).get('view') === 'settings' ? 'settings' : 'home';
  cataloguePanel.hidden = next !== 'home';
  settingsPanel.hidden = next !== 'settings';
  for (const link of landingViews) {
    if (link.dataset.landingView === next) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  if (animate && next !== view) {
    const panel = next === 'settings' ? settingsPanel : cataloguePanel;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) panel.animate?.(
      [{opacity:0,transform:'translateY(7px)'},{opacity:1,transform:'none'}],
      {duration:290,easing:'cubic-bezier(.22,1,.36,1)'});
    window.scrollTo(0,0);
  }
  view = next;
  if (report && !legacyRedirect) window.konfolyMetricaPage?.(view,view === 'home' ? '/' : '/#settings');
}
for (const link of landingViews) link.onclick = event => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const next = link.dataset.landingView;
  if (next === view) return;
  const url = new URL(location.href);
  if (next === 'settings') url.searchParams.set('view','settings');
  else url.searchParams.delete('view');
  url.hash = '';
  history.pushState(null,'',url);
  routeLanding(true);
};
window.addEventListener('popstate',() => routeLanding(true));
window.addEventListener('pageshow',() => {
  shelf = storedObject(shelfKey);
  design = readDesign(appearance().newYear === true);
  refreshShelf();
  paintLandingSettings();
  routeLanding(false,false);
});
window.addEventListener('storage',event => {
  if (event.key === null || event.key === shelfKey) {
    shelf = storedObject(shelfKey);
    refreshShelf();
  } else if (/(?:-progress-v1|-history-v2)$/.test(event.key)) refreshResume();
  if (event.key === null || ['konfoly-appearance-v1','konfoly-design-v1','mentalist-personal-v1'].includes(event.key)) {
    design = readDesign(appearance().newYear === true);
    paintLandingSettings();
  }
});
refreshShelf();
routeLanding(false,false);
if (!legacyRedirect) document.addEventListener('DOMContentLoaded',() => routeLanding(false),{once:true});
