// ─────────────────────────────────────────────────────────────────────────────
// WALKTHROUGH GUIDE WIZARD — first-time banner popup + 5-step illustrated
// multi-slide onboarding guide with mobile touch swipe & device-aware controls.
// ─────────────────────────────────────────────────────────────────────────────
import { assetUrl } from "../config.js";

const GUIDE_KEY = "trust-path.guide.v1";
const $ = (id) => document.getElementById(id);

const SLIDES = [
  {
    eyebrow: "Step 1 of 5 · Welcome",
    title: "Walk Genesis 1 to 3",
    image: "assets/scenes/scene-4.jpg",
    lead: "Explore 9 connected 3D scenes across Creation, the Garden of Eden, and the Fall.",
    bodyHtml: `
      <div class="g-grid3">
        <div class="g-chip"><b>Row 1</b><span>Creation</span></div>
        <div class="g-chip"><b>Row 2</b><span>Garden of Eden</span></div>
        <div class="g-chip"><b>Row 3</b><span>The Fall</span></div>
      </div>
      <p class="g-callout">Every scene asks one question: <strong>“Will I trust God’s word or my own understanding?”</strong></p>
    `,
  },
  {
    eyebrow: "Step 2 of 5 · Controls",
    title: "Move, Look & Jump",
    image: "assets/scenes/scene-1.jpg",
    lead: "Choose your device below to see the exact controls.",
    controls: true,
  },
  {
    eyebrow: "Step 3 of 5 · Choices",
    title: "Jump Onto the Answer You Believe",
    image: "assets/scenes/scene-6.jpg",
    lead: "Jumping is how you choose. Read the prompt, then leap onto platform A, B, or C.",
    bodyHtml: `
      <ol class="g-steps">
        <li><b>1</b><span>Stand still on a platform for a moment while its white ring fills.</span></li>
        <li><b>2</b><span><strong>A word that holds</strong> rises and carries you up to the next terrace.</span></li>
        <li><b>3</b><span><strong>Prefer not to jump?</strong> Turn on <strong>Bridges (Easy mode)</strong> to walk straight onto any pod!</span></li>
      </ol>
    `,
  },
  {
    eyebrow: "Step 4 of 5 · Scripture & Trust",
    title: "Shoot Orbs & Watch the Trust Meter",
    image: "assets/scenes/scene-7.jpg",
    lead: "Floating orbs carry Bible verses and subtle doubts. Shoot them before choosing!",
    bodyHtml: `
      <div class="g-pair">
        <div class="g-card gold">
          <strong>Gold Orbs · It is written</strong>
          <p>Shoot to open a Bible verse and save it in your Verse Journal.</p>
        </div>
        <div class="g-card green">
          <strong>Green Orbs · Whispers</strong>
          <p>Test temptations with Scripture. Clear every whisper to reveal hidden platforms.</p>
        </div>
      </div>
      <div class="g-meter-demo" aria-hidden="true">
        <span class="self">Self</span>
        <div class="bar"><i class="dot"></i></div>
        <span class="god">God</span>
      </div>
      <p class="g-small">Only your <strong>first step</strong> moves the Trust meter. <strong>Hit orbs &amp; answers before the 0:30 timer runs out</strong> for higher speed-bonus points (the timer pauses while reading)!</p>
    `,
  },
  {
    eyebrow: "Step 5 of 5 · Play Together",
    title: "Walk Alone or With Friends",
    image: "assets/scenes/scene-9.jpg",
    lead: "Play solo with automatic saving, or invite 2–6 players into one shared room.",
    bodyHtml: `
      <ul class="g-list">
        <li><b>Solo:</b> Progress saves automatically on this device.</li>
        <li><b>Multiplayer:</b> Tap <em>Walk together</em> and share one Room Code for <strong>Together (Co-op)</strong> or <strong>Friendly Race</strong> + live chat.</li>
        <li><b>Quick Bar:</b> Use <strong>Map</strong> (M) to explore all 9 scenes, <strong>3D View</strong> (V) for full-screen shooting, <strong>Bridges</strong> (B) for Easy mode, and <strong>A+</strong> to enlarge text &amp; orb labels.</li>
      </ul>
    `,
  },
];

function controlsMarkup(mode) {
  if (mode === "touch") {
    return `
      <div class="g-ctrl-grid">
        <div class="g-ctrl"><b>Left Stick</b><span>Walk &amp; run in any direction</span></div>
        <div class="g-ctrl"><b>Drag Screen</b><span>Turn camera &amp; look around</span></div>
        <div class="g-ctrl"><b>Arrow Button</b><span>Jump across stones &amp; platforms</span></div>
        <div class="g-ctrl"><b>Tap Orb / Star</b><span>Shoot glowing verse orbs</span></div>
      </div>`;
  }
  return `
    <div class="g-ctrl-grid">
      <div class="g-ctrl"><b>W A S D / Arrows</b><span>Walk &amp; run</span></div>
      <div class="g-ctrl"><b>Click &amp; Mouse</b><span>Look around (or drag)</span></div>
      <div class="g-ctrl"><b>Spacebar</b><span>Jump onto stones &amp; platforms</span></div>
      <div class="g-ctrl"><b>Click or F</b><span>Shoot glowing verse orbs</span></div>
    </div>`;
}

export class GuideWizard {
  constructor({ hud, isTouch = false, disabled = false }) {
    this.hud = hud;
    this.ctrlMode = isTouch ? "touch" : "desktop";
    this.disabled = disabled;
    this.step = 0;
    this.returnToOverlay = null;
    this.onDone = null;
    this.touchStartX = null;

    this.banner = $("welcomeBanner");
    this.modal = $("guide");
    this.art = $("gArt");
    this.eyebrow = $("gEyebrow");
    this.title = $("gTitle");
    this.lead = $("gLead");
    this.body = $("gBody");
    this.progress = $("gProgress");
    this.dots = $("gDots");
    this.btnBack = $("gBack");
    this.btnNext = $("gNext");

    this.wire();
  }

  hasSeen() {
    try { return localStorage.getItem(GUIDE_KEY) === "1"; } catch { return false; }
  }

  markSeen() {
    try { localStorage.setItem(GUIDE_KEY, "1"); } catch {}
  }

  wire() {
    $("wbStart")?.addEventListener("click", () => { this.hideBanner(); this.open(0); });
    $("wbClose")?.addEventListener("click", () => { this.markSeen(); this.hideBanner(); });
    $("gClose")?.addEventListener("click", () => this.close());
    $("gSkip")?.addEventListener("click", () => this.close());
    this.btnBack?.addEventListener("click", () => this.go(this.step - 1));
    this.btnNext?.addEventListener("click", () => {
      if (this.step < SLIDES.length - 1) this.go(this.step + 1);
      else this.close(true);
    });
    this.modal?.addEventListener("pointerdown", (e) => { if (e.target === this.modal) this.close(); });

    // Mobile horizontal swipe between wizard steps
    const sheet = this.modal?.querySelector(".guide-sheet");
    sheet?.addEventListener("touchstart", (e) => {
      if (e.touches.length === 1) this.touchStartX = e.touches[0].clientX;
    }, { passive: true });
    sheet?.addEventListener("touchend", (e) => {
      if (this.touchStartX == null || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - this.touchStartX;
      this.touchStartX = null;
      if (Math.abs(dx) < 48) return;
      if (dx < 0 && this.step < SLIDES.length - 1) this.go(this.step + 1);
      else if (dx > 0 && this.step > 0) this.go(this.step - 1);
    }, { passive: true });

    // Keyboard Left/Right navigation while guide is open
    window.addEventListener("keydown", (e) => {
      if (this.hud.overlay !== "guide") return;
      if (e.code === "ArrowRight") { e.preventDefault(); if (this.step < SLIDES.length - 1) this.go(this.step + 1); else this.close(true); }
      else if (e.code === "ArrowLeft") { e.preventDefault(); if (this.step > 0) this.go(this.step - 1); }
      else if (e.code === "Escape") { e.preventDefault(); this.close(); }
    });
  }

  /** Show the sleek first-time welcome banner popup if the player hasn't seen the guide yet. */
  maybeShowFirstTimeBanner() {
    if (this.disabled || this.hasSeen() || !this.banner) return;
    const img = $("wbImg");
    if (img) img.src = assetUrl("assets/scenes/scene-4.jpg");
    this.banner.hidden = false;
  }

  hideBanner() {
    if (this.banner) this.banner.hidden = true;
  }

  setTouchMode(v) {
    this.ctrlMode = v ? "touch" : "desktop";
    if (this.hud.overlay === "guide" && SLIDES[this.step]?.controls) this.render();
  }

  open(startStep = 0) {
    this.hideBanner();
    this.returnToOverlay = this.hud.overlay && this.hud.overlay !== "guide" ? this.hud.overlay : null;
    this.step = Math.max(0, Math.min(SLIDES.length - 1, startStep));
    this.render();
    this.hud.open("guide");
  }

  go(index) {
    this.step = Math.max(0, Math.min(SLIDES.length - 1, index));
    this.render();
  }

  close(finished = false) {
    this.markSeen();
    const back = this.returnToOverlay;
    this.returnToOverlay = null;
    if (back) this.hud.open(back);
    else this.hud.close();
    if (finished) this.onDone?.();
  }

  render() {
    const s = SLIDES[this.step];
    if (this.art) {
      this.art.src = assetUrl(s.image);
      this.art.alt = s.title;
    }
    this.eyebrow.textContent = s.eyebrow;
    this.title.textContent = s.title;
    this.lead.textContent = s.lead;

    if (s.controls) {
      this.body.innerHTML = `
        <div class="g-tabs" role="tablist" aria-label="Control type">
          <button type="button" role="tab" class="${this.ctrlMode === "touch" ? "on" : ""}" aria-selected="${this.ctrlMode === "touch"}" data-ctrl="touch">Phone / Tablet</button>
          <button type="button" role="tab" class="${this.ctrlMode === "desktop" ? "on" : ""}" aria-selected="${this.ctrlMode === "desktop"}" data-ctrl="desktop">Keyboard &amp; Mouse</button>
        </div>
        ${controlsMarkup(this.ctrlMode)}
      `;
      this.body.querySelectorAll("[data-ctrl]").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.ctrlMode = btn.dataset.ctrl;
          this.render();
        });
      });
    } else {
      this.body.innerHTML = s.bodyHtml;
    }

    if (this.progress) {
      this.progress.style.width = `${((this.step + 1) / SLIDES.length) * 100}%`;
    }
    this.dots.replaceChildren();
    SLIDES.forEach((_, idx) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "g-dot" + (idx === this.step ? " on" : idx < this.step ? " done" : "");
      b.setAttribute("aria-label", `Go to step ${idx + 1}`);
      b.addEventListener("click", () => this.go(idx));
      this.dots.append(b);
    });

    this.btnBack.hidden = this.step === 0;
    const isLast = this.step === SLIDES.length - 1;
    this.btnNext.textContent = isLast ? "Got it, let’s walk!" : "Next →";
    const scroller = this.modal?.querySelector(".guide-body");
    if (scroller) scroller.scrollTop = 0;
  }
}
