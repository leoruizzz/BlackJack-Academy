import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Blackjack Academy — Casino Simulator',
  description: 'Learn blackjack basic strategy and Hi-Lo card counting at an animated casino table. Practice chips only.',
};

export const viewport: Viewport = {
  themeColor: '#0a120e',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans">{children}</body>
    </html>
  );
}
