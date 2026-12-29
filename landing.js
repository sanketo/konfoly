// Preserve old Mentalist bookmarks and Telegram deep links.
if (/^#(watch|catalog|settings|tgWebApp)/.test(location.hash) ||
    new URLSearchParams(location.search).has('tgWebAppStartParam')) {
  location.replace('/mentalist/home/' + location.search + location.hash);
} else {
  document.addEventListener('DOMContentLoaded',() => {
    window.konfolyMetricaPage?.('home','/');
  },{once:true});
}
const systemTheme = matchMedia('(prefers-color-scheme: light)');
function appearance() {
  try { return JSON.parse(localStorage.getItem('konfoly-appearance-v1')) || {}; }
  catch { return {}; }
}
function applyLandingTheme() {
  const {theme} = appearance();
  document.documentElement.dataset.theme = ['light','dark'].includes(theme) ? theme : systemTheme.matches ? 'light' : 'dark';
}
document.getElementById('theme-toggle').onclick = () => {
  const theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem('konfoly-appearance-v1',JSON.stringify({...appearance(),theme})); } catch {}
};
systemTheme.addEventListener('change',applyLandingTheme);
window.addEventListener('pageshow',applyLandingTheme);
applyLandingTheme();

const covers = [...document.querySelectorAll('.cover')];
const restore = document.getElementById('restore');
const shelfKey = 'konfoly-shelf-v1';
let shelf = {};
try { shelf = JSON.parse(localStorage.getItem(shelfKey)) || {}; } catch {}
function refreshShelf() {
  let last;
  try { last = localStorage.getItem('konfoly-last-series'); } catch {}
  for (const card of covers) {
    const state = shelf[card.dataset.id];
    card.hidden = !!state?.hidden;
    card.style.order = state?.favorite ? '-1' : '0';
    card.querySelector('.star').setAttribute('aria-pressed',String(!!state?.favorite));
  }
  restore.hidden = !covers.some(card => card.hidden);
  const current = covers.find(card => card.dataset.id === last && !card.hidden)
    || covers.find(card => card.dataset.id === 'mentalist' && !card.hidden)
    || covers.find(card => !card.hidden) || covers[0];
  const home = current.querySelector('a').pathname;
  for (const link of document.querySelectorAll('.navigation [data-local-route]')) {
    const route = link.dataset.localRoute;
    link.href = route === 'catalog' ? current.dataset.catalog : home + '#' + route;
    link.title = current.querySelector('strong').textContent;
  }
}
function saveShelf() {
  try { localStorage.setItem(shelfKey,JSON.stringify(shelf)); } catch {}
  refreshShelf();
}
for (const card of covers) {
  const state = shelf[card.dataset.id] ??= {};
  card.querySelector('.star').onclick = () => { state.favorite = !state.favorite; saveShelf(); };
  card.querySelector('.hide-cover').onclick = () => { state.hidden = true; saveShelf(); };
}
restore.onclick = () => {
  for (const state of Object.values(shelf)) state.hidden = false;
  saveShelf();
};
window.addEventListener('pageshow',() => {
  refreshShelf();
  applyDesign(readDesign(appearance().newYear === true));
});
refreshShelf();
