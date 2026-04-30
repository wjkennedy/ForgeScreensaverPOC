import init, { render_frame } from './pkg/rust_render';

type Diagnostics = {
  renderer: 'wasm-fallback';
  adapter: string;
};

let initialized = false;

async function ensureInit() {
  if (!initialized) {
    await init();
    initialized = true;
  }
}

export async function startFallback(
  canvas: HTMLCanvasElement,
  preset: 'spookyball' | 'tunnel',
  onDiagnostics: (d: Diagnostics) => void
) {
  await ensureInit();

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to acquire 2d context');
  }

  onDiagnostics({
    renderer: 'wasm-fallback',
    adapter: 'CPU raster via Rust/WASM'
  });

  const resize = () => {
    const width = Math.max(640, Math.floor(canvas.clientWidth * devicePixelRatio));
    const height = Math.max(360, Math.floor(canvas.clientHeight * devicePixelRatio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  };

  const presetNumber = 0;
  const start = performance.now();
  let rafId = 0;

  const frame = () => {
    resize();
    const elapsed = (performance.now() - start) / 1000;
    const bytes = render_frame(canvas.width, canvas.height, elapsed, presetNumber);
    const image = new ImageData(new Uint8ClampedArray(bytes), canvas.width, canvas.height);
    ctx.putImageData(image, 0, 0);
    rafId = requestAnimationFrame(frame);
  };

  frame();

  return () => cancelAnimationFrame(rafId);
}
