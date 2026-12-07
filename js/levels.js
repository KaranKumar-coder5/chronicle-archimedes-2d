(function (root) {
  'use strict';

  var DIR = {
    UP: 0,
    RIGHT: 1,
    DOWN: 2,
    LEFT: 3
  };

  var DIR_VECTORS = [
    { dx: 0, dy: -1, name: 'UP', cardinal: 'North' },
    { dx: 1, dy: 0, name: 'RIGHT', cardinal: 'East' },
    { dx: 0, dy: 1, name: 'DOWN', cardinal: 'South' },
    { dx: -1, dy: 0, name: 'LEFT', cardinal: 'West' }
  ];

  // Gravity shifts 90 degrees clockwise every 5 valid actions:
  // DOWN (South) -> LEFT (West) -> UP (North) -> RIGHT (East)
  var GRAVITY_ORDER = [DIR.DOWN, DIR.LEFT, DIR.UP, DIR.RIGHT];

  var LEVELS = [
    {
      id: 'folio-1',
      number: 1,
      title: 'Folio I: The First Helix',
      subtitle: 'Controlled Tutorial',
      description:
        'Master rotation and lifting with a single Archimedes screw-pump before fading marginalia ink begins cycling.',
      cols: 8,
      rows: 5,
      actionsPerShift: 5,
      initialGravityIndex: 0, // DOWN
      inkGraceSeconds: 15,
      inkTotalSeconds: 120,
      inkTaintPenaltyPct: 15,
      inkCycle: {
        dormant: 8,
        warning: 3.5,
        active: 3.0,
        fading: 1.5
      },
      grid: [
        '########',
        '#C....##',
        '#####P##',
        '#####S##',
        '########'
      ],
      pumps: [
        {
          id: 'P1',
          label: 'Pump I',
          roman: 'I',
          x: 5,
          y: 2,
          initialDir: DIR.DOWN
        }
      ],
      springs: [
        { id: 'S1', x: 5, y: 3 }
      ],
      cisterns: [
        {
          id: 'C1',
          label: 'Cistern I',
          x: 1,
          y: 1,
          required: 3
        }
      ],
      inkZones: [
        { x: 3, y: 1, label: 'Upper Conduit Ink Seal' }
      ],
      marginaliaNotes: [
        { x: 0.7, y: 0.7, text: 'Fig. I — Cochlea Archimedis' },
        { x: 5.1, y: 4.55, text: 'Fons Aquae (Spring)' },
        { x: 0.8, y: 2.75, text: 'Gravitas mutatur post V actus' }
      ]
    },
    {
      id: 'folio-2',
      number: 2,
      title: 'Folio II: The Bifurcated Aqueduct',
      subtitle: 'Complex Dual-Target Challenge',
      description:
        'Route water parcels across split West and East lanes into both cisterns while gravity shifts every fifth action.',
      cols: 11,
      rows: 7,
      actionsPerShift: 5,
      initialGravityIndex: 0, // DOWN
      inkGraceSeconds: 6,
      inkTotalSeconds: 95,
      inkTaintPenaltyPct: 16,
      inkCycle: {
        dormant: 7.5,
        warning: 3.5,
        active: 3.0,
        fading: 1.5
      },
      grid: [
        '###########',
        '#A.#####.B#',
        '##P..P..P##',
        '#####.#####',
        '#####P#####',
        '#####S#####',
        '###########'
      ],
      pumps: [
        {
          id: 'P1',
          label: 'Pump I (Lower Lift)',
          roman: 'I',
          x: 5,
          y: 4,
          initialDir: DIR.RIGHT
        },
        {
          id: 'P2',
          label: 'Pump II (Splitter)',
          roman: 'II',
          x: 5,
          y: 2,
          initialDir: DIR.DOWN
        },
        {
          id: 'P3',
          label: 'Pump III (West Lift)',
          roman: 'III',
          x: 2,
          y: 2,
          initialDir: DIR.UP
        },
        {
          id: 'P4',
          label: 'Pump IV (East Lift)',
          roman: 'IV',
          x: 8,
          y: 2,
          initialDir: DIR.DOWN
        }
      ],
      springs: [
        { id: 'S1', x: 5, y: 5 }
      ],
      cisterns: [
        {
          id: 'A',
          label: 'West Cistern A',
          x: 1,
          y: 1,
          required: 2
        },
        {
          id: 'B',
          label: 'East Cistern B',
          x: 9,
          y: 1,
          required: 2
        }
      ],
      inkZones: [
        { x: 4, y: 2, label: 'West Lane Ink Blot' },
        { x: 6, y: 2, label: 'East Lane Ink Blot' }
      ],
      marginaliaNotes: [
        { x: 0.6, y: 0.58, text: 'Cisterna Occidentalis (II)' },
        { x: 7.3, y: 0.58, text: 'Cisterna Orientalis (II)' },
        { x: 1.3, y: 3.9, text: 'Via Sinistra (West Lane)' },
        { x: 7.2, y: 3.9, text: 'Via Dextra (East Lane)' },
        { x: 4.1, y: 6.55, text: 'Cave Atramentum (Beware Ink)' }
      ]
    }
  ];

  var api = {
    DIR: DIR,
    DIR_VECTORS: DIR_VECTORS,
    GRAVITY_ORDER: GRAVITY_ORDER,
    LEVELS: LEVELS
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.ChronicleLevels = api;
})(typeof window !== 'undefined' ? window : globalThis);
