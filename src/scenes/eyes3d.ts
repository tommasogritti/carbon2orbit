import Phaser from 'phaser';
import type { EyesModel } from '../eyes/model';

export class Eyes3D {
  constructor(public sc: Phaser.Scene, public m: EyesModel) { throw new Error('eyes3d: not yet'); }
  ready() { /* */ }
  set(_t: number, _flash: number) { /* */ }
  grab(_fn: (c: HTMLCanvasElement) => void) { /* */ }
  shot(): Promise<string> { return Promise.resolve(''); }
}
