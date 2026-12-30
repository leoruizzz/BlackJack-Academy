import type { Metadata } from 'next';
import { TrainingScreen } from '@/components/training/TrainingScreen';

export const metadata: Metadata = { title: 'Count trainer — Blackjack Academy' };

export default function TrainPage() {
  return <TrainingScreen />;
}
