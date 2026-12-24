'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import HorizonGrid, { type HorizonGridHandle } from './HorizonGrid';
import type { ArenaHandle } from './arena/Arena';
import { profileLinks } from '@/lib/site';

// The arena is a desktop thing: it needs a mouse and a keyboard. Phones and
// tablets get the grid only, and never download the game.
function arenaAllowed() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(pointer: fine)').matches &&
    window.innerWidth >= 900
  );
}

let arenaModule: Promise<typeof import('./arena/Arena')> | null = null;
// A failed download is forgotten, so the next hold or P press tries again.
const loadArena = () =>
  (arenaModule ??= import('./arena/Arena').catch((err) => {
    arenaModule = null;
    throw err;
  }));

export default function HeroSection({ arena = false }: { arena?: boolean }) {
  const gridRef = useRef<HorizonGridHandle>(null);
  const arenaRef = useRef<ArenaHandle | null>(null);
  const launching = useRef(false);
  const [canLaunch, setCanLaunch] = useState(false);

  const launch = useCallback(async () => {
    if (launching.current || !arenaAllowed()) return;
    launching.current = true;
    try {
      const { mountArena } = await loadArena();
      const pose = gridRef.current?.getPose();
      if (!pose) throw new Error('grid not ready');
      gridRef.current?.pause();
      arenaRef.current = mountArena({
        pose,
        onExit: () => {
          arenaRef.current = null;
          launching.current = false;
          gridRef.current?.resume();
        },
      });
    } catch {
      launching.current = false;
      gridRef.current?.resume();
    }
  }, []);

  useEffect(() => {
    const update = () => setCanLaunch(arenaAllowed());
    update();
    window.addEventListener('resize', update);
    // P for play: the only keyboard way in.
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'KeyP' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      void launch();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('keydown', onKey);
      arenaRef.current?.destroy();
    };
  }, [launch]);

  const name = 'PAYMANSHU SHARMA';
  const nameLines = ['PAYMANSHU', 'SHARMA'];
  const descriptorSegments = ['ML Engineer', 'Product Engineer']; //  'Bangalore',

  const container = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: 0.05,
        delayChildren: 0.2,
      }
    }
  };

  const item = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0, transition: { type: 'spring' as const, stiffness: 300, damping: 24 } }
  };

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div className="fixed inset-0 z-0 bg-bg">
        <HorizonGrid
          ref={gridRef}
          canLaunch={canLaunch}
          onLaunch={() => void launch()}
          onIntent={() => void loadArena().catch(() => {})}
        />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_10%,transparent_0%,transparent_42%,rgba(0,0,0,0.45)_76%,rgba(0,0,0,0.9)_100%)]" />
      </div>

      <div className="relative z-10 flex h-full w-full flex-col justify-center pb-28 pt-24">
        <div className="max-w-5xl">
          <motion.h1
            aria-label={name}
            variants={container}
            initial="hidden"
            animate="show"
            className="mb-8 flex flex-col items-start text-[clamp(3.1rem,10vw,9rem)] font-black uppercase leading-[0.84] tracking-[-0.085em] text-white [text-shadow:0_0_22px_rgba(255,42,42,0.16)] [-webkit-text-stroke:1px_rgba(255,42,42,0.2)]"
          >
            {nameLines.map((line) => (
              <span key={line} className="inline-flex max-w-full whitespace-nowrap">
                {line.split('').map((char, index) => (
                  <motion.span
                    key={`${line}-${index}`}
                    variants={item}
                    className={char === ' ' ? 'w-[0.3em]' : ''}
                  >
                    {char}
                  </motion.span>
                ))}
              </span>
            ))}
          </motion.h1>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.45, ease: 'easeOut' }}
            className="mb-5 flex max-w-4xl flex-wrap items-center gap-x-3 gap-y-2 font-mono text-[0.72rem] uppercase tracking-[0.34em] text-brand-red/90 md:text-sm md:tracking-[0.42em]"
          >
            {descriptorSegments.map((segment, index) => (
              <span key={segment} className="flex items-center gap-x-3">
                <span>{segment}</span>
                {index < descriptorSegments.length - 1 && <span className="text-brand-red/55">/</span>}
              </span>
            ))}
          </motion.div>

          {/* Real copy for search: without it the page is ~40 words of chrome
              and Google crawls it but won't index it. Line one is the owner's
              motto from xkcd 1838; its link is meant to be found, not seen.
              Use the motto once on the site. */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.55, ease: 'easeOut' }}
            className="mb-10 max-w-xl"
          >
            <p className="text-base leading-relaxed text-text-secondary md:text-lg">
              <a
                href="https://xkcd.com/1838/"
                target="_blank"
                rel="noopener noreferrer"
                className="transition-colors duration-700 hover:text-text-primary/80"
              >
                Stirring the pile until it starts looking right
              </a>
            </p>
            <p className="mt-2 text-sm leading-relaxed text-text-secondary/70">
              PS: also open to quick chats, AI-agent first (check the{' '}
              <Link
                href="/experience"
                className="transition-colors duration-300 hover:text-brand-red"
              >
                experience
              </Link>{' '}
              out)
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.7 }}
          >
            {arena ? (
              <div className="flex flex-wrap items-center gap-6">
                {canLaunch ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void launch()}
                      className="group relative overflow-hidden border border-brand-red/50 px-6 py-3 font-mono text-sm uppercase tracking-widest transition-colors duration-300 hover:border-brand-red"
                    >
                      <div className="absolute inset-0 translate-y-full bg-brand-red/10 transition-transform duration-300 ease-out group-hover:translate-y-0" />
                      <span className="relative z-10 flex items-center gap-2">
                        <span className="text-brand-red">&gt;</span> Play Grid Arena
                      </span>
                    </button>
                    <span className="font-mono text-xs uppercase tracking-[0.24em] text-text-secondary/80">
                      or press P · Esc for controls
                    </span>
                  </>
                ) : (
                  <p className="font-mono text-xs uppercase tracking-[0.24em] text-text-secondary">
                    Grid Arena needs a keyboard and a bigger screen. Open this link on a laptop.
                  </p>
                )}
              </div>
            ) : (
            <div className="flex flex-wrap items-center gap-6">
              <Link
                href="/experience"
                className="group relative overflow-hidden border border-border px-6 py-3 font-mono text-sm uppercase tracking-widest transition-colors duration-300 hover:border-brand-red/50"
              >
                <div className="absolute inset-0 translate-y-full bg-brand-red/10 transition-transform duration-300 ease-out group-hover:translate-y-0" />
                <span className="relative z-10 flex items-center gap-2">
                  <span className="text-brand-red">&gt;</span> Initialize Experience
                </span>
              </Link>

              <Link
                href="/thoughts"
                className="group flex items-center gap-2 font-mono text-sm uppercase tracking-widest text-text-primary/90 transition-colors duration-300 hover:text-brand-red"
              >
                {/* Touch screens have no hover to reveal the caret, so it stays on there. */}
                <span className="-ml-4 text-brand-red opacity-0 transition-all duration-300 group-hover:ml-0 group-hover:opacity-100 pointer-coarse:ml-0 pointer-coarse:opacity-100">&gt;</span>
                Read Thoughts
              </Link>
            </div>
            )}
          </motion.div>
        </div>
      </div>

      {/* Home has no footer, so the rel="me" profile links live here. Kept
          small and dim on purpose: they're for search, the hero stays the focus. */}
      <motion.nav
        aria-label="Elsewhere"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.8, delay: 1.0 }}
        className="absolute inset-x-0 bottom-6 z-10 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[0.6rem] uppercase tracking-[0.18em] text-text-secondary/60"
      >
        {profileLinks.map((profile) => (
          <a
            key={profile.href}
            href={profile.href}
            rel="me noopener noreferrer"
            target="_blank"
            className="transition-colors duration-300 hover:text-brand-red"
          >
            {profile.label}
          </a>
        ))}
      </motion.nav>
    </div>
  );
}
