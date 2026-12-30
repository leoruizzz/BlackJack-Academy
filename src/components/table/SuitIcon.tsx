import type { CSSProperties } from 'react';
import type { Suit } from '@/engine';

const PATHS: Record<Exclude<Suit, 'clubs'>, string> = {
  hearts: 'M50 91C50 91 6 63 6 34C6 18 18 8 31 8C40 8 47 13 50 21C53 13 60 8 69 8C82 8 94 18 94 34C94 63 50 91 50 91Z',
  diamonds: 'M50 4L87 50L50 96L13 50Z',
  spades: 'M50 5C42 22 9 40 9 62C9 76 20 84 32 84C40 84 45 81 48 76C47 85 43 91 35 95L65 95C57 91 53 85 52 76C55 81 60 84 68 84C80 84 91 76 91 62C91 40 58 22 50 5Z',
};

interface SuitIconProps {
  suit: Suit;
  size: number;
  className?: string;
  style?: CSSProperties;
}

/** Vector suits render identically on every OS (unicode ♥/♦ sometimes become emoji on Windows). */
export function SuitIcon({ suit, size, className, style }: SuitIconProps) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} style={style} aria-hidden="true">
      {suit === 'clubs' ? (
        <g fill="currentColor">
          <circle cx="50" cy="29" r="19" />
          <circle cx="28" cy="58" r="19" />
          <circle cx="72" cy="58" r="19" />
          <circle cx="50" cy="52" r="11" />
          <path d="M45 56L55 56C55 77 59 88 67 95L33 95C41 88 45 77 45 56Z" />
        </g>
      ) : (
        <path d={PATHS[suit]} fill="currentColor" />
      )}
    </svg>
  );
}
