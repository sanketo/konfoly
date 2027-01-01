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
  scheduleTint();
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
for (const card of covers) {
  card.onpointerenter = event => {
    if (!touchLayout.matches && event.pointerType !== 'touch' && design.effects) {
      document.documentElement.style.setProperty('--hover-accent',card.style.getPropertyValue('--accent'));
    }
  };
}
const restore = document.getElementById('restore');
const hiddenShows = document.getElementById('hidden-shows');
const hiddenList = document.getElementById('hidden-list');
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
const sortField = document.getElementById('sort-mode');
const sortKey = 'konfoly-sort-v1';
function loadSort() {
  let mode;
  try { mode = localStorage.getItem(sortKey); } catch {}
  field('sort-mode',Array.from(sortField.options || []).some(option => option.value === mode) ? mode : 'default');
}
loadSort();
sortField.onchange = () => {
  try { localStorage.setItem(sortKey,sortField.value); } catch {}
  rearrangeShelf();
};
function sortValue({id,title,year,imdb,available}) {
  switch (sortField.value) {
    case 'available': return Number(available === 'true');
    case 'recent': return Math.max(Number(storedObject(id+'-progress-v1').last?.updatedAt) || 0,
      Number(storedObject(id+'-opened-v1').time) || 0);
    case 'personal': return Number(storedObject(id+'-ratings-v1').series) || 0;
    case 'imdb': return Number(imdb) || 0;
    case 'year': return Number(year) || 0;
    case 'title': return title;
    default: return 0;
  }
}
function refreshShelf() {
  const ordered = covers.map(card => ({
    card, favorite:!!shelf[card.dataset.id]?.favorite, value:sortValue(card.dataset)
  }));
  ordered.sort((a,b) => (sortField.value === 'available' ? b.value-a.value : 0) ||
    Number(b.favorite)-Number(a.favorite) ||
    (sortField.value === 'title' ? a.value.localeCompare(b.value,'ru') : b.value-a.value));
  ordered.forEach(({card},index) => { card.style.order = String(index); });
  for (const card of covers) {
    const state = shelf[card.dataset.id];
    const score = storedObject(card.dataset.id+'-ratings-v1').series;
    const badge = card.querySelector('.my-score');
    badge.hidden = !(Number.isInteger(score) && score >= 1 && score <= 10);
    badge.textContent = badge.hidden ? '' : 'Моя ' + score + '/10';
    badge.setAttribute('aria-label',badge.hidden ? '' : 'Моя оценка: ' + score + ' из 10');
    card.hidden = !!state?.hidden;
    card.querySelector('.star').setAttribute('aria-pressed',String(!!state?.favorite));
  }
  const hidden = covers.filter(card => card.hidden);
  restore.hidden = hidden.length === 0;
  restore.textContent = 'Скрытые сериалы · ' + hidden.length;
  if (hiddenShows.open) {
    if (restore.hidden) hiddenShows.close();
    else renderHiddenShows(hidden);
  }
  refreshResume();
  scheduleTint();
}
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const touchLayout = matchMedia('(hover: none), (pointer: coarse)');
let tintFrame = 0;
function scheduleTint() {
  const root = document.documentElement;
  if (!touchLayout.matches || reducedMotion.matches || !design.effects || cataloguePanel.hidden) {
    if (tintFrame) cancelAnimationFrame(tintFrame);
    tintFrame = 0;
    if (root.dataset.centered) {
      delete root.dataset.centered;
      root.style.removeProperty('--hover-accent');
    }
    return;
  }
  if (tintFrame) return;
  tintFrame = requestAnimationFrame(() => {
    tintFrame = 0;
    const viewport = window.visualViewport;
    const x = viewport ? viewport.offsetLeft + viewport.width / 2 : innerWidth / 2;
    const y = viewport ? viewport.offsetTop + viewport.height / 2 : innerHeight / 2;
    let nearest, distance = Infinity;
    for (const card of covers) {
      if (card.hidden) continue;
      const rect = card.getBoundingClientRect();
      if (rect.bottom <= 0 || rect.top >= innerHeight) continue;
      // Round subpixel differences so equal columns keep a stable winner.
      const d = Math.round(Math.hypot(rect.left + rect.width / 2 - x,rect.top + rect.height / 2 - y));
      if (d < distance) {
        nearest = card;
        distance = d;
      }
    }
    if (!nearest) {
      delete root.dataset.centered;
      root.style.removeProperty('--hover-accent');
    } else if (root.dataset.centered !== nearest.dataset.id) {
      root.dataset.centered = nearest.dataset.id;
      root.style.setProperty('--hover-accent',nearest.style.getPropertyValue('--accent'));
    }
  });
}
window.addEventListener('scroll',scheduleTint,{passive:true});
window.addEventListener('resize',scheduleTint);
window.visualViewport?.addEventListener('resize',scheduleTint);
touchLayout.addEventListener('change',scheduleTint);
reducedMotion.addEventListener('change',scheduleTint);
const motionAllowed = () => !reducedMotion.matches && typeof covers[0]?.animate === 'function';
const moving = new Map();
const easing = 'cubic-bezier(.22,1,.36,1)';

function animateCover(card,frames,options) {
  moving.get(card)?.cancel();
  const animation = card.animate(frames,{easing,...options});
  moving.set(card,animation);
  animation.onfinish = () => {
    if (moving.get(card) === animation) moving.delete(card);
    if (!moving.size) scheduleTint();
  };
}

function revealCovers(cards) {
  if (!motionAllowed()) return;
  const visible = cards.filter(card => !card.hidden && card.getBoundingClientRect().top < innerHeight)
    .sort((a,b) => Number(a.style.order) - Number(b.style.order));
  visible.forEach((card,index) => animateCover(card,[
    {opacity:0,translate:'0 16px',scale:.975},
    {opacity:1,translate:'0 0',scale:1}
  ],{duration:360,delay:Math.min(index,10)*32,fill:'backwards'}));
}

// Measure before and after the grid reflows. Individual translate leaves hover transforms intact.
function rearrangeShelf(changed) {
  if (!motionAllowed() || cataloguePanel.hidden) return refreshShelf();
  const before = new Map(covers.filter(card => !card.hidden).map(card => [card,card.getBoundingClientRect()]));
  for (const animation of moving.values()) animation.cancel();
  moving.clear();
  refreshShelf();
  const after = new Map(covers.filter(card => !card.hidden).map(card => [card,card.getBoundingClientRect()]));
  for (const [card,old] of before) {
    const next = after.get(card);
    if (!next) {
      // The real card is already hidden and its controls are no longer focusable.
      const copy = card.cloneNode(true);
      copy.hidden = false;
      copy.inert = true;
      copy.removeAttribute('data-id');
      copy.setAttribute('aria-hidden','true');
      Object.assign(copy.style,{position:'fixed',left:old.left+'px',top:old.top+'px',
        width:old.width+'px',height:old.height+'px',pointerEvents:'none',zIndex:3});
      document.body.append(copy);
      const exit = copy.animate([{opacity:1,scale:1},{opacity:0,scale:.82}],{duration:190,easing:'ease-in'});
      exit.onfinish = exit.oncancel = () => copy.remove();
      continue;
    }
    const dx = old.left-next.left, dy = old.top-next.top;
    if (Math.abs(dx)+Math.abs(dy)<1) continue;
    const zIndex = card === changed ? 4 : 1;
    animateCover(card,[{translate:dx+'px '+dy+'px',zIndex},{translate:'0 0',zIndex}],
      {duration:380,delay:changed?.hidden ? 95 : 0,fill:'backwards'});
  }
  revealCovers([...after.keys()].filter(card => !before.has(card)));
}
function saveShelf(changed) {
  try { localStorage.setItem(shelfKey,JSON.stringify(shelf)); } catch {}
  rearrangeShelf(changed);
}
for (const card of covers) {
  const state = () => shelf[card.dataset.id] ??= {};
  card.querySelector('.star').onclick = () => { const item = state(); item.favorite = !item.favorite; saveShelf(card); };
  card.querySelector('.hide-cover').onclick = () => { state().hidden = true; saveShelf(card); };
}
function renderHiddenShows(hidden) {
  hiddenList.replaceChildren();
  for (const card of hidden) {
    const {id,title} = card.dataset;
    const row = document.createElement('li');
    const poster = card.querySelector('img').cloneNode();
    poster.alt = '';
    const name = document.createElement('strong');
    name.textContent = title;
    const button = document.createElement('button');
    button.className = 'tonal';
    button.textContent = 'Вернуть';
    button.setAttribute('aria-label','Вернуть · ' + title);
    button.onclick = () => {
      const index = hidden.indexOf(card);
      shelf[id].hidden = false;
      saveShelf();
      const next = hiddenList.children[index] || hiddenList.lastElementChild;
      if (hiddenShows.open) next.querySelector('button').focus();
    };
    row.append(poster,name,button);
    hiddenList.append(row);
  }
}
restore.onclick = () => {
  renderHiddenShows(covers.filter(card => card.hidden));
  hiddenShows.showModal();
};
document.getElementById('restore-all').onclick = () => {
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
    if (motionAllowed() && next === 'settings') panel.animate?.(
      [{opacity:0,transform:'translateY(7px)'},{opacity:1,transform:'none'}],
      {duration:290,easing:'cubic-bezier(.22,1,.36,1)'});
    window.scrollTo(0,0);
  }
  if (next === 'home' && view !== next) revealCovers(covers);
  view = next;
  scheduleTint();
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
  loadSort();
  design = readDesign(appearance().newYear === true);
  refreshShelf();
  paintLandingSettings();
  routeLanding(false,false);
});
window.addEventListener('storage',event => {
  if (event.key === null || event.key === sortKey) loadSort();
  if (event.key === null || event.key === shelfKey || event.key === sortKey ||
      (sortField.value === 'recent' && /-(progress|opened)-v1$/.test(event.key)) ||
      event.key.endsWith('-ratings-v1')) {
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
