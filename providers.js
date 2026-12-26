const mediaProviders = [
  {id:'native',title:'Наш плеер',detail:'Рекомендуемый · ТВ3, Universal и TVShows при наличии',action:'Смотреть'},
  {id:'namy',title:'Namy / Collaps',detail:'Запасной плеер с рекламой. Настройки и прогресс управляются поставщиком.',action:'Открыть'},
  {id:'alloha',title:'Alloha',detail:'Внешний плеер · возможна реклама. Подключается по готовой ссылке для вставки.',action:'Настроить'},
  {id:'tomion',title:'Tomion',detail:'Резервный источник. Ранее возвращал ошибку доступа.',action:'Проверить'},
  {id:'file',title:'Файл с устройства',detail:'MP4, WebM и другие форматы, которые поддерживает браузер.',action:'Выбрать видео'},
  {id:'custom',title:'Свой источник',detail:'Прямое видео или встраиваемый плеер.',action:'Настроить ссылку'}
];
function mediaAddress(template, season, episode) {
  try {
    const url = new URL(template.replaceAll('{season}', season).replaceAll('{episode}', episode));
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
const nativeIds = {mentalist:412344, grimm:582314, ...Object.fromEntries((typeof library === "undefined" ? [] : library).map(show => [show.id,show.kp]))};

function providersFor(seriesId) {
  if (seriesId === 'mentalist') return mediaProviders;
  // The spare players above have identifiers for The Mentalist only.
  return mediaProviders.filter(({id}) => id !== 'namy' && id !== 'tomion').map(provider =>
    provider.id === 'native' ? {...provider,detail:'Озвучки и качество зависят от выбранной серии.'} : provider);
}
function embedAddress(id,season,episode,seriesId = 'mentalist') {
  if (seriesId !== 'mentalist') return null;
  if (id === 'namy') return 'https://api.namy.ws/embed/movie/454?season=' + season + '&episode=' + (season === 7 && episode >= 12 ? '12-13' : episode);
  if (id === 'tomion') return 'https://tomion.org/tvb/412344?episode=' + episode + '&season=' + season + '&skips=1&vonly=true';
  return null;
}

async function nativeRequest(path, signal) {
  const api = 'https://plapi.cdnvideohub.com/api/v1/player/sv';
  try {
    const response = await fetch(api + path,{signal});
    if (response.ok) return await response.json();
  } catch (error) {
    if (signal?.aborted) throw error;
  }
  throw Error('Источник недоступен. Повтори попытку или выбери другой источник.');
}

async function nativePlaylist({seriesId = 'mentalist',season,episode,voice}, signal) {
  // The 2017 revival is listed separately by the provider.
  const revival = seriesId === 'twin-peaks' && season === 3;
  const id = revival ? 843207 : nativeIds[seriesId];
  if (revival) season = 1;
  if (!id) throw Error('Для этого сериала нет настроенного источника.');
  const combined = seriesId === 'mentalist' && voice === 'ТВ3' && season === 3 && episode >= 23;
  const number = combined ? 23 : episode;
  const path = '/playlist?pub=10428&id=' + id + '&aggr=kp';
  const matching = list => Array.isArray(list?.items) ? list.items.filter(row =>
    Number(row?.season) === season && Number(row.episode) === number && row.vkId) : [];
  let items = matching(await nativeRequest(path + '&ep=' + number + '&sn=' + season,signal));
  // Try a season listing on an empty result, still requiring an exact match.
  if (!items.length && !signal?.aborted) {
    items = matching(await nativeRequest(path + '&sn=' + season,signal));
  }
  if (!items.length) throw Error('Серия недоступна у этого источника. Попробуй другой источник.');
  return {items,combined};
}

function nativeVoiceName(item) {
  const known = value => typeof value === 'string' && value.trim() !== 'Неизвестный' ? value.trim() : '';
  return known(item.voiceStudio) || known(item.voiceType);
}

function nativeStream(streams,fields,season,episode,failedUrl) {
  for (const field of fields) {
    const url = mediaAddress(streams?.[field] || '',season,episode);
    if (!url || url === failedUrl) continue;
    const host = new URL(url).hostname;
    // The provider returns both OK CDN hosts and numbered VK video CDN hosts.
    if (host.endsWith('.okcdn.ru') || /^ok[0-9]+-[0-9]+\.vkuser\.net$/.test(host)) return {url,field};
  }
  return null;
}

async function resolveNative(options, signal) {
  const {seriesId = 'mentalist',season,episode,voice,quality} = options;
  const {items,combined} = await nativePlaylist(options,signal);
  const dynamicVoices = seriesId !== 'mentalist';
  const voiceName = dynamicVoices ? nativeVoiceName : item => item.voiceStudio;
  const choices = voice === 'auto' ? items : items.filter(item => voiceName(item) === voice);
  if (!choices.length) throw Error('Для этой серии нет выбранной озвучки. Выбери другую в настройках источника.');
  const fields = quality === 'fullhd' ? ['mpegFullHdUrl','mpegHighUrl','mpegMediumUrl']
    : ['mpegHighUrl','mpegMediumUrl','mpegFullHdUrl'];
  if (dynamicVoices) {
    const higher = ['mpeg4kUrl','mpegQhdUrl','mpeg2kUrl'];
    if (quality === 'fullhd') fields.unshift(...higher);
    else fields.push(...higher);
    fields.push('mpegLowUrl','mpegLowestUrl','mpegTinyUrl');
  }
  let best, previous, lastError;
  for (const [index,item] of choices.entries()) {
    let media;
    try {
      media = await nativeRequest('/video/' + encodeURIComponent(item.vkId),signal);
    } catch (error) {
      if (signal?.aborted || (!dynamicVoices && index === choices.length - 1)) throw error;
      lastError = error;
      continue;
    }
    const stream = nativeStream(media?.sources,fields,season,episode,options.failedUrl);
    if (!stream) {
      // Preserve the single retry on transient network failures if no alternative exists.
      if (options.failedUrl && !previous) {
        const original = nativeStream(media?.sources,fields,season,episode);
        if (original) previous = {stream:original,item};
      }
      continue;
    }
    const rank = fields.indexOf(stream.field);
    if (!best || rank < best.rank) best = {stream,item,rank};
    if (!dynamicVoices || rank === 0 || (seriesId !== "grimm" && stream.field === "mpegFullHdUrl")) break;
  }
  best ||= previous;
  if (best) {
    const {stream,item} = best;
    const measured = !dynamicVoices && season === 4 && episode === 11 && voice === 'ТВ3' && stream.field === 'mpegFullHdUrl';
    const resolution = {mpeg4kUrl:'4K',mpegQhdUrl:'QHD',mpeg2kUrl:'2K',mpegFullHdUrl:'Full HD',mpegHighUrl:'HD'};
    const qualityLabel = dynamicVoices ? ' · ' + (resolution[stream.field] || 'SD')
      : stream.field === 'mpegMediumUrl' ? ' · выбрано SD'
        : quality === 'fullhd' && stream.field === 'mpegHighUrl' ? ' · Full HD отсутствует, выбран HD' : '';
    return {url:stream.url,combined,label:(voiceName(item) || (dynamicVoices ? 'Озвучка не указана' : 'Наш плеер')) + qualityLabel,
      metadata:measured ? 'H.264 · видео 1,86 Мбит/с · AAC 262 кбит/с' : ''};
  }
  if (lastError) throw lastError;
  throw Error('Источник не предоставил доступное видео. Выбери другую озвучку или источник.');
}
