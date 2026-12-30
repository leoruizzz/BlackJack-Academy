'use client';

import { useEffect, useState } from 'react';

/** True while the media query matches. False on the server and on the first render. */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setMatches(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [query]);
  return matches;
}

/** Phone-sized screens: narrower than Tailwind's `md`, or a phone turned sideways (very short). */
export const useIsMobile = () => useMediaQuery('(max-width: 767px), (max-height: 500px)');
/** Wider than tall. */
export const useIsLandscape = () => useMediaQuery('(orientation: landscape)');
/** Touch screens without a mouse: keyboard hints are useless there. */
export const useIsTouch = () => useMediaQuery('(hover: none) and (pointer: coarse)');
