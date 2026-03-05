// src/input.js — Keyboard + mouse/touch input, normalised to logical coords

'use strict';

class InputHandler {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {number} logW  Logical width
   * @param {number} logH  Logical height
   */
  constructor(canvas, logW, logH) {
    this._canvas = canvas;
    this._logW   = logW;
    this._logH   = logH;

    // Current mouse/touch position in logical coords
    this.mx = 0;
    this.my = 0;

    // Event queues consumed once per frame
    this._clicks = [];   // [{ x, y }]
    this._keys   = [];   // [code string]

    this._bind();
  }

  _bind() {
    const c = this._canvas;

    c.addEventListener('mousemove', e => {
      const p = this._logical(e);
      this.mx = p.x; this.my = p.y;
    });

    c.addEventListener('click', e => {
      const p = this._logical(e);
      this._clicks.push(p);
    });

    // Touch → treated as mouse click (guarded against empty changedTouches)
    c.addEventListener('touchmove', e => {
      try {
        e.preventDefault();
        const t = e.changedTouches && e.changedTouches[0];
        if (t) { const p = this._logical(t); this.mx = p.x; this.my = p.y; }
      } catch (_) {}
    }, { passive: false });

    c.addEventListener('touchstart', e => {
      try {
        e.preventDefault();
        const t = e.changedTouches && e.changedTouches[0];
        if (t) { const p = this._logical(t); this.mx = p.x; this.my = p.y; }
      } catch (_) {}
    }, { passive: false });

    c.addEventListener('touchend', e => {
      try {
        e.preventDefault();
        const t = e.changedTouches && e.changedTouches[0];
        if (t) { this._clicks.push(this._logical(t)); }
      } catch (_) {}
    }, { passive: false });

    window.addEventListener('keydown', e => {
      this._keys.push(e.code);
    });
  }

  /** Convert DOM event coords to logical canvas coords. */
  _logical(e) {
    if (!e || e.clientX == null) return { x: 0, y: 0 };
    const rect  = this._canvas.getBoundingClientRect();
    const sx    = this._logW  / (rect.width  || 1);
    const sy    = this._logH / (rect.height || 1);
    return {
      x: (e.clientX - rect.left) * sx,
      y: (e.clientY - rect.top)  * sy,
    };
  }

  /** Drain and return all pending clicks. */
  drainClicks() {
    const c = this._clicks.splice(0);
    return c;
  }

  /** Put clicks back at the head of the queue (partial consumption). */
  returnClicks(clicks) {
    for (let i = clicks.length - 1; i >= 0; i--) {
      this._clicks.unshift(clicks[i]);
    }
  }

  /** Drain and return all pending key codes. */
  drainKeys() {
    return this._keys.splice(0);
  }

  /** True if mouse is currently hovering a rect in logical coords. */
  hoverRect(x, y, w, h) {
    return hitRect(this.mx, this.my, x, y, w, h);
  }

  /** True if mouse is hovering a circle. */
  hoverCircle(cx, cy, r) {
    return hitCircle(this.mx, this.my, cx, cy, r);
  }
}
