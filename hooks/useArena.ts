'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ArenaHandle, ArenaPose } from '@/components/arena/Arena';
import { IDLE_POSE } from '@/lib/horizonGrid';

// The arena is a desktop thing: it needs a mouse and a keyboard. Phones and
// tablets never get a way in, and never download the game.
function arenaAllowed() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(pointer: fine)').matches &&
    window.innerWidth >= 900
  );
}

let arenaModule: Promise<typeof import('@/components/arena/Arena')> | null = null;
// A failed download is forgotten, so the next try starts it again.
const loadArena = () =>
  (arenaModule ??= import('@/components/arena/Arena').catch((err) => {
    arenaModule = null;
    throw err;
  }));

type ArenaHost = {
  /** The view the game takes over from. Null means not ready, so don't launch. */
  getPose?: () => ArenaPose | null | undefined;
  /** Called once the game covers the page, and when it hands back. */
  onStart?: () => void;
  onEnd?: () => void;
};

const idlePose = (): ArenaPose => ({
  position: [...IDLE_POSE.position],
  target: [...IDLE_POSE.target],
  time: 0,
  impacts: [],
});

/** Launches Grid Arena over the current page. */
export function useArena(host: ArenaHost = {}) {
  const hostRef = useRef(host);
  useEffect(() => {
    hostRef.current = host;
  });
  const arenaRef = useRef<ArenaHandle | null>(null);
  const launching = useRef(false);
  const mounted = useRef(false);
  const [canLaunch, setCanLaunch] = useState(false);

  const end = useCallback(() => {
    arenaRef.current = null;
    launching.current = false;
    document.documentElement.style.overflow = '';
    hostRef.current.onEnd?.();
  }, []);

  const launch = useCallback(async () => {
    if (launching.current || !arenaAllowed()) return;
    launching.current = true;
    try {
      const { mountArena } = await loadArena();
      // The visitor may have moved to another page during the download.
      if (!mounted.current) return;
      const { getPose = idlePose, onStart } = hostRef.current;
      const pose = getPose();
      if (!pose) throw new Error('view not ready');
      onStart?.();
      document.documentElement.style.overflow = 'hidden'; // no scrolling behind the game
      arenaRef.current = mountArena({ pose, onExit: end });
    } catch {
      end();
    }
  }, [end]);

  const preload = useCallback(() => {
    if (arenaAllowed()) void loadArena().catch(() => {});
  }, []);

  useEffect(() => {
    mounted.current = true;
    const update = () => setCanLaunch(arenaAllowed());
    update();
    window.addEventListener('resize', update);
    return () => {
      mounted.current = false;
      window.removeEventListener('resize', update);
      arenaRef.current?.destroy();
      arenaRef.current = null;
      launching.current = false;
      document.documentElement.style.overflow = '';
    };
  }, []);

  return { canLaunch, launch, preload };
}
