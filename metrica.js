(() => {
  const counter = 116308016;
  const screens = {home:'home',catalog:'episodes',watch:'player',settings:'settings'};
  const goals = new Set(['series_open','play_intent','playback_start','playback_error']);
  let lastRoute;
  let initialized = false;
  let seriesOpened = false;
  let excludedMiniApp = false;
  function canTrack() {
    if (excludedMiniApp) return false;
    try { excludedMiniApp = sessionStorage.getItem('mentalist-tg-launch') === '1'; } catch {}
    excludedMiniApp ||= /(?:tgWebAppData=|tgWebAppVersion=|tgWebAppStartParam=|miniapp=1)/.test(location.search + location.hash) ||
      Boolean(window.Telegram?.WebApp?.initData);
    return !excludedMiniApp;
  }
  // Capture launch markers before SPA navigation can remove them from the URL.
  canTrack();

  window.konfolyMetricaGoal = goal => {
    if (!goals.has(goal) || !initialized || !canTrack()) return;
    try { window.ym(counter,'reachGoal',goal); } catch {}
  };

  window.konfolyMetricaPage = (page,publicPath,seriesPage = false) => {
    const screen = screens[page];
    if (!screen || !canTrack()) return;
    const route = publicPath || '/#' + page;
    if (route === lastRoute) return;
    lastRoute = route;
    try {
      if (!initialized) {
        const queue = function() { queue.a.push(arguments); };
        queue.a = [];
        queue.l = Date.now();
        window.ym ||= queue;
        window.ym(counter,'init',{defer:true,accurateTrackBounce:true,webvisor:true,clickmap:true,trackLinks:true});
        const script = document.createElement('script');
        script.async = true;
        script.src = 'https://mc.yandex.ru/metrika/tag.js?id=' + counter;
        document.head.append(script);
        initialized = true;
      }
      window.ym(counter,'hit',location.origin + route,{params:{screen}});
      if (seriesPage && !seriesOpened) {
        seriesOpened = true;
        window.konfolyMetricaGoal('series_open');
      }
    } catch {}
  };
})();
