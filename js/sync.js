export const SYNC_CHANNEL_NAME = 'cultobuilder_sync_v1';

export function createSyncChannel(onMessage) {
  const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);

  channel.onmessage = (event) => {
    if (event.data && typeof onMessage === 'function') {
      onMessage(event.data);
    }
  };

  return {
    post(type, payload = {}) {
      channel.postMessage({
        type,
        payload,
        sentAt: Date.now()
      });
    },
    close() {
      channel.close();
    }
  };
}

export function parseTimeToSeconds(str) {
  if (str === null || str === undefined) return undefined;
  const trimmed = String(str).trim();
  if (!trimmed) return undefined;

  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed);
  }

  const parts = trimmed.split(':').map(Number);
  if (parts.some(isNaN)) return undefined;

  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return undefined;
}

export function formatSecondsToClock(sec = 0) {
  const safe = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function sanitizeCssImageUrl(rawUrl = '') {
  const trimmed = String(rawUrl || '').trim();
  if (!/^https?:\/\//i.test(trimmed)) return '';

  // Escapa apenas caracteres perigosos em CSS url("...") sem recodificar %20 existentes
  return trimmed
    .replace(/\\/g, '%5C')
    .replace(/"/g, '%22')
    .replace(/'/g, '%27')
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29')
    .replace(/[\s]/g, (ch) => encodeURIComponent(ch));
}

export function resolveSlideBackground(style = {}) {
  let backgroundCss = '#000000';
  let hasImage = false;

  if (style.bgType === 'solid') {
    backgroundCss = style.bgColor || '#000000';
  } else if (style.bgType === 'gradient') {
    backgroundCss = style.bgGradient || 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)';
  } else if (style.bgType === 'imageUrl' && style.bgImageUrl) {
    const safeUrl = sanitizeCssImageUrl(style.bgImageUrl);
    if (safeUrl) {
      backgroundCss = `url("${safeUrl}")`;
      hasImage = true;
    }
  } else if (style.bgType === 'imageUpload' && style.bgImageData && style.bgImageData.startsWith('data:image/')) {
    backgroundCss = `url("${style.bgImageData}")`;
    hasImage = true;
  }

  const overlayAlpha = hasImage ? (Number(style.overlayOpacity) || 0) / 100 : 0;

  return { backgroundCss, overlayAlpha };
}

export function parseLyricsSlides(lyricsText = '') {
  const normalized = String(lyricsText || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  return normalized
    .split(/\n[ \t]*\n+/)
    .map(chunk => chunk.trim())
    .filter(Boolean);
}

export function getLyricsSlidesList(block) {
  if (!block || block.kind !== 'lyrics') return [];
  const slides = [];

  if (block.showTitleSlide) {
    slides.push({
      isTitle: true,
      label: 'Título',
      shortLabel: 'Tít.',
      heading: block.title || 'Louvor',
      subheading: block.subtitle || '',
      text: ''
    });
  }

  const verses = parseLyricsSlides(block.lyricsText);
  verses.forEach((verseText, idx) => {
    slides.push({
      isTitle: false,
      label: `Estrofe ${idx + 1}`,
      shortLabel: String(idx + 1),
      heading: '',
      subheading: '',
      text: verseText
    });
  });

  return slides;
}
