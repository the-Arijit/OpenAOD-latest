export interface PreloadedAssetsResult {
  jumpscareAudioBytes: ArrayBuffer | null;
  warnings: string[];
}

export function checkWebGLSupport(): { ok: boolean; reason?: string } {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2') ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl');
    if (!gl) {
      return {
        ok: false,
        reason: 'WebGL graphics acceleration is unavailable or disabled in this browser.',
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      reason: 'Unable to initialize 3D WebGL context in this browser.',
    };
  }
}

function preloadImageAsset(url: string, timeoutMs = 8000): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve(false);
    }, timeoutMs);

    img.onload = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(true);
    };
    img.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(false);
    };
    img.src = url;
  });
}

async function preloadAudioAsset(url: string, timeoutMs = 8000): Promise<ArrayBuffer | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.arrayBuffer();
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function preloadGameAssets(
  onProgress: (percent: number, stage: string) => void
): Promise<PreloadedAssetsResult> {
  const warnings: string[] = [];

  onProgress(12, 'Checking 3D graphics capabilities...');
  await new Promise((r) => setTimeout(r, 20));

  onProgress(24, 'Loading character textures...');
  const [faceOk, bodyOk] = await Promise.all([
    preloadImageAsset('/assets/aistudio/image_20aae238.png'),
    preloadImageAsset('/assets/aistudio/image_a6fd8d74.png'),
  ]);
  if (!faceOk || !bodyOk) {
    warnings.push('Some character textures could not be fetched; using procedural fallback.');
  }

  onProgress(46, 'Preloading spatial horror audio...');
  const jumpscareAudioBytes = await preloadAudioAsset(
    '/assets/aistudio/Jumpscare_Sound_Effects__Free_Download__7906af89.mp3'
  );
  if (!jumpscareAudioBytes) {
    warnings.push('Audio sample unavailable; using procedural Web Audio synthesis.');
  }

  onProgress(68, 'Building Blackwood Manor & lighting...');
  await new Promise((r) => requestAnimationFrame(() => r(undefined)));

  return {
    jumpscareAudioBytes,
    warnings,
  };
}
