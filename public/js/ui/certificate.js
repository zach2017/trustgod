// ─────────────────────────────────────────────────────────────────────────────
// CERTIFICATE — printable Certificate of Progress / Completion showing the
// player's name, score, timed bonuses, Trust meter, verses found, and a full
// 3×3 breakdown of all nine Genesis stages with real scene artwork.
// ─────────────────────────────────────────────────────────────────────────────
import { SCENES, ROWS, THEME_VERSE, CLOSING_VERSE } from "../content/scenes.js";
import { verse, TRANSLATION } from "../content/verses.js";
import { MODES, sceneComplete, versesFound, totalVerses } from "../shared/rules.js";
import { assetUrl } from "../config.js";

const $ = (id) => document.getElementById(id);
const signed = (n) => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n);

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

/** Per-scene progress stats for the 9-stage breakdown. */
export function stageSummary(progress, scene) {
  const stations = scene.stations;
  const totalQ = stations.length;
  let resolvedQ = 0;
  let firstTrustQ = 0;
  let triedQ = 0;
  let stagePts = 0;
  for (const st of stations) {
    const rec = progress.answers?.[st.id];
    if (!rec) continue;
    if (rec.tries?.length) {
      triedQ++;
      const firstChoice = st.choices.find((c) => c.id === rec.tries[0].c);
      if (firstChoice?.correct) firstTrustQ++;
      for (const t of rec.tries) stagePts += t.pts || 0;
    }
    if (rec.resolved) resolvedQ++;
  }
  const allBots = stations.flatMap((st) => st.bots);
  let botsHit = 0;
  for (const b of allBots) {
    const rec = progress.bots?.[b.id];
    if (rec) {
      botsHit++;
      stagePts += rec.pts || 0;
    }
  }
  const done = sceneComplete(progress, scene.id);
  const started = !done && (triedQ > 0 || botsHit > 0 || scene.id <= (progress.maxScene || 1));
  const status = done ? "done" : (triedQ > 0 || botsHit > 0) ? "active" : (started ? "open" : "locked");
  return { totalQ, resolvedQ, firstTrustQ, botsHit, totalBots: allBots.length, stagePts, done, status };
}

export class CertificateView {
  constructor({ hud }) {
    this.hud = hud;
    this.returnToOverlay = null;
    this.lastData = null;

    $("certPrint")?.addEventListener("click", () => {
      document.body.classList.add("printing-cert");
      const cleanup = () => document.body.classList.remove("printing-cert");
      window.addEventListener("afterprint", cleanup, { once: true });
      setTimeout(cleanup, 4000);
      window.print();
    });

    $("certClose")?.addEventListener("click", () => this.close());
    $("certificate")?.addEventListener("pointerdown", (e) => {
      if (e.target === $("certificate")) this.close();
    });

    $("certNameInput")?.addEventListener("input", (e) => {
      const val = e.target.value.trim() || "Traveler";
      if ($("certRecipient")) $("certRecipient").textContent = val;
    });
  }

  /**
   * Open the printable certificate overlay.
   * data = { name, progress, mode, code, roster }
   */
  open(data) {
    this.lastData = data;
    this.returnToOverlay = this.hud.overlay && this.hud.overlay !== "certificate" ? this.hud.overlay : null;
    this.render(data);
    this.hud.open("certificate");
  }

  close() {
    const back = this.returnToOverlay;
    this.returnToOverlay = null;
    if (back) this.hud.open(back);
    else this.hud.close();
  }

  render({ name, progress, mode = "solo", code = "", roster = [] }) {
    const completedCount = SCENES.filter((s) => sceneComplete(progress, s.id)).length;
    const allDone = completedCount === SCENES.length || !!progress.finished;
    const pct = Math.round((completedCount / SCENES.length) * 100);
    const trust = progress.trust || 0;
    const score = progress.score || 0;
    const timedHits = progress.timedHits || 0;
    const found = versesFound(progress);
    const totalV = totalVerses();

    // Header banner & title
    const heroImg = $("certHeroImg");
    if (heroImg) {
      heroImg.src = assetUrl(allDone ? "assets/scenes/scene-9.jpg" : "assets/scenes/scene-4.jpg");
      heroImg.alt = allDone ? "East of Eden and the morning star of promise" : "The Garden of Eden";
    }
    $("certKind").textContent = allDone ? "Certificate of Completion" : "Certificate of Progress";
    $("certSubtitle").textContent = allDone
      ? "Has completed all nine stages of The Trust Path: Genesis 1 to 3"
      : `Progress report across The Trust Path: Genesis 1 to 3 (${completedCount} of ${SCENES.length} stages completed)`;

    // Recipient name (editable right in the toolbar before printing)
    const displayName = mode === "coop" && roster.length > 1
      ? roster.map((p) => p.name).join(", ")
      : (name || "Traveler");
    $("certRecipient").textContent = displayName;
    if ($("certNameInput")) $("certNameInput").value = displayName;

    // Date & mode line
    const today = new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
    const modeLabel = mode === "solo"
      ? "Solo Journey"
      : `${MODES[mode]?.name || "Multiplayer"} · Room ${code}`;
    $("certMeta").textContent = `${modeLabel} · ${today}`;
    if ($("certDateVal")) $("certDateVal").textContent = today;

    // 4 key score & progress cards
    const stats = $("certStats");
    stats.replaceChildren();
    const addStat = (label, main, sub) => {
      const box = el("div", "cert-stat");
      box.append(el("span", "cs-label", label), el("strong", "cs-val", main));
      if (sub) box.append(el("small", "cs-sub", sub));
      stats.append(box);
    };
    addStat("Total Score", `${score.toLocaleString()} pts`, timedHits ? `${timedHits} timed speed bonus${timedHits === 1 ? "" : "es"}` : "Base points earned");
    addStat("Trust Score", signed(trust), trust >= 50 ? "Strong trust in God’s word" : trust >= 0 ? "Leaning toward God’s word" : "Learning through the journey");
    addStat("Stages Completed", `${completedCount} / ${SCENES.length}`, `${pct}% of Genesis 1–3`);
    addStat("Verses Opened", `${found} / ${totalV}`, "Scripture journal entries");

    // Trust meter visual bar
    const mark = $("certTrustMark");
    if (mark) mark.style.left = `${50 + trust / 2}%`;
    if ($("certTrustVal")) $("certTrustVal").textContent = signed(trust);

    // 3×3 Stage Breakdown Grid (all 9 scenes with real artwork & per-stage metrics)
    const grid = $("certStages");
    grid.replaceChildren();
    for (const row of ROWS) {
      const rowEl = el("div", "cert-row");
      const head = el("div", "cert-row-head");
      head.append(el("strong", null, `Row ${row.row} · ${row.title}`), el("span", null, row.ref));
      const cells = el("div", "cert-cells");

      for (const s of SCENES.filter((x) => x.row === row.row)) {
        const st = stageSummary(progress, s);
        const card = el("div", `cert-stage ${st.status}`);
        const img = document.createElement("img");
        img.src = assetUrl(s.image);
        img.alt = s.title;
        img.className = "cert-stage-img";

        const info = el("div", "cert-stage-info");
        const top = el("div", "cert-stage-top");
        top.append(
          el("span", "cert-stage-title", `${s.id}. ${s.title}`),
          el("span", `cert-badge ${st.status}`, st.done ? "✓ Done" : st.status === "active" ? "In Progress" : st.status === "open" ? "Open" : "Upcoming"),
        );
        const detail = el("div", "cert-stage-detail");
        const qText = `Q: ${st.resolvedQ}/${st.totalQ}`;
        const vText = `Verses: ${st.botsHit}/${st.totalBots}`;
        const pText = st.stagePts > 0 ? ` · ${st.stagePts} pts` : "";
        detail.textContent = `${s.ref} · ${qText} · ${vText}${pText}`;

        info.append(top, detail);
        card.append(img, info);
        cells.append(card);
      }
      rowEl.append(head, cells);
      grid.append(rowEl);
    }

    // Multiplayer scoreboard strip (only shown when > 1 player)
    const mp = $("certPlayers");
    mp.replaceChildren();
    if (mode !== "solo" && roster.length > 1) {
      mp.hidden = false;
      mp.append(el("strong", "cert-mp-title", mode === "versus" ? "Group Standings:" : "Fellow Travelers:"));
      const list = el("div", "cert-mp-list");
      for (const p of [...roster].sort((a, b) => (b.score || 0) - (a.score || 0) || b.trust - a.trust)) {
        const tag = el("span", "cert-mp-chip");
        tag.textContent = mode === "versus"
          ? `${p.name}: ${p.score || 0} pts · Trust ${signed(p.trust)}`
          : p.name;
        list.append(tag);
      }
      mp.append(list);
    } else {
      mp.hidden = true;
    }

    // Closing Scripture quote
    const v = verse(allDone ? CLOSING_VERSE : THEME_VERSE);
    $("certVerse").textContent = `“${v.text}”`;
    $("certRef").textContent = `— ${v.ref} (${TRANSLATION.id})`;
  }
}
