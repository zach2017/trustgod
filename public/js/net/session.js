// ─────────────────────────────────────────────────────────────────────────────
// SESSION — the game's one link to "whoever keeps the shared state".
//
//   Solo:         a Room of one runs right here in the browser.
//   Multiplayer:  the Room lives on the Socket.io server (server.js).
//
// Either way the game calls the same methods (answer, shoot, finish, sendPos)
// and listens for the same events:
//   "progress" (progress, cause)   the shared state changed
//   "roster"   (players)           names, colours, scenes, scores
//   "pos"      (id, [x,y,z,yaw,scene])
//   "chat"     ({ id, name, color, text })
//   "status"   ("online" | "reconnecting")
// So nothing else in the game needs to know whether it is online.
// ─────────────────────────────────────────────────────────────────────────────
import { Room, newProgress, cleanName, cleanCode } from "../shared/rules.js";

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    const timer = setTimeout(() => reject(new Error("timeout")), 7000);
    s.src = src;
    s.onload = () => { clearTimeout(timer); resolve(); };
    s.onerror = () => { clearTimeout(timer); reject(new Error("not found")); };
    document.head.appendChild(s);
  });
}

export class Session {
  constructor() {
    this.listeners = {};
    this.online = false;
    this.mode = "solo";          // "solo" | "coop" | "versus"
    this.code = "";
    this.me = { id: "me", name: "Traveler", color: 0 };
    this.progress = newProgress();
    this.roster = [];
    this.room = null;            // local Room (solo only)
    this.socket = null;
    this.epoch = Date.now();     // when the room began, for the shared clock
    this.clockOffset = 0;
    // A random id for this browser tab, so a dropped connection can take its seat back.
    this.pid = "p" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  }

  on(name, fn) { (this.listeners[name] ||= []).push(fn); return this; }
  emit(name, ...args) { for (const fn of this.listeners[name] || []) fn(...args); }

  /** Seconds on a clock every player in the room shares. Orbs move by it. */
  now() { return (Date.now() + this.clockOffset - this.epoch) / 1000; }

  // ── solo ──
  startSolo(name, saved) {
    this.online = false; this.mode = "solo"; this.code = "";
    this.room = new Room("SOLO", "coop");
    this.me = { id: "me", name: cleanName(name), color: 0 };
    this.room.join("me", this.me.name);
    if (saved && saved.answers && saved.bots) this.room.shared = saved;
    this.progress = this.room.shared;
    this.epoch = Date.now(); this.clockOffset = 0;
    this.roster = this.room.roster();
  }

  // ── multiplayer ──
  /** Connect to a Socket.io server and join a room. Resolves { ok } or { ok: false, error }. */
  async connect({ url = "", code, name, mode }) {
    const base = url.replace(/\/+$/, "");
    try {
      if (typeof window.io !== "function") await loadScript((base || ".") + "/socket.io/socket.io.js");
      if (typeof window.io !== "function") throw new Error("no client");
    } catch {
      return { ok: false, error: "This copy of the game has no multiplayer server. Run the project's server (npm start) and open the game from there." };
    }
    this.joinInfo = { code: cleanCode(code), name: cleanName(name), mode, pid: this.pid };
    const socket = (this.socket = window.io(base || undefined, { reconnectionDelayMax: 4000 }));

    socket.on("progress", (progress, cause) => { this.progress = progress; this.emit("progress", progress, cause); });
    socket.on("roster", (roster) => { this.roster = roster; this.emit("roster", roster); });
    socket.on("pos", (id, p) => this.emit("pos", id, p));
    socket.on("chat", (m) => this.emit("chat", m));
    socket.on("left", (id) => this.emit("left", id));
    socket.on("disconnect", () => this.emit("status", "reconnecting"));

    return new Promise((resolve) => {
      let first = true;
      const fail = setTimeout(() => { if (first) { first = false; socket.close(); resolve({ ok: false, error: "Could not reach the game server." }); } }, 8000);
      // Runs on the first connection and again after every reconnection.
      socket.on("connect", () => {
        socket.emit("join", this.joinInfo, (res) => {
          if (!res?.ok) {
            if (first) { first = false; clearTimeout(fail); socket.close(); resolve({ ok: false, error: res?.error || "Could not join that room." }); }
            return;
          }
          this.online = true;
          this.mode = res.mode; this.code = res.code;
          this.me = res.you;
          this.epoch = res.createdAt;
          this.clockOffset = res.now - Date.now();
          this.progress = res.progress; this.roster = res.roster;
          this.emit("status", "online");
          if (first) { first = false; clearTimeout(fail); resolve({ ok: true }); }
          else { this.emit("progress", this.progress, { type: "sync" }); this.emit("roster", this.roster); }
        });
      });
    });
  }

  leave() {
    this.socket?.close();
    this.socket = null; this.online = false;
  }

  // ── actions (the same calls in both modes) ──
  answer(stationId, choiceId, timeRatio = 0) {
    if (this.online) this.socket.emit("answer", { q: stationId, c: choiceId, r: timeRatio });
    else if (this.room.answer("me", stationId, choiceId, timeRatio)) this.changed({ type: "answer", q: stationId, c: choiceId, by: "me" });
  }

  shoot(botId, timeRatio = 0) {
    if (this.online) this.socket.emit("shoot", { b: botId, r: timeRatio });
    else if (this.room.shoot("me", botId, timeRatio)) this.changed({ type: "shoot", b: botId, by: "me" });
  }

  finish() {
    if (this.online) this.socket.emit("finish");
    else if (this.room.finish("me")) this.changed({ type: "finish", by: "me" });
  }

  /** Solo: note which scene we are in. Online the server reads it from sendPos. */
  setScene(id) {
    if (this.online) return;
    const p = this.room.players.get("me");
    if (p) p.scene = id;
    this.roster = this.room.roster();
    this.emit("roster", this.roster);
  }

  sendPos(p) { if (this.online && this.socket.connected) this.socket.volatile.emit("pos", p); }
  chat(text) { if (this.online) this.socket.emit("chat", text); }

  changed(cause) {
    this.roster = this.room.roster();
    this.emit("progress", this.progress, cause);
    this.emit("roster", this.roster);
  }
}
