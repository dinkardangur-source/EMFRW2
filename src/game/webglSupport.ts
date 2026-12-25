import * as THREE from 'three';

export interface SafeWebGLResult {
  renderer: THREE.WebGLRenderer;
  isSoftwareGl: boolean;
}

export interface SafeWebGLOptions {
  /** Prefer high-performance GPU when available (main game viewport). */
  preferHighPerf?: boolean;
  /** Request antialiasing on hardware GPUs (auto-disabled on software GL / fallback). */
  antialias?: boolean;
  alpha?: boolean;
}

function isSoftwareRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Disabled/i.test(gpu);
  } catch {
    return true;
  }
}

function tryAcquireContext(
  canvas: HTMLCanvasElement,
  attrs: WebGLContextAttributes,
): WebGL2RenderingContext | WebGLRenderingContext | null {
  try {
    const gl2 = canvas.getContext('webgl2', attrs) as WebGL2RenderingContext | null;
    if (gl2 && !gl2.isContextLost()) return gl2;
  } catch {
    // Ignore and try WebGL1 fallback
  }
  try {
    const gl1 = (canvas.getContext('webgl', attrs) ||
      canvas.getContext('experimental-webgl', attrs)) as WebGLRenderingContext | null;
    if (gl1 && !gl1.isContextLost()) return gl1;
  } catch {
    // Ignore and return null
  }
  return null;
}

/**
 * Safely creates a single Three.js WebGLRenderer without creating throwaway probe contexts.
 * Progressively relaxes attributes (default powerPreference, no antialias, allow software GL)
 * and returns null instead of throwing console-spamming errors when WebGL is disabled.
 */
export function createSafeWebGLRenderer(opts: SafeWebGLOptions = {}): SafeWebGLResult | null {
  if (typeof document === 'undefined') return null;

  const { preferHighPerf = true, antialias = true, alpha = false } = opts;
  const canvas = document.createElement('canvas');

  const attempts: WebGLContextAttributes[] = [
    {
      alpha,
      antialias,
      depth: true,
      stencil: true,
      powerPreference: preferHighPerf ? 'high-performance' : 'default',
      failIfMajorPerformanceCaveat: false,
      preserveDrawingBuffer: false,
    },
    {
      alpha,
      antialias: false,
      depth: true,
      stencil: false,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
      preserveDrawingBuffer: false,
    },
    {
      alpha,
      antialias: false,
      depth: true,
      stencil: false,
      powerPreference: 'low-power',
      failIfMajorPerformanceCaveat: false,
      preserveDrawingBuffer: false,
    },
  ];

  let context: WebGL2RenderingContext | WebGLRenderingContext | null = null;
  let usedAntialias = false;

  for (const attrs of attempts) {
    const gl = tryAcquireContext(canvas, attrs);
    if (gl) {
      context = gl;
      usedAntialias = !!attrs.antialias;
      break;
    }
  }

  if (!context) return null;

  try {
    const isSoftwareGl = isSoftwareRenderer(context);
    const renderer = new THREE.WebGLRenderer({
      canvas,
      context,
      antialias: isSoftwareGl ? false : usedAntialias,
      alpha,
    });
    return { renderer, isSoftwareGl };
  } catch {
    try {
      context.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      // Ignore cleanup failures
    }
    return null;
  }
}

/** Releases a WebGLRenderer and explicitly drops its context slot so modals never exhaust GPU contexts. */
export function disposeSafeWebGLRenderer(renderer: THREE.WebGLRenderer | null | undefined): void {
  if (!renderer) return;
  try {
    renderer.dispose();
  } catch {
    // Ignore
  }
  try {
    const gl = renderer.getContext();
    if (gl && !gl.isContextLost()) {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    // Ignore
  }
}
