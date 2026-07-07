// ============================================================
// Gaussian Splatting Viewer — Path A (self-hosted)
// Uses @mkkellogg/gaussian-splats-3d, which is a Three.js-based
// splat renderer. Chosen because it exposes the Three.js camera
// on each frame, which is what analytics.js will hook into
// later to compute dwell time by zone.
// ============================================================

import * as THREE from 'three';
import * as GaussianSplats3D from '@mkkellogg/gaussian-splats-3d';
import { config } from './config.js';

let viewer = null;
let isLoading = false;

/**
 * Boot the tour. Idempotent — safe to call multiple times.
 *
 * @param {object} params
 * @param {HTMLElement} params.mountEl   Element that will host the WebGL canvas.
 * @param {(pct:number, msg:string) => void} [params.onProgress] Load progress callback.
 * @param {() => void} [params.onReady]  Fired once the first frame is rendered.
 * @param {(err:Error) => void} [params.onError] Fired on load failure.
 */
export async function startTour({ mountEl, onProgress, onReady, onError }) {
  if (viewer || isLoading) return viewer;
  isLoading = true;

  try {
    viewer = new GaussianSplats3D.Viewer({
      rootElement: mountEl,
      cameraUp: config.splat.cameraUp,
      initialCameraPosition: config.splat.initialCameraPosition,
      initialCameraLookAt: config.splat.initialCameraLookAt,
      selfDrivenMode: config.viewer.selfDrivenMode,
      sharedMemoryForWorkers: false,   // safer for file:// and simple hosting
      dynamicScene: false,
      halfPrecisionCovariancesOnGPU: true,
    });

    await viewer.addSplatScene(config.splat.url, {
      // Full download → build → render. More reliable than streaming
      // for small/medium splats, and lets us drive our own progress UI.
      progressiveLoad: false,
      // Disable the library's built-in overlay so ours (the orange
      // bar over the dark viewer) is the only loader shown.
      showLoadingUI: false,
      onProgress: (percent) => {
        if (onProgress) onProgress(percent);
      },
    });

    viewer.start();
    isLoading = false;
    if (onReady) onReady();
  } catch (err) {
    isLoading = false;
    console.error('[viewer] load failed:', err);
    if (onError) onError(err);
  }

  return viewer;
}

/**
 * Access the live Three.js camera. Used by analytics.js to
 * sample position/orientation each frame.
 */
export function getCamera() {
  return viewer ? viewer.camera : null;
}

/**
 * Access the underlying Three.js scene, in case we later want
 * to add zone-debug boxes, hotspots, or a watermark plane.
 */
export function getScene() {
  return viewer ? viewer.threeScene : null;
}

export function isReady() {
  return viewer !== null && !isLoading;
}
