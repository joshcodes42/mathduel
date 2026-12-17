import { useEffect, useRef, useState } from "react";
import {
  problemStream,
  validSettings,
  type Range,
  type Settings,
} from "./game";
import {
  COUNTDOWN,
  MAX_PLAYERS,
  createRoom,
  joinRoom,
  type Player,
  type Room,
  type RoomState,
} from "./net";

const COLORS = ["#f97316", "#22d3ee", "#a3e635", "#e879f9"];
const btn =
  "rounded-lg px-4 py-2 font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed";
const primary = `${btn} bg-amber-400 text-black hover:bg-amber-300`;
const ghost = `${btn} border border-white/15 hover:bg-white/5`;
const field =
  "rounded-lg bg-white/5 border border-white/10 px-3 py-2 outline-none focus:border-amber-400";

export default function App() {
  const [room, setRoom] = useState<Room | null>(null);
  const [state, setState] = useState<RoomState | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const roomRef = useRef<Room | null>(null);

  const leave = (msg = "") => {
    roomRef.current?.destroy();
    roomRef.current = null;
    setRoom(null);
    setState(null);
    setError(msg);
    history.replaceState(null, "", location.pathname);
  };

  const connect = async (
    fn: (h: {
      onState: typeof setState;
      onError: (m: string) => void;
    }) => Promise<Room>,
  ) => {
    setBusy(true);
    setError("");
    try {
      const r = await fn({ onState: setState, onError: (m) => leave(m) });
      roomRef.current = r;
      setRoom(r);
      history.replaceState(null, "", `?room=${r.code}`);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : `Connection failed (${(e as { type?: string }).type ?? "unknown"})`,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-full flex flex-col">
      <header className="flex items-center justify-between px-6 py-4 border-b border-white/5">
        <button
          onClick={() => room && confirm("Leave room?") && leave()}
          className="font-mono text-xl font-bold tracking-tight"
        >
          <span className="text-amber-400">math</span>duel
        </button>
        {room && (
          <span className="font-mono text-sm text-white/50">
            room {room.code}
          </span>
        )}
      </header>
      <main className="flex-1 flex justify-center px-4 py-8">
        <div className="w-full max-w-3xl">
          {!room || !state ? (
            <Home
              busy={busy}
              error={error}
              onCreate={(n) => connect((h) => createRoom(n, h))}
              onJoin={(c, n) => connect((h) => joinRoom(c, n, h))}
            />
          ) : state.phase === "lobby" ? (
            <Lobby room={room} state={state} />
          ) : state.phase === "playing" ? (
            <Game key={state.round} room={room} state={state} />
          ) : (
            <Results room={room} state={state} />
          )}
        </div>
      </main>
    </div>
  );
}

function Home({
  busy,
  error,
  onCreate,
  onJoin,
}: {
  busy: boolean;
  error: string;
  onCreate: (name: string) => void;
  onJoin: (code: string, name: string) => void;
}) {
  const [name, setName] = useState(() => localStorage.getItem("md-name") ?? "");
  const [code, setCode] = useState(
    () => new URLSearchParams(location.search).get("room") ?? "",
  );
  useEffect(() => localStorage.setItem("md-name", name), [name]);
  const n = name.trim() || "Player";

  return (
    <div className="mx-auto max-w-md space-y-8 pt-8">
      <div className="space-y-2">
        <h1 className="text-4xl font-bold">Arithmetic sprint, head to head.</h1>
        <p className="text-white/60">
          Same problems, same clock. Up to {MAX_PLAYERS} players. Answers submit
          themselves the moment they're right.
        </p>
      </div>
      <label className="block space-y-1">
        <span className="text-sm text-white/60">Your name</span>
        <input
          className={`${field} w-full`}
          value={name}
          maxLength={16}
          placeholder="Player"
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <div className="grid gap-3">
        <button className={primary} disabled={busy} onClick={() => onCreate(n)}>
          Create room
        </button>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.trim()) onJoin(code, n);
          }}
        >
          <input
            className={`${field} flex-1 font-mono uppercase tracking-widest`}
            value={code}
            maxLength={5}
            placeholder="ROOM CODE"
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
          <button className={ghost} disabled={busy || !code.trim()}>
            Join
          </button>
        </form>
      </div>
      {busy && <p className="text-white/60">Connecting…</p>}
      {error && (
        <p className="rounded-lg bg-red-500/10 border border-red-500/30 px-3 py-2 text-red-300">
          {error}
        </p>
      )}
      <p className="text-xs text-white/40">
        Tip: create a room alone for solo practice.
      </p>
    </div>
  );
}

function Lobby({ room, state }: { room: Room; state: RoomState }) {
  const [draft, setDraft] = useState<Settings>(state.settings);
  const [copied, setCopied] = useState(false);
  const s = room.isHost ? draft : state.settings;
  const err = validSettings(s);
  const link = `${location.origin}${location.pathname}?room=${room.code}`;

  const update = (fn: (d: Settings) => void) => {
    const next = structuredClone(draft);
    fn(next);
    setDraft(next);
    if (!validSettings(next)) room.setSettings(next);
  };

  return (
    <div className="grid gap-8 md:grid-cols-2">
      <section className="space-y-4">
        <div className="rounded-xl border border-white/10 p-5 space-y-3">
          <div className="text-sm text-white/60">Room code</div>
          <div className="font-mono text-5xl font-bold tracking-[0.2em] text-amber-400">
            {room.code}
          </div>
          <button
            className={ghost}
            onClick={() => {
              navigator.clipboard.writeText(link);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? "Copied!" : "Copy invite link"}
          </button>
        </div>
        <div className="space-y-2">
          <div className="text-sm text-white/60">
            Players {state.players.length}/{MAX_PLAYERS}
          </div>
          {state.players.map((p, i) => (
            <div
              key={p.id}
              className="flex items-center gap-3 rounded-lg bg-white/5 px-3 py-2"
            >
              <span
                className="h-3 w-3 rounded-full"
                style={{ background: COLORS[i % 4] }}
              />
              <span className="flex-1">
                {p.name}
                {p.id === room.myId && (
                  <span className="text-white/40"> (you)</span>
                )}
              </span>
              {p.host && <span className="text-xs text-white/40">host</span>}
            </div>
          ))}
        </div>
        {room.isHost ? (
          <button
            className={`${primary} w-full py-3 text-lg`}
            disabled={!!err}
            onClick={room.start}
          >
            Start{state.players.length === 1 ? " solo" : ""}
          </button>
        ) : (
          <p className="text-white/60">Waiting for the host to start…</p>
        )}
      </section>

      <section className="space-y-4 rounded-xl border border-white/10 p-5">
        <h2 className="font-semibold">
          Settings{" "}
          {!room.isHost && (
            <span className="text-sm font-normal text-white/40">
              (host controls)
            </span>
          )}
        </h2>
        <fieldset disabled={!room.isHost} className="space-y-4">
          <OpRow
            label="Addition"
            on={s.add.on}
            onToggle={(v) => update((d) => void (d.add.on = v))}
          >
            <RangeIn
              v={s.add.a}
              onChange={(r) => update((d) => void (d.add.a = r))}
            />{" "}
            +
            <RangeIn
              v={s.add.b}
              onChange={(r) => update((d) => void (d.add.b = r))}
            />
          </OpRow>
          <OpRow
            label="Subtraction"
            on={s.sub.on}
            onToggle={(v) => update((d) => void (d.sub.on = v))}
          >
            <span className="text-white/40">addition problems in reverse</span>
          </OpRow>
          <OpRow
            label="Multiplication"
            on={s.mul.on}
            onToggle={(v) => update((d) => void (d.mul.on = v))}
          >
            <RangeIn
              v={s.mul.a}
              onChange={(r) => update((d) => void (d.mul.a = r))}
            />{" "}
            ×
            <RangeIn
              v={s.mul.b}
              onChange={(r) => update((d) => void (d.mul.b = r))}
            />
          </OpRow>
          <OpRow
            label="Division"
            on={s.div.on}
            onToggle={(v) => update((d) => void (d.div.on = v))}
          >
            <span className="text-white/40">
              multiplication problems in reverse
            </span>
          </OpRow>
          <label className="flex items-center gap-3">
            <span className="text-sm">Duration</span>
            <select
              className={field}
              value={s.duration}
              onChange={(e) =>
                update((d) => void (d.duration = Number(e.target.value)))
              }
            >
              {[30, 60, 120, 180, 300].map((x) => (
                <option key={x} value={x} className="bg-neutral-900">
                  {x} seconds
                </option>
              ))}
            </select>
          </label>
        </fieldset>
        {err && <p className="text-sm text-red-300">{err}</p>}
      </section>
    </div>
  );
}

function OpRow({
  label,
  on,
  onToggle,
  children,
}: {
  label: string;
  on: boolean;
  onToggle: (v: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          className="accent-amber-400"
          checked={on}
          onChange={(e) => onToggle(e.target.checked)}
        />
        <span className="font-medium">{label}</span>
      </label>
      <div
        className={`flex flex-wrap items-center gap-2 pl-6 text-sm ${on ? "" : "opacity-40"}`}
      >
        {children}
      </div>
    </div>
  );
}

function RangeIn({ v, onChange }: { v: Range; onChange: (r: Range) => void }) {
  const num = (x: number) => (Number.isNaN(x) ? "" : x);
  const cls = `${field} w-20 px-2 py-1 font-mono`;
  return (
    <span className="inline-flex items-center gap-1">
      (
      <input
        type="number"
        className={cls}
        value={num(v[0])}
        onChange={(e) => onChange([e.target.valueAsNumber, v[1]])}
      />
      to
      <input
        type="number"
        className={cls}
        value={num(v[1])}
        onChange={(e) => onChange([v[0], e.target.valueAsNumber])}
      />
      )
    </span>
  );
}

function Game({ room, state }: { room: Room; state: RoomState }) {
  const { round, seed, settings } = state;
  const [t0] = useState(() => Date.now());
  const [now, setNow] = useState(t0);
  const [next] = useState(() => problemStream(seed, settings));
  const [prob, setProb] = useState(next);
  const [score, setScore] = useState(0);
  const [val, setVal] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const sentDone = useRef(false);

  const elapsed = (now - t0) / 1000;
  const countdown = Math.ceil(COUNTDOWN - elapsed);
  const left = Math.max(
    0,
    Math.ceil(settings.duration - (elapsed - COUNTDOWN)),
  );
  const live = countdown <= 0 && left > 0;
  const over = left <= 0;

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (live) input.current?.focus();
  }, [live]);
  useEffect(() => {
    if (over && !sentDone.current) {
      sentDone.current = true;
      room.report(round, score, true);
    }
  }, [over, room, round, score]);

  const onInput = (v: string) => {
    if (!live) return;
    setVal(v);
    if (v.trim() !== "" && Number(v) === prob.answer) {
      const s = score + 1;
      setScore(s);
      setProb(next());
      setVal("");
      room.report(round, s);
    }
  };

  return (
    <div className="grid gap-8 md:grid-cols-[1fr_240px]">
      <section className="space-y-6">
        <div className="flex justify-between font-mono text-lg">
          <span>
            Seconds left:{" "}
            <b className={left <= 10 && live ? "text-red-400" : ""}>
              {countdown > 0 ? settings.duration : left}
            </b>
          </span>
          <span>
            Score: <b className="text-amber-400">{score}</b>
          </span>
        </div>
        <div className="flex h-72 flex-col items-center justify-center gap-6 rounded-2xl border border-white/10 bg-white/[0.02]">
          {countdown > 0 ? (
            <div className="font-mono text-8xl font-bold text-amber-400">
              {countdown}
            </div>
          ) : over ? (
            <div className="text-center space-y-2">
              <div className="text-white/60">Time!</div>
              <div className="font-mono text-6xl font-bold">{score}</div>
              <div className="text-white/50 text-sm">waiting for others…</div>
            </div>
          ) : (
            <>
              <div className="font-mono text-5xl md:text-6xl font-bold">
                {prob.text} =
              </div>
              <input
                ref={input}
                inputMode="numeric"
                autoComplete="off"
                className={`${field} w-48 text-center font-mono text-3xl`}
                value={val}
                onChange={(e) => onInput(e.target.value)}
              />
            </>
          )}
        </div>
      </section>
      <Scoreboard room={room} players={state.players} />
    </div>
  );
}

function Scoreboard({ room, players }: { room: Room; players: Player[] }) {
  const max = Math.max(1, ...players.map((p) => p.score));
  const ranked = players
    .map((p, i) => ({ p, color: COLORS[i % 4] }))
    .sort((a, b) => b.p.score - a.p.score);
  return (
    <aside className="space-y-3">
      <div className="text-sm text-white/60">Live</div>
      {ranked.map(({ p, color }) => (
        <div key={p.id} className={`space-y-1 ${p.online ? "" : "opacity-40"}`}>
          <div className="flex justify-between text-sm">
            <span className={p.id === room.myId ? "font-bold" : ""}>
              {p.name}
              {!p.online && " (left)"}
              {p.done && p.online && " ✓"}
            </span>
            <span className="font-mono">{p.score}</span>
          </div>
          <div className="h-2 rounded-full bg-white/5">
            <div
              className="h-2 rounded-full transition-all duration-300"
              style={{ width: `${(p.score / max) * 100}%`, background: color }}
            />
          </div>
        </div>
      ))}
    </aside>
  );
}

function Results({ room, state }: { room: Room; state: RoomState }) {
  const ranked = state.players
    .map((p, i) => ({ p, color: COLORS[i % 4] }))
    .sort((a, b) => b.p.score - a.p.score);
  const rank = (score: number) =>
    1 + ranked.filter((r) => r.p.score > score).length;
  const medal = ["🥇", "🥈", "🥉", "4th"];
  const me = ranked.find((r) => r.p.id === room.myId);
  const won = ranked.length > 1 && me && rank(me.p.score) === 1;

  return (
    <div className="mx-auto max-w-md space-y-6 pt-4">
      <h2 className="text-center text-3xl font-bold">
        {ranked.length === 1 ? "Round over" : won ? "You win!" : "Results"}
      </h2>
      <div className="space-y-2">
        {ranked.map(({ p, color }) => (
          <div
            key={p.id}
            className="flex items-center gap-3 rounded-xl bg-white/5 px-4 py-3"
            style={{ borderLeft: `4px solid ${color}` }}
          >
            <span className="w-8 text-xl">{medal[rank(p.score) - 1]}</span>
            <span className="flex-1">
              {p.name}
              {p.id === room.myId && (
                <span className="text-white/40"> (you)</span>
              )}
              {!p.online && <span className="text-white/40"> (left)</span>}
            </span>
            <span className="font-mono text-2xl font-bold">{p.score}</span>
          </div>
        ))}
      </div>
      <p className="text-center text-sm text-white/40">
        {state.settings.duration}s round
      </p>
      {room.isHost ? (
        <div className="grid grid-cols-2 gap-3">
          <button className={primary} onClick={room.start}>
            Rematch
          </button>
          <button className={ghost} onClick={room.toLobby}>
            Lobby / settings
          </button>
        </div>
      ) : (
        <p className="text-center text-white/60">
          Waiting for the host to rematch…
        </p>
      )}
    </div>
  );
}
