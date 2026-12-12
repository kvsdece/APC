import { BLOCK_DEFINITIONS, createBlockInstance, extractYouTubeId, generateId } from './blocks.js';

const DB_NAME = 'CultoBuilderDB';
const DB_VERSION = 1;
const STORE_KV = 'kv';
const STORE_TEMPLATES = 'templates';

let dbPromise = null;

export const DEFAULT_IDLE_SETTINGS = {
  heading: 'Sejam Bem-vindos',
  subheading: 'Prepare o seu coração para adorar ao Senhor',
  bodyText: '',
  style: {
    bgType: 'gradient',
    bgColor: '#000000',
    bgGradient: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
    bgImageUrl: '',
    bgImageData: '',
    overlayOpacity: 45,
    textColor: '#ffffff',
    fontSize: 'large',
    textAlign: 'center'
  }
};

function openDb() {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      dbPromise = null;
      reject(new Error('IndexedDB não suportado neste navegador.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
      if (!db.objectStoreNames.contains(STORE_TEMPLATES)) {
        db.createObjectStore(STORE_TEMPLATES, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error);
    };
  });

  return dbPromise;
}

async function kvGet(key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readonly');
    const req = tx.objectStore(STORE_KV).get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function kvSet(key, value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readwrite');
    tx.objectStore(STORE_KV).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function sanitizeScheduleForStorage(schedule) {
  return {
    id: schedule.id || 'default',
    title: String(schedule.title || 'Culto'),
    serviceType: String(schedule.serviceType || 'Culto Divino'),
    startTime: String(schedule.startTime || '09:00'),
    blocks: (schedule.blocks || []).map(block => {
      const clean = JSON.parse(JSON.stringify(block));
      delete clean._startStr;
      delete clean._endStr;
      return clean;
    })
  };
}

// === AUTOSAVE DA PROGRAMAÇÃO ATUAL ===
export async function saveCurrentSchedule(schedule) {
  const clean = sanitizeScheduleForStorage(schedule);
  await kvSet('current_schedule', {
    ...clean,
    updatedAt: new Date().toISOString()
  });
}

export async function loadCurrentSchedule() {
  return await kvGet('current_schedule');
}

// === TELA DE DESCANSO ===
export async function saveIdleSettings(settings) {
  await kvSet('idle_settings', settings);
}

export async function loadIdleSettings() {
  const saved = await kvGet('idle_settings');
  if (!saved) return null;
  return {
    ...DEFAULT_IDLE_SETTINGS,
    ...saved,
    style: {
      ...DEFAULT_IDLE_SETTINGS.style,
      ...(saved.style || {})
    }
  };
}

// === MODELOS (TEMPLATES) POR TIPO DE CULTO ===
export async function listTemplates() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TEMPLATES, 'readonly');
    const req = tx.objectStore(STORE_TEMPLATES).getAll();
    req.onsuccess = () => {
      const items = req.result || [];
      items.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveTemplate({ id = null, name, serviceType, schedule }) {
  const db = await openDb();
  const cleanSchedule = sanitizeScheduleForStorage(schedule);
  cleanSchedule.serviceType = serviceType;

  const template = {
    id: id || generateId(),
    name: name.trim() || 'Modelo sem nome',
    serviceType: serviceType || 'Culto Divino',
    updatedAt: new Date().toISOString(),
    schedule: cleanSchedule
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TEMPLATES, 'readwrite');
    tx.objectStore(STORE_TEMPLATES).put(template);
    tx.oncomplete = () => resolve(template);
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteTemplate(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TEMPLATES, 'readwrite');
    tx.objectStore(STORE_TEMPLATES).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function seedDefaultTemplatesIfNeeded() {
  const alreadySeeded = await kvGet('seeded_default_templates');
  if (alreadySeeded) return;

  const sabAbertura = createBlockInstance('slide_notice');
  sabAbertura.title = 'Boas-vindas e Abertura';
  sabAbertura.duration = 5;

  const sabLouvor = createBlockInstance('yt_music');
  sabLouvor.title = 'Momento de Louvor';
  sabLouvor.duration = 10;

  const sabProvai = createBlockInstance('yt_provai');
  sabProvai.title = 'Provai e Vede (Mordomia)';
  sabProvai.duration = 5;

  const sabHino = createBlockInstance('yt_hymn');
  sabHino.title = 'Hino Inicial';
  sabHino.duration = 4;

  const sabOracao = createBlockInstance('slide_prayer');
  sabOracao.title = 'Oração Intercessora';
  sabOracao.duration = 5;

  const sabMensagem = createBlockInstance('slide_message');
  sabMensagem.title = 'Sermão';
  sabMensagem.duration = 35;

  const sabFinal = createBlockInstance('yt_hymn');
  sabFinal.title = 'Hino Final';
  sabFinal.duration = 4;

  await saveTemplate({
    name: 'Culto Divino — Padrão Sábado',
    serviceType: 'Culto Divino',
    schedule: {
      title: 'Culto Divino',
      serviceType: 'Culto Divino',
      startTime: '10:30',
      blocks: [sabAbertura, sabLouvor, sabProvai, sabHino, sabOracao, sabMensagem, sabFinal]
    }
  });

  const quaAbertura = createBlockInstance('slide_notice');
  quaAbertura.title = 'Recepção e Boas-vindas';
  quaAbertura.heading = 'Culto de Oração';
  quaAbertura.subheading = 'Bem-vindo à casa do Senhor';
  quaAbertura.duration = 5;

  const quaLouvor = createBlockInstance('yt_music');
  quaLouvor.title = 'Cânticos Congregacionais';
  quaLouvor.duration = 8;

  const quaMensagem = createBlockInstance('slide_message');
  quaMensagem.title = 'Reflexão Bíblica';
  quaMensagem.duration = 25;

  const quaOracao = createBlockInstance('slide_prayer');
  quaOracao.title = 'Momento de Oração em Grupos';
  quaOracao.duration = 12;

  await saveTemplate({
    name: 'Culto de Oração — Padrão Quarta',
    serviceType: 'Culto de Quarta',
    schedule: {
      title: 'Culto de Quarta',
      serviceType: 'Culto de Quarta',
      startTime: '19:30',
      blocks: [quaAbertura, quaLouvor, quaMensagem, quaOracao]
    }
  });

  await kvSet('seeded_default_templates', true);
}

// === COMPRESSÃO DE IMAGEM PARA UPLOAD ===
export function compressImageFile(file, maxWidth = 1920, maxHeight = 1080, quality = 0.82) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Selecione um arquivo de imagem válido (JPG, PNG ou WebP).'));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        let { width, height } = img;
        const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let dataUrl = canvas.toDataURL('image/webp', quality);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }

        const base64Part = dataUrl.split(',')[1] || '';
        const sizeKB = Math.max(1, Math.round((base64Part.length * 3) / 4 / 1024));

        resolve({ dataUrl, width, height, sizeKB });
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível processar esta imagem.'));
    };

    img.src = objectUrl;
  });
}

// === EXPORTAR / IMPORTAR JSON ===
export function exportScheduleToJsonFile(schedule) {
  const cleanSchedule = sanitizeScheduleForStorage(schedule);
  const payload = {
    app: 'CultoBuilder',
    version: 1,
    exportedAt: new Date().toISOString(),
    schedule: cleanSchedule
  };

  const jsonStr = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const slug = cleanSchedule.title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'programacao';

  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `${slug}-${dateStr}.json`;

  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();

  URL.revokeObjectURL(url);
  return filename;
}

export function parseImportedScheduleJson(jsonText) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('O arquivo selecionado não é um JSON válido.');
  }

  const incoming = parsed?.schedule || parsed;
  if (!incoming || !Array.isArray(incoming.blocks)) {
    throw new Error('Estrutura inválida: este arquivo não parece ser uma programação do CultoBuilder.');
  }

  const seenIds = new Set();

  const sanitizedBlocks = incoming.blocks.map(raw => {
    const rawObj = raw && typeof raw === 'object' ? raw : {};
    const validType = BLOCK_DEFINITIONS[rawObj.type] ? rawObj.type : 'slide_notice';
    const base = createBlockInstance(validType);

    let blockId = typeof rawObj.id === 'string' && rawObj.id.trim() ? rawObj.id : base.id;
    if (seenIds.has(blockId)) {
      blockId = generateId();
    }
    seenIds.add(blockId);

    const merged = {
      ...base,
      ...rawObj,
      type: validType,
      kind: base.kind,
      id: blockId
    };

    if (merged.kind === 'youtube') {
      merged.videoId = extractYouTubeId(merged.youtubeUrl || merged.videoId);
    } else if (merged.kind === 'local_video') {
      merged.fileName = String(merged.fileName || '');
      merged.fileUrl = String(merged.fileUrl || '');
    } else if (merged.kind === 'lyrics') {
      merged.subtitle = String(merged.subtitle || '');
      merged.showTitleSlide = Boolean(merged.showTitleSlide);
      merged.lyricsText = String(merged.lyricsText || '');
      merged.style = {
        ...base.style,
        ...(rawObj.style && typeof rawObj.style === 'object' ? rawObj.style : {})
      };
    } else if (base.style) {
      merged.style = {
        ...base.style,
        ...(rawObj.style && typeof rawObj.style === 'object' ? rawObj.style : {})
      };
    }
    return merged;
  });

  return {
    id: incoming.id || 'default',
    title: String(incoming.title || 'Programação Importada'),
    serviceType: String(incoming.serviceType || 'Culto Divino'),
    startTime: String(incoming.startTime || '09:00'),
    blocks: sanitizedBlocks
  };
}
