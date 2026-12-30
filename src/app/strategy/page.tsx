import type { Metadata } from 'next';
import { StrategyDrill } from '@/components/drill/StrategyDrill';

export const metadata: Metadata = { title: 'Strategy drill — Blackjack Academy' };

export default function StrategyPage() {
  return <StrategyDrill />;
}
