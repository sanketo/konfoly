// Preserve old Mentalist bookmarks and Telegram deep links.
if (/^#(watch|catalog|settings|tgWebApp)/.test(location.hash) ||
    new URLSearchParams(location.search).has('tgWebAppStartParam')) {
  location.replace('/mentalist/home/' + location.search + location.hash);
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
