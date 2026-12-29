// One controller owns the active request, video listeners and local file URL.
function createPlayback({getEpisode, catalog, preferences, persist, openSources,
                         saveViewing, historyFor, onProgress, onGoal}) {
  const seriesId = catalog?.seriesId || 'mentalist';
  let media, releaseMedia, fileUrl, request, pendingPosition = 0;
  let attempt;
  function reportGoal(goal) {
    // Metrics never interfere with playback and carry no media or account data.
    try { onGoal?.(goal); } catch {}
  }
  function beginAttempt() {
    attempt = new Set();
    reportGoal('play_intent');
  }
  function confirmGoal(goal) {
    if (!attempt || attempt.has(goal)) return;
    attempt.add(goal);
    reportGoal(goal);
  }
  function clearMedia(keepAttempt = false) {
    if (!keepAttempt) attempt = null;
    request?.abort();
    request = null;
    releaseMedia?.();
    releaseMedia = null;
    if (media) {
      media.pause();
      media.removeAttribute('src');
      media.load();
      media = null;
    }
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    fileUrl = null;
    $('screen').replaceChildren();
    $('quality-status').textContent = '';
  }
  function startPlayback() {
    const choice = preferences.selected;
    if (isMobileCinema() && !document.fullscreenElement && (choice === 'native' ||
      (choice === 'custom' && configuredSource()?.kind === 'video'))) {
      requestCinemaFullscreen($('screen'));
    }
    launch(choice,pendingPosition);
  }
  function screenAction(title,action,message) {
    const panel = make('div','screen-empty');
    if (message) panel.append(make('p',null,message));
    if (action) {
      const button = make('button','filled',title);
      button.onclick = action;
      panel.append(button);
    }
    $('screen').replaceChildren(panel);
  }
  function playbackError(message) {
    $('source-status').textContent = message;
    screenAction('Повторить',() => launch(preferences.selected,pendingPosition),message);
    const sources = make('button','tonal','Выбрать источник');
    sources.onclick = () => openSources();
    $('screen').firstElementChild?.append(sources);
  }
  function mountVideo(url, label, resumeTime, source, metadata = '', recoveryAttempt = 0, combined = false, choices = {}) {
    const item = getEpisode();
    const video = make('video');
    let lastPosition = resumeTime;
    let hasMetadata = false;
    let previousStream, pendingQuality;
    let qualityNotice = choices.qualityNotice || '';
    let memoryStatus = '';
    let reconnectOnResume = false;

    function displaySource() {
      $('source-status').textContent = [label,qualityNotice,memoryStatus].filter(Boolean).join(' · ');
    }

    function rememberPosition() {
      if (video.readyState > 0 && Number.isFinite(video.currentTime)) lastPosition = video.currentTime;
    }
    function reconnect() {
      if (media !== video) return;
      rememberPosition();
      launch(source,lastPosition,1,true);
    }
    function play() {
      if (reconnectOnResume || (source !== 'file' && hasMetadata && video.error)) reconnect();
      else video.play().catch(() => {});
    }
    function updatePosition() {
      rememberPosition();
      if (!video.paused && !video.seeking && lastPosition > resumeTime + 1) recoveryAttempt = 0;
    }

    media = video;
    video.playsInline = true;
    video.preload = 'metadata';
    video.playbackRate = preferences.rate;
    $('screen').replaceChildren(video);
    displaySource();
    const ui = createCinemaPlayer(video,{
      title:'Сезон ' + item.season + ' · Серия ' + item.episode,
      rate:preferences.rate,volume:preferences.volume,play,
      variants:choices.variants,url,
      onQuality(option) {
        // Only accept an actual variant of this mounted native stream. Persist the
        // provider field (never its temporary URL) after its own metadata arrives.
        const variant = option && choices.variants?.find(v => v.url === option.url && v.field === option.field);
        if (source !== 'native' || media !== video || !variant ||
            !Object.hasOwn(nativeQualityTiers,variant.field) || variant.url === url || !hasMetadata) return false;
        const paused = video.paused;
        previousStream = {url,label,metadata,paused};
        pendingQuality = variant.field;
        resumeTime = lastPosition = video.currentTime;
        video.defaultPlaybackRate = video.playbackRate;
        hasMetadata = reconnectOnResume = false;
        metadata = qualityNotice = memoryStatus = '';
        label = choices.voiceLabel + ' · ' + variant.title;
        displaySource();
        $('quality-status').textContent = '';
        video.src = url = variant.url;
        if (!paused) play();
        return true;
      },
      onRate(value){preferences.rate=value;persist()},
      onVolume(value){preferences.volume=value;persist()}
    });
    const stopMemory = bindPlaybackMemory(video,{season:item.season,episode:item.episode,source,combined,voice:source === 'native' ? preferences.voice : null},
      status => {memoryStatus = status; displaySource()},{
        storeKey:seriesId + '-progress-v1',get resumeTime(){return resumeTime},onSave(entry){
          saveViewing(entry);
          if (combined && entry.completed) {
            const other = catalog.byId.get(catalog.id(item.season,item.episode === 23 ? 24 : 23));
            if (other && !historyFor(other).completed) saveViewing({...entry,episode:other.episode});
          }
          onProgress();
        }
      });
    const stopKeys = bindVideoKeys(video,document,ui.setBoost,play);

    function currentMetadata() {
      return media === video && video.readyState !== 0 &&
        (!video.currentSrc || video.currentSrc === url);
    }
    function updateQuality() {
      if (!currentMetadata()) return;
      const measured = Number.isInteger(video.videoHeight) && video.videoHeight > 0;
      const size = measured && video.videoWidth > 0 ? video.videoWidth + ' × ' + video.videoHeight : '';
      $('quality-status').textContent = [size,metadata].filter(Boolean).join(' · ');
      if (!hasMetadata || !measured) return;
      if (source === 'native' && choices.voiceLabel) {
        label = choices.voiceLabel + ' · ' + video.videoHeight + 'p';
        displaySource();
      }
      if (pendingQuality) {
        preferences.quality = pendingQuality;
        pendingQuality = null;
        persist();
      }
    }
    function loaded() {
      // Ignore a queued notification from an abandoned or superseded media load.
      if (!currentMetadata()) return;
      previousStream = null;
      hasMetadata = true;
      rememberPosition();
      updateQuality();
    }
    function playing() {
      if (media === video) confirmGoal('playback_start');
    }
    video.addEventListener('playing',playing);
    video.addEventListener('loadedmetadata',loaded);
    video.addEventListener('resize',updateQuality);
    video.addEventListener('pause',rememberPosition);
    video.addEventListener('seeked',rememberPosition);
    video.addEventListener('timeupdate',updatePosition);
    const stopHealth = watchPlaybackHealth(video,(failure,code) => {
      if (media !== video) return;
      if (previousStream && code !== 1) {
        const failed = url;
        const {paused} = previousStream;
        ({url,label,metadata} = previousStream);
        previousStream = pendingQuality = null;
        ui.rejectQuality(failed,url);
        qualityNotice = 'выбранное качество недоступно';
        memoryStatus = '';
        displaySource();
        video.src = url;
        if (!paused) play();
        return;
      }
      const canRecover = source !== 'file' &&
        (failure === 'stall' || code === 2 || hasMetadata || (source === 'native' && code === 4));
      if (canRecover && hasMetadata && video.paused && !video.ended) {
        rememberPosition();
        reconnectOnResume = true;
        $('source-status').textContent = 'Поток прервался на паузе. Чтобы восстановить его, продолжи просмотр.';
        return;
      }
      if (canRecover && recoveryAttempt === 0) {
        reconnect();
        return;
      }
      rememberPosition();
      pendingPosition = lastPosition;
      // MEDIA_ERR_ABORTED (1) is cancellation, not a playback failure.
      if (failure === 'stall' || (failure === 'error' && [2,3,4].includes(code))) {
        confirmGoal('playback_error');
      }
      clearMedia();
      playbackError(failure === 'stall'
        ? 'Поток перестал отвечать. Можно повторить с места остановки или выбрать другой источник.'
        : 'Видео не загрузилось. Проверь сеть, формат или выбери другой источник.');
    });
    releaseMedia = () => {
      stopHealth();
      stopMemory();
      stopKeys();
      ui.destroy();
      video.removeEventListener('playing',playing);
      video.removeEventListener('loadedmetadata',loaded);
      video.removeEventListener('resize',updateQuality);
      video.removeEventListener('pause',rememberPosition);
      video.removeEventListener('seeked',rememberPosition);
      video.removeEventListener('timeupdate',updatePosition);
    };
    video.src = url;
    play();
  }
  function configuredSource() {
    return preferences.sources[catalog.key(getEpisode())] || preferences.template;
  }
  async function launch(id,time = 0,recoveryAttempt = 0,keepAttempt = false) {
    const current = getEpisode();
    if (id === 'file') { pendingPosition = time; $('file').click(); return; }
    if (id === 'custom' && !configuredSource()) { openSources('custom'); return; }
    if (id === 'alloha' && !preferences.alloha) { openSources('alloha'); return; }
    preferences.selected = id;
    pendingPosition = time;
    persist();
    clearMedia(true);
    if (!keepAttempt || !attempt) beginAttempt();
    if (id === 'native') {
      const controller = new AbortController();
      request = controller;
      const timeout = setTimeout(() => controller.abort(),15000);
      const loading = recoveryAttempt ? 'Восстанавливаем поток с ' + playbackTime(time) + '…' : 'Подключаем видео…';
      screenAction('',null,loading);
      $('source-status').textContent = loading;
      try {
        const result = await resolveNative({...current,seriesId,voice:preferences.voice,quality:preferences.quality},controller.signal);
        if (request !== controller) return;
        mountVideo(result.url,result.label,time,id,result.metadata,recoveryAttempt,result.combined,result);
        if (result.combined) $('episode-number').textContent = 'СЕЗОН 3 · ОБЪЕДИНЁННЫЙ ФИНАЛ 23–24';
      } catch (error) {
        if (request === controller) {
          confirmGoal('playback_error');
          playbackError(controller.signal.aborted ? 'Источник не ответил за 15 секунд.' : error.message);
        }
      } finally {
        clearTimeout(timeout);
        if (request === controller) request = null;
      }
      return;
    }
    const custom = id === 'custom' ? configuredSource() : null;
    const template = custom?.url || (id === 'alloha' ? preferences.alloha : null);
    const url = template ? mediaAddress(template,current.season,current.episode) : embedAddress(id,current.season,current.episode,seriesId);
    if (!url) { playbackError('Нужен действительный HTTPS-адрес.'); return; }
    if (custom?.kind === 'video') {
      mountVideo(url,'Свой источник',time,id,'',recoveryAttempt);
      return;
    }
    const frame = make('iframe');
    frame.title = 'Внешний видеоплеер';
    frame.allow = 'autoplay; fullscreen; picture-in-picture';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    // Embedded players cannot open ad popups or redirect the top-level page.
    frame.sandbox = 'allow-scripts allow-forms allow-presentation' +
      (new URL(url).origin === location.origin ? '' : ' allow-same-origin');
    $('screen').replaceChildren(frame);
    frame.src = url;
    $('source-status').textContent = 'Внешний плеер · точная позиция и качество недоступны';
  }

  function openFile(file, time) {
    clearMedia();
    beginAttempt();
    preferences.selected = 'file';
    persist();
    fileUrl = URL.createObjectURL(file);
    mountVideo(fileUrl,file.name,time,'file');
  }
  function showIdle() {
    if (media || request || $('screen').querySelector('iframe')) return;
    screenAction(pendingPosition > 0 ? 'Продолжить с ' + playbackTime(pendingPosition) : '▶ Смотреть',startPlayback);
    $('source-status').textContent = mediaProviders.find(provider => provider.id === preferences.selected).title;
  }
  return {
    clearMedia, startPlayback, launch, configuredSource, openFile, showIdle,
    relaunch: (id,time) => launch(id,time,0,true),
    get active() { return Boolean(media || request); },
    get position() { return media?.currentTime ?? pendingPosition; },
    setPosition(time) { pendingPosition = time; }
  };
}
