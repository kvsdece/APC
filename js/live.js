import { BLOCK_DEFINITIONS, escapeHtml, getYouTubeThumb } from './blocks.js';
import {
  createSyncChannel,
  formatSecondsToClock,
  parseTimeToSeconds,
  resolveSlideBackground,
  getLyricsSlidesList
} from './sync.js';
import {
  DEFAULT_IDLE_SETTINGS,
  loadIdleSettings,
  saveIdleSettings,
  compressImageFile
} from './storage.js';

export function createLiveController({
  getState,
  onStateChange,
  onSelectBlock,
  showToast,
  refreshIcons
}) {
  const liveState = {
    isLiveMode: false,
    projectorConnected: false,
    projectorAudioUnlocked: false,
    projectorFullscreen: false,
    projectorWindow: null,

    screenMode: 'idle', // 'idle' | 'blackout' | 'block'
    liveBlockId: null,
    idleSettings: JSON.parse(JSON.stringify(DEFAULT_IDLE_SETTINGS)),

    lyrics: {
      slideIndex: 0,
      textCleared: false
    },

    media: {
      kind: null, // 'youtube' | 'local_video' | null
      stateName: 'unstarted',
      currentTime: 0,
      duration: 0,
      volume: 100,
      isMuted: false,
      errorMsg: ''
    },
    isSeekingSlider: false,

    timer: {
      totalSeconds: 35 * 60,
      remainingSeconds: 35 * 60,
      running: false,
      intervalId: null
    }
  };

  const dom = {
    workspace: document.querySelector('.workspace'),
    sidebarLeft: document.querySelector('.sidebar-left'),
    builderPreviewPane: document.getElementById('builder-preview-pane'),
    liveConsolePane: document.getElementById('live-console-pane'),

    btnOpenProjector: document.getElementById('btn-open-projector'),
    btnToggleLiveMode: document.getElementById('btn-toggle-live-mode'),
    projectorPill: document.getElementById('projector-status-pill'),

    // Controles do Console Ao Vivo
    liveProjBadge: document.getElementById('live-proj-status-badge'),
    liveAudioWarning: document.getElementById('live-audio-warning'),
    btnLiveOpenProj: document.getElementById('btn-live-open-proj'),
    btnBlackout: document.getElementById('btn-emergency-blackout'),
    btnIdle: document.getElementById('btn-emergency-idle'),
    btnConfigIdle: document.getElementById('btn-config-idle'),

    liveMirror: document.getElementById('live-mirror'),
    liveOnAirTitle: document.getElementById('live-on-air-title'),

    // Controles de Mídia (YouTube e Vídeo Local)
    liveYtBox: document.getElementById('live-yt-controls'),
    ytErrorBanner: document.getElementById('yt-error-banner'),
    btnYtPlayPause: document.getElementById('btn-yt-playpause'),
    btnYtRestart: document.getElementById('btn-yt-restart'),
    btnYtMute: document.getElementById('btn-yt-mute'),
    ytSeekSlider: document.getElementById('yt-seek-slider'),
    ytTimeCurrent: document.getElementById('yt-time-current'),
    ytTimeTotal: document.getElementById('yt-time-total'),
    ytVolumeSlider: document.getElementById('yt-volume-slider'),

    // Controles de Letras Personalizadas
    liveLyricsBox: document.getElementById('live-lyrics-controls'),
    lyricsCounterBadge: document.getElementById('lyrics-counter-badge'),
    btnLyricsClearText: document.getElementById('btn-lyrics-clear-text'),
    lyricsSlidesGrid: document.getElementById('lyrics-slides-grid'),
    btnLyricsPrev: document.getElementById('btn-lyrics-prev'),
    btnLyricsNext: document.getElementById('btn-lyrics-next'),

    // Cronômetro
    liveTimerDisplay: document.getElementById('live-timer-display'),
    btnTimerToggle: document.getElementById('btn-timer-toggle'),
    btnTimerReset: document.getElementById('btn-timer-reset'),

    // Navegação
    btnPrevBlock: document.getElementById('btn-live-prev'),
    btnNextBlock: document.getElementById('btn-live-next'),

    // Modal de Configuração da Tela de Descanso
    idleModal: document.getElementById('idle-modal'),
    btnCloseIdleModal: document.getElementById('btn-close-idle-modal'),
    idleHeading: document.getElementById('idle-heading'),
    idleSubheading: document.getElementById('idle-subheading'),
    idleBodyText: document.getElementById('idle-body-text'),
    idleBgTypeGroup: document.getElementById('idle-bg-type-group'),
    idleColorWrap: document.getElementById('idle-color-wrap'),
    idleBgColor: document.getElementById('idle-bg-color'),
    idleGradientWrap: document.getElementById('idle-gradient-wrap'),
    idleUrlWrap: document.getElementById('idle-url-wrap'),
    idleBgUrl: document.getElementById('idle-bg-url'),
    idleUploadWrap: document.getElementById('idle-upload-wrap'),
    idleUploadInput: document.getElementById('idle-upload-input'),
    btnIdleChooseImg: document.getElementById('btn-idle-choose-img'),
    btnIdleClearImg: document.getElementById('btn-idle-clear-img'),
    idleUploadThumb: document.getElementById('idle-upload-thumb'),
    idleOverlayWrap: document.getElementById('idle-overlay-wrap'),
    idleOverlayRange: document.getElementById('idle-overlay-range'),
    idleOverlayLabel: document.getElementById('idle-overlay-label'),
    btnSaveIdle: document.getElementById('btn-save-idle')
  };

  let heartbeatTimer = null;
  let lastProjectorPongAt = 0;
  let seekResetTimer = null;

  const sync = createSyncChannel((msg) => {
    const { type, payload } = msg;

    if (type === 'PROJECTOR_HELLO' || type === 'PONG' || type === 'PROJECTOR_STATUS') {
      const wasDisconnected = !liveState.projectorConnected;
      liveState.projectorConnected = true;
      liveState.projectorAudioUnlocked = Boolean(payload.audioUnlocked);
      liveState.projectorFullscreen = Boolean(payload.isFullscreen);
      lastProjectorPongAt = Date.now();

      if (type === 'PROJECTOR_HELLO' || wasDisconnected) {
        pushCurrentScreenToProjector();
      }
      updateProjectorIndicators();
    } else if (type === 'PROJECTOR_CLOSED') {
      liveState.projectorConnected = false;
      liveState.projectorAudioUnlocked = false;
      liveState.projectorFullscreen = false;
      lastProjectorPongAt = 0;
      updateProjectorIndicators();
    } else if (type === 'YT_STATUS') {
      const liveBlock = getLiveBlock();
      if (liveState.screenMode !== 'block' || liveBlock?.kind !== 'youtube') return;
      if (payload.videoId && liveBlock.videoId && payload.videoId !== liveBlock.videoId) return;
      liveState.media.kind = 'youtube';
      liveState.media.stateName = payload.stateName || 'unstarted';
      liveState.media.currentTime = payload.currentTime || 0;
      liveState.media.duration = payload.duration || 0;
      liveState.media.volume = payload.volume ?? 100;
      liveState.media.isMuted = Boolean(payload.isMuted);
      if (liveState.media.stateName === 'playing') {
        liveState.media.errorMsg = '';
      }
      updateMediaControlsUI();
    } else if (type === 'YT_ERROR') {
      const liveBlock = getLiveBlock();
      if (liveState.screenMode !== 'block' || liveBlock?.kind !== 'youtube') return;
      if (payload.videoId && liveBlock.videoId && payload.videoId !== liveBlock.videoId) return;
      liveState.media.errorMsg = payload.message || 'Erro no vídeo do YouTube.';
      showToast(liveState.media.errorMsg);
      updateMediaControlsUI();
    } else if (type === 'LOCAL_VIDEO_STATUS') {
      const liveBlock = getLiveBlock();
      if (liveState.screenMode !== 'block' || liveBlock?.kind !== 'local_video') return;
      if (payload.fileUrl && liveBlock.fileUrl && payload.fileUrl !== liveBlock.fileUrl) return;
      liveState.media.kind = 'local_video';
      liveState.media.stateName = payload.stateName || 'unstarted';
      liveState.media.currentTime = payload.currentTime || 0;
      liveState.media.duration = payload.duration || 0;
      liveState.media.volume = payload.volume ?? 100;
      liveState.media.isMuted = Boolean(payload.isMuted);
      if (liveState.media.stateName === 'playing') {
        liveState.media.errorMsg = '';
      }
      updateMediaControlsUI();
    } else if (type === 'LOCAL_VIDEO_ERROR') {
      const liveBlock = getLiveBlock();
      if (liveState.screenMode !== 'block' || liveBlock?.kind !== 'local_video') return;
      if (payload.fileUrl && liveBlock.fileUrl && payload.fileUrl !== liveBlock.fileUrl) return;
      liveState.media.errorMsg = payload.message || 'Erro ao reproduzir vídeo local.';
      showToast(liveState.media.errorMsg);
      updateMediaControlsUI();
    }
  });

  function pushCurrentScreenToProjector() {
    if (liveState.screenMode === 'blackout') {
      sync.post('SET_SCREEN_MODE', { mode: 'blackout' });
      return;
    }
    if (liveState.screenMode === 'idle') {
      sync.post('SET_SCREEN_MODE', { mode: 'idle', idleConfig: liveState.idleSettings });
      return;
    }
    const block = getLiveBlock();
    if (block) {
      if (block.kind === 'lyrics') {
        sync.post('SHOW_BLOCK', {
          block,
          slideIndex: liveState.lyrics.slideIndex,
          textCleared: liveState.lyrics.textCleared
        });
      } else {
        sync.post('SHOW_BLOCK', { block });
      }
    } else {
      sync.post('SET_SCREEN_MODE', { mode: 'idle', idleConfig: liveState.idleSettings });
    }
  }

  function getLiveBlock() {
    const blocks = getState().schedule.blocks;
    return blocks.find(b => b.id === liveState.liveBlockId) || null;
  }

  function sendMediaCommand(action, value) {
    const block = getLiveBlock();
    if (!block || liveState.screenMode !== 'block') return;
    if (block.kind === 'youtube') {
      sync.post('YT_COMMAND', { action, value });
    } else if (block.kind === 'local_video') {
      sync.post('LOCAL_VIDEO_COMMAND', { action, value });
    }
  }

  // === JANELA DO PROJETOR ===
  function openProjectorWindow() {
    if (liveState.projectorWindow && !liveState.projectorWindow.closed) {
      liveState.projectorWindow.focus();
      sync.post('PING');
      return;
    }

    const win = window.open(
      './projector.html',
      'CultoBuilderProjector',
      'width=1280,height=720,menubar=no,toolbar=no,location=no,status=no'
    );

    if (!win) {
      showToast('Pop-up bloqueado! Permita pop-ups para este site e tente novamente.');
      return;
    }

    liveState.projectorWindow = win;
    showToast('Janela do Projetor aberta! Arraste-a para o 2º monitor.');
    setTimeout(() => sync.post('PING'), 500);
  }

  function updateProjectorIndicators() {
    const connected = liveState.projectorConnected;

    if (dom.projectorPill) {
      dom.projectorPill.className = `projector-status-pill ${connected ? 'connected' : ''}`;
      dom.projectorPill.innerHTML = `
        <span class="status-dot"></span>
        <span>${connected ? 'Projetor Conectado' : 'Projetor Fechado'}</span>
      `;
    }

    if (dom.liveProjBadge) {
      dom.liveProjBadge.className = `projector-status-pill ${connected ? 'connected' : ''}`;
      dom.liveProjBadge.innerHTML = `
        <span class="status-dot"></span>
        <span>${connected ? 'Monitor 2 Conectado' : 'Monitor 2 Desconectado'}</span>
      `;
    }

    if (dom.btnLiveOpenProj) {
      dom.btnLiveOpenProj.classList.toggle('hidden', connected);
    }

    if (dom.liveAudioWarning) {
      const showAudioWarn = connected && !liveState.projectorAudioUnlocked;
      dom.liveAudioWarning.classList.toggle('hidden', !showAudioWarn);
    }
  }

  // === ENVIO PARA O AR ===
  function sendBlockLive(blockId) {
    const blocks = getState().schedule.blocks;
    const block = blocks.find(b => b.id === blockId);
    if (!block) return;

    liveState.liveBlockId = block.id;
    liveState.screenMode = 'block';
    liveState.lyrics = { slideIndex: 0, textCleared: false };
    liveState.media.kind = block.kind === 'youtube' || block.kind === 'local_video' ? block.kind : null;
    liveState.media.stateName = 'unstarted';
    liveState.media.errorMsg = '';
    liveState.media.currentTime = 0;
    liveState.media.duration = 0;
    liveState.isSeekingSlider = false;

    // Reseta o cronômetro com a duração prevista do bloco
    setTimerFromMinutes(Number(block.duration) || 5);
    if (block.type === 'slide_message' && block.showTimer) {
      startTimer();
    } else {
      stopTimer();
    }

    if (block.kind === 'lyrics') {
      sync.post('SHOW_BLOCK', { block, slideIndex: 0, textCleared: false });
    } else {
      sync.post('SHOW_BLOCK', { block });
    }

    onSelectBlock(block.id);
    renderLiveConsole();
    onStateChange();
  }

  function toggleScreenMode(targetMode) {
    if (liveState.screenMode === targetMode) {
      // Ao sair do Blackout/Descanso, volta ao bloco atual preservando estrofe e cronômetro
      if (liveState.liveBlockId && getLiveBlock()) {
        liveState.screenMode = 'block';
        pushCurrentScreenToProjector();
        renderLiveConsole();
        onStateChange();
        return;
      }
      return;
    }

    liveState.screenMode = targetMode;
    pushCurrentScreenToProjector();
    renderLiveConsole();
    onStateChange();
  }

  function stepBlockLive(direction) {
    const blocks = getState().schedule.blocks;
    if (blocks.length === 0) return;

    const currentIndex = blocks.findIndex(b => b.id === liveState.liveBlockId);
    let nextIndex;
    if (currentIndex === -1) {
      nextIndex = direction > 0 ? 0 : blocks.length - 1;
    } else {
      nextIndex = currentIndex + direction;
    }

    if (nextIndex < 0 || nextIndex >= blocks.length) {
      showToast(direction > 0 ? 'Você já está no último bloco.' : 'Você já está no primeiro bloco.');
      return;
    }

    sendBlockLive(blocks[nextIndex].id);
  }

  // === CONTROLES DE LETRAS PERSONALIZADAS ===
  function selectLyricsSlide(index) {
    const block = getLiveBlock();
    if (!block || block.kind !== 'lyrics') return;
    const slides = getLyricsSlidesList(block);
    if (slides.length === 0) return;

    const safeIdx = Math.max(0, Math.min(slides.length - 1, Number(index) || 0));
    if (
      liveState.screenMode === 'block' &&
      liveState.lyrics.slideIndex === safeIdx &&
      !liveState.lyrics.textCleared
    ) {
      return;
    }

    liveState.lyrics.slideIndex = safeIdx;
    liveState.lyrics.textCleared = false;
    liveState.screenMode = 'block';

    sync.post('LYRICS_COMMAND', {
      block,
      slideIndex: safeIdx,
      textCleared: false
    });
    renderLiveConsole();
  }

  function stepLyricsSlide(direction) {
    const block = getLiveBlock();
    if (!block || block.kind !== 'lyrics' || liveState.screenMode !== 'block') return;
    const slides = getLyricsSlidesList(block);
    if (slides.length === 0) return;

    const nextIdx = liveState.lyrics.slideIndex + direction;
    if (nextIdx < 0 || nextIdx >= slides.length) {
      showToast(direction > 0 ? 'Você já está na última estrofe.' : 'Você já está na primeira estrofe.');
      return;
    }
    selectLyricsSlide(nextIdx);
  }

  function toggleLyricsTextCleared() {
    const block = getLiveBlock();
    if (!block || block.kind !== 'lyrics' || liveState.screenMode !== 'block') return;

    liveState.lyrics.textCleared = !liveState.lyrics.textCleared;
    sync.post('LYRICS_COMMAND', {
      block,
      slideIndex: liveState.lyrics.slideIndex,
      textCleared: liveState.lyrics.textCleared
    });
    renderLiveConsole();
  }

  function renderLyricsControls(block) {
    const slides = getLyricsSlidesList(block);
    const total = slides.length;
    const safeIdx = total > 0 ? Math.max(0, Math.min(total - 1, liveState.lyrics.slideIndex)) : 0;
    liveState.lyrics.slideIndex = safeIdx;

    const cleared = liveState.lyrics.textCleared;
    const currentSlide = slides[safeIdx] || null;

    if (total === 0) {
      dom.lyricsCounterBadge.textContent = 'Nenhuma estrofe';
    } else {
      dom.lyricsCounterBadge.textContent = `${currentSlide.label} (${safeIdx + 1}/${total})${cleared ? ' • Oculto' : ''}`;
    }

    dom.btnLyricsClearText.classList.toggle('btn-lyrics-active', cleared);
    dom.btnLyricsClearText.innerHTML = cleared
      ? `<i data-lucide="eye"></i><span>Mostrar Texto (C)</span>`
      : `<i data-lucide="eye-off"></i><span>Ocultar Texto (C)</span>`;

    dom.btnLyricsPrev.disabled = total === 0 || safeIdx === 0;
    dom.btnLyricsNext.disabled = total === 0 || safeIdx >= total - 1;

    if (total === 0) {
      dom.lyricsSlidesGrid.innerHTML = `<div class="form-hint" style="padding:8px;">Sem letra configurada neste bloco.</div>`;
      return;
    }

    dom.lyricsSlidesGrid.innerHTML = slides.map((s, idx) => {
      const isActive = idx === safeIdx;
      const isNext = idx === safeIdx + 1;
      const snippet = s.isTitle
        ? `${s.heading}${s.subheading ? ` — ${s.subheading}` : ''}`
        : s.text.replace(/\n+/g, ' / ');

      return `
        <button
          type="button"
          class="lyrics-slide-btn ${isActive ? 'active' : ''} ${isActive && cleared ? 'is-cleared' : ''} ${isNext ? 'is-next' : ''}"
          data-lyrics-index="${idx}"
        >
          <span class="lyrics-slide-num">${escapeHtml(s.shortLabel)}</span>
          <span class="lyrics-slide-snippet">${escapeHtml(snippet)}</span>
          ${isNext ? `<span class="lyrics-next-tag">Próx</span>` : ''}
        </button>
      `;
    }).join('');

    const activeBtn = dom.lyricsSlidesGrid.querySelector('.lyrics-slide-btn.active');
    if (activeBtn) {
      activeBtn.scrollIntoView({ block: 'nearest' });
    }
  }

  function renderLyricsMirror(block) {
    const s = block.style || {};
    const { backgroundCss, overlayAlpha } = resolveSlideBackground(s);
    const slides = getLyricsSlidesList(block);
    const safeIdx = Math.max(0, Math.min(slides.length - 1, liveState.lyrics.slideIndex));
    const currentSlide = liveState.lyrics.textCleared ? null : (slides[safeIdx] || null);

    const extraClasses = [
      s.uppercase ? 'is-uppercase' : '',
      s.strongShadow !== false ? 'has-strong-shadow' : ''
    ].filter(Boolean).join(' ');

    dom.liveMirror.innerHTML = `
      <div class="preview-slide">
        ${overlayAlpha > 0 ? `<div class="preview-slide-overlay" style="background: rgba(0,0,0,${overlayAlpha})"></div>` : ''}
        <div class="preview-slide-content">
          ${!currentSlide
            ? ''
            : currentSlide.isTitle
              ? `
                <div class="preview-slide-heading ${extraClasses}" style="font-size: 16px">${escapeHtml(currentSlide.heading)}</div>
                ${currentSlide.subheading ? `<div class="preview-slide-sub ${extraClasses}" style="font-size: 11px">${escapeHtml(currentSlide.subheading)}</div>` : ''}
              `
              : `<div class="preview-lyrics-text ${extraClasses}" style="font-size: 13px">${escapeHtml(currentSlide.text)}</div>`
          }
        </div>
      </div>
    `;

    const slideEl = dom.liveMirror.querySelector('.preview-slide');
    if (slideEl) {
      slideEl.style.background = backgroundCss;
      slideEl.style.backgroundSize = 'cover';
      slideEl.style.backgroundPosition = 'center';
      slideEl.style.backgroundRepeat = 'no-repeat';
      slideEl.style.textAlign = ['left', 'center', 'right'].includes(s.textAlign) ? s.textAlign : 'center';
      slideEl.style.color = s.textColor || '#ffffff';
    }
  }

  // === MODO AO VIVO ===
  function setLiveMode(enabled) {
    liveState.isLiveMode = enabled;

    dom.workspace.classList.toggle('is-live-mode', enabled);
    dom.sidebarLeft.classList.toggle('hidden', enabled);
    dom.builderPreviewPane.classList.toggle('hidden', enabled);
    dom.liveConsolePane.classList.toggle('hidden', !enabled);

    // Trava inputs de título/horário no topo durante o culto
    document.getElementById('schedule-title').disabled = enabled;
    document.getElementById('schedule-type').disabled = enabled;
    document.getElementById('schedule-start-time').disabled = enabled;

    dom.btnToggleLiveMode.classList.toggle('btn-live-active', enabled);
    dom.btnToggleLiveMode.innerHTML = enabled
      ? `<i data-lucide="edit-3"></i><span>Voltar à Edição</span>`
      : `<i data-lucide="radio"></i><span>Modo Ao Vivo</span>`;

    if (enabled) {
      renderLiveConsole();
      if (!liveState.projectorConnected) {
        showToast('Modo Ao Vivo ativado! Lembre de abrir o Projetor.');
      }
    }

    refreshIcons();
    onStateChange();
  }

  // === CONSOLE AO VIVO & ESPELHO ===
  function renderLiveConsole() {
    updateProjectorIndicators();

    dom.btnBlackout.classList.toggle('active', liveState.screenMode === 'blackout');
    dom.btnIdle.classList.toggle('active', liveState.screenMode === 'idle');

    const block = getLiveBlock();
    const blocks = getState().schedule.blocks;
    const currentIndex = blocks.findIndex(b => b.id === liveState.liveBlockId);

    dom.btnPrevBlock.disabled = blocks.length === 0 || currentIndex === 0;
    dom.btnNextBlock.disabled = blocks.length === 0 || (currentIndex !== -1 && currentIndex === blocks.length - 1);

    // Renderiza espelho "NO AR AGORA"
    if (liveState.screenMode === 'blackout') {
      dom.liveOnAirTitle.textContent = 'Tela Preta (Blackout)';
      dom.liveMirror.innerHTML = `<div class="mirror-blackout">TELA PRETA</div>`;
      dom.liveYtBox.classList.add('hidden');
      dom.liveLyricsBox.classList.add('hidden');
      return;
    }

    if (liveState.screenMode === 'idle' || !block) {
      dom.liveOnAirTitle.textContent = 'Tela de Descanso';
      renderSlideMirror(liveState.idleSettings);
      dom.liveYtBox.classList.add('hidden');
      dom.liveLyricsBox.classList.add('hidden');
      return;
    }

    const def = BLOCK_DEFINITIONS[block.type];
    dom.liveOnAirTitle.textContent = `${def.label}: ${block.title}`;

    if (block.kind === 'local_video') {
      dom.liveLyricsBox.classList.add('hidden');
      if (!block.fileUrl) {
        dom.liveMirror.innerHTML = `<div class="mini-preview-empty"><i data-lucide="file-video"></i><span>Vídeo local não selecionado</span></div>`;
      } else {
        const existingLocalBox = dom.liveMirror.querySelector('.mirror-local-video');
        if (!existingLocalBox || existingLocalBox.dataset.fileUrl !== block.fileUrl) {
          dom.liveMirror.innerHTML = `
            <div class="preview-yt mirror-local-video">
              <video src="${escapeHtml(block.fileUrl)}" muted preload="metadata" style="width:100%;height:100%;object-fit:contain;background:#000"></video>
              <div class="preview-yt-tag">
                <span>NO AR • ${escapeHtml(block.title)}</span>
                <span>Vídeo local</span>
              </div>
            </div>
          `;
          const box = dom.liveMirror.querySelector('.mirror-local-video');
          if (box) box.dataset.fileUrl = block.fileUrl;
        }
      }
      dom.liveYtBox.classList.remove('hidden');
      updateMediaControlsUI();
    } else if (block.kind === 'youtube') {
      dom.liveLyricsBox.classList.add('hidden');
      const thumb = getYouTubeThumb(block.videoId);
      dom.liveMirror.innerHTML = `
        <div class="preview-yt">
          ${thumb
            ? `<img src="${thumb}" alt="No Ar YouTube" />`
            : `<div class="mini-preview-empty"><i data-lucide="video"></i><span>Sem vídeo configurado</span></div>`
          }
          <div class="preview-yt-tag">
            <span>NO AR • ${escapeHtml(block.title)}</span>
            <span>${block.videoId || ''}</span>
          </div>
        </div>
      `;
      dom.liveYtBox.classList.remove('hidden');
      updateMediaControlsUI();
    } else if (block.kind === 'lyrics') {
      if (liveState.lyrics.textCleared) {
        dom.liveOnAirTitle.textContent = `${def.label}: ${block.title} (Só Fundo)`;
      }
      dom.liveYtBox.classList.add('hidden');
      dom.liveLyricsBox.classList.remove('hidden');
      renderLyricsMirror(block);
      renderLyricsControls(block);
    } else {
      dom.liveYtBox.classList.add('hidden');
      dom.liveLyricsBox.classList.add('hidden');
      renderSlideMirror(block);
    }

    refreshIcons();
  }

  function renderSlideMirror(slideData) {
    const s = slideData.style || {};
    const { backgroundCss, overlayAlpha } = resolveSlideBackground(s);

    dom.liveMirror.innerHTML = `
      <div class="preview-slide">
        ${overlayAlpha > 0 ? `<div class="preview-slide-overlay" style="background: rgba(0,0,0,${overlayAlpha})"></div>` : ''}
        <div class="preview-slide-content">
          ${slideData.heading ? `<div class="preview-slide-heading" style="font-size: 16px">${escapeHtml(slideData.heading)}</div>` : ''}
          ${slideData.subheading ? `<div class="preview-slide-sub" style="font-size: 11px">${escapeHtml(slideData.subheading)}</div>` : ''}
          ${slideData.bodyText ? `<div class="preview-slide-body" style="font-size: 9.5px">${escapeHtml(slideData.bodyText)}</div>` : ''}
        </div>
      </div>
    `;

    const slideEl = dom.liveMirror.querySelector('.preview-slide');
    if (slideEl) {
      slideEl.style.background = backgroundCss;
      slideEl.style.backgroundSize = 'cover';
      slideEl.style.backgroundPosition = 'center';
      slideEl.style.backgroundRepeat = 'no-repeat';
      slideEl.style.textAlign = ['left', 'center', 'right'].includes(s.textAlign) ? s.textAlign : 'center';
      slideEl.style.color = s.textColor || '#ffffff';
    }
  }

  function updateMediaControlsUI() {
    const isPlaying = liveState.media.stateName === 'playing';
    const isMuted = Boolean(liveState.media.isMuted);
    let needsIconRefresh = false;

    if (dom.btnYtPlayPause.dataset.playing !== String(isPlaying)) {
      dom.btnYtPlayPause.dataset.playing = String(isPlaying);
      dom.btnYtPlayPause.innerHTML = isPlaying
        ? `<i data-lucide="pause"></i><span>Pausar</span>`
        : `<i data-lucide="play"></i><span>Reproduzir</span>`;
      needsIconRefresh = true;
    }

    if (dom.btnYtMute.dataset.muted !== String(isMuted)) {
      dom.btnYtMute.dataset.muted = String(isMuted);
      dom.btnYtMute.innerHTML = isMuted
        ? `<i data-lucide="volume-x"></i>`
        : `<i data-lucide="volume-2"></i>`;
      needsIconRefresh = true;
    }

    const dur = Math.max(0, liveState.media.duration || 0);
    const cur = Math.min(dur || 99999, Math.max(0, liveState.media.currentTime || 0));

    if (!liveState.isSeekingSlider) {
      dom.ytTimeCurrent.textContent = formatSecondsToClock(cur);
      dom.ytSeekSlider.max = dur > 0 ? Math.floor(dur) : 100;
      dom.ytSeekSlider.value = dur > 0 ? Math.floor(cur) : 0;
    }
    dom.ytTimeTotal.textContent = formatSecondsToClock(dur);

    dom.ytVolumeSlider.value = liveState.media.volume;

    if (liveState.media.errorMsg) {
      dom.ytErrorBanner.textContent = liveState.media.errorMsg;
      dom.ytErrorBanner.classList.remove('hidden');
    } else {
      dom.ytErrorBanner.classList.add('hidden');
    }

    if (needsIconRefresh) {
      refreshIcons();
    }
  }

  // === CRONÔMETRO DO SERMÃO / BLOCO ===
  function renderTimerUI() {
    const rem = liveState.timer.remainingSeconds;
    const isNegative = rem < 0;
    const absSec = Math.abs(rem);
    dom.liveTimerDisplay.textContent = `${isNegative ? '-' : ''}${formatSecondsToClock(absSec)}`;

    dom.liveTimerDisplay.classList.toggle('warning', rem > 0 && rem <= 300);
    dom.liveTimerDisplay.classList.toggle('overtime', rem <= 0);

    dom.btnTimerToggle.innerHTML = liveState.timer.running
      ? `<i data-lucide="pause"></i><span>Pausar</span>`
      : `<i data-lucide="play"></i><span>Iniciar</span>`;
    refreshIcons();
  }

  function setTimerFromMinutes(minutes) {
    stopTimer();
    const sec = Math.max(60, Math.round((minutes || 5) * 60));
    liveState.timer.totalSeconds = sec;
    liveState.timer.remainingSeconds = sec;
    renderTimerUI();
  }

  function startTimer() {
    if (liveState.timer.running) return;
    liveState.timer.running = true;
    liveState.timer.intervalId = setInterval(() => {
      liveState.timer.remainingSeconds -= 1;
      renderTimerUI();
    }, 1000);
    renderTimerUI();
  }

  function stopTimer() {
    liveState.timer.running = false;
    clearInterval(liveState.timer.intervalId);
    liveState.timer.intervalId = null;
    renderTimerUI();
  }

  // === MODAL DE CONFIGURAÇÃO DA TELA DE DESCANSO ===
  function syncIdleModalFields() {
    const idle = liveState.idleSettings;
    const s = idle.style;

    dom.idleHeading.value = idle.heading || '';
    dom.idleSubheading.value = idle.subheading || '';
    dom.idleBodyText.value = idle.bodyText || '';
    dom.idleBgColor.value = s.bgColor || '#000000';
    dom.idleBgUrl.value = s.bgImageUrl || '';
    dom.idleOverlayRange.value = s.overlayOpacity ?? 45;
    dom.idleOverlayLabel.textContent = `${s.overlayOpacity ?? 45}%`;

    dom.idleBgTypeGroup.querySelectorAll('[data-idle-bg]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.idleBg === s.bgType);
    });

    dom.idleColorWrap.classList.toggle('hidden', s.bgType !== 'solid');
    dom.idleGradientWrap.classList.toggle('hidden', s.bgType !== 'gradient');
    dom.idleUrlWrap.classList.toggle('hidden', s.bgType !== 'imageUrl');
    dom.idleUploadWrap.classList.toggle('hidden', s.bgType !== 'imageUpload');
    dom.idleOverlayWrap.classList.toggle('hidden', s.bgType !== 'imageUrl' && s.bgType !== 'imageUpload');

    const hasUpload = Boolean(s.bgImageData && s.bgImageData.startsWith('data:image/'));
    dom.idleUploadThumb.classList.toggle('hidden', !hasUpload);
    dom.btnIdleClearImg.classList.toggle('hidden', !hasUpload);
    if (hasUpload) {
      dom.idleUploadThumb.src = s.bgImageData;
    }

    dom.idleGradientWrap.querySelectorAll('.gradient-swatch').forEach(sw => {
      sw.classList.toggle('active', sw.dataset.idleGradient === s.bgGradient);
    });
  }

  function openIdleModal() {
    syncIdleModalFields();
    dom.idleModal.classList.remove('hidden');
  }

  function closeIdleModal() {
    dom.idleModal.classList.add('hidden');
  }

  // === EVENTOS ===
  function bindLiveEvents() {
    dom.btnOpenProjector.addEventListener('click', openProjectorWindow);
    dom.btnLiveOpenProj.addEventListener('click', openProjectorWindow);
    dom.btnToggleLiveMode.addEventListener('click', () => setLiveMode(!liveState.isLiveMode));

    dom.btnBlackout.addEventListener('click', () => toggleScreenMode('blackout'));
    dom.btnIdle.addEventListener('click', () => toggleScreenMode('idle'));

    dom.btnPrevBlock.addEventListener('click', () => stepBlockLive(-1));
    dom.btnNextBlock.addEventListener('click', () => stepBlockLive(1));

    // Controles de Letras Personalizadas
    dom.lyricsSlidesGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-lyrics-index]');
      if (!btn) return;
      selectLyricsSlide(Number(btn.dataset.lyricsIndex));
    });
    dom.btnLyricsPrev.addEventListener('click', () => stepLyricsSlide(-1));
    dom.btnLyricsNext.addEventListener('click', () => stepLyricsSlide(1));
    dom.btnLyricsClearText.addEventListener('click', toggleLyricsTextCleared);

    // Controles remotos de mídia (YouTube e Vídeo Local)
    dom.btnYtPlayPause.addEventListener('click', () => {
      const action = liveState.media.stateName === 'playing' ? 'pause' : 'play';
      sendMediaCommand(action);
    });

    dom.btnYtRestart.addEventListener('click', () => {
      const block = getLiveBlock();
      const startSec = block?.kind === 'youtube' ? (parseTimeToSeconds(block.startTime) || 0) : 0;
      sendMediaCommand('restart', startSec);
    });

    dom.btnYtMute.addEventListener('click', () => {
      sendMediaCommand(liveState.media.isMuted ? 'unmute' : 'mute');
    });

    dom.ytSeekSlider.addEventListener('pointerdown', () => {
      clearTimeout(seekResetTimer);
      liveState.isSeekingSlider = true;
    });

    dom.ytSeekSlider.addEventListener('input', (e) => {
      if (liveState.isSeekingSlider) {
        dom.ytTimeCurrent.textContent = formatSecondsToClock(e.target.value);
      }
    });

    dom.ytSeekSlider.addEventListener('change', (e) => {
      clearTimeout(seekResetTimer);
      liveState.isSeekingSlider = false;
      sendMediaCommand('seekTo', Number(e.target.value));
    });

    const scheduleSeekFlagReset = () => {
      if (!liveState.isSeekingSlider) return;
      clearTimeout(seekResetTimer);
      seekResetTimer = setTimeout(() => {
        liveState.isSeekingSlider = false;
      }, 150);
    };

    window.addEventListener('pointerup', scheduleSeekFlagReset);
    dom.ytSeekSlider.addEventListener('pointercancel', scheduleSeekFlagReset);

    dom.ytVolumeSlider.addEventListener('input', (e) => {
      sendMediaCommand('setVolume', Number(e.target.value));
    });

    // Cronômetro
    dom.btnTimerToggle.addEventListener('click', () => {
      if (liveState.timer.running) stopTimer();
      else startTimer();
    });

    dom.btnTimerReset.addEventListener('click', () => {
      const block = getLiveBlock();
      setTimerFromMinutes(Number(block?.duration) || 35);
    });

    // Config Tela de Descanso
    dom.btnConfigIdle.addEventListener('click', openIdleModal);
    dom.btnCloseIdleModal.addEventListener('click', closeIdleModal);
    dom.idleModal.addEventListener('click', (e) => {
      if (e.target === dom.idleModal) closeIdleModal();
    });

    dom.idleBgTypeGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-idle-bg]');
      if (!btn) return;
      liveState.idleSettings.style.bgType = btn.dataset.idleBg;
      syncIdleModalFields();
    });

    dom.idleGradientWrap.addEventListener('click', (e) => {
      const sw = e.target.closest('[data-idle-gradient]');
      if (!sw) return;
      liveState.idleSettings.style.bgGradient = sw.dataset.idleGradient;
      syncIdleModalFields();
    });

    dom.idleOverlayRange.addEventListener('input', (e) => {
      liveState.idleSettings.style.overlayOpacity = Number(e.target.value);
      dom.idleOverlayLabel.textContent = `${e.target.value}%`;
    });

    dom.btnIdleChooseImg.addEventListener('click', () => dom.idleUploadInput.click());
    dom.btnIdleClearImg.addEventListener('click', () => {
      liveState.idleSettings.style.bgImageData = '';
      dom.idleUploadInput.value = '';
      syncIdleModalFields();
    });

    dom.idleUploadInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        showToast('Otimizando imagem da tela de descanso...');
        const res = await compressImageFile(file);
        liveState.idleSettings.style.bgType = 'imageUpload';
        liveState.idleSettings.style.bgImageData = res.dataUrl;
        syncIdleModalFields();
        showToast(`Imagem pronta (${res.sizeKB} KB)!`);
      } catch (err) {
        showToast(err.message || 'Erro ao carregar imagem.');
      } finally {
        e.target.value = '';
      }
    });

    dom.btnSaveIdle.addEventListener('click', async () => {
      liveState.idleSettings.heading = dom.idleHeading.value;
      liveState.idleSettings.subheading = dom.idleSubheading.value;
      liveState.idleSettings.bodyText = dom.idleBodyText.value;
      liveState.idleSettings.style.bgColor = dom.idleBgColor.value;
      liveState.idleSettings.style.bgImageUrl = dom.idleBgUrl.value;

      await saveIdleSettings(liveState.idleSettings);
      if (liveState.screenMode === 'idle') {
        pushCurrentScreenToProjector();
        renderLiveConsole();
      }
      closeIdleModal();
      showToast('Tela de descanso salva!');
    });

    // Atalhos de teclado no Modo Ao Vivo
    document.addEventListener('keydown', (e) => {
      if (!liveState.isLiveMode) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('.modal-backdrop:not(.hidden)')) return;
      const activeEl = document.activeElement;
      const tag = activeEl?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || activeEl?.isContentEditable) return;

      const liveKind = getLiveBlock()?.kind;

      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        stepBlockLive(1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        stepBlockLive(-1);
      } else if ((e.key === 'ArrowDown' || e.key === ' ') && liveState.screenMode === 'block' && liveKind === 'lyrics') {
        e.preventDefault();
        stepLyricsSlide(1);
      } else if (e.key === 'ArrowUp' && liveState.screenMode === 'block' && liveKind === 'lyrics') {
        e.preventDefault();
        stepLyricsSlide(-1);
      } else if (e.key.toLowerCase() === 'c' && liveState.screenMode === 'block' && liveKind === 'lyrics') {
        e.preventDefault();
        toggleLyricsTextCleared();
      } else if (e.key === ' ' && liveState.screenMode === 'block' && (liveKind === 'youtube' || liveKind === 'local_video')) {
        e.preventDefault();
        const action = liveState.media.stateName === 'playing' ? 'pause' : 'play';
        sendMediaCommand(action);
      } else if (e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleScreenMode('blackout');
      } else if (e.key.toLowerCase() === 'd') {
        e.preventDefault();
        toggleScreenMode('idle');
      }
    });
  }

  async function initLive() {
    try {
      const savedIdle = await loadIdleSettings();
      if (savedIdle) {
        liveState.idleSettings = savedIdle;
      }
    } catch (err) {
      console.warn('Erro ao carregar tela de descanso:', err);
    }

    bindLiveEvents();
    updateProjectorIndicators();
    renderTimerUI();

    // Ping periódico para detectar se o Monitor 2 ainda está ativo (mesmo após F5 no Monitor 1)
    sync.post('PING');
    heartbeatTimer = setInterval(() => {
      sync.post('PING');
      if (!liveState.projectorConnected) return;

      const windowClosed = Boolean(liveState.projectorWindow && liveState.projectorWindow.closed);
      const timedOut = lastProjectorPongAt > 0 && (Date.now() - lastProjectorPongAt) > 6000;

      if (windowClosed || timedOut) {
        liveState.projectorConnected = false;
        liveState.projectorAudioUnlocked = false;
        liveState.projectorFullscreen = false;
        lastProjectorPongAt = 0;
        updateProjectorIndicators();
      }
    }, 2000);
  }

  return {
    initLive,
    isLiveMode: () => liveState.isLiveMode,
    getLiveBlockId: () => liveState.screenMode === 'block' ? liveState.liveBlockId : null,
    sendBlockLive
  };
}
