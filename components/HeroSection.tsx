'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import HorizonGrid, { type HorizonGridHandle } from './HorizonGrid';
import { useArena } from '@/hooks/useArena';
import { profileLinks } from '@/lib/site';

export default function HeroSection() {
  const gridRef = useRef<HorizonGridHandle>(null);
  const { canLaunch, launch, preload } = useArena({
    getPose: () => gridRef.current?.getPose(),
    onStart: () => gridRef.current?.pause(),
    onEnd: () => gridRef.current?.resume(),
  });

  // P for play: the only keyboard way in. Nothing on the page mentions it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'KeyP' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      void launch();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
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
    <div className="relative flex h-full w-full flex-col">
      <div className="fixed inset-0 z-0 bg-bg">
        <HorizonGrid
          ref={gridRef}
          canLaunch={canLaunch}
          onLaunch={() => void launch()}
          onIntent={preload}
        />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_10%,transparent_0%,transparent_42%,rgba(0,0,0,0.45)_76%,rgba(0,0,0,0.9)_100%)]" />
      </div>

      <div className="relative z-10 flex min-h-0 w-full flex-1 flex-col justify-center">
        <div className="max-w-5xl">
          <motion.h1
            aria-label={name}
            variants={container}
            initial="hidden"
            animate="show"
            className="mb-7 flex flex-col items-start text-[clamp(2.5rem,min(6.5vw,12vh),5.75rem)] short:mb-4 tiny:mb-3 font-black uppercase leading-[0.84] tracking-[-0.085em] text-white [text-shadow:0_0_22px_rgba(255,42,42,0.16)] [-webkit-text-stroke:1px_rgba(255,42,42,0.2)]"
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
            className="mb-5 flex max-w-4xl flex-wrap items-center gap-x-3 gap-y-2 font-mono text-[0.72rem] uppercase tracking-[0.2em] text-brand-red/90 sm:tracking-[0.34em] md:text-base md:tracking-[0.38em] short:mb-3 tiny:max-sm:hidden"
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
            className="mb-10 max-w-2xl short:mb-6 tiny:hidden"
          >
            <p className="text-base leading-relaxed text-text-primary/80 sm:text-lg md:text-2xl short:text-base">
              <a
                href="https://xkcd.com/1838/"
                target="_blank"
                rel="noopener noreferrer"
                className="transition-colors duration-700 hover:text-text-primary"
              >
                Stirring the pile until it starts looking right
              </a>
            </p>
            <p className="mt-2 text-sm leading-relaxed text-text-secondary md:text-base short:text-sm">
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
        className="relative z-10 flex flex-wrap pb-6 pt-4 tiny:hidden gap-x-5 gap-y-1 font-mono text-[0.6rem] uppercase tracking-[0.18em] text-text-secondary/60"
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
