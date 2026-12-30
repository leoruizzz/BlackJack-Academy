import type { Metadata } from 'next';
import { DeckEye } from '@/components/decks/DeckEye';

export const metadata: Metadata = { title: 'Deck eye — Blackjack Academy' };

export default function DecksPage() {
  return <DeckEye />;
}
