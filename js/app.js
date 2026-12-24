import {
  BLOCK_DEFINITIONS,
  TRANSITION_TYPES,
  createBlockInstance,
  extractYouTubeId,
  getYouTubeThumb,
  escapeHtml,
  renderInspectorHtml,
  renderLyricsPillsHtml
} from './blocks.js';
import { initDragAndDrop } from './dragdrop.js';
import {
  saveCurrentSchedule,
  loadCurrentSchedule,
  listTemplates,
  saveTemplate,
  deleteTemplate,
  seedDefaultTemplatesIfNeeded,
  compressImageFile,
  exportScheduleToJsonFile,
  parseImportedScheduleJson,
  sanitizeScheduleForStorage
} from './storage.js';
import { createLiveController } from './live.js';
import { resolveSlideBackground, getLyricsSlidesList } from './sync.js';

// === ESTADO CENTRAL ===
const state = {
  schedule: {
    id: 'default',
    title: 'Culto de Sábado',
    serviceType: 'Culto Divino',
    startTime: '09:00',
    blocks: []
  },
  selectedBlockId: null,
  lyricsPreviewIndex: 0,
  sidebarMode: 'widgets', // 'widgets' | 'inspector'
  inspectorTab: 'content', // 'content' | 'style' | 'advanced'
  widgetSearch: '',
  templateFilter: 'all',
  templates: []
};

let autoSaveTimer = null;
let liveController = null;

// === ELEMENTOS DOM ===
const dom = {
  scheduleTitle: document.getElementById('schedule-title'),
  scheduleType: document.getElementById('schedule-type'),
  scheduleStartTime: document.getElementById('schedule-start-time'),
  scheduleEndTime: document.getElementById('schedule-end-time'),
  autosaveStatus: document.getElementById('autosave-status'),

  btnOpenTemplates: document.getElementById('btn-open-templates'),
  btnImportJson: document.getElementById('btn-import-json'),
  btnExportJson: document.getElementById('btn-export-json'),
  importJsonInput: document.getElementById('import-json-input'),

  btnShowWidgets: document.getElementById('btn-show-widgets'),
  inspectorHeaderBar: document.getElementById('inspector-header-bar'),
  btnBackWidgets: document.getElementById('btn-back-widgets'),
  btnAddFromInspector: document.getElementById('btn-add-from-inspector'),
  inspectorBlockTitle: document.getElementById('inspector-block-title'),

  panelWidgets: document.getElementById('panel-widgets'),
  panelInspector: document.getElementById('panel-inspector'),
  widgetSearch: document.getElementById('widget-search'),
  widgetsYoutube: document.getElementById('widgets-youtube'),
  widgetsSlides: document.getElementById('widgets-slides'),
  widgetsLocal: document.getElementById('widgets-local'),
  inspectorBody: document.getElementById('inspector-body'),

  canvas: document.getElementById('schedule-canvas'),
  emptyState: document.getElementById('empty-state'),
  statTotalBlocks: document.getElementById('stat-total-blocks'),
  statTotalDuration: document.getElementById('stat-total-duration'),
  liveInstructionChip: document.getElementById('live-instruction-chip'),
  builderCanvasActions: document.getElementById('builder-canvas-actions'),

  btnLoadExample: document.getElementById('btn-load-example'),
  btnEmptyExample: document.getElementById('btn-empty-example'),
  btnClearCanvas: document.getElementById('btn-clear-canvas'),

  miniPreview: document.getElementById('mini-preview'),
  previewBadge: document.getElementById('preview-badge'),
  previewMeta: document.getElementById('preview-meta'),
  previewTimeRange: document.getElementById('preview-time-range'),
  previewDuration: document.getElementById('preview-duration'),
  previewNotesBox: document.getElementById('preview-notes-box'),
  previewNotesText: document.getElementById('preview-notes-text'),

  templatesModal: document.getElementById('templates-modal'),
  btnCloseTemplates: document.getElementById('btn-close-templates'),
  templateNameInput: document.getElementById('template-name-input'),
  templateTypeSelect: document.getElementById('template-type-select'),
  btnSaveTemplate: document.getElementById('btn-save-template'),
  templatesFilterBar: document.getElementById('templates-filter-bar'),
  templatesList: document.getElementById('templates-list'),
  btnNewBlankSchedule: document.getElementById('btn-new-blank-schedule'),

  toastContainer: document.getElementById('toast-container')
};

// === AUTOSAVE ===
function setAutosaveBadge(statusText, isSaving = false) {
  if (!dom.autosaveStatus) return;
  dom.autosaveStatus.classList.toggle('saving', isSaving);
  dom.autosaveStatus.innerHTML = `
    <i data-lucide="${isSaving ? 'loader' : 'check-circle-2'}"></i>
    <span>${statusText}</span>
  `;
  refreshIcons();
}

function scheduleAutoSave(immediate = false) {
  clearTimeout(autoSaveTimer);
  setAutosaveBadge('Salvando...', true);

  const runSave = async () => {
    try {
      await saveCurrentSchedule(state.schedule);
      setAutosaveBadge('Salvo');
    } catch (err) {
      console.error('Erro ao salvar no IndexedDB:', err);
      setAutosaveBadge('Erro ao salvar');
    }
  };

  if (immediate) {
    runSave();
  } else {
    autoSaveTimer = setTimeout(runSave, 350);
  }
}

// === CÁLCULO DE HORÁRIOS ===
function parseTimeToMinutes(timeStr) {
  if (!timeStr || !timeStr.includes(':')) return 9 * 60;
  const [h, m] = timeStr.split(':').map(Number);
  return (isNaN(h) ? 9 : h) * 60 + (isNaN(m) ? 0 : m);
}

function formatMinutesToTime(totalMinutes) {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function recalculateTimings() {
  const startMin = parseTimeToMinutes(state.schedule.startTime);
  let cursor = startMin;

  for (const block of state.schedule.blocks) {
    const duration = Math.max(0, Number(block.duration) || 0);
    block._startStr = formatMinutesToTime(cursor);
    cursor += duration;
    block._endStr = formatMinutesToTime(cursor);
  }

  const totalDuration = cursor - startMin;
  dom.scheduleEndTime.textContent = formatMinutesToTime(cursor);
  dom.statTotalBlocks.textContent = state.schedule.blocks.length;
  dom.statTotalDuration.textContent = `${totalDuration} min`;
}

// === UTILITÁRIOS ===
function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}

function showToast(message) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  dom.toastContainer.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}

function getSelectedBlock() {
  return state.schedule.blocks.find(b => b.id === state.selectedBlockId) || null;
}

function syncHeaderInputs() {
  dom.scheduleTitle.value = state.schedule.title || '';
  dom.scheduleType.value = state.schedule.serviceType || 'Culto Divino';
  dom.scheduleStartTime.value = state.schedule.startTime || '09:00';
}

function applyScheduleData(newSchedule) {
  state.schedule = {
    id: newSchedule.id || 'default',
    title: newSchedule.title || 'Culto',
    serviceType: newSchedule.serviceType || 'Culto Divino',
    startTime: newSchedule.startTime || '09:00',
    blocks: newSchedule.blocks || []
  };
  state.selectedBlockId = null;
  state.lyricsPreviewIndex = 0;
  syncHeaderInputs();
  switchSidebarMode('widgets');
  renderCanvas();
  scheduleAutoSave(true);
}

// === RENDERIZAÇÃO DA PALETA DE WIDGETS ===
function renderWidgetsPalette() {
  const query = state.widgetSearch.trim().toLowerCase();
  const defs = Object.values(BLOCK_DEFINITIONS).filter(def =>
    def.label.toLowerCase().includes(query)
  );

  const ytDefs = defs.filter(d => d.category === 'youtube');
  const slideDefs = defs.filter(d => d.category === 'slides');
  const localDefs = defs.filter(d => d.category === 'local');

  const buildTile = (def) => `
    <div class="widget-tile" data-block-type="${def.type}" title="Arraste ou clique para adicionar">
      <div class="widget-tile-icon" style="color: ${def.color}">
        <i data-lucide="${def.icon}"></i>
      </div>
      <div class="widget-tile-label">${def.label}</div>
    </div>
  `;

  dom.widgetsYoutube.innerHTML = ytDefs.map(buildTile).join('');
  dom.widgetsSlides.innerHTML = slideDefs.map(buildTile).join('');
  dom.widgetsLocal.innerHTML = localDefs.map(buildTile).join('');
  refreshIcons();
}

// === RENDERIZAÇÃO DO CANVAS (ROTEIRO) ===
function getBlockSubtitle(block) {
  if (block.kind === 'local_video') {
    return block.fileName ? `Arquivo: ${block.fileName}` : 'Aguardando seleção de vídeo local...';
  }
  if (block.kind === 'youtube') {
    if (block.videoId) {
      const prefix = block.hymnNumber ? `Hino nº ${block.hymnNumber} • ` : '';
      const trim = block.startTime ? ` (início ${block.startTime})` : '';
      return `${prefix}YouTube ID: ${block.videoId}${trim}`;
    }
    return 'Aguardando link do YouTube...';
  }
  if (block.kind === 'lyrics') {
    const slides = getLyricsSlidesList(block);
    if (slides.length === 0) return 'Cole a letra separando estrofes por linha vazia';
    const transOpt = TRANSITION_TYPES.find(t => t.value === (block.style?.transitionType || 'fade'));
    const countLabel = `${slides.length} ${slides.length === 1 ? 'slide' : 'slides'}`;
    const subPrefix = block.subtitle ? `${block.subtitle} • ` : '';
    return `${subPrefix}${countLabel} • ${transOpt ? transOpt.label : 'Crossfade'}`;
  }
  return block.subheading || block.heading || 'Slide de tela';
}

function renderCanvas() {
  recalculateTimings();

  const isLiveMode = liveController?.isLiveMode() || false;
  const liveBlockId = liveController?.getLiveBlockId() || null;

  dom.liveInstructionChip.classList.toggle('hidden', !isLiveMode);
  dom.builderCanvasActions.classList.toggle('hidden', isLiveMode);

  const blocks = state.schedule.blocks;
  const isEmpty = blocks.length === 0;

  dom.canvas.classList.toggle('is-empty', isEmpty);
  dom.emptyState.classList.toggle('hidden', !isEmpty);

  if (isEmpty) {
    dom.canvas.innerHTML = '';
    renderPreview();
    return;
  }

  dom.canvas.innerHTML = blocks.map((block, index) => {
    const def = BLOCK_DEFINITIONS[block.type];
    const isSelected = block.id === state.selectedBlockId;
    const isLiveNow = isLiveMode && block.id === liveBlockId;
    const thumb = block.kind === 'youtube' && block.videoId ? getYouTubeThumb(block.videoId) : '';

    return `
      <div
        class="schedule-block ${isSelected ? 'selected' : ''} ${isLiveNow ? 'is-live-now' : ''}"
        data-block-id="${block.id}"
        style="--block-color: ${def.color}"
      >
        <div class="block-drag-handle" title="Arrastar para reordenar">
          <i data-lucide="grip-vertical"></i>
        </div>

        <div class="block-time-col">
          <span class="block-time-range">${block._startStr} → ${block._endStr}</span>
          <span class="block-duration-tag">${Number(block.duration) || 0} min</span>
        </div>

        <div class="block-icon-box">
          <i data-lucide="${def.icon}"></i>
        </div>

        <div class="block-main">
          <div class="block-top-line">
            <span class="block-type-pill">${def.label}</span>
          </div>
          <div class="block-title">${escapeHtml(block.title || def.label)}</div>
          <div class="block-subtitle">${escapeHtml(getBlockSubtitle(block))}</div>
        </div>

        ${thumb ? `<img class="block-thumb" src="${thumb}" alt="Miniatura" loading="lazy" />` : ''}

        ${isLiveMode ? (
          isLiveNow
            ? `<span class="live-on-air-badge">● NO AR</span>`
            : `<button class="btn btn-primary btn-sm live-send-btn" data-action="go-live">
                 <i data-lucide="play"></i>
                 <span>Projetar</span>
               </button>`
        ) : ''}

        <div class="block-actions">
          <button class="icon-btn" data-action="move-up" ${index === 0 ? 'disabled style="opacity:0.3"' : ''} title="Mover para cima">
            <i data-lucide="chevron-up"></i>
          </button>
          <button class="icon-btn" data-action="move-down" ${index === blocks.length - 1 ? 'disabled style="opacity:0.3"' : ''} title="Mover para baixo">
            <i data-lucide="chevron-down"></i>
          </button>
          <button class="icon-btn" data-action="duplicate" title="Duplicar bloco">
            <i data-lucide="copy"></i>
          </button>
          <button class="icon-btn" data-action="delete" title="Excluir bloco">
            <i data-lucide="trash-2"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');

  refreshIcons();
  renderPreview();
}

function updateLyricsInspectorPills(block) {
  const wrap = document.getElementById('lyrics-pills-wrap');
  if (!wrap || !block || block.kind !== 'lyrics') return;
  const slides = getLyricsSlidesList(block);
  if (state.lyricsPreviewIndex >= slides.length) {
    state.lyricsPreviewIndex = Math.max(0, slides.length - 1);
  }
  wrap.innerHTML = renderLyricsPillsHtml(block, state.lyricsPreviewIndex);
}

function syncTimingsAndCardDom(block) {
  recalculateTimings();

  for (const b of state.schedule.blocks) {
    const el = dom.canvas.querySelector(`[data-block-id="${b.id}"]`);
    if (!el) continue;
    const rangeEl = el.querySelector('.block-time-range');
    const durEl = el.querySelector('.block-duration-tag');
    if (rangeEl) rangeEl.textContent = `${b._startStr} → ${b._endStr}`;
    if (durEl) durEl.textContent = `${Number(b.duration) || 0} min`;
  }

  const cardEl = dom.canvas.querySelector(`[data-block-id="${block.id}"]`);
  if (cardEl) {
    const def = BLOCK_DEFINITIONS[block.type];
    cardEl.querySelector('.block-title').textContent = block.title || def.label;
    cardEl.querySelector('.block-subtitle').textContent = getBlockSubtitle(block);
  }

  if (block.kind === 'lyrics') {
    updateLyricsInspectorPills(block);
  }

  renderPreview();
}

// === RENDERIZAÇÃO DO INSPETOR (LADO ESQUERDO) ===
function switchSidebarMode(mode) {
  state.sidebarMode = mode;
  const isInspector = mode === 'inspector' && Boolean(getSelectedBlock());

  dom.btnShowWidgets.classList.toggle('hidden', isInspector);
  dom.inspectorHeaderBar.classList.toggle('hidden', !isInspector);
  dom.panelWidgets.classList.toggle('hidden', isInspector);
  dom.panelInspector.classList.toggle('hidden', !isInspector);

  if (isInspector) {
    renderInspector();
  }
}

function renderInspector() {
  const block = getSelectedBlock();
  if (!block) {
    switchSidebarMode('widgets');
    return;
  }

  const def = BLOCK_DEFINITIONS[block.type];
  dom.inspectorBlockTitle.textContent = `Editar: ${def.label}`;

  document.querySelectorAll('.inspector-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === state.inspectorTab);
  });

  dom.inspectorBody.innerHTML = renderInspectorHtml(block, state.inspectorTab, {
    lyricsPreviewIndex: state.lyricsPreviewIndex
  });
  refreshIcons();
}

// === RENDERIZAÇÃO DA PRÉVIA 16:9 (LADO DIREITO - MODO EDIÇÃO) ===
function renderPreview() {
  const block = getSelectedBlock();

  if (!block) {
    dom.previewBadge.textContent = 'Nenhum bloco';
    dom.previewMeta.classList.add('hidden');
    dom.miniPreview.innerHTML = `
      <div class="mini-preview-empty">
        <i data-lucide="monitor"></i>
        <span>Selecione um bloco no roteiro para visualizar como ele ficará no telão.</span>
      </div>
    `;
    refreshIcons();
    return;
  }

  const def = BLOCK_DEFINITIONS[block.type];
  dom.previewBadge.textContent = def.label;
  dom.previewMeta.classList.remove('hidden');
  dom.previewTimeRange.textContent = `${block._startStr || '--:--'} → ${block._endStr || '--:--'}`;
  dom.previewDuration.textContent = `${Number(block.duration) || 0} min`;

  if (block.notes && block.notes.trim()) {
    dom.previewNotesBox.classList.remove('hidden');
    dom.previewNotesText.textContent = block.notes;
  } else {
    dom.previewNotesBox.classList.add('hidden');
  }

  if (block.kind === 'local_video') {
    if (!block.fileUrl) {
      dom.miniPreview.innerHTML = `<div class="mini-preview-empty"><i data-lucide="file-video"></i><span>Selecione um vídeo do computador no painel de edição.</span></div>`;
      refreshIcons();
      return;
    }

    const existingLocalBox = dom.miniPreview.querySelector('.preview-local-video');
    if (existingLocalBox && existingLocalBox.dataset.fileUrl === block.fileUrl) {
      const titleEl = existingLocalBox.querySelector('[data-preview-title]');
      const fileEl = existingLocalBox.querySelector('[data-preview-file]');
      if (titleEl) titleEl.textContent = block.title || '';
      if (fileEl) fileEl.textContent = `Vídeo local • ${block.fileName || ''}`;
      return;
    }

    dom.miniPreview.innerHTML = `
      <div class="preview-yt preview-local-video">
        <video src="${escapeHtml(block.fileUrl)}" muted preload="metadata" style="width:100%;height:100%;object-fit:contain;background:#000"></video>
        <div class="preview-yt-tag">
          <span data-preview-title>${escapeHtml(block.title)}</span>
          <span data-preview-file>Vídeo local • ${escapeHtml(block.fileName || '')}</span>
        </div>
      </div>
    `;
    const localBox = dom.miniPreview.querySelector('.preview-local-video');
    if (localBox) localBox.dataset.fileUrl = block.fileUrl;
    return;
  }

  if (block.kind === 'youtube') {
    const thumb = getYouTubeThumb(block.videoId);
    dom.miniPreview.innerHTML = `
      <div class="preview-yt">
        ${thumb
          ? `<img src="${thumb}" alt="YouTube Preview" />`
          : `<div class="mini-preview-empty"><i data-lucide="video"></i><span>Cole o link do YouTube para ver a prévia</span></div>`
        }
        ${thumb ? `<div class="preview-yt-play"><i data-lucide="play"></i></div>` : ''}
        <div class="preview-yt-tag">
          <span>${escapeHtml(block.title)}</span>
          <span>${block.startTime ? `Início ${escapeHtml(block.startTime)}` : 'YouTube'}</span>
        </div>
      </div>
    `;
    refreshIcons();
    return;
  }

  if (block.kind === 'lyrics') {
    const s = block.style || {};
    const { backgroundCss, overlayAlpha } = resolveSlideBackground(s);
    const slides = getLyricsSlidesList(block);
    const safeIdx = Math.max(0, Math.min(slides.length - 1, state.lyricsPreviewIndex));
    const currentSlide = slides[safeIdx] || null;

    if (slides.length > 0) {
      dom.previewBadge.textContent = `${def.label} • ${safeIdx + 1}/${slides.length}`;
    }

    const lyricsFontSizes = {
      small: '11px',
      medium: '13.5px',
      large: '16px'
    }[s.fontSize || 'medium'] || '13.5px';

    const titleFontSizes = {
      small: { h: '14px', sub: '10px' },
      medium: { h: '17px', sub: '11.5px' },
      large: { h: '20px', sub: '13px' }
    }[s.fontSize || 'medium'] || { h: '17px', sub: '11.5px' };

    const extraClasses = [
      s.uppercase ? 'is-uppercase' : '',
      s.strongShadow !== false ? 'has-strong-shadow' : ''
    ].filter(Boolean).join(' ');

    dom.miniPreview.innerHTML = `
      <div class="preview-slide">
        ${overlayAlpha > 0 ? `<div class="preview-slide-overlay" style="background: rgba(0,0,0,${overlayAlpha})"></div>` : ''}
        <div class="preview-slide-content">
          ${!currentSlide
            ? `<div class="preview-slide-sub" style="opacity:0.65;font-size:11px">Digite a letra à esquerda para visualizar</div>`
            : currentSlide.isTitle
              ? `
                <div class="preview-slide-heading ${extraClasses}" style="font-size: ${titleFontSizes.h}">${escapeHtml(currentSlide.heading)}</div>
                ${currentSlide.subheading ? `<div class="preview-slide-sub ${extraClasses}" style="font-size: ${titleFontSizes.sub}">${escapeHtml(currentSlide.subheading)}</div>` : ''}
              `
              : `<div class="preview-lyrics-text ${extraClasses}" style="font-size: ${lyricsFontSizes}">${escapeHtml(currentSlide.text)}</div>`
          }
        </div>
      </div>
    `;

    const slideEl = dom.miniPreview.querySelector('.preview-slide');
    if (slideEl) {
      slideEl.style.background = backgroundCss;
      slideEl.style.backgroundSize = 'cover';
      slideEl.style.backgroundPosition = 'center';
      slideEl.style.backgroundRepeat = 'no-repeat';
      slideEl.style.textAlign = ['left', 'center', 'right'].includes(s.textAlign) ? s.textAlign : 'center';
      slideEl.style.color = s.textColor || '#ffffff';
    }
    return;
  }

  const s = block.style || {};
  const { backgroundCss, overlayAlpha } = resolveSlideBackground(s);

  const fontSizes = {
    small: { h: '14px', sub: '10px', body: '9px' },
    medium: { h: '18px', sub: '12px', body: '10px' },
    large: { h: '22px', sub: '14px', body: '11.5px' }
  }[s.fontSize || 'medium'] || { h: '18px', sub: '12px', body: '10px' };

  dom.miniPreview.innerHTML = `
    <div class="preview-slide">
      ${overlayAlpha > 0 ? `<div class="preview-slide-overlay" style="background: rgba(0,0,0,${overlayAlpha})"></div>` : ''}
      <div class="preview-slide-content">
        ${block.heading ? `<div class="preview-slide-heading" style="font-size: ${fontSizes.h}">${escapeHtml(block.heading)}</div>` : ''}
        ${block.subheading ? `<div class="preview-slide-sub" style="font-size: ${fontSizes.sub}">${escapeHtml(block.subheading)}</div>` : ''}
        ${block.bodyText ? `<div class="preview-slide-body" style="font-size: ${fontSizes.body}">${escapeHtml(block.bodyText)}</div>` : ''}
      </div>
    </div>
  `;

  const slideEl = dom.miniPreview.querySelector('.preview-slide');
  if (slideEl) {
    slideEl.style.background = backgroundCss;
    slideEl.style.backgroundSize = 'cover';
    slideEl.style.backgroundPosition = 'center';
    slideEl.style.backgroundRepeat = 'no-repeat';
    slideEl.style.textAlign = ['left', 'center', 'right'].includes(s.textAlign) ? s.textAlign : 'center';
    slideEl.style.color = s.textColor || '#ffffff';
  }
}

// === AÇÕES DE MANIPULAÇÃO DOS BLOCOS ===
function selectBlock(blockId) {
  if (state.selectedBlockId !== blockId) {
    state.lyricsPreviewIndex = 0;
  }
  state.selectedBlockId = blockId;
  renderCanvas();
  if (!liveController?.isLiveMode()) {
    switchSidebarMode('inspector');
  }
}

function addBlock(type, insertIndex = null) {
  if (liveController?.isLiveMode()) return;
  const block = createBlockInstance(type);
  if (insertIndex === null || insertIndex >= state.schedule.blocks.length) {
    state.schedule.blocks.push(block);
  } else {
    state.schedule.blocks.splice(insertIndex, 0, block);
  }
  selectBlock(block.id);
  scheduleAutoSave(true);
}

function duplicateBlock(blockId) {
  const index = state.schedule.blocks.findIndex(b => b.id === blockId);
  if (index === -1) return;
  const original = state.schedule.blocks[index];
  const copy = JSON.parse(JSON.stringify(original));
  copy.id = createBlockInstance(original.type).id;
  copy.title = `${original.title} (Cópia)`;
  state.schedule.blocks.splice(index + 1, 0, copy);
  selectBlock(copy.id);
  scheduleAutoSave(true);
  showToast('Bloco duplicado!');
}

function deleteBlock(blockId) {
  const index = state.schedule.blocks.findIndex(b => b.id === blockId);
  if (index === -1) return;
  state.schedule.blocks.splice(index, 1);

  if (state.selectedBlockId === blockId) {
    state.selectedBlockId = null;
    state.lyricsPreviewIndex = 0;
    switchSidebarMode('widgets');
  }
  renderCanvas();
  scheduleAutoSave(true);
}

function moveBlock(blockId, direction) {
  const index = state.schedule.blocks.findIndex(b => b.id === blockId);
  const newIndex = index + direction;
  if (index === -1 || newIndex < 0 || newIndex >= state.schedule.blocks.length) return;

  const [moved] = state.schedule.blocks.splice(index, 1);
  state.schedule.blocks.splice(newIndex, 0, moved);
  renderCanvas();
  scheduleAutoSave(true);
}

function loadExampleSchedule() {
  if (state.schedule.blocks.length > 0 && !window.confirm('Substituir a programação atual pelo culto de exemplo?')) {
    return;
  }

  const b1 = createBlockInstance('slide_notice');
  b1.title = 'Boas-vindas e Abertura';
  b1.duration = 5;

  const b2 = createBlockInstance('slide_lyrics');
  b2.title = 'Louvor — Santo, Santo, Santo';
  b2.subtitle = 'Hinário Adventista • Nº 001';
  b2.showTitleSlide = true;
  b2.duration = 5;

  const b3 = createBlockInstance('yt_provai');
  b3.title = 'Provai e Vede (Mordomia)';
  b3.duration = 5;

  const b4 = createBlockInstance('yt_hymn');
  b4.title = 'Hino Inicial — Mais Perto Quero Estar';
  b4.hymnNumber = '234';
  b4.duration = 4;

  const b5 = createBlockInstance('slide_prayer');
  b5.title = 'Oração Intercessora';
  b5.duration = 5;

  const b6 = createBlockInstance('slide_message');
  b6.title = 'Sermão da Manhã';
  b6.subheading = 'Pr. João Silva • A Esperança Viva';
  b6.bodyText = '1 Pedro 1:3-5';
  b6.duration = 35;

  applyScheduleData({
    title: 'Culto Divino — Sábado',
    serviceType: 'Culto Divino',
    startTime: '09:00',
    blocks: [b1, b2, b3, b4, b5, b6]
  });
  selectBlock(b2.id);
  showToast('Culto de exemplo carregado!');
}

// === MODAL DE MODELOS ===
async function openTemplatesModal() {
  if (liveController?.isLiveMode()) {
    showToast('Saia do Modo Ao Vivo para alterar modelos.');
    return;
  }
  dom.templateNameInput.value = state.schedule.title ? `${state.schedule.title} (Modelo)` : '';
  dom.templateTypeSelect.value = state.schedule.serviceType || 'Culto Divino';
  dom.templatesModal.classList.remove('hidden');
  await refreshTemplatesList();
}

function closeTemplatesModal() {
  dom.templatesModal.classList.add('hidden');
}

async function refreshTemplatesList() {
  try {
    state.templates = await listTemplates();
    renderTemplatesList();
  } catch (err) {
    console.error(err);
    showToast('Erro ao carregar modelos salvos.');
  }
}

function renderTemplatesList() {
  const filtered = state.templateFilter === 'all'
    ? state.templates
    : state.templates.filter(t => t.serviceType === state.templateFilter);

  if (filtered.length === 0) {
    dom.templatesList.innerHTML = `
      <div class="templates-empty">
        Nenhum modelo encontrado para esta categoria. Monte uma programação e clique em "Salvar Modelo" acima!
      </div>
    `;
    return;
  }

  dom.templatesList.innerHTML = filtered.map(tpl => {
    const blocks = tpl.schedule?.blocks || [];
    const totalMin = blocks.reduce((acc, b) => acc + (Number(b.duration) || 0), 0);
    const dateFmt = tpl.updatedAt ? new Date(tpl.updatedAt).toLocaleDateString('pt-BR') : '';

    return `
      <div class="template-card" data-template-id="${tpl.id}">
        <div class="template-card-info">
          <div class="template-card-top">
            <span class="template-card-name">${escapeHtml(tpl.name)}</span>
            <span class="template-type-badge">${escapeHtml(tpl.serviceType)}</span>
          </div>
          <div class="template-card-meta">
            Início ${escapeHtml(tpl.schedule?.startTime || '09:00')} • ${blocks.length} blocos • ${totalMin} min ${dateFmt ? `• Salvo em ${dateFmt}` : ''}
          </div>
        </div>
        <div class="template-card-actions">
          <button class="btn btn-primary btn-sm" data-tpl-action="load">Usar Modelo</button>
          <button class="btn btn-ghost-danger btn-sm" data-tpl-action="delete" title="Excluir modelo">
            <i data-lucide="trash-2"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');

  refreshIcons();
}

// === EVENT LISTENERS ===
function bindEvents() {
  dom.scheduleTitle.addEventListener('input', (e) => {
    state.schedule.title = e.target.value;
    scheduleAutoSave();
  });

  dom.scheduleType.addEventListener('change', (e) => {
    state.schedule.serviceType = e.target.value;
    scheduleAutoSave(true);
  });

  dom.scheduleStartTime.addEventListener('change', (e) => {
    state.schedule.startTime = e.target.value || '09:00';
    renderCanvas();
    scheduleAutoSave(true);
  });

  dom.widgetSearch.addEventListener('input', (e) => {
    state.widgetSearch = e.target.value;
    renderWidgetsPalette();
  });

  [dom.widgetsYoutube, dom.widgetsSlides, dom.widgetsLocal].forEach(container => {
    container.addEventListener('click', (e) => {
      const tile = e.target.closest('.widget-tile');
      if (!tile) return;
      addBlock(tile.dataset.blockType);
    });
  });

  dom.btnBackWidgets.addEventListener('click', () => switchSidebarMode('widgets'));
  dom.btnAddFromInspector.addEventListener('click', () => switchSidebarMode('widgets'));

  document.querySelectorAll('.inspector-tab').forEach(tabBtn => {
    tabBtn.addEventListener('click', () => {
      state.inspectorTab = tabBtn.dataset.tab;
      renderInspector();
    });
  });

  dom.inspectorBody.addEventListener('input', (e) => {
    const block = getSelectedBlock();
    if (!block) return;

    const field = e.target.dataset.field;
    const styleField = e.target.dataset.styleField;

    if (field) {
      if (e.target.type === 'checkbox') {
        block[field] = e.target.checked;
      } else if (field === 'duration') {
        block.duration = Math.max(0, Number(e.target.value) || 0);
      } else {
        block[field] = e.target.value;
      }

      if (field === 'youtubeUrl') {
        const oldId = block.videoId;
        block.videoId = extractYouTubeId(block.youtubeUrl);

        const indicator = document.getElementById('yt-status-indicator');
        if (indicator) {
          indicator.className = `yt-status-box ${block.videoId ? '' : 'invalid'}`;
          indicator.innerHTML = `
            <i data-lucide="${block.videoId ? 'check-circle-2' : 'alert-circle'}"></i>
            <span>${block.videoId ? `Vídeo pronto (ID: ${block.videoId})` : 'Cole um link válido do YouTube'}</span>
          `;
          refreshIcons();
        }
        if (oldId !== block.videoId) {
          renderCanvas();
          scheduleAutoSave();
          return;
        }
      }

      syncTimingsAndCardDom(block);
      scheduleAutoSave();
    }

    if (styleField && block.style) {
      block.style[styleField] = e.target.type === 'checkbox'
        ? e.target.checked
        : (styleField === 'transitionDuration' ? Number(e.target.value) : e.target.value);

      if (e.target.type === 'color') {
        const label = e.target.nextElementSibling;
        if (label) label.textContent = e.target.value;
      }
      if (styleField === 'overlayOpacity') {
        const label = e.target.previousElementSibling?.querySelector('span:last-child');
        if (label) label.textContent = `${e.target.value}%`;
      }
      if (styleField === 'transitionType') {
        syncTimingsAndCardDom(block);
      } else {
        renderPreview();
      }
      scheduleAutoSave();
    }
  });

  dom.inspectorBody.addEventListener('change', async (e) => {
    if (e.target.id !== 'bg-image-upload-input') return;
    const file = e.target.files?.[0];
    const block = getSelectedBlock();
    if (!file || !block || !block.style) return;

    try {
      showToast('Otimizando imagem...');
      const result = await compressImageFile(file);
      block.style.bgType = 'imageUpload';
      block.style.bgImageData = result.dataUrl;
      renderInspector();
      renderPreview();
      scheduleAutoSave(true);
      showToast(`Imagem aplicada (${result.width}x${result.height}, ${result.sizeKB} KB)!`);
    } catch (err) {
      e.target.value = '';
      showToast(err.message || 'Erro ao carregar imagem.');
    }
  });

  dom.inspectorBody.addEventListener('change', async (e) => {
    if (e.target.id !== 'local-video-upload-input') return;
    const file = e.target.files?.[0];
    const block = getSelectedBlock();
    if (!file || !block || block.kind !== 'local_video') return;
    const allowed = /\.(mp4|webm|ogv|mov|m4v)$/i.test(file.name);
    if (!file.type.startsWith('video/') && !allowed) {
      e.target.value = '';
      showToast('Formato não reconhecido. Use MP4, WebM, OGV ou MOV.');
      return;
    }
    try {
      showToast('Copiando vídeo para o sistema...');
      const response = await fetch(`/api/upload?name=${encodeURIComponent(file.name)}`, {
        method: 'POST',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file
      });
      if (!response.ok) throw new Error(await response.text() || 'Falha ao enviar o vídeo.');
      const result = await response.json();
      block.fileName = result.name;
      block.fileUrl = result.url;
      renderInspector();
      renderCanvas();
      scheduleAutoSave(true);
      showToast('Vídeo local adicionado ao roteiro!');
    } catch (err) {
      e.target.value = '';
      console.error(err);
      showToast(err.message || 'Não foi possível copiar o vídeo.');
    }
  });

  dom.inspectorBody.addEventListener('click', (e) => {
    const styleBtn = e.target.closest('[data-style-action]');
    if (styleBtn) {
      const block = getSelectedBlock();
      if (!block || !block.style) return;

      block.style[styleBtn.dataset.styleAction] = styleBtn.dataset.value;
      renderInspector();
      renderPreview();
      scheduleAutoSave(true);
      return;
    }

    const actionEl = e.target.closest('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;

    if (action === 'trigger-bg-upload') {
      document.getElementById('bg-image-upload-input')?.click();
    } else if (action === 'clear-bg-upload') {
      const block = getSelectedBlock();
      if (!block || !block.style) return;
      block.style.bgImageData = '';
      renderInspector();
      renderPreview();
      scheduleAutoSave(true);
    } else if (action === 'preview-lyrics-slide') {
      state.lyricsPreviewIndex = Number(actionEl.dataset.slideIndex) || 0;
      const block = getSelectedBlock();
      if (block && block.kind === 'lyrics') {
        updateLyricsInspectorPills(block);
        renderPreview();
      }
    }
  });

  // Cliques no Canvas (Modo Edição vs Modo Ao Vivo)
  dom.canvas.addEventListener('click', (e) => {
    const card = e.target.closest('.schedule-block');
    if (!card) return;
    const blockId = card.dataset.blockId;

    const actionBtn = e.target.closest('[data-action]');
    if (actionBtn) {
      e.stopPropagation();
      const action = actionBtn.dataset.action;
      if (action === 'go-live') {
        liveController?.sendBlockLive(blockId);
        return;
      }
      if (liveController?.isLiveMode()) return;

      if (action === 'duplicate') duplicateBlock(blockId);
      if (action === 'delete') deleteBlock(blockId);
      if (action === 'move-up') moveBlock(blockId, -1);
      if (action === 'move-down') moveBlock(blockId, 1);
      return;
    }

    selectBlock(blockId);
  });

  // Duplo clique no bloco durante o Modo Ao Vivo já projeta imediatamente
  dom.canvas.addEventListener('dblclick', (e) => {
    if (!liveController?.isLiveMode()) return;
    const card = e.target.closest('.schedule-block');
    if (!card) return;
    liveController.sendBlockLive(card.dataset.blockId);
  });

  dom.btnLoadExample.addEventListener('click', loadExampleSchedule);
  dom.btnEmptyExample.addEventListener('click', loadExampleSchedule);

  dom.btnClearCanvas.addEventListener('click', () => {
    if (state.schedule.blocks.length === 0) return;
    if (!window.confirm('Tem certeza que deseja limpar todos os blocos do roteiro atual?')) return;
    state.schedule.blocks = [];
    state.selectedBlockId = null;
    state.lyricsPreviewIndex = 0;
    switchSidebarMode('widgets');
    renderCanvas();
    scheduleAutoSave(true);
    showToast('Roteiro limpo.');
  });

  // === MODELOS ===
  dom.btnOpenTemplates.addEventListener('click', openTemplatesModal);
  dom.btnCloseTemplates.addEventListener('click', closeTemplatesModal);
  dom.templatesModal.addEventListener('click', (e) => {
    if (e.target === dom.templatesModal) closeTemplatesModal();
  });

  dom.btnSaveTemplate.addEventListener('click', async () => {
    if (state.schedule.blocks.length === 0) {
      showToast('Adicione pelo menos 1 bloco antes de salvar como modelo.');
      return;
    }
    const name = dom.templateNameInput.value.trim() || state.schedule.title || 'Novo Modelo';
    const serviceType = dom.templateTypeSelect.value;

    try {
      await saveTemplate({ name, serviceType, schedule: state.schedule });
      dom.templateNameInput.value = '';
      await refreshTemplatesList();
      showToast(`Modelo "${name}" salvo!`);
    } catch (err) {
      console.error(err);
      showToast('Erro ao salvar modelo.');
    }
  });

  dom.templatesFilterBar.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-filter-type]');
    if (!chip) return;
    state.templateFilter = chip.dataset.filterType;
    dom.templatesFilterBar.querySelectorAll('.filter-chip').forEach(c => {
      c.classList.toggle('active', c === chip);
    });
    renderTemplatesList();
  });

  dom.templatesList.addEventListener('click', async (e) => {
    const card = e.target.closest('.template-card');
    if (!card) return;
    const tplId = card.dataset.templateId;
    const tpl = state.templates.find(t => t.id === tplId);
    if (!tpl) return;

    const btn = e.target.closest('[data-tpl-action]');
    if (!btn) return;

    if (btn.dataset.tplAction === 'load') {
      if (state.schedule.blocks.length > 0 && !window.confirm(`Carregar o modelo "${tpl.name}" substituirá a programação atual. Continuar?`)) {
        return;
      }
      const cloned = sanitizeScheduleForStorage(tpl.schedule);
      cloned.blocks = cloned.blocks.map(b => ({
        ...b,
        id: createBlockInstance(b.type).id
      }));
      applyScheduleData(cloned);
      closeTemplatesModal();
      showToast(`Modelo "${tpl.name}" carregado!`);
    } else if (btn.dataset.tplAction === 'delete') {
      if (!window.confirm(`Excluir o modelo "${tpl.name}"?`)) return;
      await deleteTemplate(tplId);
      await refreshTemplatesList();
      showToast('Modelo excluído.');
    }
  });

  dom.btnNewBlankSchedule.addEventListener('click', () => {
    if (state.schedule.blocks.length > 0 && !window.confirm('Criar uma nova programação em branco substituirá a atual. Continuar?')) {
      return;
    }
    applyScheduleData({
      title: 'Novo Culto',
      serviceType: 'Culto Divino',
      startTime: '09:00',
      blocks: []
    });
    closeTemplatesModal();
    showToast('Nova programação iniciada.');
  });

  // === EXPORTAR / IMPORTAR JSON ===
  dom.btnExportJson.addEventListener('click', () => {
    if (state.schedule.blocks.length === 0) {
      showToast('Adicione blocos antes de exportar a programação.');
      return;
    }
    const filename = exportScheduleToJsonFile(state.schedule);
    showToast(`Exportado: ${filename}`);
  });

  dom.btnImportJson.addEventListener('click', () => {
    if (liveController?.isLiveMode()) {
      showToast('Saia do Modo Ao Vivo para importar um arquivo.');
      return;
    }
    dom.importJsonInput.value = '';
    dom.importJsonInput.click();
  });

  dom.importJsonInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const importedSchedule = parseImportedScheduleJson(text);

      if (state.schedule.blocks.length > 0 && !window.confirm(`Importar "${importedSchedule.title}" substituirá a programação atual. Continuar?`)) {
        return;
      }
      applyScheduleData(importedSchedule);
      showToast(`Programação "${importedSchedule.title}" importada!`);
    } catch (err) {
      showToast(err.message || 'Erro ao importar arquivo JSON.');
    }
  });
}

// === INICIALIZAÇÃO ===
async function init() {
  renderWidgetsPalette();

  liveController = createLiveController({
    getState: () => state,
    onStateChange: () => renderCanvas(),
    onSelectBlock: (id) => {
      state.selectedBlockId = id;
    },
    showToast,
    refreshIcons
  });

  bindEvents();

  initDragAndDrop({
    youtubePaletteEl: dom.widgetsYoutube,
    slidesPaletteEl: dom.widgetsSlides,
    localPaletteEl: dom.widgetsLocal,
    canvasEl: dom.canvas,
    onAddBlockFromPalette: (type, index) => addBlock(type, index),
    onReorderBlocks: (oldIdx, newIdx) => {
      const [moved] = state.schedule.blocks.splice(oldIdx, 1);
      state.schedule.blocks.splice(newIdx, 0, moved);
      renderCanvas();
      scheduleAutoSave(true);
    }
  });

  try {
    await seedDefaultTemplatesIfNeeded();
    const saved = await loadCurrentSchedule();
    if (saved && Array.isArray(saved.blocks)) {
      state.schedule = {
        id: saved.id || 'default',
        title: saved.title || 'Culto de Sábado',
        serviceType: saved.serviceType || 'Culto Divino',
        startTime: saved.startTime || '09:00',
        blocks: saved.blocks
      };
      syncHeaderInputs();
      setAutosaveBadge('Salvo');
    }
  } catch (err) {
    console.warn('Falha ao inicializar IndexedDB:', err);
    setAutosaveBadge('Memória temporária');
  }

  await liveController.initLive();
  renderCanvas();
  refreshIcons();
}

init();
