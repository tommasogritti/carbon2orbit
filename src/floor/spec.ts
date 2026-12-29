import type { FloorSpec } from './model';
/** The Auckland floor. The stations and what goes where follow Rocket Lab's own tour (docs/research/factory-floor.md); where they stand, the times and the tug are the game's. */
export const AUCKLAND: FloorSpec = {
  lanes: [[-20.5, -6, 20.5, -6], [-20.5, 6, 20.5, 6], [-20.5, -6, -20.5, 6], [-11.5, -6, -11.5, 6], [11.5, -6, 11.5, 6], [20.5, -6, 20.5, 6]],
  stops: [
    { id: 'carbon', kind: 'source', name: 'STORES', gives: 'roll', at: [-19.5, -6] },
    { id: 'fittings', kind: 'source', name: 'STORES', gives: 'fittings', at: [-16, -6] },
    { id: 'harness', kind: 'source', name: 'STORES', gives: 'harness', at: [-12.5, -6] },
    { id: 'laminate', kind: 'work', name: 'LAMINATE ROOM', takes: 'roll', gives: 'tube', time: 36, at: [-5, -6] },
    { id: 'rosie', kind: 'work', name: 'ROSIE', takes: 'tube', gives: 'stage', time: 24, at: [6, -6] },
    { id: 'mech', kind: 'work', name: 'MECHANICAL', takes: 'fittings', gives: 'nonopus', time: 30, count: 2, at: [16.5, -6] },
    { id: 'dock', kind: 'source', name: 'DOCK', gives: 'engines', at: [-17, 6] },
    { id: 'kick', kind: 'work', name: 'KICK STAGE', takes: 'harness', gives: 'kick', time: 36, at: [16, 6] },
    { id: 'line', kind: 'line', name: 'THE LINE', at: [0, 6] },
    { id: 'lineb', kind: 'line', name: 'THE LINE', at: [0.5, -6] },
  ],
  start: [-11.5, 0],
  items: { roll: { name: 'carbon roll' }, fittings: { name: 'valves and tubes' }, harness: { name: 'harness kit' }, tube: { name: 'cured stage', long: true }, stage: { name: 'trimmed stage', long: true }, nonopus: { name: 'nonopus' }, engines: { name: 'three engines' }, kick: { name: 'kick stage' } },
  build: ['stage', 'nonopus', 'engines', 'engines', 'engines', 'stage', 'kick'], on: [-1, 0, 0, 0, 0, 0, 5], ahead: 3,
  speed: 4.6, slow: 2.3, shift: 320, three: 170,
  tour: { at: 72, dur: 11, box: [9.8, -3, 13.2, 3] },
};
