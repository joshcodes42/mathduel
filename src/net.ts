import Peer, { type DataConnection } from "peerjs";
import { DEFAULT_SETTINGS, type Settings } from "./game";

// Networking: the room creator's browser is the authoritative host. Everyone
// else connects to it peer-to-peer over WebRTC; the free PeerJS cloud server
// is only used for signaling (finding each other by room code).

export const MAX_PLAYERS = 4;
const PREFIX = "mathduel-v1-";
const COUNTDOWN = 3;

export type Player = {
  id: string;
  name: string;
  score: number;
  done: boolean;
  online: boolean;
  host: boolean;
  times: number[]; // ms after the round clock started, one per correct answer
};
export type Phase = "lobby" | "playing" | "results";
export type RoomState = {
  phase: Phase;
  players: Player[];
  settings: Settings;
  seed: number;
  round: number;
};

type ClientMsg =
  | { t: "hello"; name: string }
  | { t: "score"; round: number; score: number; done?: boolean };
type HostMsg =
  { t: "state"; state: RoomState } | { t: "reject"; reason: string };

export interface Room {
  code: string;
  myId: string;
  isHost: boolean;
  report(round: number, score: number, done?: boolean): void;
  // host-only
  start(): void;
  toLobby(): void;
  setSettings(s: Settings): void;
  destroy(): void;
}

type Handlers = {
  onState: (s: RoomState) => void;
  onError: (msg: string) => void;
};

const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const makeCode = () =>
  Array.from(
    { length: 5 },
    () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)],
  ).join("");
const clean = (name: string) => name.trim().slice(0, 16) || "Player";

function openPeer(id?: string): Promise<Peer> {
  return new Promise((resolve, reject) => {
    const peer = id ? new Peer(id, { debug: 1 }) : new Peer({ debug: 1 });
    peer.once("open", () => resolve(peer));
    peer.once("error", (e) => {
      peer.destroy();
      reject(e);
    });
  });
}

export async function createRoom(name: string, h: Handlers): Promise<Room> {
  let peer: Peer | null = null;
  let code = "";
  for (let i = 0; i < 5 && !peer; i++) {
    code = makeCode();
    try {
      peer = await openPeer(PREFIX + code);
    } catch (e) {
      if ((e as { type?: string }).type !== "unavailable-id") throw e;
    }
  }
  if (!peer) throw new Error("Could not allocate a room code, try again");

  // host player id = our own peer id, which the signaling server will never hand to anyone else
  const hostId = peer.id;
  const conns = new Map<string, DataConnection>();
  const state: RoomState = {
    phase: "lobby",
    players: [
      {
        id: hostId,
        name: clean(name),
        score: 0,
        done: false,
        online: true,
        host: true,
        times: [],
      },
    ],
    settings: structuredClone(DEFAULT_SETTINGS),
    seed: 0,
    round: 0,
  };
  let roundStart = 0;
  let endTimer: ReturnType<typeof setTimeout> | undefined;

  const broadcast = () => {
    const snap = structuredClone(state);
    h.onState(snap);
    for (const c of conns.values())
      if (c.open) c.send({ t: "state", state: snap } satisfies HostMsg);
  };

  const finish = () => {
    clearTimeout(endTimer);
    state.phase = "results";
    broadcast();
  };

  const checkAllDone = () => {
    if (
      state.phase === "playing" &&
      state.players.every((p) => p.done || !p.online)
    )
      finish();
  };

  const onMsg = (id: string, msg: ClientMsg, conn?: DataConnection) => {
    if (typeof msg !== "object" || msg === null) return;
    if (msg.t === "hello" && conn) {
      if (typeof msg.name !== "string") return;
      const existing = state.players.find((p) => p.id === id);
      if (existing) {
        existing.online = true;
        conns.set(id, conn);
      } else {
        const reason =
          state.players.filter((p) => p.online).length >= MAX_PLAYERS
            ? `Room is full (max ${MAX_PLAYERS})`
            : state.phase !== "lobby"
              ? "A round is in progress — try again in a moment"
              : null;
        if (reason) {
          conn.send({ t: "reject", reason } satisfies HostMsg);
          setTimeout(() => conn.close(), 300);
          return;
        }
        // drop stale offline entries so they don't take a slot
        state.players = state.players.filter((p) => p.online);
        state.players.push({
          id,
          name: clean(msg.name),
          score: 0,
          done: false,
          online: true,
          host: false,
          times: [],
        });
        conns.set(id, conn);
      }
      broadcast();
    } else if (msg.t === "score") {
      const p = state.players.find((p) => p.id === id);
      if (
        !p ||
        state.phase !== "playing" ||
        msg.round !== state.round ||
        p.done
      )
        return;
      // scores only ever go up by one per correct answer; reject anything else
      if (msg.score !== p.score && msg.score !== p.score + 1) return;
      if (msg.score === p.score + 1) p.times.push(Date.now() - roundStart);
      p.score = msg.score;
      if (msg.done) p.done = true;
      broadcast();
      checkAllDone();
    }
  };

  peer.on("connection", (conn) => {
    conn.on("data", (d) => onMsg(conn.peer, d as ClientMsg, conn));
    conn.on("close", () => {
      conns.delete(conn.peer);
      const p = state.players.find((p) => p.id === conn.peer);
      if (!p) return;
      if (state.phase === "lobby")
        state.players = state.players.filter((x) => x !== p);
      else p.online = false;
      broadcast();
      checkAllDone();
    });
  });
  peer.on("disconnected", () => peer!.reconnect()); // lost signaling only; P2P links stay up
  peer.on("error", (e) => console.warn("peer error", e));

  broadcast();

  return {
    code,
    myId: hostId,
    isHost: true,
    report: (round, score, done) =>
      onMsg(hostId, { t: "score", round, score, done }),
    start() {
      if (state.phase === "playing") return;
      state.players = state.players.filter((p) => p.online);
      for (const p of state.players)
        Object.assign(p, { score: 0, done: false, times: [] });
      state.seed = Math.floor(Math.random() * 2 ** 31);
      state.round++;
      state.phase = "playing";
      roundStart = Date.now() + COUNTDOWN * 1000;
      clearTimeout(endTimer);
      // safety net in case someone's "done" message never arrives
      endTimer = setTimeout(
        finish,
        (COUNTDOWN + state.settings.duration + 5) * 1000,
      );
      broadcast();
    },
    toLobby() {
      clearTimeout(endTimer);
      state.phase = "lobby";
      state.players = state.players.filter((p) => p.online);
      broadcast();
    },
    setSettings(s) {
      if (state.phase !== "lobby") return;
      state.settings = s;
      broadcast();
    },
    destroy() {
      clearTimeout(endTimer);
      peer!.destroy();
    },
  };
}

export async function joinRoom(
  rawCode: string,
  name: string,
  h: Handlers,
): Promise<Room> {
  const code = rawCode.trim().toUpperCase();
  const peer = await openPeer();
  const conn = await new Promise<DataConnection>((resolve, reject) => {
    const c = peer.connect(PREFIX + code, {
      reliable: true,
      serialization: "json",
    });
    const timer = setTimeout(
      () => reject(new Error("Timed out connecting to room")),
      12000,
    );
    c.once("open", () => {
      clearTimeout(timer);
      resolve(c);
    });
    peer.once("error", (e) => {
      clearTimeout(timer);
      reject(
        e.type === "peer-unavailable" ? new Error(`Room ${code} not found`) : e,
      );
    });
  }).catch((e) => {
    peer.destroy();
    throw e;
  });

  let closedByUs = false;
  let rejected = false;
  conn.on("data", (d) => {
    const msg = d as HostMsg;
    if (msg.t === "state") h.onState(msg.state);
    else if (msg.t === "reject") {
      rejected = true;
      h.onError(msg.reason);
    }
  });
  conn.on("close", () => {
    if (!closedByUs && !rejected) h.onError("Host left the room");
  });
  conn.send({ t: "hello", name } satisfies ClientMsg);

  const noop = () => {};
  return {
    code,
    myId: peer.id,
    isHost: false,
    report: (round, score, done) =>
      conn.send({ t: "score", round, score, done } satisfies ClientMsg),
    start: noop,
    toLobby: noop,
    setSettings: noop,
    destroy() {
      closedByUs = true;
      peer.destroy();
    },
  };
}

export { COUNTDOWN };
