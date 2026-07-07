// ============================================================
// Behavior analytics — Path B (contour signals)
//
// Because the tour is embedded via cross-origin iframe, we can
// NOT read anything inside the splat (camera pose, hovered
// hotspots, etc.). So we track the strongest signals we CAN
// see from the parent page:
//
//   - tour_start / tour_ready
//   - time with the tour visible in the viewport (IntersectionObserver)
//   - time with the parent tab focused AND the tour visible
//   - clicks on "Explore by Zone" items (intent-of-interest)
//   - scroll depth (did they read the details or just skim?)
//   - session duration
//
// When Path A (self-hosted splat) is available in production,
// this module keeps working AND we add real dwell-by-zone from
// the Three.js camera position.
// ============================================================

const state = {
  ready: false,
  session_id: null,
  property_id: null,
  started_at: 0,
  events: [],

  visible_ms: 0,        // tour was in viewport
  focused_ms: 0,        // tab was focused AND tour visible
  scroll_depth_max: 0,  // furthest % scrolled

  is_visible: false,
  is_focused: true,
  visible_since: 0,
  focused_since: 0,

  zone_clicks: [],      // distinct zones the visitor clicked
};

// ----------------------------------------------------------------
// Scoring — tuned to match the buckets from the brief (hot/warm/cold).
// ----------------------------------------------------------------
export const SCORING = {
  tour_started:    30,
  visible_per_sec:  2,    // capped
  focused_per_sec:  1,    // capped
  zone_click_each: 15,    // capped at 3 distinct
  scroll_50:       10,
  scroll_75:       20,
  scroll_100:      30,
};

const CAPS = {
  visible_sec: 60,
  focused_sec: 60,
  zone_clicks:  3,
};

const TIERS = {
  hot:  180,
  warm: 100,
};

function computeScore() {
  let s = 0;
  if (state.events.some(e => e.name === 'tour_start')) s += SCORING.tour_started;
  s += Math.min(state.visible_ms / 1000, CAPS.visible_sec) * SCORING.visible_per_sec;
  s += Math.min(state.focused_ms / 1000, CAPS.focused_sec) * SCORING.focused_per_sec;
  s += Math.min(state.zone_clicks.length, CAPS.zone_clicks) * SCORING.zone_click_each;
  if (state.scroll_depth_max >= 100) s += SCORING.scroll_100;
  else if (state.scroll_depth_max >= 75)  s += SCORING.scroll_75;
  else if (state.scroll_depth_max >= 50)  s += SCORING.scroll_50;
  return Math.round(s);
}

function computeTier() {
  const s = computeScore();
  if (s >= TIERS.hot)  return 'hot';
  if (s >= TIERS.warm) return 'warm';
  return 'cold';
}

// ----------------------------------------------------------------
// Time tracking — accumulate visible/focused ms while true.
// ----------------------------------------------------------------
function markVisible(now) {
  if (state.is_visible) return;
  state.is_visible = true;
  state.visible_since = now;
  if (state.is_focused) state.focused_since = now;
}
function markHidden(now) {
  if (!state.is_visible) return;
  state.visible_ms += now - state.visible_since;
  state.is_visible = false;
  if (state.is_focused && state.focused_since) {
    state.focused_ms += now - state.focused_since;
    state.focused_since = 0;
  }
}
function markFocused(now) {
  if (state.is_focused) return;
  state.is_focused = true;
  if (state.is_visible) state.focused_since = now;
}
function markBlurred(now) {
  if (!state.is_focused) return;
  if (state.is_visible && state.focused_since) {
    state.focused_ms += now - state.focused_since;
    state.focused_since = 0;
  }
  state.is_focused = false;
}

// Flush accumulators so snapshot() returns fresh numbers.
function flush(now) {
  if (state.is_visible) {
    state.visible_ms += now - state.visible_since;
    state.visible_since = now;
    if (state.is_focused && state.focused_since) {
      state.focused_ms += now - state.focused_since;
      state.focused_since = now;
    }
  }
}

// ----------------------------------------------------------------
// Public API
// ----------------------------------------------------------------
function newSessionId() {
  return 's_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export const analytics = {

  init({ propertyId, viewerEl }) {
    if (state.ready) return;
    state.ready = true;
    state.session_id = newSessionId();
    state.property_id = propertyId;
    state.started_at = performance.now();

    // Track visibility of the tour element in viewport
    if (viewerEl && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        const e = entries[0];
        const now = performance.now();
        if (e.isIntersecting && e.intersectionRatio > 0.4) markVisible(now);
        else markHidden(now);
      }, { threshold: [0, 0.4, 1] });
      io.observe(viewerEl);
    }

    // Track focus/visibility of the tab
    state.is_focused = document.hasFocus() && !document.hidden;
    document.addEventListener('visibilitychange', () => {
      const now = performance.now();
      if (document.hidden) markBlurred(now);
      else if (document.hasFocus()) markFocused(now);
    });
    window.addEventListener('focus', () => markFocused(performance.now()));
    window.addEventListener('blur',  () => markBlurred(performance.now()));

    // Scroll depth
    let ticking = false;
    window.addEventListener('scroll', () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const h = document.documentElement;
        const total = h.scrollHeight - h.clientHeight;
        const pct = total > 0 ? Math.round((h.scrollTop / total) * 100) : 0;
        if (pct > state.scroll_depth_max) {
          state.scroll_depth_max = pct;
          // Record milestones once each
          [50, 75, 100].forEach(m => {
            if (pct >= m && !state.events.some(e => e.name === 'scroll_' + m)) {
              analytics.track('scroll_' + m);
            }
          });
        }
        ticking = false;
      });
    }, { passive: true });

    // Fire session_end when the visitor leaves.
    window.addEventListener('pagehide', () => {
      flush(performance.now());
      analytics.track('session_end', {
        visible_ms: Math.round(state.visible_ms),
        focused_ms: Math.round(state.focused_ms),
        score: computeScore(),
        tier: computeTier(),
      });
      // POST hook here in production (Apps Script webhook).
    });

    // Expose live state on window for the debug HUD and future
    // integrations (Apps Script POST, CRM dashboard).
    window.__analytics = analytics;

    // Publish a snapshot to localStorage so the dashboard tab
    // (dashboard.html) can render this visitor's live session.
    // localStorage is same-origin, cross-tab, no server needed.
    setInterval(() => {
      try {
        localStorage.setItem('bw_session_snapshot', JSON.stringify({
          ...analytics.snapshot(),
          updated_at: Date.now(),
        }));
      } catch (_) { /* private-mode / quota — silent */ }
    }, 1000);

    analytics.track('page_view', { url: location.pathname });
  },

  track(name, data = {}) {
    const ev = { t: Math.round(performance.now() - state.started_at), name, ...data };
    state.events.push(ev);

    if (name === 'zone_click' && data.zone && !state.zone_clicks.includes(data.zone)) {
      state.zone_clicks.push(data.zone);
    }

    // Emit a DOM event so a HUD/debug panel can react.
    window.dispatchEvent(new CustomEvent('analytics:event', { detail: ev }));
  },

  snapshot() {
    flush(performance.now());
    return {
      session_id: state.session_id,
      property_id: state.property_id,
      elapsed_ms: Math.round(performance.now() - state.started_at),
      visible_ms: Math.round(state.visible_ms),
      focused_ms: Math.round(state.focused_ms),
      scroll_depth_max: state.scroll_depth_max,
      zone_clicks: [...state.zone_clicks],
      events: [...state.events],
      score: computeScore(),
      tier: computeTier(),
    };
  },
};
