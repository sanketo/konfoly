const appearanceDefaults = {accent:'series',seasonal:'auto',effects:true,playerStyle:'series'};
const accentPalette = {ocean:'#479ddd',iris:'#9b78e4',mint:'#35ad92',amber:'#e5913b'};
const originalAccent = document.documentElement.style.getPropertyValue('--accent');
function seasonalTheme(date) {
  const day = (date.getMonth()+1)*100 + date.getDate();
  if (day >= 1220 || day <= 108) return 'holiday';
  if (day < 301 || day >= 1201) return 'winter';
  if (day < 601) return 'spring';
  if (day < 901) return 'summer';
  return 'autumn';
}
function readDesign(legacy) {
  let stored;
  try { stored = JSON.parse(localStorage.getItem('konfoly-design-v1')); } catch {}
  return {...appearanceDefaults,seasonal:legacy ? 'holiday' : 'auto',...stored};
}
let seasonTimer;
function applyDesign(design) {
  const root = document.documentElement;
  const accent = Object.hasOwn(accentPalette,design.accent) ? accentPalette[design.accent] : originalAccent;
  root.style.setProperty('--accent',accent);
  root.dataset.accent = design.accent;
  root.dataset.playerStyle = design.playerStyle;
  root.dataset.effects = String(design.effects);
  const now = new Date();
  const season = design.seasonal === 'auto' ? seasonalTheme(now) : design.seasonal;
  root.dataset.season = season;
  renderSnow(design.effects && ['winter','holiday','spring','autumn'].includes(season));
  clearTimeout(seasonTimer);
  if (design.seasonal === 'auto') {
    const midnight = new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
    seasonTimer = setTimeout(()=>applyDesign(design),midnight-now+100);
  }
}
function renderSnow(enabled) {
  document.documentElement.dataset.newYear = String(enabled);
  const field = document.getElementById('snow-field');
  field.hidden = !enabled;
  if (!enabled) {
    field.replaceChildren();
    return;
  }
  field.replaceChildren(...Array.from({length:44},() => {
    const flake = document.createElement('span');
    flake.className = 'snowflake';
    const duration = 16 + Math.random() * 20;
    flake.style.setProperty('--snow-x',(Math.random() * 100) + '%');
    flake.style.setProperty('--snow-y',(Math.random() * 100) + '%');
    flake.style.setProperty('--snow-size',(2.3 + Math.random() * 2.4) + 'px');
    flake.style.setProperty('--snow-opacity',.19 + Math.random() * .25);
    flake.style.setProperty('--snow-drift',(Math.random() * 44 - 22) + 'px');
    flake.style.setProperty('--snow-duration',duration + 's');
    flake.style.setProperty('--snow-delay',(-Math.random() * duration) + 's');
    return flake;
  }));
}
