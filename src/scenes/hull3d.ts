import Phaser from 'phaser';
import type { ResonanceScene } from './Resonance';

/** Placeholder while the 3D set is built: throws, so XG plays as HD. */
export class Hull3D {
  constructor(public sc: Phaser.Scene) { throw new Error('hull3d: not yet'); }
  ready() {}
  dim(_k: number) {}
  set(_s: ResonanceScene) {}
  shot(): Promise<string> { return Promise.resolve(''); }
}
