// ─────────────────────────────────────────────────────────────────────────────
// START HERE — builds the pieces, runs the title screen, and saves progress.
//
// Useful address options:
//   ?room=EDEN            open the "Walk together" panel with a code filled in
//   ?server=https://host  use a multiplayer server at another address
//   ?test                 for automated tests: no frame loop, no fades
// ─────────────────────────────────────────────────────────────────────────────
import { Hud } from "./ui/hud.js";
import { GuideWizard } from "./ui/guide.js";
import { CertificateView } from "./ui/certificate.js";
import { Input } from "./engine/input.js";
import { AudioEngine } from "./engine/audio.js";
import { Session } from "./net/session.js";
import { Game } from "./game/game.js";
import { assetUrl } from "./config.js";
import { SCENES } from "./content/scenes.js";
import { TRANSLATION } from "./content/verses.js";
import { cleanName, cleanCode } from "./shared/rules.js";

const SAVE_KEY = "trust-path.save.v1";
const params = new URLSearchParams(location.search);
const TEST = params.has("test");
const $ = (id) => document.getElementById(id);

// Saved on this device only. Storage can be missing or blocked, so every use is guarded.
function loadSave() { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || "null"); } catch { return null; } }
function writeSave(data) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch {} }
function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch {} }

async function start(carried) {
  const hud = new Hud();
  hud.instant = TEST;
  const audio = new AudioEngine();
  const input = new Input({ canvas: $("view"), joy: $("joy"), knob: $("knob"), btnJump: $("btnJump"), btnFire: $("btnFire") });
  const session = new Session();
  const guide = new GuideWizard({ hud, isTouch: input.touch, disabled: TEST || params.get("peek") === "1" });
  const certificate = new CertificateView({ hud });
  input.onTouchMode = (v) => { document.body.classList.toggle("touch", v); guide.setTouchMode(v); };
  document.body.classList.toggle("touch", input.touch);
  input.onAnyPress = () => audio.start();

  // Wait briefly for the fonts so that signs in the world are drawn with them.
  try { await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1200))]); } catch {}

  // `carried` is state handed over when the page is refreshed with a new version.
  let save = (carried && carried.progress ? carried : null) || loadSave();
  const TEXT_SCALES = [0.98, 1.06, 1.15, 1.28, 1.42];
  const initialScaleIdx = Number.isInteger(save?.textIdx) ? Math.max(0, Math.min(TEXT_SCALES.length - 1, save.textIdx)) : 2;
  let prefs = { sound: save?.sound !== false, easy: !!save?.easy, full3d: false, speed: save?.speed || 3, textIdx: initialScaleIdx };
  let game;
  const applyTextScale = (announce = false) => {
    const scale = TEXT_SCALES[prefs.textIdx];
    const pct = Math.round(scale * 100);
    document.documentElement.style.setProperty("--text-scale", String(scale));
    game?.setTextScale(scale);
    if ($("btnTextSize")) $("btnTextSize").textContent = prefs.textIdx === TEXT_SCALES.length - 1 ? "A↺" : "A+";
    if ($("btnTextLobby")) $("btnTextLobby").textContent = `A+ ${pct}%`;
    if (announce && game?.playing) hud.toast(`Text & orb labels: ${pct}%`);
  };
  const applyEasyMode = (announce = false) => {
    game?.setEasyMode(prefs.easy);
    if ($("chkEasy")) $("chkEasy").checked = prefs.easy;
    if ($("btnEasy")) {
      $("btnEasy").setAttribute("aria-pressed", String(prefs.easy));
      $("btnEasy").textContent = prefs.easy ? "Bridges: On" : "Bridges";
    }
    if (announce && game?.playing) hud.toast(prefs.easy ? "Easy Mode: Walkable bridges ON" : "Bridges OFF (Jump mode)");
  };
  const applyFull3D = (announce = false) => {
    document.body.classList.toggle("full3d", prefs.full3d);
    if ($("btnFull3D")) {
      $("btnFull3D").setAttribute("aria-pressed", String(prefs.full3d));
      $("btnFull3D").textContent = prefs.full3d ? "Full 3D: On" : "3D View";
    }
    if (game) {
      game.rig.zoom = prefs.full3d ? 1.24 : 1.0;
    }
    if (announce && game?.playing) hud.toast(prefs.full3d ? "Full 3D Shooting View ON (scroll to zoom)" : "Standard HUD view");
  };
  applyTextScale(false);
  audio.setOn(prefs.sound);

  session.startSolo(save?.name || "Traveler", save?.progress);
  try {
    game = new Game({ canvas: $("view"), hud, input, audio, session, manual: TEST });
  } catch (err) {
    console.error(err);
    $("lobbyMsg").textContent = "This device or browser could not start 3D graphics (WebGL), so the game cannot run here.";
    $("btnSolo").textContent = "Unavailable";
    return;
  }
  game.lookSpeed = prefs.speed;
  applyTextScale(false);
  applyEasyMode(false);
  const paramScene = Number(params.get("scene"));
  const initialBackdrop = (paramScene >= 1 && paramScene <= 9) ? paramScene : (save?.scene || 4);
  let chosenScene = (paramScene >= 1 && paramScene <= 9) ? paramScene : (save?.scene || 1);
  let pickedManually = paramScene >= 1 && paramScene <= 9;
  game.showBackdrop(initialBackdrop);
  window.trustPath = { game, session, hud, input, audio, guide, certificate }; // handy in the browser console

  const persist = () => {
    const base = { name: session.me.name, sound: prefs.sound, easy: prefs.easy, speed: prefs.speed, textIdx: prefs.textIdx };
    if (session.mode === "solo") writeSave({ ...base, progress: session.progress, scene: game.sceneId });
    else writeSave({ ...(loadSave() || {}), ...base }); // keep the solo journey, update the name
  };
  const snapshot = () => ({
    name: session.me.name, sound: prefs.sound, easy: prefs.easy, speed: prefs.speed, textIdx: prefs.textIdx, playing: game.playing && session.mode === "solo",
    progress: session.mode === "solo" ? session.progress : undefined, scene: game.sceneId,
  });
  window.claude?.hot?.snapshot?.(snapshot);
  session.on("progress", persist);
  game.onSceneChange = persist;

  // ── title screen ──
  const grid = $("lobbyGrid");
  const lobbyTiles = [];
  const updateSoloLabel = () => {
    if (pickedManually) {
      $("btnSolo").textContent = `Play Scene ${chosenScene}`;
      if ($("lobbyPickHint")) $("lobbyPickHint").textContent = `Selected: Scene ${chosenScene} · ${SCENES[chosenScene - 1].title}`;
    } else {
      const started = save?.progress && Object.keys(save.progress.answers || {}).length > 0;
      $("btnSolo").textContent = started ? "Continue alone" : "Walk alone";
    }
  };
  for (const s of SCENES) {
    const li = document.createElement("li"), b = document.createElement("b"), t = document.createElement("span");
    li.className = "r" + s.row + (s.id === initialBackdrop ? " active" : "");
    if (s.image) li.style.backgroundImage = `url("${assetUrl(s.image)}")`;
    li.title = `Preview & start Scene ${s.id}: ${s.title}`;
    b.textContent = String(s.id);
    t.textContent = s.title;
    li.append(b, t);
    li.addEventListener("click", () => {
      for (const el of lobbyTiles) el.classList.remove("active");
      li.classList.add("active");
      chosenScene = s.id;
      pickedManually = true;
      updateSoloLabel();
      game.showBackdrop(s.id);
    });
    lobbyTiles.push(li);
    grid.append(li);
  }
  $("lobbyFine").textContent = `Scripture: ${TRANSLATION.name}. ${TRANSLATION.note}`;
  $("playerName").value = save?.name && save.name !== "Traveler" ? save.name : (params.get("name") || "");
  const say = (text) => { $("lobbyMsg").textContent = text || ""; };
  const nameNow = () => cleanName($("playerName").value);

  const showResume = () => {
    const r = $("resume");
    const started = save?.progress && Object.keys(save.progress.answers || {}).length > 0;
    r.hidden = !started;
    if (!started) return;
    r.replaceChildren(document.createTextNode(`You were at scene ${save.scene || 1}. `));
    const again = document.createElement("button");
    again.type = "button";
    again.textContent = "Start over instead";
    again.addEventListener("click", () => {
      clearSave(); save = null;
      session.startSolo(nameNow());
      game.progress = session.progress;
      game.showBackdrop(1);
      $("btnPeek")?.addEventListener("click", () => {
    const peeking = $("lobby").classList.toggle("peeking");
    $("btnPeek").setAttribute("aria-pressed", String(peeking));
    $("btnPeek").textContent = peeking ? "Show menu" : "Preview 3D";
  });
  if (params.get("peek") === "1") $("btnPeek")?.click();

  const cycleTextSize = () => {
    prefs.textIdx = (prefs.textIdx + 1) % TEXT_SCALES.length;
    applyTextScale(true);
    persist();
  };
  $("btnTextSize")?.addEventListener("click", cycleTextSize);
  $("btnTextLobby")?.addEventListener("click", cycleTextSize);
  const openCertificate = () => {
    const liveName = game.playing ? session.me.name : nameNow();
    certificate.open({
      name: liveName,
      progress: session.progress,
      mode: session.mode,
      code: session.code,
      roster: session.roster,
    });
  };
  $("btnCertLobby")?.addEventListener("click", openCertificate);
  hud.on.certificate = openCertificate;
  $("btnGuideLobby")?.addEventListener("click", () => guide.open(0));
  $("btnGuide")?.addEventListener("click", () => guide.open(0));
  hud.on.guide = () => guide.open(0);
  if (params.get("certificate") === "1") openCertificate();
  else if (params.get("guide") === "1") guide.open(0);
  else guide.maybeShowFirstTimeBanner();

  $("btnSolo").textContent = "Walk alone";
      showResume();
    });
    r.append(again);
    $("btnSolo").textContent = "Continue alone";
  };
  $("btnPeek")?.addEventListener("click", () => {
    const peeking = $("lobby").classList.toggle("peeking");
    $("btnPeek").setAttribute("aria-pressed", String(peeking));
    $("btnPeek").textContent = peeking ? "Show menu" : "Preview 3D";
  });
  if (params.get("peek") === "1") $("btnPeek")?.click();

  const cycleTextSize = () => {
    prefs.textIdx = (prefs.textIdx + 1) % TEXT_SCALES.length;
    applyTextScale(true);
    persist();
  };
  const toggleEasy = () => {
    prefs.easy = !prefs.easy;
    applyEasyMode(true);
    persist();
  };
  const toggleFull3D = () => {
    prefs.full3d = !prefs.full3d;
    applyFull3D(true);
  };
  $("chkEasy")?.addEventListener("change", () => { prefs.easy = $("chkEasy").checked; applyEasyMode(false); persist(); });
  $("btnEasy")?.addEventListener("click", toggleEasy);
  $("btnFull3D")?.addEventListener("click", toggleFull3D);
  $("btnTextSize")?.addEventListener("click", cycleTextSize);
  $("btnTextLobby")?.addEventListener("click", cycleTextSize);
  const openCertificate = () => {
    const liveName = game.playing ? session.me.name : nameNow();
    certificate.open({
      name: liveName,
      progress: session.progress,
      mode: session.mode,
      code: session.code,
      roster: session.roster,
    });
  };
  $("btnCertLobby")?.addEventListener("click", openCertificate);
  hud.on.certificate = openCertificate;
  $("btnGuideLobby")?.addEventListener("click", () => guide.open(0));
  $("btnGuide")?.addEventListener("click", () => guide.open(0));
  hud.on.guide = () => guide.open(0);
  if (params.get("certificate") === "1") openCertificate();
  else if (params.get("guide") === "1") guide.open(0);
  else guide.maybeShowFirstTimeBanner();

  updateSoloLabel();
  showResume();
  if (pickedManually) updateSoloLabel();
  $("btnSolo").disabled = false; $("btnTogether").disabled = false; // the game is ready
  $("lobbyMsg").textContent = "";

  const enter = (sceneId) => {
    hud.close(); // the title screen
    game.begin(sceneId);
    applyEasyMode(false);
    applyTextScale(false);
    persist();
  };

  $("lobbyForm").addEventListener("submit", (e) => {
    e.preventDefault();
    audio.start();
    const p = session.room.players.get("me");
    p.name = session.me.name = nameNow();
    if (pickedManually && session.mode === "solo" && chosenScene > session.progress.maxScene) {
      // Exploring a chosen scene directly unlocks all 9 scenes in solo mode so every cell is accessible
      session.progress.maxScene = SCENES.length;
    }
    enter(pickedManually ? chosenScene : (save?.scene || 1));
  });

  $("btnTogether").addEventListener("click", () => {
    const open = $("together").hidden;
    $("together").hidden = !open;
    $("btnTogether").setAttribute("aria-expanded", String(open));
    if (open && !$("togetherForm").hidden) $("roomCode").focus();
  });
  if (params.get("room")) { $("together").hidden = false; $("roomCode").value = cleanCode(params.get("room")); }
  // A copy published as a Claude artifact cannot reach a game server, so say that plainly instead of failing.
  if (window.claude?.use && !params.get("server")) {
    $("togetherForm").hidden = true;
    $("togetherNote").hidden = false;
    $("togetherNote").textContent = "This hosted copy is for one player. To walk together, run the game server from the project files (npm install, then npm start) and open the game from there.";
  }

  $("btnJoin").addEventListener("click", async () => {
    audio.start();
    const code = cleanCode($("roomCode").value);
    if (code.length < 3) return say("Enter a room code of 3 to 6 letters or numbers.");
    say("Joining…");
    $("btnJoin").disabled = true;
    const res = await session.connect({
      url: params.get("server") || "", code, name: nameNow(),
      mode: $("modeVersus").checked ? "versus" : "coop",
    });
    $("btnJoin").disabled = false;
    if (!res.ok) return say(res.error);
    say("");
    game.progress = session.progress;
    // Join the others where they are, or pick up your own race.
    const friend = session.roster.find((p) => p.id !== session.me.id && p.connected !== false);
    enter(session.mode === "coop" && friend ? friend.scene : session.progress.maxScene);
    hud.toast(`Room ${session.code}. ${session.roster.length} here.`);
    $("btnChat").hidden = false;
  });

  // ── buttons on the in-game display ──
  $("btnMap").addEventListener("click", () => game.openMap());
  $("btnVerses").addEventListener("click", () => hud.openJournal(game.progress, session.mode !== "solo"));
  const openMenu = () => hud.openMenu({
    sound: prefs.sound, easy: prefs.easy, speed: prefs.speed, textPct: Math.round(TEXT_SCALES[prefs.textIdx] * 100), mode: session.mode, code: session.code,
    players: session.roster.length, finished: game.progress.finished,
  });
  $("btnMenu").addEventListener("click", openMenu);

  hud.on.sound = () => { prefs.sound = !prefs.sound; audio.setOn(prefs.sound); persist(); openMenu(); };
  hud.on.easy = () => { prefs.easy = !prefs.easy; applyEasyMode(false); persist(); openMenu(); };
  hud.on.speed = (d) => { prefs.speed = Math.max(1, Math.min(5, prefs.speed + d)); game.lookSpeed = prefs.speed; persist(); openMenu(); };
  hud.on.textScale = (d) => {
    prefs.textIdx = Math.max(0, Math.min(TEXT_SCALES.length - 1, prefs.textIdx + d));
    applyTextScale(false); persist(); openMenu();
  };
  hud.on.summary = () => game.openSummary();
  hud.on.restart = () => {
    if (session.mode !== "solo") return;
    clearSave(); save = null;
    session.startSolo(session.me.name);
    game.begin(1);
    persist();
  };
  hud.on.leave = () => { session.leave(); location.reload(); };

  // ── chat (multiplayer only) ──
  const chat = (open) => {
    $("chatForm").hidden = !open;
    if (open) { input.releaseLock(); $("chatInput").focus(); } else $("chatInput").blur();
  };
  $("btnChat").addEventListener("click", () => chat($("chatForm").hidden));
  $("chatForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const text = $("chatInput").value.trim();
    if (text) session.chat(text);
    $("chatInput").value = "";
    chat(false);
  });
  $("chatInput").addEventListener("keydown", (e) => { if (e.key === "Escape") chat(false); });

  // ── keyboard shortcuts ──
  input.onKey = (code) => {
    if (!game.playing) return;
    if (hud.cardOpen) { if (code === "Enter" || code === "KeyE" || code === "Escape") hud.dismissCard(); return; }
    if (hud.overlay === "guide") { if (code === "Escape") guide.close(); return; }
    if (hud.overlay === "certificate") { if (code === "Escape") certificate.close(); return; }
    if (hud.overlay) { if (code === "Escape" || code === "KeyM") hud.close(); return; }
    if (code === "KeyM") game.openMap();
    else if (code === "KeyJ") hud.openJournal(game.progress, session.mode !== "solo");
    else if (code === "KeyH") guide.open(0);
    else if (code === "KeyV") toggleFull3D();
    else if (code === "KeyB") toggleEasy();
    else if (code === "Escape" || code === "KeyP") openMenu();
    else if ((code === "KeyT" || code === "Enter") && session.online) chat(true);
  };

  // Picking up exactly where a refreshed page left off.
  if (carried && carried.playing) enter(carried.scene || 1);
}

const hot = window.claude?.hot;
if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});
