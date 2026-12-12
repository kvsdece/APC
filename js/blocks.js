import { getLyricsSlidesList } from './sync.js';

export const GRADIENT_PRESETS = [
  { id: 'night', label: 'Noite Serena', css: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)' },
  { id: 'royal', label: 'Azul Real', css: 'linear-gradient(135deg, #0c1445 0%, #1d4ed8 100%)' },
  { id: 'aurora', label: 'Esmeralda', css: 'linear-gradient(135deg, #064e3b 0%, #0f766e 100%)' },
  { id: 'warm', label: 'Pôr do Sol', css: 'linear-gradient(135deg, #451a03 0%, #b45309 100%)' },
  { id: 'crimson', label: 'Vinho', css: 'linear-gradient(135deg, #4c0519 0%, #9f1239 100%)' },
  { id: 'violet', label: 'Púrpura', css: 'linear-gradient(135deg, #2e1065 0%, #6d28d9 100%)' },
  { id: 'slate', label: 'Grafite', css: 'linear-gradient(135deg, #18181b 0%, #3f3f46 100%)' },
  { id: 'pure-black', label: 'Preto Puro', css: '#000000' }
];

export const TRANSITION_TYPES = [
  { value: 'fade', label: 'Crossfade (Suave)' },
  { value: 'slide-up', label: 'Deslizar de Baixo' },
  { value: 'slide-left', label: 'Deslizar Lateral' },
  { value: 'zoom', label: 'Zoom Suave' },
  { value: 'none', label: 'Corte Seco' }
];

export const BLOCK_DEFINITIONS = {
  yt_music: {
    type: 'yt_music',
    category: 'youtube',
    kind: 'youtube',
    label: 'Música com Letra',
    icon: 'music',
    color: 'var(--color-yt-music)',
    defaultDuration: 4,
    defaultTitle: 'Louvor Congregacional'
  },
  yt_hymn: {
    type: 'yt_hymn',
    category: 'youtube',
    kind: 'youtube',
    label: 'Hinário',
    icon: 'book-open',
    color: 'var(--color-yt-hymn)',
    defaultDuration: 4,
    defaultTitle: 'Hino do Hinário'
  },
  yt_provai: {
    type: 'yt_provai',
    category: 'youtube',
    kind: 'youtube',
    label: 'Provai e Vede',
    icon: 'tv',
    color: 'var(--color-yt-provai)',
    defaultDuration: 5,
    defaultTitle: 'Provai e Vede'
  },
  yt_video: {
    type: 'yt_video',
    category: 'youtube',
    kind: 'youtube',
    label: 'Vídeo Geral',
    icon: 'video',
    color: 'var(--color-yt-video)',
    defaultDuration: 3,
    defaultTitle: 'Vídeo Especial'
  },
  local_video: {
    type: 'local_video',
    category: 'local',
    kind: 'local_video',
    label: 'Vídeo Local',
    icon: 'file-video',
    color: 'var(--color-yt-video)',
    defaultDuration: 5,
    defaultTitle: 'Vídeo do Computador'
  },
  slide_lyrics: {
    type: 'slide_lyrics',
    category: 'slides',
    kind: 'lyrics',
    label: 'Letra Personalizada',
    icon: 'align-center',
    color: 'var(--color-slide-lyrics)',
    defaultDuration: 4,
    defaultTitle: 'Louvor com Letra'
  },
  slide_prayer: {
    type: 'slide_prayer',
    category: 'slides',
    kind: 'slide',
    label: 'Momento de Oração',
    icon: 'heart',
    color: 'var(--color-slide-prayer)',
    defaultDuration: 5,
    defaultTitle: 'Momento de Oração'
  },
  slide_message: {
    type: 'slide_message',
    category: 'slides',
    kind: 'slide',
    label: 'Mensagem / Sermão',
    icon: 'mic',
    color: 'var(--color-slide-message)',
    defaultDuration: 35,
    defaultTitle: 'Mensagem Bíblica'
  },
  slide_notice: {
    type: 'slide_notice',
    category: 'slides',
    kind: 'slide',
    label: 'Boas-vindas / Aviso',
    icon: 'megaphone',
    color: 'var(--color-slide-notice)',
    defaultDuration: 5,
    defaultTitle: 'Boas-vindas e Avisos'
  }
};

export function generateId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'blk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
}

export function extractYouTubeId(urlOrId) {
  if (!urlOrId) return '';
  const trimmed = urlOrId.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;

  const regex = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?|shorts|live)\/|.*[?&]v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
  const match = trimmed.match(regex);
  return match ? match[1] : '';
}

export function getYouTubeThumb(videoId) {
  return videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : '';
}

export function escapeHtml(str = '') {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function createBlockInstance(type) {
  const def = BLOCK_DEFINITIONS[type];
  if (!def) throw new Error(`Tipo de bloco desconhecido: ${type}`);

  const base = {
    id: generateId(),
    type: def.type,
    kind: def.kind,
    title: def.defaultTitle,
    duration: def.defaultDuration,
    notes: ''
  };

  if (def.kind === 'local_video') {
    return { ...base, fileName: '', fileUrl: '', autoPlay: true };
  }

  if (def.kind === 'youtube') {
    return {
      ...base,
      hymnNumber: '',
      youtubeUrl: '',
      videoId: '',
      startTime: '',
      endTime: '',
      autoPlay: true
    };
  }

  if (def.kind === 'lyrics') {
    return {
      ...base,
      subtitle: '',
      showTitleSlide: false,
      lyricsText:
        'Santo, Santo, Santo!\nDeus Onipotente!\nCedo de manhã cantaremos Teu louvor\n\nSanto, Santo, Santo!\nJusto e compassivo!\nÉs Deus Triúno, excelso Criador',
      style: {
        bgType: 'gradient',
        bgColor: '#000000',
        bgGradient: GRADIENT_PRESETS[2].css,
        bgImageUrl: '',
        bgImageData: '',
        overlayOpacity: 50,
        textColor: '#ffffff',
        fontSize: 'medium',
        textAlign: 'center',
        uppercase: false,
        strongShadow: true,
        transitionType: 'fade',
        transitionDuration: 450
      }
    };
  }

  const slideDefaults = {
    slide_prayer: {
      heading: 'Momento de Oração',
      subheading: 'Unamos nossos corações em oração',
      bodyText: '“Orai sem cessar.” — 1 Tessalonicenses 5:17',
      showTimer: false,
      bgGradient: GRADIENT_PRESETS[0].css
    },
    slide_message: {
      heading: 'Mensagem da Palavra',
      subheading: 'Pregador: A definir',
      bodyText: 'Texto bíblico base',
      showTimer: true,
      bgGradient: GRADIENT_PRESETS[4].css
    },
    slide_notice: {
      heading: 'Sejam Bem-vindos!',
      subheading: 'Feliz Sábado — Que Deus abençoe seu dia',
      bodyText: '',
      showTimer: false,
      bgGradient: GRADIENT_PRESETS[1].css
    }
  };

  const spec = slideDefaults[type] || slideDefaults.slide_notice;

  return {
    ...base,
    heading: spec.heading,
    subheading: spec.subheading,
    bodyText: spec.bodyText,
    showTimer: spec.showTimer,
    style: {
      bgType: 'gradient', // 'solid' | 'gradient' | 'imageUrl' | 'imageUpload'
      bgColor: '#000000',
      bgGradient: spec.bgGradient,
      bgImageUrl: '',
      bgImageData: '',
      overlayOpacity: 45,
      textColor: '#ffffff',
      fontSize: 'medium',
      textAlign: 'center'
    }
  };
}

export function renderLyricsPillsHtml(block, previewIndex = 0) {
  const slides = getLyricsSlidesList(block);
  if (slides.length === 0) {
    return `
      <div class="lyrics-pills-header">
        <span>Estrofes detectadas</span>
        <strong>0</strong>
      </div>
      <span class="form-hint">Digite ou cole a letra acima separando estrofes com uma linha vazia.</span>
    `;
  }

  const safeIdx = Math.min(previewIndex, slides.length - 1);

  return `
    <div class="lyrics-pills-header">
      <span>Prévia por estrofe (clique para ver)</span>
      <strong>${slides.length} ${slides.length === 1 ? 'slide' : 'slides'}</strong>
    </div>
    <div class="lyrics-pills-bar">
      ${slides.map((s, idx) => `
        <button
          type="button"
          class="lyrics-pill ${idx === safeIdx ? 'active' : ''}"
          data-action="preview-lyrics-slide"
          data-slide-index="${idx}"
          title="${escapeHtml(s.label)}"
        >${escapeHtml(s.shortLabel)}</button>
      `).join('')}
    </div>
  `;
}

export function renderInspectorHtml(block, activeTab, opts = {}) {
  const def = BLOCK_DEFINITIONS[block.type];

  if (activeTab === 'content') {
    if (block.kind === 'local_video') {
      return `
        <div class="form-group">
          <label class="form-label">Nome no Roteiro</label>
          <input type="text" class="form-input" data-field="title" value="${escapeHtml(block.title)}" placeholder="Ex: Informativo Mundial das Missões" />
        </div>
        <div class="form-group">
          <label class="form-label">Arquivo de vídeo</label>
          <input type="file" id="local-video-upload-input" class="form-input" accept="video/mp4,video/webm,video/ogg,video/quicktime,.mp4,.webm,.ogv,.mov,.m4v" />
          <small class="form-help">Selecione um vídeo deste computador. Ele será copiado para a pasta media do sistema.</small>
          <div class="yt-status-box ${block.fileUrl ? '' : 'invalid'}"><i data-lucide="${block.fileUrl ? 'check-circle-2' : 'alert-circle'}"></i><span>${block.fileUrl ? `Arquivo pronto: ${escapeHtml(block.fileName || 'Vídeo local')}` : 'Nenhum vídeo selecionado'}</span></div>
        </div>
        <label class="checkbox-row"><input type="checkbox" data-field="autoPlay" ${block.autoPlay ? 'checked' : ''} /><span>Dar Play automático ao projetar</span></label>
      `;
    }

    if (block.kind === 'youtube') {
      const hasValidId = Boolean(block.videoId);
      return `
        <div class="form-group">
          <label class="form-label">Nome no Roteiro</label>
          <input type="text" class="form-input" data-field="title" value="${escapeHtml(block.title)}" placeholder="Ex: Hino Inicial - Mais Perto Quero Estar" />
        </div>

        ${block.type === 'yt_hymn' ? `
          <div class="form-group">
            <label class="form-label">Número do Hino (Opcional)</label>
            <input type="text" class="form-input" data-field="hymnNumber" value="${escapeHtml(block.hymnNumber || '')}" placeholder="Ex: 234" />
          </div>
        ` : ''}

        <div class="form-group">
          <label class="form-label">Link do Vídeo no YouTube</label>
          <input type="text" class="form-input" data-field="youtubeUrl" value="${escapeHtml(block.youtubeUrl)}" placeholder="https://www.youtube.com/watch?v=..." />
          <div class="yt-status-box ${hasValidId ? '' : 'invalid'}" id="yt-status-indicator">
            <i data-lucide="${hasValidId ? 'check-circle-2' : 'alert-circle'}"></i>
            <span>${hasValidId ? `Vídeo pronto (ID: ${block.videoId})` : 'Cole um link válido do YouTube'}</span>
          </div>
        </div>

        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label">Início (opcional)</label>
            <input type="text" class="form-input" data-field="startTime" value="${escapeHtml(block.startTime)}" placeholder="00:00" />
          </div>
          <div class="form-group">
            <label class="form-label">Fim (opcional)</label>
            <input type="text" class="form-input" data-field="endTime" value="${escapeHtml(block.endTime)}" placeholder="04:10" />
          </div>
        </div>

        <label class="checkbox-row">
          <input type="checkbox" data-field="autoPlay" ${block.autoPlay ? 'checked' : ''} />
          <span>Dar Play automático ao enviar para o telão</span>
        </label>
      `;
    }

    if (block.kind === 'lyrics') {
      return `
        <div class="form-group">
          <label class="form-label">Título da Música / Nome no Roteiro</label>
          <input type="text" class="form-input" data-field="title" value="${escapeHtml(block.title)}" placeholder="Ex: Quão Grande É o Meu Deus" />
        </div>

        <div class="form-group">
          <label class="form-label">Intérprete / Subtítulo (Opcional)</label>
          <input type="text" class="form-input" data-field="subtitle" value="${escapeHtml(block.subtitle || '')}" placeholder="Ex: Hinário Adventista • Nº 14" />
        </div>

        <label class="checkbox-row">
          <input type="checkbox" data-field="showTitleSlide" ${block.showTitleSlide ? 'checked' : ''} />
          <span>Exibir slide de título antes da 1ª estrofe</span>
        </label>

        <div class="form-group">
          <label class="form-label">Letra (separe estrofes com uma linha vazia)</label>
          <textarea class="form-textarea lyrics-textarea" data-field="lyricsText" placeholder="Cole ou digite a letra aqui.&#10;&#10;Aperte Enter duas vezes entre cada estrofe ou refrão.">${escapeHtml(block.lyricsText || '')}</textarea>
        </div>

        <div id="lyrics-pills-wrap" class="lyrics-pills-wrap">
          ${renderLyricsPillsHtml(block, opts.lyricsPreviewIndex || 0)}
        </div>
      `;
    }

    return `
      <div class="form-group">
        <label class="form-label">Nome no Roteiro</label>
        <input type="text" class="form-input" data-field="title" value="${escapeHtml(block.title)}" placeholder="Ex: Sermão da Manhã" />
      </div>

      <div class="form-group">
        <label class="form-label">Título na Tela do Projetor</label>
        <input type="text" class="form-input" data-field="heading" value="${escapeHtml(block.heading)}" placeholder="Deixe vazio se quiser só o fundo" />
      </div>

      <div class="form-group">
        <label class="form-label">${block.type === 'slide_message' ? 'Pregador / Tema' : 'Subtítulo'}</label>
        <input type="text" class="form-input" data-field="subheading" value="${escapeHtml(block.subheading)}" />
      </div>

      <div class="form-group">
        <label class="form-label">${block.type === 'slide_message' ? 'Versículo Base / Notas na Tela' : 'Texto / Versículo'}</label>
        <textarea class="form-textarea" data-field="bodyText" placeholder="Texto que aparecerá no telão...">${escapeHtml(block.bodyText)}</textarea>
      </div>

      ${block.type === 'slide_message' ? `
        <label class="checkbox-row">
          <input type="checkbox" data-field="showTimer" ${block.showTimer ? 'checked' : ''} />
          <span>Exibir cronômetro para o operador no Modo Ao Vivo</span>
        </label>
      ` : ''}
    `;
  }

  if (activeTab === 'style') {
    if (block.kind === 'youtube' || block.kind === 'local_video') {
      return `
        <div class="sidebar-tip" style="margin-top: 0;">
          <i data-lucide="info"></i>
          <span>Este bloco reproduz o vídeo em tela cheia no projetor.</span>
        </div>
      `;
    }

    const s = block.style;
    const isImageType = s.bgType === 'imageUrl' || s.bgType === 'imageUpload';
    const hasUploadedImg = Boolean(s.bgImageData && s.bgImageData.startsWith('data:image/'));

    return `
      ${block.kind === 'lyrics' ? `
        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label">Transição</label>
            <select class="form-select" data-style-field="transitionType">
              ${TRANSITION_TYPES.map(t => `
                <option value="${t.value}" ${(s.transitionType || 'fade') === t.value ? 'selected' : ''}>${t.label}</option>
              `).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Velocidade</label>
            <select class="form-select" data-style-field="transitionDuration">
              <option value="250" ${Number(s.transitionDuration) === 250 ? 'selected' : ''}>Rápida (0,25s)</option>
              <option value="450" ${Number(s.transitionDuration || 450) === 450 ? 'selected' : ''}>Suave (0,45s)</option>
              <option value="700" ${Number(s.transitionDuration) === 700 ? 'selected' : ''}>Lenta (0,7s)</option>
            </select>
          </div>
        </div>
      ` : ''}

      <div class="form-group">
        <label class="form-label">Tipo de Fundo</label>
        <div class="segmented-control cols-2">
          <button type="button" class="segmented-btn ${s.bgType === 'solid' ? 'active' : ''}" data-style-action="bgType" data-value="solid">Cor Sólida</button>
          <button type="button" class="segmented-btn ${s.bgType === 'gradient' ? 'active' : ''}" data-style-action="bgType" data-value="gradient">Gradiente</button>
          <button type="button" class="segmented-btn ${s.bgType === 'imageUrl' ? 'active' : ''}" data-style-action="bgType" data-value="imageUrl">Imagem URL</button>
          <button type="button" class="segmented-btn ${s.bgType === 'imageUpload' ? 'active' : ''}" data-style-action="bgType" data-value="imageUpload">Enviar do PC</button>
        </div>
      </div>

      ${s.bgType === 'solid' ? `
        <div class="form-group">
          <label class="form-label">Cor de Fundo</label>
          <div class="color-input-wrap">
            <input type="color" data-style-field="bgColor" value="${escapeHtml(s.bgColor)}" />
            <span>${escapeHtml(s.bgColor)}</span>
          </div>
        </div>
      ` : ''}

      ${s.bgType === 'gradient' ? `
        <div class="form-group">
          <label class="form-label">Modelos de Gradiente</label>
          <div class="gradient-presets">
            ${GRADIENT_PRESETS.map(g => `
              <button
                type="button"
                class="gradient-swatch ${s.bgGradient === g.css ? 'active' : ''}"
                style="background: ${g.css};"
                title="${g.label}"
                data-style-action="bgGradient"
                data-value="${escapeHtml(g.css)}"
              ></button>
            `).join('')}
          </div>
        </div>
      ` : ''}

      ${s.bgType === 'imageUrl' ? `
        <div class="form-group">
          <label class="form-label">Link da Imagem de Fundo</label>
          <input type="text" class="form-input" data-style-field="bgImageUrl" value="${escapeHtml(s.bgImageUrl)}" placeholder="https://..." />
        </div>
      ` : ''}

      ${s.bgType === 'imageUpload' ? `
        <div class="form-group">
          <label class="form-label">Imagem do Computador</label>
          <input type="file" id="bg-image-upload-input" accept="image/*" class="hidden" />
          <div class="upload-box">
            ${hasUploadedImg
              ? `<img src="${s.bgImageData}" alt="Fundo enviado" class="upload-preview-thumb" />`
              : `<span class="form-hint">A imagem é comprimida automaticamente para caber leve no arquivo exportado.</span>`
            }
            <div class="upload-actions-row">
              <button type="button" class="btn btn-secondary btn-sm" data-action="trigger-bg-upload">
                <i data-lucide="upload"></i>
                <span>${hasUploadedImg ? 'Trocar Imagem' : 'Escolher Imagem'}</span>
              </button>
              ${hasUploadedImg ? `
                <button type="button" class="btn btn-ghost-danger btn-sm" data-action="clear-bg-upload" title="Remover imagem">
                  <i data-lucide="trash-2"></i>
                </button>
              ` : ''}
            </div>
          </div>
        </div>
      ` : ''}

      ${isImageType ? `
        <div class="form-group">
          <label class="form-label">
            <span>Escurecimento (Overlay)</span>
            <span>${s.overlayOpacity}%</span>
          </label>
          <input type="range" class="range-input" min="0" max="85" data-style-field="overlayOpacity" value="${s.overlayOpacity}" />
        </div>
      ` : ''}

      <div class="form-row-2">
        <div class="form-group">
          <label class="form-label">Cor do Texto</label>
          <div class="color-input-wrap">
            <input type="color" data-style-field="textColor" value="${escapeHtml(s.textColor)}" />
            <span>${escapeHtml(s.textColor)}</span>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Tamanho Fonte</label>
          <select class="form-select" data-style-field="fontSize">
            <option value="small" ${s.fontSize === 'small' ? 'selected' : ''}>Pequena</option>
            <option value="medium" ${s.fontSize === 'medium' ? 'selected' : ''}>Média</option>
            <option value="large" ${s.fontSize === 'large' ? 'selected' : ''}>Grande</option>
          </select>
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">Alinhamento</label>
        <div class="segmented-control">
          <button type="button" class="segmented-btn ${s.textAlign === 'left' ? 'active' : ''}" data-style-action="textAlign" data-value="left">Esquerda</button>
          <button type="button" class="segmented-btn ${s.textAlign === 'center' ? 'active' : ''}" data-style-action="textAlign" data-value="center">Centro</button>
          <button type="button" class="segmented-btn ${s.textAlign === 'right' ? 'active' : ''}" data-style-action="textAlign" data-value="right">Direita</button>
        </div>
      </div>

      ${block.kind === 'lyrics' ? `
        <label class="checkbox-row">
          <input type="checkbox" data-style-field="uppercase" ${s.uppercase ? 'checked' : ''} />
          <span>Exibir letra em MAIÚSCULAS</span>
        </label>
        <label class="checkbox-row">
          <input type="checkbox" data-style-field="strongShadow" ${s.strongShadow !== false ? 'checked' : ''} />
          <span>Sombra forte no texto (melhor leitura sobre fotos)</span>
        </label>
      ` : ''}
    `;
  }

  return `
    <div class="form-group">
      <label class="form-label">Duração Estimada (minutos)</label>
      <input type="number" class="form-input" min="0" max="240" data-field="duration" value="${Number(block.duration) || 0}" />
      <span class="form-hint">Usado para calcular automaticamente o horário dos próximos blocos do culto.</span>
    </div>

    <div class="form-group">
      <label class="form-label">Notas Internas do Operador</label>
      <textarea class="form-textarea" data-field="notes" placeholder="Ex: Ligar microfone de lapela 2 antes de subir...">${escapeHtml(block.notes)}</textarea>
      <span class="form-hint">Estas anotações aparecem apenas no monitor principal (nunca no projetor).</span>
    </div>

    <div class="form-group">
      <span class="form-hint">Categoria: <strong>${def.label}</strong></span>
    </div>
  `;
}
