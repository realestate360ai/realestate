// ============================================================
// Configuration for the property tour and lead engine
// This file is the single source of truth for tunables.
// ============================================================

export const config = {

  // ----- The property being shown ---------------------------
  property: {
    id: 'BW-YV-0142',
    title: 'Modern 2BR + Den in Yorkville',
    location: '155 Yorkville Ave, Toronto, ON',
  },

  // ----- The 3D tour asset ----------------------------------
  splat: {
    // Local .splat file (self-hosted for Path A analytics)
    url: 'assets/splat/scene.splat',

    // Camera setup — tuned for the Mip-NeRF 360 "room" scene.
    // Replace these when the splat is swapped for the final asset.
    cameraUp: [0, -1, -0.6],
    initialCameraPosition: [-1, -4, 6],
    initialCameraLookAt: [0, 4, 0],
  },

  // ----- Viewer runtime options -----------------------------
  viewer: {
    // Stream chunks as they download so the user sees something
    // as soon as possible rather than a long blank load.
    progressiveLoad: true,

    // Cap the initial pixel ratio on mobile to keep the frame
    // rate smooth. 1.5 is a good balance for retina phones.
    maxScreenSpaceSplatSize: 2048,
    devicePixelRatio: Math.min(window.devicePixelRatio || 1, 1.5),

    // If true, the viewer takes over pointer/keyboard input
    // (WASD, drag to look, etc.).
    selfDrivenMode: true,
  },
};
