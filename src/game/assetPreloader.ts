export interface AssetProgress {
  shipLoaded: number;
  shipTotal: number;
  monsterLoaded: number;
  monsterTotal: number;
  overallPct: number;
  stageLabel: string;
}

export const SHIP_MODEL_URL = '/models/dutch_voc_ship.glb';
export const MONSTER_MODEL_URL = '/models/ice_creature.glb';

const SHIP_EST_BYTES = 18_600_000;
const MONSTER_EST_BYTES = 2_820_000;

const bufferCache = new Map<string, ArrayBuffer>();
const inflightCache = new Map<string, Promise<ArrayBuffer>>();

export function getPreloadedGlbBuffer(url: string): ArrayBuffer | undefined {
  return bufferCache.get(url);
}

export function probeWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const opts: WebGLContextAttributes = { failIfMajorPerformanceCaveat: false };
    const gl =
      (canvas.getContext('webgl2', opts) as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl', opts) as WebGLRenderingContext | null);
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return !/Disabled/i.test(gpu);
  } catch {
    return false;
  }
}

async function fetchWithProgress(
  url: string,
  fallbackTotal: number,
  onChunk: (loaded: number, total: number) => void,
): Promise<ArrayBuffer> {
  const existing = bufferCache.get(url);
  if (existing) {
    onChunk(existing.byteLength, existing.byteLength);
    return existing;
  }

  const inflight = inflightCache.get(url);
  if (inflight) {
    return inflight;
  }

  const task = (async () => {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Failed to fetch ${url} (${res.status})`);
    }
    const headerLen = Number(res.headers.get('content-length') || 0);
    const total = headerLen > 0 ? headerLen : fallbackTotal;

    if (!res.body) {
      const ab = await res.arrayBuffer();
      bufferCache.set(url, ab);
      onChunk(ab.byteLength, ab.byteLength);
      return ab;
    }

    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        onChunk(loaded, Math.max(total, loaded));
      }
    }

    const merged = new Uint8Array(loaded);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const buffer = merged.buffer;
    bufferCache.set(url, buffer);
    onChunk(loaded, loaded);
    return buffer;
  })();

  inflightCache.set(url, task);
  try {
    return await task;
  } finally {
    inflightCache.delete(url);
  }
}

/**
 * Preloads both compressed 3D GLB assets in parallel with real byte-level progress.
 * Skips 3D downloads automatically if WebGL is unavailable in the browser.
 */
export async function preloadAllGameAssets(
  onProgress: (progress: AssetProgress) => void,
): Promise<{ webglAvailable: boolean }> {
  if (!probeWebGLAvailable()) {
    onProgress({
      shipLoaded: SHIP_EST_BYTES,
      shipTotal: SHIP_EST_BYTES,
      monsterLoaded: MONSTER_EST_BYTES,
      monsterTotal: MONSTER_EST_BYTES,
      overallPct: 100,
      stageLabel: 'Starting voyage...',
    });
    return { webglAvailable: false };
  }

  let shipLoaded = 0;
  let shipTotal = SHIP_EST_BYTES;
  let monsterLoaded = 0;
  let monsterTotal = MONSTER_EST_BYTES;

  const emit = (stageLabel?: string) => {
    const total = Math.max(1, shipTotal + monsterTotal);
    const done = Math.min(total, shipLoaded + monsterLoaded);
    const pct = Math.min(96, Math.round((done / total) * 96));
    const label =
      stageLabel ??
      (shipLoaded < shipTotal && monsterLoaded < monsterTotal
        ? 'Loading 3D Ship & Ice Creature...'
        : shipLoaded < shipTotal
          ? 'Loading Dutch VOC Ship...'
          : monsterLoaded < monsterTotal
            ? 'Loading Ice Creature...'
            : 'Preparing ocean shaders...');
    onProgress({
      shipLoaded,
      shipTotal,
      monsterLoaded,
      monsterTotal,
      overallPct: pct,
      stageLabel: label,
    });
  };

  emit();

  await Promise.allSettled([
    fetchWithProgress(SHIP_MODEL_URL, SHIP_EST_BYTES, (l, t) => {
      shipLoaded = l;
      shipTotal = t;
      emit();
    }),
    fetchWithProgress(MONSTER_MODEL_URL, MONSTER_EST_BYTES, (l, t) => {
      monsterLoaded = l;
      monsterTotal = t;
      emit();
    }),
  ]);

  emit('Preparing 3D scene & shaders...');
  return { webglAvailable: true };
}
