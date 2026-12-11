/**
 * Resolves MediaPipe WASM and model task paths for both:
 * - Vite dev/preview servers (`./mediapipe/...`)
 * - Direct static servers such as VS Code Live Server "Go Live" (`./public/mediapipe/...`)
 */
export function getMediaPipePaths(
  modelFile: string,
  cdnModelUrl: string
): { wasmPaths: string[]; modelPaths: string[] } {
  const isRootRuntime =
    typeof import.meta !== 'undefined' &&
    typeof import.meta.url === 'string' &&
    import.meta.url.includes('/runtime/');

  const primaryBase = isRootRuntime ? './public/mediapipe' : './mediapipe';
  const secondaryBase = isRootRuntime ? './mediapipe' : './public/mediapipe';

  return {
    wasmPaths: [
      `${primaryBase}/wasm`,
      `${secondaryBase}/wasm`,
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm',
    ],
    modelPaths: [`${primaryBase}/${modelFile}`, `${secondaryBase}/${modelFile}`, cdnModelUrl],
  };
}
