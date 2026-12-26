function chooseRoute(url, telegramStart, catalog, series = mentalistPages) {
  const {counts, byId: episodeById, id: episodeId} = catalog;
  const hash = url.hash.slice(1);
  if (!hash || hash === 'content') {
    const pathname = url.pathname.replace(/\/index\.html$/,'/');
    const params = new URLSearchParams(url.search);
    if (series.queryRoutes && pathname === series.homePath && params.has('season')) {
      const season = Number(params.get('season'));
      const item = episodeById.get(episodeId(season,params.get('episode')));
      if (item) return {page:'watch',item};
      if (!season || counts[season-1]) return {page:'catalog',season:season || 0};
    }
    const prefix = '/' + series.id + '/';
    const seasonPath = pathname.startsWith(prefix) &&
      /^season\/(\d+)(?:\/episode\/(\d+))?\/?$/.exec(pathname.slice(prefix.length));
    if (seasonPath) {
      const [,season,oldEpisode] = seasonPath;
      const episode = oldEpisode || params.get('episode');
      const item = episode && episodeById.get(episodeId(season,episode));
      if (item) return {page:'watch',item};
      if (counts[Number(season) - 1]) return {page:'catalog',season:Number(season)};
    }
    if (pathname.replace(/\/?$/, '/') === series.catalogPath) return {page:'catalog',season:0};
  }
  const match = /^watch\/(\d+)\/(\d+)$/.exec(hash);
  const start = /^s(\d+)e(\d+)$/.exec(telegramStart || '');
  const route = match || (hash.startsWith('tgWebApp') || !hash ? start : null);
  const item = route && episodeById.get(episodeId(route[1],route[2]));
  return { page:item || hash === 'watch' ? 'watch' : ['catalog','settings'].includes(hash) ? hash : 'home', item };
}

// Keep launch parameters when moving between episodes.
function navigationUrl(path, currentUrl) {
  const url = new URL(path,currentUrl.origin);
  for (const [key,value] of new URLSearchParams(currentUrl.search)) {
    if (key !== 'episode' && key !== 'season') url.searchParams.append(key,value);
  }
  return url;
}
