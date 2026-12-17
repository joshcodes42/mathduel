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

// Lane colours are the only accents in the UI: colour always means "which player".
const LANES = ["#FF5A36", "#3DD9C5", "#B79CFF", "#FFD23F"];
const DURATIONS = [30, 60, 120, 180, 300];

const btnBase =
  "inline-flex items-center justify-center gap-2 rounded-full font-semibold transition active:scale-[0.98] disabled:opacity-35 disabled:pointer-events-none";
const btnPrimary = `${btnBase} bg-snow text-ink hover:bg-white px-6 h-12 semiwide`;
const btnGhost = `${btnBase} border border-line text-snow hover:border-fog hover:bg-white/[0.03] px-5 h-11`;
const inputCls =
  "h-12 rounded-2xl bg-deep/70 border border-line px-4 text-snow placeholder:text-fog/50 outline-none focus:border-snow/70 transition";

type Lane = {
  id: string;
  name: string;
  score: number;
  color: string;
  me?: boolean;
  note?: string;
  dim?: boolean;
};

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
          : `Couldn't connect (${(e as { type?: string }).type ?? "unknown error"}). Check the code and try again.`,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5 md:px-8">
        <button
          onClick={() => room && confirm("Leave this room?") && leave()}
          className="flex items-center gap-2.5 text-lg font-black wide tracking-tight"
          aria-label="mathduel home"
        >
          <span className="flex flex-col gap-[3px]" aria-hidden>
            <span className="h-[5px] w-4 rounded-full bg-ember" />
            <span className="h-[5px] w-6 rounded-full bg-teal" />
          </span>
          mathduel
        </button>
        {room && state && (
          <div className="flex items-center gap-3 text-sm text-fog">
            <span className="hidden sm:inline">
              {state.players.length} in room
            </span>
            <span className="rounded-full border border-line px-3 py-1 font-bold tnum semiwide text-snow tracking-[0.15em]">
              {room.code}
            </span>
          </div>
        )}
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-16 md:px-8">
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
          <Results key={state.round} room={room} state={state} />
        )}
      </main>
    </div>
  );
}

/* ───────────────────────── Track: the race view, used everywhere ───────────────────────── */

function Track({ lanes, big = false }: { lanes: Lane[]; big?: boolean }) {
  const leader = Math.max(0, ...lanes.map((l) => l.score));
  // finish line moves out ahead of the leader in blocks of 10 so the race never "ends" visually
  const target = Math.max(10, Math.ceil((leader + 4) / 10) * 10);
  const ticks = target / 5;
  return (
    <div className="space-y-2.5">
      {lanes.map((l) => {
        const pct = Math.min(100, (l.score / target) * 100);
        const lead = l.score === leader && leader > 0;
        return (
          <div
            key={l.id}
            className={`grid grid-cols-[minmax(0,4.5rem)_1fr] sm:grid-cols-[minmax(0,7.5rem)_1fr] items-center gap-3 md:grid-cols-[minmax(0,10rem)_1fr] ${l.dim ? "opacity-40" : ""}`}
          >
            <div className="min-w-0">
              <div
                className={`truncate text-sm ${l.me ? "font-bold text-snow" : "text-snow/80"}`}
              >
                {l.name}
              </div>
              {l.note && <div className="text-xs text-fog">{l.note}</div>}
            </div>
            <div
              className={`relative ${big ? "h-11" : "h-9"} rounded-full bg-deep/80 ring-1 ring-inset ring-line/70`}
            >
              {/* distance ticks every 5 answers */}
              {Array.from({ length: ticks - 1 }, (_, i) => (
                <span
                  key={i}
                  className="absolute top-1/2 h-3 w-px -translate-y-1/2 bg-line"
                  style={{ left: `${((i + 1) / ticks) * 100}%` }}
                />
              ))}
              <div
                className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-300 ease-out"
                style={{
                  width: `calc((100% - ${big ? 44 : 36}px) * ${pct / 100} + ${big ? 44 : 36}px)`,
                  background: `linear-gradient(90deg, transparent, ${l.color}33 60%, ${l.color}66)`,
                }}
              />
              <div
                className="absolute top-1/2 -translate-y-1/2 transition-[left] duration-300 ease-out"
                style={{
                  left: `calc((100% - ${big ? 44 : 36}px) * ${pct / 100})`,
                }}
              >
                <div
                  className={`flex ${big ? "h-11 min-w-11" : "h-9 min-w-9"} items-center justify-center rounded-full px-2 text-sm font-black tnum semiwide text-ink`}
                  style={{
                    background: l.color,
                    boxShadow: lead ? `0 0 24px ${l.color}88` : undefined,
                  }}
                >
                  {l.score}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ───────────────────────── Home ───────────────────────── */

const DEMO = ["You", "Kai", "Noor", "Ren"];

function DemoRace() {
  const [scores, setScores] = useState([0, 0, 0, 0]);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setScores([14, 11, 16, 9]);
      return;
    }
    const speed = [0.55, 0.42, 0.5, 0.36];
    const id = setInterval(() => {
      setScores((s) =>
        Math.max(...s) >= 38
          ? [0, 0, 0, 0]
          : s.map((x, i) => x + (Math.random() < speed[i] ? 1 : 0)),
      );
    }, 420);
    return () => clearInterval(id);
  }, []);
  return (
    <Track
      lanes={DEMO.map((name, i) => ({
        id: name,
        name,
        score: scores[i],
        color: LANES[i],
        me: i === 0,
      }))}
    />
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
  const invited = !!new URLSearchParams(location.search).get("room");

  return (
    <div className="space-y-14 pt-6 md:pt-14">
      <div className="grid grid-cols-[minmax(0,1fr)] items-end gap-10 lg:grid-cols-[1.45fr_1fr]">
        <div className="min-w-0 space-y-6">
          <h1 className="text-[clamp(2.5rem,6.5vw,5.5rem)] break-words font-black wide leading-[0.92] tracking-[-0.03em]">
            First to the answer wins.
          </h1>
          <p className="max-w-[46ch] text-lg leading-relaxed text-fog">
            Mental-math races for up to {MAX_PLAYERS} friends. Everyone gets the
            same problems on the same clock, and each answer counts the instant
            it's right.
          </p>
        </div>

        <div className="rounded-[28px] border border-line bg-panel/70 p-6 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.6)] backdrop-blur md:p-7">
          <label className="block space-y-2">
            <span className="text-sm text-fog">Your name</span>
            <input
              className={`${inputCls} w-full text-lg`}
              value={name}
              maxLength={16}
              placeholder="Player"
              onChange={(e) => setName(e.target.value)}
            />
          </label>

          {invited ? (
            <button
              className={`${btnPrimary} mt-5 w-full h-14 text-lg`}
              disabled={busy}
              onClick={() => onJoin(code, n)}
            >
              {busy ? "Joining…" : `Join room ${code.toUpperCase()}`}
            </button>
          ) : (
            <button
              className={`${btnPrimary} mt-5 w-full h-14 text-lg`}
              disabled={busy}
              onClick={() => onCreate(n)}
            >
              {busy ? "Connecting…" : "Create a room"}
            </button>
          )}

          <div className="my-5 flex items-center gap-3 text-xs text-fog/70">
            <span className="h-px flex-1 bg-line" />
            {invited ? "or start your own" : "or join a friend"}
            <span className="h-px flex-1 bg-line" />
          </div>

          {invited ? (
            <button
              className={`${btnGhost} w-full`}
              disabled={busy}
              onClick={() => onCreate(n)}
            >
              Create a room instead
            </button>
          ) : (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (code.trim()) onJoin(code, n);
              }}
            >
              <input
                className={`${inputCls} min-w-0 flex-1 text-center text-lg font-bold semiwide uppercase tracking-[0.3em]`}
                value={code}
                maxLength={5}
                placeholder="Code"
                aria-label="Room code"
                onChange={(e) =>
                  setCode(
                    e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""),
                  )
                }
              />
              <button
                className={btnGhost}
                disabled={busy || code.trim().length < 5}
              >
                Join
              </button>
            </form>
          )}

          {error && (
            <p className="mt-4 rounded-2xl border border-ember/40 bg-ember/10 px-4 py-3 text-sm text-[#ffb4a3]">
              {error}
            </p>
          )}
        </div>
      </div>

      <section
        className="rounded-[28px] border border-line/70 bg-deep/40 p-5 md:p-7"
        aria-label="Example race"
      >
        <div className="mb-5 flex items-baseline justify-between">
          <span className="text-sm text-fog">What a round looks like</span>
          <span className="text-sm text-fog/70">
            Create a room with no one else for solo practice
          </span>
        </div>
        <DemoRace />
      </section>
    </div>
  );
}

/* ───────────────────────── Lobby ───────────────────────── */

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
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 pt-4 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
      <section className="space-y-8">
        <div>
          <div className="text-sm text-fog">Room code</div>
          <div className="mt-1 flex flex-wrap items-center gap-x-6 gap-y-3">
            <div className="text-[clamp(3.5rem,9vw,6.5rem)] font-black wide leading-none tracking-[0.06em]">
              {room.code}
            </div>
            <button
              className={btnGhost}
              onClick={() => {
                navigator.clipboard.writeText(link);
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              }}
            >
              {copied ? "Link copied" : "Copy invite link"}
            </button>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-xl font-bold semiwide">Starting grid</h2>
            <span className="text-sm text-fog tnum">
              {state.players.length} of {MAX_PLAYERS} lanes
            </span>
          </div>
          {Array.from({ length: MAX_PLAYERS }, (_, i) => {
            const p = state.players[i];
            return p ? (
              <div
                key={p.id}
                className="flex h-16 items-center gap-4 rounded-2xl border border-line bg-panel/60 pl-2 pr-5"
              >
                <span
                  className="flex h-12 w-12 items-center justify-center rounded-xl text-lg font-black wide text-ink"
                  style={{ background: LANES[i] }}
                >
                  {i + 1}
                </span>
                <span className="flex-1 truncate text-lg font-semibold">
                  {p.name}
                  {p.id === room.myId && (
                    <span className="font-normal text-fog"> (you)</span>
                  )}
                </span>
                {p.host && <span className="text-sm text-fog">Host</span>}
              </div>
            ) : (
              <div
                key={i}
                className="flex h-16 items-center gap-4 rounded-2xl border border-dashed border-line/80 pl-2 pr-5 text-fog/70"
              >
                <span
                  className="flex h-12 w-12 items-center justify-center rounded-xl border border-dashed border-line text-lg font-black wide"
                  style={{ color: LANES[i] }}
                >
                  {i + 1}
                </span>
                Open lane
              </div>
            );
          })}
        </div>

        {room.isHost ? (
          <button
            className={`${btnPrimary} h-16 w-full text-xl`}
            disabled={!!err}
            onClick={room.start}
          >
            {state.players.length === 1
              ? "Start solo round"
              : `Start race with ${state.players.length}`}
          </button>
        ) : (
          <div className="flex h-16 items-center justify-center gap-3 rounded-full border border-line text-fog">
            <span className="h-2 w-2 animate-pulse rounded-full bg-teal" />
            Waiting for the host to start
          </div>
        )}
      </section>

      <section className="h-fit space-y-6 rounded-[28px] border border-line bg-panel/50 p-6 md:p-7">
        <div className="flex items-baseline justify-between">
          <h2 className="text-xl font-bold semiwide">Round settings</h2>
          {!room.isHost && (
            <span className="text-sm text-fog">Set by the host</span>
          )}
        </div>
        <fieldset disabled={!room.isHost} className="space-y-6">
          <div className="space-y-2.5">
            <div className="text-sm text-fog">Length</div>
            <div className="grid grid-cols-5 gap-1 rounded-full bg-deep/80 p-1 ring-1 ring-inset ring-line">
              {DURATIONS.map((x) => (
                <button
                  key={x}
                  type="button"
                  onClick={() => update((d) => void (d.duration = x))}
                  className={`h-10 rounded-full text-sm font-bold tnum transition ${s.duration === x ? "bg-snow text-ink" : "text-fog hover:text-snow"}`}
                >
                  {x < 60 ? `${x}s` : `${x / 60}m`}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <OpRow
              symbol="+"
              label="Addition"
              on={s.add.on}
              onToggle={(v) => update((d) => void (d.add.on = v))}
            >
              <RangeIn
                v={s.add.a}
                onChange={(r) => update((d) => void (d.add.a = r))}
              />
              <span className="text-fog">+</span>
              <RangeIn
                v={s.add.b}
                onChange={(r) => update((d) => void (d.add.b = r))}
              />
            </OpRow>
            <OpRow
              symbol="−"
              label="Subtraction"
              on={s.sub.on}
              onToggle={(v) => update((d) => void (d.sub.on = v))}
            >
              <span className="text-fog">Addition problems run backwards</span>
            </OpRow>
            <OpRow
              symbol="×"
              label="Multiplication"
              on={s.mul.on}
              onToggle={(v) => update((d) => void (d.mul.on = v))}
            >
              <RangeIn
                v={s.mul.a}
                onChange={(r) => update((d) => void (d.mul.a = r))}
              />
              <span className="text-fog">×</span>
              <RangeIn
                v={s.mul.b}
                onChange={(r) => update((d) => void (d.mul.b = r))}
              />
            </OpRow>
            <OpRow
              symbol="÷"
              label="Division"
              on={s.div.on}
              onToggle={(v) => update((d) => void (d.div.on = v))}
            >
              <span className="text-fog">
                Multiplication problems run backwards
              </span>
            </OpRow>
          </div>
        </fieldset>
        {err && <p className="text-sm text-[#ffb4a3]">{err}</p>}
      </section>
    </div>
  );
}

function OpRow({
  symbol,
  label,
  on,
  onToggle,
  children,
}: {
  symbol: string;
  label: string;
  on: boolean;
  onToggle: (v: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`rounded-2xl border p-3 transition ${on ? "border-line bg-deep/50" : "border-transparent"}`}
    >
      <label className="flex cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          className="peer sr-only"
          checked={on}
          onChange={(e) => onToggle(e.target.checked)}
        />
        <span
          className={`flex h-9 w-9 items-center justify-center rounded-xl text-xl font-black transition peer-focus-visible:outline-2 peer-focus-visible:outline-snow ${on ? "bg-snow text-ink" : "bg-deep text-fog ring-1 ring-inset ring-line"}`}
        >
          {symbol}
        </span>
        <span className={`font-semibold ${on ? "" : "text-fog"}`}>{label}</span>
        <span
          className={`ml-auto h-6 w-10 rounded-full p-0.5 transition ${on ? "bg-teal" : "bg-line"}`}
        >
          <span
            className={`block h-5 w-5 rounded-full bg-ink transition ${on ? "translate-x-4" : ""}`}
          />
        </span>
      </label>
      {on && (
        <div className="mt-3 flex flex-wrap items-center gap-2 pl-12 text-sm">
          {children}
        </div>
      )}
    </div>
  );
}

function RangeIn({ v, onChange }: { v: Range; onChange: (r: Range) => void }) {
  const num = (x: number) => (Number.isNaN(x) ? "" : x);
  const cls =
    "h-9 w-16 rounded-lg bg-deep border border-line px-2 text-center font-semibold tnum outline-none focus:border-snow/70";
  return (
    <span className="inline-flex items-center gap-1.5 rounded-xl">
      <input
        type="number"
        aria-label="minimum"
        className={cls}
        value={num(v[0])}
        onChange={(e) => onChange([e.target.valueAsNumber, v[1]])}
      />
      <span className="text-fog">to</span>
      <input
        type="number"
        aria-label="maximum"
        className={cls}
        value={num(v[1])}
        onChange={(e) => onChange([v[0], e.target.valueAsNumber])}
      />
    </span>
  );
}

/* ───────────────────────── Game ───────────────────────── */

function lanesFor(players: Player[], myId: string, liveScore?: number): Lane[] {
  return players.map((p, i) => ({
    id: p.id,
    name: p.name,
    score: p.id === myId && liveScore !== undefined ? liveScore : p.score,
    color: LANES[i % 4],
    me: p.id === myId,
    dim: !p.online,
    note: !p.online ? "Left" : p.done ? "Finished" : undefined,
  }));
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
  const myIndex = state.players.findIndex((p) => p.id === room.myId);
  const myColor = LANES[Math.max(0, myIndex) % 4];

  const elapsed = (now - t0) / 1000;
  const countdown = Math.ceil(COUNTDOWN - elapsed);
  const remaining = Math.max(
    0,
    settings.duration - Math.max(0, elapsed - COUNTDOWN),
  );
  const left = Math.ceil(remaining);
  const live = countdown <= 0 && remaining > 0;
  const over = remaining <= 0;
  const hot = live && left <= 10;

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
    <div className="space-y-8 pt-2">
      {/* clock: draining bar + big seconds */}
      <div className="space-y-4">
        <div className="h-1.5 overflow-hidden rounded-full bg-deep ring-1 ring-inset ring-line/60">
          <div
            className="h-full rounded-full transition-[width] duration-100 ease-linear"
            style={{
              width: `${(remaining / settings.duration) * 100}%`,
              background: hot ? "#FF5A36" : "#EEF0FF",
            }}
          />
        </div>
        <div className="flex items-end justify-between">
          <div>
            <div
              className={`text-5xl font-black wide tnum leading-none md:text-6xl ${hot ? "text-ember" : ""}`}
            >
              {countdown > 0 ? settings.duration : left}
            </div>
            <div className="mt-1 text-sm text-fog">seconds left</div>
          </div>
          <div className="text-right">
            <div
              key={score}
              className="pop text-5xl font-black wide tnum leading-none md:text-6xl"
              style={{ color: myColor }}
            >
              {score}
            </div>
            <div className="mt-1 text-sm text-fog">correct</div>
          </div>
        </div>
      </div>

      {/* problem stage */}
      <div className="relative flex min-h-[19rem] flex-col items-center justify-center gap-8 overflow-hidden rounded-[32px] border border-line bg-panel/50 px-4 py-10">
        {score > 0 && <div key={score} aria-hidden className="flash pointer-events-none absolute inset-0 rounded-[32px]" style={{ "--c": myColor } as React.CSSProperties} />}
        {countdown > 0 ? (
          <>
            <div
              key={countdown}
              className="tick text-[9rem] font-black wide leading-none"
              style={{ color: myColor }}
            >
              {countdown}
            </div>
            <div className="text-fog">Get ready</div>
          </>
        ) : over ? (
          <div className="space-y-2 text-center">
            <div className="text-2xl font-black wide">Time</div>
            <div className="text-fog">
              You got {score}. Waiting for everyone to finish.
            </div>
          </div>
        ) : (
          <>
            <div className="text-center text-[clamp(3rem,11vw,7.5rem)] font-black wide tnum leading-none tracking-[-0.02em]">
              {prob.text}
            </div>
            <input
              ref={input}
              inputMode="numeric"
              autoComplete="off"
              aria-label="Your answer"
              className="w-[min(18rem,80%)] border-b-2 border-line bg-transparent pb-2 text-center text-5xl font-black wide tnum outline-none transition focus:border-snow focus-visible:outline-none"
              value={val}
              onChange={(e) => onInput(e.target.value)}
            />
          </>
        )}
      </div>

      <Track big lanes={lanesFor(state.players, room.myId, score)} />
    </div>
  );
}

/* ───────────────────────── Results ───────────────────────── */

function RaceChart({
  players,
  duration,
}: {
  players: Player[];
  duration: number;
}) {
  const W = 640,
    H = 220,
    P = { l: 30, r: 12, t: 12, b: 26 };
  const max = Math.max(5, ...players.map((p) => p.score));
  const x = (ms: number) =>
    P.l + (Math.min(ms, duration * 1000) / (duration * 1000)) * (W - P.l - P.r);
  const y = (n: number) => H - P.b - (n / max) * (H - P.t - P.b);
  const step = [5, 10, 15, 30, 60].find((st) => duration / st <= 6) ?? 60;
  const xt = Array.from({ length: Math.floor(duration / step) + 1 }, (_, i) => i * step);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full"
      role="img"
      aria-label="Correct answers over time for each player"
    >
      {[0, Math.round(max / 2), max].map((v) => (
        <g key={v}>
          <line
            x1={P.l}
            x2={W - P.r}
            y1={y(v)}
            y2={y(v)}
            stroke="#2C3060"
            strokeDasharray={v ? "3 5" : undefined}
          />
          <text
            x={P.l - 8}
            y={y(v) + 4}
            textAnchor="end"
            fontSize="11"
            fill="#9AA0C8"
            className="tnum"
          >
            {v}
          </text>
        </g>
      ))}
      {xt.map((s) => (
        <text
          key={s}
          x={x(s * 1000)}
          y={H - 6}
          textAnchor="middle"
          fontSize="11"
          fill="#9AA0C8"
          className="tnum"
        >
          {s}s
        </text>
      ))}
      {players.map((p, i) => {
        const pts = [`${x(0)},${y(0)}`];
        p.times.forEach((t, k) =>
          pts.push(`${x(t)},${y(k)}`, `${x(t)},${y(k + 1)}`),
        );
        pts.push(`${x(duration * 1000)},${y(p.score)}`);
        return (
          <g key={p.id}>
            <polyline
              points={pts.join(" ")}
              fill="none"
              stroke={LANES[i % 4]}
              strokeWidth="2.5"
              strokeLinejoin="round"
              opacity={p.online ? 1 : 0.4}
            />
            <circle
              cx={x(duration * 1000)}
              cy={y(p.score)}
              r="4"
              fill={LANES[i % 4]}
            />
          </g>
        );
      })}
    </svg>
  );
}

function bestWindow(times: number[], windowMs = 10000) {
  let best = 0;
  for (let i = 0, j = 0; i < times.length; i++) {
    while (times[i] - times[j] >= windowMs) j++;
    best = Math.max(best, i - j + 1);
  }
  return best;
}

function Results({ room, state }: { room: Room; state: RoomState }) {
  const { settings } = state;
  const ranked = state.players
    .map((p, i) => ({ p, color: LANES[i % 4] }))
    .sort((a, b) => b.p.score - a.p.score);
  const rank = (score: number) =>
    1 + ranked.filter((r) => r.p.score > score).length;
  const me = ranked.find((r) => r.p.id === room.myId)?.p;
  const winners = ranked.filter((r) => rank(r.p.score) === 1);
  const solo = ranked.length === 1;

  // personal best per length + operation mix, kept in this browser
  const [pr] = useState(() => {
    if (!me) return null;
    const ops = (["add", "sub", "mul", "div"] as const)
      .filter((o) => settings[o].on)
      .join("");
    const key = `md-pr-${settings.duration}-${ops}`;
    const prev = Number(localStorage.getItem(key) ?? 0);
    if (me.score > prev) localStorage.setItem(key, String(me.score));
    return { prev, isNew: me.score > prev && me.score > 0 };
  });

  const headline = solo
    ? `${me?.score ?? 0} in ${settings.duration} seconds`
    : winners.length > 1
      ? "Dead heat"
      : winners[0].p.id === room.myId
        ? "You took it"
        : `${winners[0].p.name} took it`;

  return (
    <div className="space-y-10 pt-4">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="space-y-3">
          <h1 className="text-[clamp(2.5rem,7vw,5.5rem)] font-black wide leading-[0.95] tracking-[-0.03em]">
            {headline}
          </h1>
          {pr && (
            <p className="text-fog">
              {pr.isNew ? (
                <span className="inline-flex items-center gap-2 rounded-full bg-gold px-3 py-1 font-bold text-ink">
                  New personal best{pr.prev > 0 && `, up from ${pr.prev}`}
                </span>
              ) : pr.prev > 0 ? (
                `Your best at this setting is ${pr.prev}.`
              ) : null}
            </p>
          )}
        </div>
        {room.isHost ? (
          <div className="flex gap-3">
            <button
              className={`${btnPrimary} h-14 px-8 text-lg`}
              onClick={room.start}
            >
              Rematch
            </button>
            <button className={`${btnGhost} h-14`} onClick={room.toLobby}>
              Change settings
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3 text-fog">
            <span className="h-2 w-2 animate-pulse rounded-full bg-teal" />
            Waiting for the host to call a rematch
          </div>
        )}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[1fr_1.15fr]">
        <ol className="space-y-2.5">
          {ranked.map(({ p, color }) => {
            const r = rank(p.score);
            const pace = p.score
              ? (settings.duration / p.score).toFixed(1)
              : "–";
            return (
              <li
                key={p.id}
                className={`grid grid-cols-[3.5rem_1fr_auto] items-center gap-4 rounded-2xl border bg-panel/60 py-4 pl-4 pr-5 ${p.id === room.myId ? "border-snow/30" : "border-line"}`}
              >
                <span
                  className="text-4xl font-black wide tnum leading-none"
                  style={{ color: r === 1 ? color : "#9AA0C8" }}
                >
                  {r}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-lg font-semibold">
                    {p.name}
                    {p.id === room.myId && (
                      <span className="font-normal text-fog"> (you)</span>
                    )}
                    {!p.online && (
                      <span className="font-normal text-fog"> (left)</span>
                    )}
                  </div>
                  <div className="mt-1 flex gap-4 text-sm text-fog tnum">
                    <span>{pace}s per answer</span>
                    <span>Best 10s: {bestWindow(p.times)}</span>
                  </div>
                </div>
                <span
                  className="text-4xl font-black wide tnum"
                  style={{ color }}
                >
                  {p.score}
                </span>
              </li>
            );
          })}
        </ol>
        <div className="rounded-[28px] border border-line bg-deep/40 p-5 md:p-6">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-bold semiwide">Race replay</h2>
            <span className="text-sm text-fog">Correct answers over time</span>
          </div>
          <RaceChart players={state.players} duration={settings.duration} />
        </div>
      </div>
    </div>
  );
}
