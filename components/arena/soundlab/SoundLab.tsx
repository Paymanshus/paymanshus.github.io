"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  METHODS,
  PAGES,
  ZZFX_PARAMS,
  createLab,
  type Lab,
  type LabSound,
  type MethodId,
  type SampleSource,
} from "./engine";

type Picks = Partial<Record<LabSound, MethodId>>;
type Notes = Partial<Record<LabSound, string>>;

const STORE = "arena-sound-lab";
const BURST_GAP: Partial<Record<LabSound, number>> = {
  blaster: 0.13,
  hit: 0.13,
  jump: 0.5,
  rail: 0.9,
  rocket: 0.8,
  shotgun: 1.0,
  shotgunOldPump: 1.0,
};

// A short scripted firefight, to hear a method's sounds together rather than alone.
const FIGHT: [number, LabSound][] = [
  [0, "blaster"],
  [0.13, "blaster"],
  [0.18, "hit"],
  [0.26, "blaster"],
  [0.31, "hit"],
  [0.39, "blaster"],
  [0.44, "crit"],
  [0.5, "kill"],
  [0.9, "enemyShot"],
  [1.25, "hurt"],
  [1.5, "pickup"],
  [1.8, "shotgun"],
  [1.86, "shieldHit"],
  [2.3, "shieldBreak"],
  [2.9, "jump"],
  [3.3, "land"],
  [3.5, "rocket"],
  [3.95, "explosion"],
  [4.1, "kill"],
];

export default function SoundLab() {
  const labRef = useRef<Lab | null>(null);
  const [page, setPage] = useState(PAGES[0].id);
  const [gameMix, setGameMix] = useState(true);
  const [vary, setVary] = useState(true);
  const [matchLoudness, setMatchLoudness] = useState(true);
  const [volume, setVolume] = useState(0.7);
  const [picks, setPicks] = useState<Picks>({});
  const [notes, setNotes] = useState<Notes>({});
  const [sources, setSources] = useState<SampleSource[]>([]);
  const [source, setSource] = useState("");
  const [files, setFiles] = useState<Partial<Record<LabSound, string>>>({});
  const [playing, setPlaying] = useState("");
  const [copied, setCopied] = useState("");

  const lab = useCallback(() => {
    if (!labRef.current) {
      labRef.current = createLab();
      (window as unknown as { __soundLab?: Lab }).__soundLab = labRef.current; // hook for automated checks
    }
    return labRef.current;
  }, []);

  // restore picks/notes, page from hash, sample manifest
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(STORE) ?? "{}");
      // Read after mount on purpose: the page is prerendered, and reading
      // localStorage during render would mismatch the static HTML.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPicks(s.picks ?? {});
      setNotes(s.notes ?? {});
    } catch {
      /* ignore */
    }
    const fromHash = () => {
      const h = window.location.hash.slice(1);
      if (PAGES.some((p) => p.id === h)) setPage(h);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    fetch("/sfx-lab/manifest.json")
      .then((r) => (r.ok ? r.json() : { sources: [] }))
      .then((m: { sources: SampleSource[] }) => {
        setSources(m.sources ?? []);
        setSource(m.sources?.[0]?.id ?? "");
      })
      .catch(() => {});
    return () => {
      window.removeEventListener("hashchange", fromHash);
      labRef.current?.close();
    };
  }, []);

  useEffect(() => {
    labRef.current?.setSources(sources);
    labRef.current?.setActiveSource(source);
  }, [sources, source]);
  useEffect(() => labRef.current?.setVolume(volume), [volume]);

  const save = (p: Picks, n: Notes) => {
    try {
      localStorage.setItem(STORE, JSON.stringify({ picks: p, notes: n }));
    } catch {
      /* ignore */
    }
  };

  const ready = () => {
    const l = lab();
    l.setSources(sources);
    l.setActiveSource(source);
    l.setVolume(volume);
    return l;
  };

  const flash = (key: string, secs: number) => {
    setPlaying(key);
    window.setTimeout(
      () => setPlaying((k) => (k === key ? "" : k)),
      Math.max(150, secs * 1000),
    );
  };

  const play = async (m: MethodId, id: LabSound, times = 1) => {
    const l = ready();
    const gap = BURST_GAP[id] ?? 0.45;
    const t0 = l.now() + 0.03;
    let dur = 0;
    for (let i = 0; i < times; i++)
      dur = await l.play(m, id, {
        gameMix,
        matchLoudness,
        vary: vary ? 0.05 : 0,
        at: t0 + i * gap,
      });
    flash(`${m}:${id}`, (times - 1) * gap + dur);
  };

  const abAll = async (id: LabSound) => {
    const l = ready();
    let t = l.now() + 0.05;
    for (const m of METHODS) {
      if (!l.has(m.id, id)) continue;
      const buf = await l.render(m.id, id);
      if (!buf) continue;
      const startIn = t - l.now();
      window.setTimeout(
        () => flash(`${m.id}:${id}`, buf.duration),
        Math.max(0, startIn * 1000),
      );
      await l.play(m.id, id, { gameMix, matchLoudness, vary: 0, at: t });
      t += Math.max(0.6, buf.duration + 0.35);
    }
  };

  const fight = async (m: MethodId) => {
    const l = ready();
    await Promise.all(FIGHT.map(([, id]) => l.render(m, id)));
    const t0 = l.now() + 0.05;
    for (const [at, id] of FIGHT)
      if (l.has(m, id))
        await l.play(m, id, { gameMix, matchLoudness, vary: vary ? 0.05 : 0, at: t0 + at });
    flash(`fight:${m}`, 5);
  };

  const pick = (id: LabSound, m: MethodId) => {
    const next = { ...picks, [id]: picks[id] === m ? undefined : m };
    setPicks(next);
    save(next, notes);
  };

  const note = (id: LabSound, v: string) => {
    const next = { ...notes, [id]: v };
    setNotes(next);
    save(picks, next);
  };

  const drop = async (id: LabSound, file: File | undefined) => {
    if (!file) return;
    try {
      await ready().addFile(id, file);
      setFiles((f) => ({ ...f, [id]: file.name }));
      void play("samples", id);
    } catch {
      setFiles((f) => ({ ...f, [id]: `couldn't decode ${file.name}` }));
    }
  };

  const copy = (text: string, key: string) => {
    void navigator.clipboard?.writeText(text);
    setCopied(key);
    window.setTimeout(() => setCopied((k) => (k === key ? "" : k)), 1200);
  };

  const current = useMemo(
    () => PAGES.find((p) => p.id === page) ?? PAGES[0],
    [page],
  );
  const pickCount = Object.values(picks).filter(Boolean).length;
  const total = PAGES.reduce((n, p) => n + p.sounds.length, 0);

  return (
    <div className="min-h-screen bg-bg px-6 pb-24 pt-24 font-mono text-text-primary md:px-12">
      <header className="mb-8 max-w-5xl">
        <p className="mb-2 text-xs uppercase tracking-[0.3em] text-brand-red">
          Grid Arena · test page
        </p>
        <h1 className="mb-4 font-sans text-4xl font-black uppercase tracking-[-0.04em] md:text-5xl">
          Sound lab
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-text-secondary">
          Every game sound, made five ways. Click ▶ to play, ×4 to hear it
          repeated the way the game fires it, A/B to play every method in a row.
          Star the one you like per sound; picks and notes stay in this browser.
          Drop any audio file on a row to audition it in the Samples column.
        </p>
      </header>

      {/* methods legend + global controls */}
      <section className="mb-8 grid max-w-6xl gap-6 lg:grid-cols-[1fr_300px]">
        <dl className="grid gap-2 text-xs leading-relaxed sm:grid-cols-2">
          {METHODS.map((m) => (
            <div key={m.id} className="border border-border p-3">
              <dt className="mb-1 uppercase tracking-[0.18em] text-brand-red">
                {m.label}
              </dt>
              <dd className="text-text-secondary">{m.blurb}</dd>
              {(m.id !== "samples" || sources.length > 0) && (
                <button
                  type="button"
                  onClick={() => void fight(m.id)}
                  className={`mt-2 text-[11px] uppercase tracking-[0.18em] hover:text-brand-red ${playing === `fight:${m.id}` ? "text-brand-red" : "text-text-primary/80"}`}
                >
                  ▶ Firefight (5 s mix)
                </button>
              )}
            </div>
          ))}
        </dl>
        <div className="flex flex-col gap-4 border border-border p-4 text-xs uppercase tracking-[0.16em] text-text-secondary">
          <label className="flex flex-col gap-2">
            <span className="flex justify-between">
              Volume{" "}
              <b className="text-text-primary">{Math.round(volume * 100)}</b>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="accent-[var(--color-brand-red)]"
            />
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={gameMix}
              onChange={(e) => setGameMix(e.target.checked)}
              className="accent-[var(--color-brand-red)]"
            />
            Game mix (room reverb + compressor)
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={vary}
              onChange={(e) => setVary(e.target.checked)}
              className="accent-[var(--color-brand-red)]"
            />
            ±5% pitch per shot, like the game
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={matchLoudness}
              onChange={(e) => setMatchLoudness(e.target.checked)}
              className="accent-[var(--color-brand-red)]"
            />
            Match loudness to v2 (fair A/B)
          </label>
          {sources.length > 0 && (
            <label className="flex flex-col gap-2">
              Sample set
              <select
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className="border border-border bg-bg p-1 text-text-primary"
              >
                {sources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="border-t border-border pt-3">
            Picks {pickCount}/{total}
            <div className="mt-2 flex gap-4">
              <button
                type="button"
                className="text-text-primary hover:text-brand-red"
                onClick={() =>
                  copy(JSON.stringify({ picks, notes }, null, 2), "export")
                }
              >
                {copied === "export" ? "Copied" : "Copy as JSON"}
              </button>
              <button
                type="button"
                className="hover:text-brand-red"
                onClick={() => {
                  setPicks({});
                  save({}, notes);
                }}
              >
                Clear picks
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* pages */}
      <nav className="mb-6 flex flex-wrap gap-2 text-xs uppercase tracking-[0.2em]">
        {PAGES.map((p) => (
          <a
            key={p.id}
            href={`#${p.id}`}
            onClick={() => setPage(p.id)}
            className={`border px-4 py-2 transition-colors ${p.id === page ? "border-brand-red text-text-primary" : "border-border text-text-secondary hover:text-text-primary"}`}
          >
            {p.label}{" "}
            <span className="text-text-secondary">{p.sounds.length}</span>
          </a>
        ))}
      </nav>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] border-collapse text-xs">
          <thead>
            <tr className="text-left uppercase tracking-[0.16em] text-text-secondary">
              <th className="w-[230px] border-b border-border p-3 font-normal">
                Sound
              </th>
              {METHODS.map((m) => (
                <th
                  key={m.id}
                  className="border-b border-border p-3 font-normal"
                >
                  {m.label}
                </th>
              ))}
              <th className="w-[200px] border-b border-border p-3 font-normal">
                Notes
              </th>
            </tr>
          </thead>
          <tbody>
            {current.sounds.map((s) => (
              <tr
                key={s.id}
                className="align-top"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void drop(s.id, e.dataTransfer.files[0]);
                }}
              >
                <td className="border-b border-border p-3">
                  <div className="mb-1 text-sm text-text-primary">
                    {s.label}
                  </div>
                  <div className="mb-2 leading-relaxed text-text-secondary">
                    {s.use}
                  </div>
                  <div className="flex gap-3 uppercase tracking-[0.14em]">
                    <button
                      type="button"
                      className="text-brand-red hover:text-text-primary"
                      onClick={() => void abAll(s.id)}
                    >
                      A/B all
                    </button>
                    {s.prompt !== "—" && (
                      <button
                        type="button"
                        title={s.prompt}
                        className="text-text-secondary hover:text-text-primary"
                        onClick={() => copy(s.prompt, s.id)}
                      >
                        {copied === s.id ? "Copied" : "AI prompt"}
                      </button>
                    )}
                  </div>
                </td>
                {METHODS.map((m) => (
                  <Cell
                    key={m.id}
                    available={labAvailable(m.id, s.id, sources, source, files)}
                    active={playing === `${m.id}:${s.id}`}
                    picked={picks[s.id] === m.id}
                    fileName={m.id === "samples" ? files[s.id] : undefined}
                    emptyText={
                      m.id === "samples" ? "Drop a file on this row" : "—"
                    }
                    onPlay={() => void play(m.id, s.id)}
                    onBurst={() => void play(m.id, s.id, 4)}
                    onPick={() => pick(s.id, m.id)}
                    onFile={(f) => void drop(s.id, f)}
                    isSamples={m.id === "samples"}
                  />
                ))}
                <td className="border-b border-border p-3">
                  <textarea
                    value={notes[s.id] ?? ""}
                    onChange={(e) => note(s.id, e.target.value)}
                    rows={2}
                    placeholder="too sharp, needs more low end…"
                    className="w-full resize-y border border-border bg-transparent p-2 text-xs text-text-primary placeholder:text-text-secondary/50"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <footer className="mt-10 max-w-3xl text-xs leading-relaxed text-text-secondary">
        Sample sets come from <code>public/sfx-lab/manifest.json</code>. Add a
        set by dropping files in <code>public/sfx-lab/&lt;set&gt;/</code> and
        listing them there; see <code>components/arena/soundlab/README.md</code>
        .
      </footer>
    </div>
  );
}

function labAvailable(
  m: MethodId,
  id: LabSound,
  sources: SampleSource[],
  source: string,
  files: Partial<Record<LabSound, string>>,
) {
  // Mirrors engine.has() without needing the AudioContext before a click.
  if (m === "samples")
    return !!files[id] || !!sources.find((s) => s.id === source)?.files[id];
  return HAS[m](id);
}

const V2_SOUNDS = new Set<LabSound>(
  PAGES.flatMap((p) => p.sounds.map((s) => s.id)),
);
const HAS: Record<Exclude<MethodId, "samples">, (id: LabSound) => boolean> = {
  v2: (id) => V2_SOUNDS.has(id),
  retro: (id) => V2_SOUNDS.has(id),
  v3: (id) => id !== "shotgunOldPump" && id !== "launch",
  zzfx: (id) => !!ZZFX_PARAMS[id],
};

function Cell(p: {
  available: boolean;
  active: boolean;
  picked: boolean;
  fileName?: string;
  emptyText: string;
  isSamples: boolean;
  onPlay: () => void;
  onBurst: () => void;
  onPick: () => void;
  onFile: (f: File | undefined) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <td
      className={`border-b border-border p-3 transition-colors ${p.active ? "bg-brand-red/15" : ""} ${p.picked ? "outline outline-1 -outline-offset-1 outline-brand-red" : ""}`}
    >
      {p.available ? (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={p.onPlay}
            className="border border-border px-3 py-1.5 text-sm hover:border-brand-red"
            aria-label="Play"
          >
            ▶
          </button>
          <button
            type="button"
            onClick={p.onBurst}
            className="text-text-secondary hover:text-text-primary"
            aria-label="Play four times"
          >
            ×4
          </button>
          <button
            type="button"
            onClick={p.onPick}
            className={
              p.picked
                ? "text-brand-red"
                : "text-text-secondary hover:text-brand-red"
            }
            aria-label="Pick"
          >
            {p.picked ? "★" : "☆"}
          </button>
        </div>
      ) : (
        <span className="text-text-secondary/60">{p.emptyText}</span>
      )}
      {p.isSamples && (
        <div className="mt-2">
          {p.fileName && (
            <div className="mb-1 truncate text-[11px] text-text-secondary">
              {p.fileName}
            </div>
          )}
          <button
            type="button"
            className="text-[11px] uppercase tracking-[0.14em] text-text-secondary hover:text-text-primary"
            onClick={() => input.current?.click()}
          >
            Choose file…
          </button>
          <input
            ref={input}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => p.onFile(e.target.files?.[0])}
          />
        </div>
      )}
    </td>
  );
}
