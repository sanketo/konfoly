function renderSnow(enabled) {
  document.documentElement.dataset.newYear = String(enabled);
  const field = document.getElementById('snow-field');
  field.hidden = !enabled;
  if (!enabled) {
    field.replaceChildren();
    return;
  }
  field.replaceChildren(...Array.from({length:160},() => {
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
