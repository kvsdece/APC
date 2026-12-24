import {
  createSyncChannel,
  parseTimeToSeconds,
  resolveSlideBackground,
  getLyricsSlidesList
} from './sync.js';

const dom = {
  root: document.getElementById('projector-root'),
  ytLayer: document.getElementById('proj-youtube-layer'),
  localVideoLayer: document.getElementById('proj-local-video-layer'),
  localVideo: document.getElementById('proj-local-video'),
  slideLayer: document.getElementById('proj-slide-layer'),
  slideOverlay: document.getElementById('proj-slide-overlay'),
  slotA: document.getElementById('proj-slide-slot-a'),
  slotB: document.getElementById('proj-slide-slot-b'),
  blackoutLayer: document.getElementById('proj-blackout-layer'),

  activationOverlay: document.getElementById('proj-activation-overlay'),
  btnActivateProjector: document.getElementById('btn-activate-projector'),
  btnActivateAudioOnly: document.getElementById('btn-activate-audio-only'),
  btnReenterFs: document.getElementById('btn-reenter-fullscreen')
};

const projState = {
  audioUnlocked: false,
  ytApiReady: false,
  player: null,
  pendingVideo: null,
  currentVideoId: '',
  currentLocalVideoUrl: '',
  pendingLocalVideo: null,
  currentMode: 'idle', // 'idle' | 'blackout' | 'youtube' | 'local_video' | 'slide' | 'lyrics'
  activeSlideSlot: 'a',
  slideCleanupTimer: null,
  lastSlideBgCss: '',
  lastSlideOverlayCss: '',
  cursorTimer: null,
  statusTimer: null
};

const sync = createSyncChannel(handleSyncMessage);

// === UTILITÁRIOS DE TELA CHEIA E CURSOR ===
function isFullscreenActive() {
  return Boolean(document.fullscreenElement);
}

async function enterFullscreen() {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    }
  } catch (err) {
    console.warn('Não foi possível ativar tela cheia automaticamente:', err);
  }
  updateFullscreenButton();
}

function updateFullscreenButton() {
  const showCornerBtn = projState.audioUnlocked && !isFullscreenActive();
  dom.btnReenterFs.classList.toggle('hidden', !showCornerBtn);
  sync.post('PROJECTOR_STATUS', {
    audioUnlocked: projState.audioUnlocked,
    isFullscreen: isFullscreenActive()
  });
}

function unlockAudioSession(goFullscreen = true) {
  projState.audioUnlocked = true;
  dom.activationOverlay.classList.add('hidden');

  if (goFullscreen) {
    enterFullscreen();
  }

  if (projState.player && typeof projState.player.unMute === 'function') {
    projState.player.unMute();
  }
  if (projState.pendingVideo) {
    const pendingYt = projState.pendingVideo;
    projState.pendingVideo = null;
    loadYouTubeBlock(pendingYt);
  }
  if (projState.pendingLocalVideo) {
    const pendingLocal = projState.pendingLocalVideo;
    projState.pendingLocalVideo = null;
    loadLocalVideoBlock(pendingLocal);
  }

  updateFullscreenButton();
}

function resetCursorHideTimer() {
  dom.root.classList.remove('hide-cursor');
  clearTimeout(projState.cursorTimer);
  projState.cursorTimer = setTimeout(() => {
    if (projState.audioUnlocked) {
      dom.root.classList.add('hide-cursor');
    }
  }, 2200);
}

// === POLLING DE STATUS ===
function startStatusPolling() {
  if (projState.statusTimer) return;
  projState.statusTimer = setInterval(() => {
    if (projState.currentMode === 'youtube') {
      emitYouTubeStatus();
    } else if (projState.currentMode === 'local_video') {
      emitLocalVideoStatus();
    }
  }, 500);
}

// === CAMADAS VISUAIS E BUFFER DUPLO A/B ===
function showOnlyLayer(mode) {
  projState.currentMode = mode;

  dom.blackoutLayer.classList.toggle('visible', mode === 'blackout');
  dom.slideLayer.classList.toggle('visible', mode === 'slide' || mode === 'idle' || mode === 'lyrics');
  dom.ytLayer.classList.toggle('visible', mode === 'youtube');
  dom.localVideoLayer.classList.toggle('visible', mode === 'local_video');

  if (mode !== 'youtube') {
    projState.pendingVideo = null;
    pauseYouTubeIfPlaying();
  }
  if (mode !== 'local_video') {
    projState.pendingLocalVideo = null;
    if (dom.localVideo && !dom.localVideo.paused) {
      dom.localVideo.pause();
    }
  }
}

function applySlideLayerBackground(style = {}) {
  const { backgroundCss, overlayAlpha } = resolveSlideBackground(style);
  if (projState.lastSlideBgCss !== backgroundCss) {
    dom.slideLayer.style.background = backgroundCss;
    dom.slideLayer.style.backgroundSize = 'cover';
    dom.slideLayer.style.backgroundPosition = 'center';
    dom.slideLayer.style.backgroundRepeat = 'no-repeat';
    projState.lastSlideBgCss = backgroundCss;
  }

  const overlayCss = overlayAlpha > 0 ? `rgba(0, 0, 0, ${overlayAlpha})` : 'transparent';
  if (projState.lastSlideOverlayCss !== overlayCss) {
    dom.slideOverlay.style.background = overlayCss;
    projState.lastSlideOverlayCss = overlayCss;
  }
}

function populateSlideSlot(slotEl, contentData) {
  slotEl.classList.remove('font-small', 'font-medium', 'font-large');
  slotEl.classList.add(`font-${contentData.fontSize || 'medium'}`);

  const contentEl = slotEl.querySelector('.proj-slide-content');
  const headingEl = slotEl.querySelector('.proj-heading');
  const subheadingEl = slotEl.querySelector('.proj-subheading');
  const bodyEl = slotEl.querySelector('.proj-body');
  const lyricsEl = slotEl.querySelector('.proj-lyrics-text');

  contentEl.style.textAlign = ['left', 'center', 'right'].includes(contentData.textAlign)
    ? contentData.textAlign
    : 'center';
  contentEl.style.color = contentData.textColor || '#ffffff';
  contentEl.classList.toggle('is-uppercase', Boolean(contentData.uppercase));
  contentEl.classList.toggle('has-strong-shadow', Boolean(contentData.strongShadow));

  headingEl.textContent = contentData.heading || '';
  headingEl.style.display = contentData.heading ? 'block' : 'none';

  subheadingEl.textContent = contentData.subheading || '';
  subheadingEl.style.display = contentData.subheading ? 'block' : 'none';

  bodyEl.textContent = contentData.bodyText || '';
  bodyEl.style.display = contentData.bodyText ? 'block' : 'none';

  lyricsEl.textContent = contentData.lyricsText || '';
  lyricsEl.style.display = contentData.lyricsText ? 'block' : 'none';
}

function getTransitionTransforms(type) {
  switch (type) {
    case 'slide-up':
      return {
        enter: 'translate3d(0, 42px, 0)',
        exit: 'translate3d(0, -34px, 0)'
      };
    case 'slide-left':
      return {
        enter: 'translate3d(64px, 0, 0)',
        exit: 'translate3d(-64px, 0, 0)'
      };
    case 'zoom':
      return {
        enter: 'scale(0.94)',
        exit: 'scale(1.04)'
      };
    case 'fade':
    default:
      return {
        enter: 'translate3d(0, 0, 0)',
        exit: 'translate3d(0, 0, 0)'
      };
  }
}

function transitionToSlideContent(contentData, transitionType = 'fade', durationMs = 450, targetMode = 'slide') {
  const wasSlideLayerVisible =
    projState.currentMode === 'slide' ||
    projState.currentMode === 'idle' ||
    projState.currentMode === 'lyrics';

  showOnlyLayer(targetMode);
  clearTimeout(projState.slideCleanupTimer);

  const outKey = projState.activeSlideSlot;
  const inKey = outKey === 'a' ? 'b' : 'a';
  const outSlot = outKey === 'a' ? dom.slotA : dom.slotB;
  const inSlot = inKey === 'a' ? dom.slotA : dom.slotB;

  const effectiveType = wasSlideLayerVisible ? (transitionType || 'fade') : 'none';
  const dur = Math.max(120, Math.min(1500, Number(durationMs) || 450));

  if (effectiveType === 'none') {
    outSlot.style.transition = 'none';
    outSlot.classList.remove('is-active');
    outSlot.style.opacity = '0';
    outSlot.style.visibility = 'hidden';
    outSlot.style.transform = '';

    inSlot.style.transition = 'none';
    populateSlideSlot(inSlot, contentData);
    if (contentData.empty) {
      inSlot.classList.remove('is-active');
      inSlot.style.opacity = '0';
      inSlot.style.visibility = 'hidden';
      inSlot.style.transform = '';
    } else {
      inSlot.classList.add('is-active');
      inSlot.style.opacity = '1';
      inSlot.style.visibility = 'visible';
      inSlot.style.transform = 'translate3d(0, 0, 0) scale(1)';
    }

    projState.activeSlideSlot = inKey;
    return;
  }

  const transforms = getTransitionTransforms(effectiveType);

  // Prepara slot de entrada fora da tela/transparente sem animar
  inSlot.style.transition = 'none';
  inSlot.classList.remove('is-active');
  populateSlideSlot(inSlot, contentData);
  inSlot.style.opacity = '0';
  inSlot.style.visibility = contentData.empty ? 'hidden' : 'visible';
  inSlot.style.transform = transforms.enter;

  // Força reflow para registrar estado inicial antes de iniciar a transição CSS
  void inSlot.offsetWidth;

  const easing = 'cubic-bezier(0.22, 1, 0.36, 1)';
  const transitionCss = `opacity ${dur}ms ${easing}, transform ${dur}ms ${easing}`;

  outSlot.style.transition = transitionCss;
  outSlot.classList.remove('is-active');
  outSlot.style.opacity = '0';
  outSlot.style.transform = transforms.exit;

  if (!contentData.empty) {
    inSlot.style.transition = transitionCss;
    inSlot.classList.add('is-active');
    inSlot.style.opacity = '1';
    inSlot.style.transform = 'translate3d(0, 0, 0) scale(1)';
  }

  projState.slideCleanupTimer = setTimeout(() => {
    outSlot.style.transition = 'none';
    outSlot.style.visibility = 'hidden';
    outSlot.style.transform = '';
  }, dur + 40);

  projState.activeSlideSlot = inKey;
}

function renderSlideToProjector(slideData, mode = 'slide') {
  const style = slideData.style || {};
  applySlideLayerBackground(style);

  const hasAnyText = Boolean(slideData.heading || slideData.subheading || slideData.bodyText);

  transitionToSlideContent(
    {
      empty: !hasAnyText,
      heading: slideData.heading || '',
      subheading: slideData.subheading || '',
      bodyText: slideData.bodyText || '',
      lyricsText: '',
      fontSize: style.fontSize || 'medium',
      textAlign: style.textAlign || 'center',
      textColor: style.textColor || '#ffffff',
      uppercase: false,
      strongShadow: false
    },
    'fade',
    320,
    mode
  );
}

function renderLyricsToProjector(block, slideIndex = 0, textCleared = false) {
  if (!block) return;
  const style = block.style || {};
  applySlideLayerBackground(style);

  const slides = getLyricsSlidesList(block);
  const safeIdx = slides.length > 0
    ? Math.max(0, Math.min(slides.length - 1, Number(slideIndex) || 0))
    : 0;
  const slide = textCleared ? null : (slides[safeIdx] || null);

  const transitionType = style.transitionType || 'fade';
  const transitionDuration = Number(style.transitionDuration) || 450;

  if (!slide) {
    transitionToSlideContent(
      {
        empty: true,
        heading: '',
        subheading: '',
        bodyText: '',
        lyricsText: '',
        fontSize: style.fontSize || 'medium',
        textAlign: style.textAlign || 'center',
        textColor: style.textColor || '#ffffff',
        uppercase: Boolean(style.uppercase),
        strongShadow: style.strongShadow !== false
      },
      transitionType,
      transitionDuration,
      'lyrics'
    );
    return;
  }

  transitionToSlideContent(
    {
      empty: false,
      heading: slide.isTitle ? slide.heading : '',
      subheading: slide.isTitle ? slide.subheading : '',
      bodyText: '',
      lyricsText: slide.isTitle ? '' : slide.text,
      fontSize: style.fontSize || 'medium',
      textAlign: style.textAlign || 'center',
      textColor: style.textColor || '#ffffff',
      uppercase: Boolean(style.uppercase),
      strongShadow: style.strongShadow !== false
    },
    transitionType,
    transitionDuration,
    'lyrics'
  );
}

// === REPRODUÇÃO DE VÍDEOS LOCAIS ===
function emitLocalVideoStatus() {
  const video = dom.localVideo;
  if (!video) return;

  let stateName = 'paused';
  if (video.error) {
    stateName = 'error';
  } else if (video.ended) {
    stateName = 'ended';
  } else if (!video.paused) {
    stateName = 'playing';
  } else if (video.readyState === 0) {
    stateName = 'unstarted';
  }

  sync.post('LOCAL_VIDEO_STATUS', {
    fileUrl: projState.currentLocalVideoUrl,
    stateName,
    currentTime: Number.isFinite(video.currentTime) ? video.currentTime : 0,
    duration: Number.isFinite(video.duration) ? video.duration : 0,
    volume: Math.round((video.volume ?? 1) * 100),
    isMuted: Boolean(video.muted)
  });
}

async function loadLocalVideoBlock(block) {
  if (!block.fileUrl) {
    projState.pendingLocalVideo = null;
    projState.currentLocalVideoUrl = '';
    if (dom.localVideo) {
      dom.localVideo.pause();
      dom.localVideo.removeAttribute('src');
      dom.localVideo.load();
    }
    showOnlyLayer('blackout');
    sync.post('LOCAL_VIDEO_ERROR', {
      fileUrl: projState.currentLocalVideoUrl,
      message: 'Este bloco ainda não possui um arquivo de vídeo.'
    });
    return;
  }

  startStatusPolling();
  showOnlyLayer('local_video');

  const video = dom.localVideo;
  video.controls = false;

  const isSameUrl = projState.currentLocalVideoUrl === block.fileUrl && !video.error;
  if (!isSameUrl) {
    video.pause();
    video.src = block.fileUrl;
    projState.currentLocalVideoUrl = block.fileUrl;
    video.load();
  } else {
    video.pause();
    try {
      video.currentTime = 0;
    } catch {}
  }

  if (!projState.audioUnlocked && block.autoPlay !== false) {
    projState.pendingLocalVideo = block;
    emitLocalVideoStatus();
    return;
  }

  projState.pendingLocalVideo = null;

  if (block.autoPlay !== false) {
    try {
      await video.play();
      if (projState.currentMode !== 'local_video' || projState.currentLocalVideoUrl !== block.fileUrl) {
        video.pause();
      }
    } catch (err) {
      console.warn('O navegador impediu a reprodução automática do vídeo local:', err);
      sync.post('LOCAL_VIDEO_ERROR', {
        fileUrl: projState.currentLocalVideoUrl,
        message: 'Clique em "Ativar Áudio e Tela Cheia" na janela do Projetor para liberar o vídeo.'
      });
    }
  }

  emitLocalVideoStatus();
}

function handleLocalVideoCommand({ action, value }) {
  const video = dom.localVideo;
  if (!video) return;

  switch (action) {
    case 'play':
      if (video.ended) {
        try {
          video.currentTime = 0;
        } catch {}
      }
      video.play()?.catch((err) => {
        console.warn('Erro ao iniciar vídeo local:', err);
        sync.post('LOCAL_VIDEO_ERROR', {
          fileUrl: projState.currentLocalVideoUrl,
          message: 'Não foi possível reproduzir o vídeo. Clique em "Ativar Áudio e Tela Cheia" no Projetor.'
        });
      });
      break;
    case 'pause':
      video.pause();
      break;
    case 'restart':
      try {
        video.currentTime = 0;
      } catch {}
      video.play()?.catch((err) => console.warn('Erro ao reiniciar vídeo local:', err));
      break;
    case 'seekTo': {
      const target = Number(value);
      if (Number.isFinite(target)) {
        const maxDur = Number.isFinite(video.duration) ? video.duration : target;
        video.currentTime = Math.max(0, Math.min(maxDur, target));
      }
      break;
    }
    case 'setVolume': {
      const vol = Math.max(0, Math.min(100, Number(value))) / 100;
      if (Number.isFinite(vol)) {
        video.volume = vol;
        if (vol > 0 && video.muted) {
          video.muted = false;
        }
      }
      break;
    }
    case 'mute':
      video.muted = true;
      break;
    case 'unmute':
      video.muted = false;
      break;
  }

  emitLocalVideoStatus();
}

['loadedmetadata', 'play', 'pause', 'ended', 'volumechange', 'seeked'].forEach((evtName) => {
  dom.localVideo.addEventListener(evtName, () => {
    if (projState.currentMode === 'local_video') {
      emitLocalVideoStatus();
    }
  });
});

dom.localVideo.addEventListener('error', () => {
  if (projState.currentMode === 'local_video') {
    sync.post('LOCAL_VIDEO_ERROR', {
      fileUrl: projState.currentLocalVideoUrl,
      message: 'Não foi possível carregar este vídeo local. Verifique se o arquivo está na pasta media e em formato compatível (MP4/WebM).'
    });
    emitLocalVideoStatus();
  }
});

// === YOUTUBE IFRAME PLAYER ===
function getYtStateName(code) {
  const map = {
    '-1': 'unstarted',
    '0': 'ended',
    '1': 'playing',
    '2': 'paused',
    '3': 'buffering',
    '5': 'cued'
  };
  return map[String(code)] || 'unknown';
}

function emitYouTubeStatus() {
  if (!projState.player || typeof projState.player.getPlayerState !== 'function') return;
  const stateCode = projState.player.getPlayerState();
  const currentTime = projState.player.getCurrentTime?.() || 0;
  const duration = projState.player.getDuration?.() || 0;
  const volume = projState.player.getVolume?.() ?? 100;
  const isMuted = projState.player.isMuted?.() ?? false;

  sync.post('YT_STATUS', {
    videoId: projState.currentVideoId,
    stateCode,
    stateName: getYtStateName(stateCode),
    currentTime,
    duration,
    volume,
    isMuted
  });
}

function pauseYouTubeIfPlaying() {
  if (projState.player && typeof projState.player.pauseVideo === 'function') {
    try {
      projState.player.pauseVideo();
    } catch (e) {
      // ignora se não houver vídeo carregado
    }
  }
}

function ensureYouTubePlayer() {
  if (projState.player) return true;
  if (!projState.ytApiReady || typeof window.YT === 'undefined' || !window.YT.Player) {
    return false;
  }

  projState.player = new window.YT.Player('yt-player', {
    width: '100%',
    height: '100%',
    videoId: '',
    playerVars: {
      autoplay: 0,
      controls: 0,
      rel: 0,
      modestbranding: 1,
      iv_load_policy: 3,
      fs: 0,
      disablekb: 1,
      playsinline: 1,
      origin: window.location.origin
    },
    events: {
      onReady() {
        startStatusPolling();
        if (projState.audioUnlocked && typeof projState.player.unMute === 'function') {
          projState.player.unMute();
        }
        if (projState.pendingVideo && (projState.audioUnlocked || !projState.pendingVideo.autoPlay)) {
          const pending = projState.pendingVideo;
          projState.pendingVideo = null;
          loadYouTubeBlock(pending);
        }
      },
      onStateChange() {
        emitYouTubeStatus();
      },
      onError(event) {
        const code = event.data;
        let message = 'Erro ao carregar vídeo do YouTube.';
        if (code === 101 || code === 150 || code === 153) {
          message = 'O dono deste vídeo bloqueou a reprodução em sites externos (Erro ' + code + '). Escolha outra versão no YouTube.';
        } else if (code === 100) {
          message = 'Vídeo não encontrado ou privado no YouTube.';
        } else if (code === 2) {
          message = 'Link ou ID do YouTube inválido.';
        }
        sync.post('YT_ERROR', { videoId: projState.currentVideoId, code, message });
      }
    }
  });

  return true;
}

function loadYouTubeBlock(block) {
  showOnlyLayer('youtube');

  if (!block.videoId) {
    projState.pendingVideo = null;
    projState.currentVideoId = '';
    sync.post('YT_ERROR', { videoId: '', code: 2, message: 'Este bloco não possui um link do YouTube válido.' });
    return;
  }

  projState.currentVideoId = block.videoId;

  if (!projState.audioUnlocked && block.autoPlay) {
    projState.pendingVideo = block;
    if (projState.ytApiReady && !projState.player) {
      ensureYouTubePlayer();
    }
    return;
  }

  if (!projState.ytApiReady) {
    projState.pendingVideo = block;
    return;
  }

  if (!projState.player) {
    projState.pendingVideo = block;
    ensureYouTubePlayer();
    return;
  }

  if (typeof projState.player.loadVideoById !== 'function') {
    projState.pendingVideo = block;
    return;
  }

  projState.pendingVideo = null;

  const startSeconds = parseTimeToSeconds(block.startTime);
  const endSeconds = parseTimeToSeconds(block.endTime);

  const loadOpts = { videoId: block.videoId };
  if (startSeconds !== undefined) loadOpts.startSeconds = startSeconds;
  if (endSeconds !== undefined && endSeconds > (startSeconds || 0)) {
    loadOpts.endSeconds = endSeconds;
  }

  if (block.autoPlay) {
    projState.player.loadVideoById(loadOpts);
  } else {
    projState.player.cueVideoById(loadOpts);
  }

  setTimeout(emitYouTubeStatus, 250);
}

function handleYouTubeCommand({ action, value }) {
  const p = projState.player;
  if (!p) return;

  switch (action) {
    case 'play':
      p.playVideo?.();
      break;
    case 'pause':
      p.pauseVideo?.();
      break;
    case 'restart':
      p.seekTo?.(Number(value) || 0, true);
      p.playVideo?.();
      break;
    case 'seekTo':
      p.seekTo?.(Number(value) || 0, true);
      break;
    case 'setVolume':
      p.setVolume?.(Number(value));
      break;
    case 'mute':
      p.mute?.();
      break;
    case 'unmute':
      p.unMute?.();
      break;
  }
  setTimeout(emitYouTubeStatus, 120);
}

// Callback global exigido pela API do YouTube
window.onYouTubeIframeAPIReady = () => {
  projState.ytApiReady = true;
  ensureYouTubePlayer();
};

// Caso a API já tenha carregado antes do módulo
if (window.YT && window.YT.Player) {
  window.onYouTubeIframeAPIReady();
}

// === MENSAGENS VINDAS DO MONITOR 1 ===
function handleSyncMessage(msg) {
  const { type, payload } = msg;

  switch (type) {
    case 'PING':
      sync.post('PONG', {
        audioUnlocked: projState.audioUnlocked,
        isFullscreen: isFullscreenActive()
      });
      break;

    case 'SHOW_BLOCK': {
      const block = payload.block;
      if (!block) return;
      if (block.kind === 'youtube') {
        loadYouTubeBlock(block);
      } else if (block.kind === 'local_video') {
        loadLocalVideoBlock(block);
      } else if (block.kind === 'lyrics') {
        renderLyricsToProjector(block, payload.slideIndex ?? 0, Boolean(payload.textCleared));
      } else {
        renderSlideToProjector(block, 'slide');
      }
      break;
    }

    case 'LYRICS_COMMAND':
      renderLyricsToProjector(payload.block, payload.slideIndex ?? 0, Boolean(payload.textCleared));
      break;

    case 'SET_SCREEN_MODE':
      if (payload.mode === 'blackout') {
        showOnlyLayer('blackout');
      } else if (payload.mode === 'idle') {
        renderSlideToProjector(payload.idleConfig || {}, 'idle');
      }
      break;

    case 'YT_COMMAND':
      handleYouTubeCommand(payload);
      break;

    case 'LOCAL_VIDEO_COMMAND':
      handleLocalVideoCommand(payload);
      break;
  }
}

// === EVENTOS LOCAIS DO PROJETOR ===
dom.btnActivateProjector.addEventListener('click', () => unlockAudioSession(true));
dom.btnActivateAudioOnly.addEventListener('click', () => unlockAudioSession(false));
dom.btnReenterFs.addEventListener('click', () => enterFullscreen());

document.addEventListener('fullscreenchange', updateFullscreenButton);
document.addEventListener('mousemove', resetCursorHideTimer);

window.addEventListener('beforeunload', () => {
  sync.post('PROJECTOR_CLOSED');
});

// Anuncia chegada para o Monitor 1
sync.post('PROJECTOR_HELLO', {
  audioUnlocked: projState.audioUnlocked,
  isFullscreen: isFullscreenActive()
});
