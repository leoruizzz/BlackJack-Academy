'use client';

import { Canvas } from '@react-three/fiber';
import { CameraRig, ChipRack, Dealer, Lights, LocalEnvironment, LookHint, Room, ShoeView, TableModel, TrayView } from '../table3d/Table3D';
import { DealerSlot } from '../table3d/DealerModel';

/** The Play table from your seat, with only the tray and shoe filled: for training your eye. */
export function DeckEyeScene({ trayCards, shoeCards, decks, guide, cutFromMouth }: { trayCards: number; shoeCards: number; decks: number; guide: boolean; cutFromMouth: number }) {
  return (
    <div className="absolute inset-0">
      <Canvas shadows dpr={[1, 2]} camera={{ fov: 53, near: 0.02, far: 40, position: [0, 0.54, 0.69] }} gl={{ antialias: true }}>
        <color attach="background" args={['#120806']} />
        <fog attach="fog" args={['#120806', 3, 10]} />
        <LocalEnvironment />
        <Lights />
        <Room />
        <TableModel />
        <ChipRack />
        <ShoeView remaining={shoeCards} cutFromMouth={cutFromMouth} />
        <TrayView discarded={trayCards} decks={decks} guide={guide} />
        <DealerSlot fallback={<Dealer />} />
        <CameraRig />
      </Canvas>
      <LookHint />
    </div>
  );
}
