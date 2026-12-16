const legacyEpisode = /^\/(mentalist|grimm)\/season\/(\d+)\/episode\/(\d+)\/?$/.exec(location.pathname);
if (legacyEpisode) {
  const [,id,season,episode] = legacyEpisode;
  const pages = id === 'grimm' ? grimmPages : mentalistPages;
  if (Number(episode) > 0 && Number(episode) <= pages.counts[Number(season) - 1]) {
    const target = new URL(pages.path(Number(season),Number(episode)),location.origin);
    for (const [key,value] of new URLSearchParams(location.search)) {
      if (key !== 'episode') target.searchParams.append(key,value);
    }
    location.replace(target);
  }
}
