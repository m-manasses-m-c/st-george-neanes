import { toBeDeepCloseTo, toMatchCloseTo } from 'jest-matcher-deep-close-to';
import { describe, expect, it } from 'vitest';

import type { ScoreElement } from '../../models/Element';
import {
  MartyriaElement,
  ModeKeyElement,
  NoteElement,
  TempoElement,
  TextBoxElement,
} from '../../models/Element';
import {
  Fthora,
  GorgonNeume,
  Ison,
  Note,
  QuantitativeNeume,
  TempoSign,
  TimeNeume,
} from '../../models/Neumes';
import { Scale, ScaleNote } from '../../models/Scales';
import {
  createPlaybackOptions,
  PlaybackService,
  selectTracks,
} from './PlaybackService';
import { getPracticeUnits } from './Practice';
expect.extend({ toBeDeepCloseTo, toMatchCloseTo });

describe('PlaybackService', () => {
  describe('constructTetrachordScale', () => {
    it('should construct the first half of a disjunct tetrachord scale with separating tone at the end', () => {
      const service = new PlaybackService();

      expect(service.constructTetrachordScale([1, 2, 3])).toEqual([
        1, 2, 3, 12,
      ]);
    });
  });

  describe('constructDiapasonScale', () => {
    it('should construct a disjunct octave scale', () => {
      const service = new PlaybackService();

      expect(service.constructDiapasonScale([1, 2, 3])).toEqual([
        1, 2, 3, 12, 1, 2, 3,
      ]);
    });
  });

  describe('constructZygosScale', () => {
    it('should construct the zygos scale', () => {
      const service = new PlaybackService();

      expect(service.constructZygosScale([1, 2, 3, 4], [5, 6, 7])).toEqual([
        1, 2, 3, 4, 5, 6, 7,
      ]);

      expect(service.constructZygosScale([18, 4, 16, 4], [12, 10, 8])).toEqual([
        18, 4, 16, 4, 12, 10, 8,
      ]);
    });
  });

  describe('constructKlitonScale', () => {
    it('should construct the kliton scale', () => {
      const service = new PlaybackService();

      expect(service.constructKlitonScale([10, 20, 30], [1, 2, 3])).toEqual([
        1, 10, 20, 30, 1, 2, 3,
      ]);

      expect(service.constructKlitonScale([14, 12, 4], [12, 10, 8])).toEqual([
        12, 14, 12, 4, 12, 10, 8,
      ]);
    });
  });

  describe('constructSpathiScale', () => {
    it('should construct the spathi scale from ke', () => {
      const service = new PlaybackService();

      expect(service.constructSpathiKeScale([4, 5, 6, 7], [1, 2, 3])).toEqual([
        1, 2, 3, 4, 5, 6, 7,
      ]);

      expect(
        service.constructSpathiKeScale([20, 4, 4, 14], [12, 10, 8]),
      ).toEqual([12, 10, 8, 20, 4, 4, 14]);
    });
  });

  describe('constructSpathiGaScale', () => {
    it('should construct the spathi scale from ga', () => {
      const service = new PlaybackService();

      expect(service.constructSpathiGaScale([2, 3, 4, 5], [1, 6, 7])).toEqual([
        1, 2, 3, 4, 5, 6, 7,
      ]);

      expect(
        service.constructSpathiGaScale([20, 4, 4, 14], [12, 10, 8]),
      ).toEqual([12, 20, 4, 4, 14, 10, 8]);
    });
  });

  describe('computePlaybackSequence', () => {
    it.each([
      ['tempoLeft', TempoSign.Slow],
      ['tempo', TempoSign.SlowAbove],
      ['tempoRight', TempoSign.Slow],
    ] as const)(
      'should apply %s on a right-aligned martyria to subsequent notes',
      (placement, sign) => {
        const service = new PlaybackService();
        const elements = [
          getTempoChange(120),
          getNote(QuantitativeNeume.Ison),
          getMartyria({ alignRight: true, [placement]: sign, bpm: 60 }),
          getNote(QuantitativeNeume.Ison),
          getNote(QuantitativeNeume.Ison),
        ];

        const events = service.computePlaybackSequence(
          elements,
          getDefaultWorkspaceOptions(),
          true,
        );

        expect(events.map((event) => event.bpm)).toEqual([120, 60, 60]);
        expect(events.map((event) => event.duration)).toEqual([0.5, 1, 1]);
        expect(events.map((event) => event.absoluteTime)).toEqual([
          0, 0.5, 1.5,
        ]);
      },
    );

    it.each`
      scaleNote            | expectedFrequency
      ${ScaleNote.VouLow}  | ${80.84}
      ${ScaleNote.GaLow}   | ${87.31}
      ${ScaleNote.ThiLow}  | ${98}
      ${ScaleNote.KeLow}   | ${110}
      ${ScaleNote.Zo}      | ${121.12}
      ${ScaleNote.Ni}      | ${130.81}
      ${ScaleNote.Pa}      | ${146.83}
      ${ScaleNote.Vou}     | ${161.67}
      ${ScaleNote.Ga}      | ${174.62}
      ${ScaleNote.Thi}     | ${196}
      ${ScaleNote.Ke}      | ${220}
      ${ScaleNote.ZoHigh}  | ${242.24}
      ${ScaleNote.NiHigh}  | ${261.63}
      ${ScaleNote.PaHigh}  | ${293.67}
      ${ScaleNote.VouHigh} | ${323.35}
      ${ScaleNote.GaHigh}  | ${349.23}
      ${ScaleNote.ThiHigh} | ${392}
      ${ScaleNote.KeHigh}  | ${440.01}
    `(
      'should play the correct starting note for the 12-10-8 diatonic scale when no fthora is present',
      ({ scaleNote, expectedFrequency }) => {
        const service = new PlaybackService();

        const options = getDefaultWorkspaceOptions();
        options.diatonicIntervals = [12, 10, 8];

        const elements: ScoreElement[] = [];

        elements.push(getModeKey(1, Scale.Diatonic, scaleNote));
        elements.push(getNote(QuantitativeNeume.Ison));

        const events = service.computePlaybackSequence(elements, options, true);

        expect(events[0].frequency).toBeCloseTo(expectedFrequency, 2);
      },
    );

    it('should play the 12-10-8 diatonic scale', () => {
      const service = new PlaybackService();

      const options = getDefaultWorkspaceOptions();
      options.diatonicIntervals = [12, 10, 8];

      const elements: ScoreElement[] = [];

      elements.push(getModeKey(1, Scale.Diatonic, ScaleNote.VouLow));
      elements.push(getNote(QuantitativeNeume.Ison));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));

      const events = service.computePlaybackSequence(elements, options, true);
      const expectedFrequencies = [
        80.84, 87.31, 98, 110, 121.12, 130.81, 146.83, 161.67, 174.62, 196, 220,
        242.24, 261.63, 293.67, 323.35, 349.23, 392, 440.01,
      ];

      expect(events.map((x) => x.frequency)).toBeDeepCloseTo(
        expectedFrequencies,
        2,
      );
    });

    it.each`
      scaleNote        | expectedFrequency
      ${ScaleNote.Pa}  | ${146.83}
      ${ScaleNote.Vou} | ${158.59}
    `(
      'should play the correct starting note for the 8-10-12 legetos scale when no fthora is present',
      ({ scaleNote, expectedFrequency }) => {
        const service = new PlaybackService();

        const options = getDefaultWorkspaceOptions();
        options.legetosIntervals = [8, 10, 12];
        options.useLegetos = true;

        const elements: ScoreElement[] = [];

        elements.push(getModeKey(4, Scale.Diatonic, scaleNote));
        elements.push(getNote(QuantitativeNeume.Ison));

        const events = service.computePlaybackSequence(elements, options, true);

        expect(events[0].frequency).toBeCloseTo(expectedFrequency, 2);
      },
    );

    it.each`
      base                                                         | expectedFrequency
      ${QuantitativeNeume.HamiliPlusElaphron}                      | ${79.29}
      ${QuantitativeNeume.HamiliPlusApostrophos}                   | ${87.31}
      ${QuantitativeNeume.Hamili}                                  | ${98}
      ${QuantitativeNeume.ElaphronPlusApostrophos}                 | ${110}
      ${QuantitativeNeume.Elaphron}                                | ${118.81}
      ${QuantitativeNeume.Apostrophos}                             | ${130.81}
      ${QuantitativeNeume.Ison}                                    | ${146.83}
      ${QuantitativeNeume.Oligon}                                  | ${158.59}
      ${QuantitativeNeume.OligonPlusKentima}                       | ${174.62}
      ${QuantitativeNeume.OligonPlusKentimaAbove}                  | ${196}
      ${QuantitativeNeume.OligonPlusHypsiliRight}                  | ${220}
      ${QuantitativeNeume.OligonPlusHypsiliLeft}                   | ${237.62}
      ${QuantitativeNeume.PetastiPlusHypsiliPlusKentimaHorizontal} | ${261.63}
      ${QuantitativeNeume.PetastiPlusHypsiliPlusKentimaVertical}   | ${293.67}
      ${QuantitativeNeume.PetastiPlusDoubleHypsili}                | ${317.18}
      ${QuantitativeNeume.PetastiKentimataDoubleYpsili}            | ${349.23}
      ${QuantitativeNeume.PetastiKentimaDoubleYpsiliRight}         | ${392}
      ${QuantitativeNeume.PetastiKentimaDoubleYpsiliLeft}          | ${440.01}
    `(
      'should play the correct starting note for 8-10-12 legetos scale when no fthora is present',
      ({ base, expectedFrequency }) => {
        const service = new PlaybackService();

        const options = getDefaultWorkspaceOptions();
        options.legetosIntervals = [8, 10, 12];
        options.useLegetos = true;

        const elements: ScoreElement[] = [];

        elements.push(getModeKey(4, Scale.Diatonic, ScaleNote.Pa));
        elements.push(getNote(base));

        const events = service.computePlaybackSequence(elements, options, true);

        expect(events[0].frequency).toBeCloseTo(expectedFrequency, 2);
      },
    );

    it.each`
      scaleNote            | expectedFrequency
      ${ScaleNote.VouLow}  | ${77.78}
      ${ScaleNote.GaLow}   | ${87.31}
      ${ScaleNote.ThiLow}  | ${94.3}
      ${ScaleNote.KeLow}   | ${107.9}
      ${ScaleNote.Zo}      | ${116.54}
      ${ScaleNote.Ni}      | ${130.81}
      ${ScaleNote.Pa}      | ${141.29}
      ${ScaleNote.Vou}     | ${161.67}
      ${ScaleNote.Ga}      | ${174.62}
      ${ScaleNote.Thi}     | ${196}
      ${ScaleNote.Ke}      | ${211.69}
      ${ScaleNote.ZoHigh}  | ${242.24}
      ${ScaleNote.NiHigh}  | ${261.63}
      ${ScaleNote.PaHigh}  | ${293.67}
      ${ScaleNote.VouHigh} | ${317.18}
      ${ScaleNote.GaHigh}  | ${362.94}
      ${ScaleNote.ThiHigh} | ${392}
      ${ScaleNote.KeHigh}  | ${440.01}
    `(
      'should play the correct starting note for the 8-14-8 soft chromatic scale when no fthora is present',
      ({ scaleNote, expectedFrequency }) => {
        const service = new PlaybackService();

        const options = getDefaultWorkspaceOptions();
        options.softChromaticIntervals = [8, 14, 8];

        const elements: ScoreElement[] = [];

        elements.push(getModeKey(2, Scale.SoftChromatic, scaleNote));
        elements.push(getNote(QuantitativeNeume.Ison));

        const events = service.computePlaybackSequence(elements, options, true);

        expect(events[0].frequency).toBeCloseTo(expectedFrequency, 2);
      },
    );

    it('should play the 8-14-8 soft chromatic scale', () => {
      const service = new PlaybackService();

      const options = getDefaultWorkspaceOptions();
      options.softChromaticIntervals = [8, 14, 8];

      const elements: ScoreElement[] = [];

      elements.push(getModeKey(2, Scale.SoftChromatic, ScaleNote.VouLow));
      elements.push(getNote(QuantitativeNeume.Ison));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));

      const events = service.computePlaybackSequence(elements, options, true);
      const expectedFrequencies = [
        77.78, 87.31, 94.3, 107.9, 116.54, 130.81, 141.29, 161.67, 174.62, 196,
        211.69, 242.24, 261.63, 293.67, 317.18, 362.94, 392, 440.01,
      ];

      expect(events.map((x) => x.frequency)).toBeDeepCloseTo(
        expectedFrequencies,
        2,
      );
    });

    it.each`
      scaleNote            | expectedFrequency
      ${ScaleNote.VouLow}  | ${84.01}
      ${ScaleNote.GaLow}   | ${87.31}
      ${ScaleNote.ThiLow}  | ${98}
      ${ScaleNote.KeLow}   | ${103.83}
      ${ScaleNote.Zo}      | ${125.87}
      ${ScaleNote.Ni}      | ${130.81}
      ${ScaleNote.Pa}      | ${146.83}
      ${ScaleNote.Vou}     | ${155.57}
      ${ScaleNote.Ga}      | ${188.6}
      ${ScaleNote.Thi}     | ${196}
      ${ScaleNote.Ke}      | ${220}
      ${ScaleNote.ZoHigh}  | ${233.08}
      ${ScaleNote.NiHigh}  | ${282.57}
      ${ScaleNote.PaHigh}  | ${293.67}
      ${ScaleNote.VouHigh} | ${329.63}
      ${ScaleNote.GaHigh}  | ${349.23}
      ${ScaleNote.ThiHigh} | ${423.38}
      ${ScaleNote.KeHigh}  | ${440.01}
    `(
      'should play the correct starting note for the 6-20-4 hard chromatic scale when no fthora is present',
      ({ scaleNote, expectedFrequency }) => {
        const service = new PlaybackService();

        const options = getDefaultWorkspaceOptions();
        options.hardChromaticIntervals = [6, 20, 4];

        const elements: ScoreElement[] = [];

        elements.push(getModeKey(2, Scale.HardChromatic, scaleNote));
        elements.push(getNote(QuantitativeNeume.Ison));

        const events = service.computePlaybackSequence(elements, options, true);

        expect(events[0].frequency).toBeCloseTo(expectedFrequency, 2);
      },
    );

    it('should play the 6-20-4 hard chromatic scale', () => {
      const service = new PlaybackService();

      const options = getDefaultWorkspaceOptions();
      options.hardChromaticIntervals = [6, 20, 4];

      const elements: ScoreElement[] = [];

      elements.push(getModeKey(2, Scale.HardChromatic, ScaleNote.VouLow));
      elements.push(getNote(QuantitativeNeume.Ison));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));

      const events = service.computePlaybackSequence(elements, options, true);
      const expectedFrequencies = [
        84.01, 87.31, 98, 103.83, 125.87, 130.81, 146.83, 155.57, 188.6, 196,
        220, 233.08, 282.57, 293.67, 329.63, 349.23, 423.38, 440.01,
      ];

      expect(events.map((x) => x.frequency)).toBeDeepCloseTo(
        expectedFrequencies,
        2,
      );
    });

    it('should play the 12-12-6 enharmonic scale from Ga when enharmonic fthora on Ga and Zo', () => {
      const service = new PlaybackService();

      const options = getDefaultWorkspaceOptions();
      options.diatonicIntervals = [12, 10, 8];

      const elements: ScoreElement[] = [];

      elements.push(getModeKey(7, Scale.Diatonic, ScaleNote.Ga));
      elements.push(getNote(QuantitativeNeume.Ison));
      elements.push(
        getNote(QuantitativeNeume.PetastiPlusKentimaAbove, {
          fthora: Fthora.Enharmonic_Top,
        }),
      );
      elements.push(getNote(QuantitativeNeume.Apostrophos));
      elements.push(getNote(QuantitativeNeume.Apostrophos));
      elements.push(
        getNote(QuantitativeNeume.Apostrophos, {
          fthora: Fthora.Enharmonic_Top,
        }),
      );
      elements.push(getNote(QuantitativeNeume.Apostrophos));
      elements.push(getNote(QuantitativeNeume.Apostrophos));
      elements.push(getNote(QuantitativeNeume.Apostrophos));
      elements.push(
        getNote(QuantitativeNeume.PetastiPlusHypsiliPlusKentimaVertical),
      );
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));

      const events = service.computePlaybackSequence(elements, options, true);
      const expectedFrequencies = [
        174.62, 233.08, 220, 196, 174.62, 164.82, 146.83, 130.81, 261.63,
        293.67, 311.13,
      ];

      expect(events.map((x) => x.frequency)).toBeDeepCloseTo(
        expectedFrequencies,
        2,
      );
    });

    it('should play the 12-12-6 enharmonic scale from Ga with diatonic bottom when enharmonic fthora on Zo only', () => {
      const service = new PlaybackService();

      const options = getDefaultWorkspaceOptions();
      options.diatonicIntervals = [12, 10, 8];

      const elements: ScoreElement[] = [];

      elements.push(getModeKey(7, Scale.Diatonic, ScaleNote.Ga));
      elements.push(getNote(QuantitativeNeume.Ison));
      elements.push(
        getNote(QuantitativeNeume.PetastiPlusKentimaAbove, {
          fthora: Fthora.Enharmonic_Top,
        }),
      );
      elements.push(getNote(QuantitativeNeume.Apostrophos));
      elements.push(getNote(QuantitativeNeume.Apostrophos));
      elements.push(getNote(QuantitativeNeume.Apostrophos));
      elements.push(getNote(QuantitativeNeume.Apostrophos));
      elements.push(getNote(QuantitativeNeume.Apostrophos));
      elements.push(getNote(QuantitativeNeume.Apostrophos));
      elements.push(
        getNote(QuantitativeNeume.PetastiPlusHypsiliPlusKentimaVertical),
      );
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));

      const events = service.computePlaybackSequence(elements, options, true);
      const expectedFrequencies = [
        174.62, 233.08, 220, 196, 174.62, 161.67, 146.83, 130.81, 261.63,
        293.67, 323.35,
      ];

      expect(events.map((x) => x.frequency)).toBeDeepCloseTo(
        expectedFrequencies,
        2,
      );
    });

    it('should play the 12-12-6 enharmonic scale from Ga with diatonic bottom when permanent enharmonic zo is enabled', () => {
      const service = new PlaybackService();

      const options = getDefaultWorkspaceOptions();
      options.diatonicIntervals = [12, 10, 8];

      const elements: ScoreElement[] = [];

      elements.push(
        getModeKey(3, Scale.Diatonic, ScaleNote.Ga, {
          permanentEnharmonicZo: true,
        }),
      );
      elements.push(getNote(QuantitativeNeume.Ison));
      elements.push(getNote(QuantitativeNeume.PetastiPlusKentimaAbove));
      elements.push(getNote(QuantitativeNeume.Apostrophos));
      elements.push(getNote(QuantitativeNeume.Apostrophos));
      elements.push(getNote(QuantitativeNeume.Apostrophos));
      elements.push(getNote(QuantitativeNeume.Apostrophos));
      elements.push(getNote(QuantitativeNeume.Apostrophos));
      elements.push(getNote(QuantitativeNeume.Apostrophos));
      elements.push(
        getNote(QuantitativeNeume.PetastiPlusHypsiliPlusKentimaVertical),
      );
      elements.push(getNote(QuantitativeNeume.Oligon));
      elements.push(getNote(QuantitativeNeume.Oligon));

      const events = service.computePlaybackSequence(elements, options, true);
      const expectedFrequencies = [
        174.62, 233.08, 220, 196, 174.62, 161.67, 146.83, 130.81, 261.63,
        293.67, 323.35,
      ];

      expect(events.map((x) => x.frequency)).toBeDeepCloseTo(
        expectedFrequencies,
        2,
      );
    });

    it('should play the 12-12-6 enharmonic scale from Vou when enharmonic fthora on Vou', () => {
      const service = new PlaybackService();

      const options = getDefaultWorkspaceOptions();
      options.diatonicIntervals = [12, 10, 8];

      const elements: ScoreElement[] = [];

      elements.push(getModeKey(7, Scale.Diatonic, ScaleNote.Ga));
      elements.push(getNote(QuantitativeNeume.Ison));
      elements.push(
        getNote(QuantitativeNeume.Apostrophos, {
          fthora: Fthora.Enharmonic_Top,
        }),
      );
      elements.push(getNote(QuantitativeNeume.Apostrophos));
      elements.push(getNote(QuantitativeNeume.Apostrophos));
      elements.push(getNote(QuantitativeNeume.Apostrophos));

      const events = service.computePlaybackSequence(elements, options, true);
      const expectedFrequencies = [174.62, 155.57, 146.83, 130.81, 116.54];

      expect(events.map((x) => x.frequency)).toBeDeepCloseTo(
        expectedFrequencies,
        2,
      );
    });

    it('should jump to martyria note for non-auto martyria', () => {
      const service = new PlaybackService();

      const options = getDefaultWorkspaceOptions();
      options.diatonicIntervals = [12, 10, 8];

      const elements: ScoreElement[] = [];

      elements.push(getModeKey(5, Scale.Diatonic, ScaleNote.Pa));
      elements.push(getNote(QuantitativeNeume.Ison));
      elements.push(getNote(QuantitativeNeume.OligonPlusKentimaAbove));
      elements.push(getNote(QuantitativeNeume.Kentemata));
      elements.push(getMartyria({ auto: false, note: Note.Pa }));
      elements.push(getNote(QuantitativeNeume.Ison));

      const events = service.computePlaybackSequence(elements, options, true);
      const expectedFrequencies = [
        getDiatonicFrequency(ScaleNote.Pa),
        getDiatonicFrequency(ScaleNote.Thi),
        getDiatonicFrequency(ScaleNote.Ke),
        getDiatonicFrequency(ScaleNote.Pa),
      ];

      expect(events.map((x) => x.frequency)).toBeDeepCloseTo(
        expectedFrequencies,
        2,
      );
    });

    it.each`
      initialBpm | finalBpm | expectedResult
      ${120}     | ${60}    | ${[0, 0.5, 1, 1.5, 4, 5, 6, 7]}
      ${60}      | ${120}   | ${[0, 1, 2, 3, 2, 2.5, 3, 3.5]}
    `(
      'should schedule 8 notes correctly when tempo changes midway',
      ({ initialBpm, finalBpm, expectedResult }) => {
        const service = new PlaybackService();

        const options = getDefaultWorkspaceOptions();

        const elements: ScoreElement[] = [];

        const modeKey = getModeKey(1, Scale.Diatonic, ScaleNote.Pa);
        modeKey.bpm = initialBpm;

        elements.push(modeKey);
        elements.push(getNote(QuantitativeNeume.Ison));
        elements.push(getNote(QuantitativeNeume.Ison));
        elements.push(getNote(QuantitativeNeume.Ison));
        elements.push(getNote(QuantitativeNeume.Ison));

        elements.push(getTempoChange(finalBpm));

        elements.push(getNote(QuantitativeNeume.Ison));
        elements.push(getNote(QuantitativeNeume.Ison));
        elements.push(getNote(QuantitativeNeume.Ison));
        elements.push(getNote(QuantitativeNeume.Ison));

        const events = service.computePlaybackSequence(elements, options, true);

        expect(events.map((x) => x.transportTime)).toEqual(expectedResult);
      },
    );

    it.each([
      [
        'nzkd',
        Note.NiHigh,
        [
          QuantitativeNeume.Ison,
          QuantitativeNeume.Apostrophos,
          QuantitativeNeume.Apostrophos,
          QuantitativeNeume.Apostrophos,
        ],
        [
          getDiatonicFrequency(ScaleNote.NiHigh),
          getDiatonicFrequency(ScaleNote.ZoHigh, -4),
          getDiatonicFrequency(ScaleNote.Ke),
          getDiatonicFrequency(ScaleNote.Thi),
        ],
      ],
      [
        'nzzkd',
        Note.NiHigh,
        [
          QuantitativeNeume.Ison,
          QuantitativeNeume.Apostrophos,
          QuantitativeNeume.Ison,
          QuantitativeNeume.Apostrophos,
          QuantitativeNeume.Apostrophos,
        ],
        [
          getDiatonicFrequency(ScaleNote.NiHigh),
          getDiatonicFrequency(ScaleNote.ZoHigh, -4),
          getDiatonicFrequency(ScaleNote.ZoHigh, -4),
          getDiatonicFrequency(ScaleNote.Ke),
          getDiatonicFrequency(ScaleNote.Thi),
        ],
      ],
      [
        'nzn',
        Note.NiHigh,
        [
          QuantitativeNeume.Ison,
          QuantitativeNeume.Apostrophos,
          QuantitativeNeume.Oligon,
        ],
        [
          getDiatonicFrequency(ScaleNote.NiHigh),
          getDiatonicFrequency(ScaleNote.ZoHigh),
          getDiatonicFrequency(ScaleNote.NiHigh),
        ],
      ],
      [
        'dkzn',
        Note.Thi,
        [
          QuantitativeNeume.Ison,
          QuantitativeNeume.Oligon,
          QuantitativeNeume.Oligon,
          QuantitativeNeume.Oligon,
        ],
        [
          getDiatonicFrequency(ScaleNote.Thi),
          getDiatonicFrequency(ScaleNote.Ke),
          getDiatonicFrequency(ScaleNote.ZoHigh),
          getDiatonicFrequency(ScaleNote.NiHigh),
        ],
      ],
      [
        'dkzkd',
        Note.Thi,
        [
          QuantitativeNeume.Ison,
          QuantitativeNeume.Oligon,
          QuantitativeNeume.Oligon,
          QuantitativeNeume.Apostrophos,
          QuantitativeNeume.Apostrophos,
        ],
        [
          getDiatonicFrequency(ScaleNote.Thi),
          getDiatonicFrequency(ScaleNote.Ke),
          getDiatonicFrequency(ScaleNote.ZoHigh, -4),
          getDiatonicFrequency(ScaleNote.Ke),
          getDiatonicFrequency(ScaleNote.Thi),
        ],
      ],
      [
        'nzkkd',
        Note.NiHigh,
        [
          QuantitativeNeume.Ison,
          QuantitativeNeume.Apostrophos,
          QuantitativeNeume.Apostrophos,
          QuantitativeNeume.Ison,
          QuantitativeNeume.Apostrophos,
        ],
        [
          getDiatonicFrequency(ScaleNote.NiHigh),
          getDiatonicFrequency(ScaleNote.ZoHigh, -4),
          getDiatonicFrequency(ScaleNote.Ke),
          getDiatonicFrequency(ScaleNote.Ke),
          getDiatonicFrequency(ScaleNote.Thi),
        ],
      ],
      [
        'nzkkzkd',
        Note.NiHigh,
        [
          QuantitativeNeume.Ison,
          QuantitativeNeume.Apostrophos,
          QuantitativeNeume.Apostrophos,
          QuantitativeNeume.Ison,
          QuantitativeNeume.Oligon,
          QuantitativeNeume.Apostrophos,
          QuantitativeNeume.Apostrophos,
        ],
        [
          getDiatonicFrequency(ScaleNote.NiHigh),
          getDiatonicFrequency(ScaleNote.ZoHigh, -4),
          getDiatonicFrequency(ScaleNote.Ke),
          getDiatonicFrequency(ScaleNote.Ke),
          getDiatonicFrequency(ScaleNote.ZoHigh, -4),
          getDiatonicFrequency(ScaleNote.Ke),
          getDiatonicFrequency(ScaleNote.Thi),
        ],
      ],
    ])(
      'should calculate the correct zo attractions (%# - %s)',
      (
        name: string,
        startingNote: Note,
        notes: QuantitativeNeume[],
        expectedFrequencies: number[],
      ) => {
        const service = new PlaybackService();

        const options = getDefaultWorkspaceOptions();
        options.diatonicIntervals = [12, 10, 8];

        const elements: ScoreElement[] = [];

        elements.push(getModeKey(4, Scale.Diatonic, ScaleNote.Vou));
        elements.push(getMartyria({ auto: false, note: startingNote }));

        notes.forEach((x) => elements.push(getNote(x)));

        const events = service.computePlaybackSequence(elements, options, true);

        expect(events.map((x) => x.frequency)).toBeDeepCloseTo(
          expectedFrequencies,
          2,
        );
      },
    );

    // it.each([
    //   [
    //     'nzkz',
    //     Note.NiHigh,
    //     [
    //       QuantitativeNeume.Ison,
    //       QuantitativeNeume.Apostrophos,
    //       QuantitativeNeume.Apostrophos,
    //       QuantitativeNeume.Oligon,
    //     ],
    //     [
    //       getDiatonicFrequency(ScaleNote.NiHigh),
    //       getDiatonicFrequency(ScaleNote.ZoHigh),
    //       getDiatonicFrequency(ScaleNote.Ke, 5),
    //       getDiatonicFrequency(ScaleNote.ZoHigh),
    //     ],
    //   ],
    //   [
    //     'nzkzn',
    //     Note.NiHigh,
    //     [
    //       QuantitativeNeume.Ison,
    //       QuantitativeNeume.Apostrophos,
    //       QuantitativeNeume.Apostrophos,
    //       QuantitativeNeume.Oligon,
    //       QuantitativeNeume.Oligon,
    //     ],
    //     [
    //       getDiatonicFrequency(ScaleNote.NiHigh),
    //       getDiatonicFrequency(ScaleNote.ZoHigh),
    //       getDiatonicFrequency(ScaleNote.Ke, 5),
    //       getDiatonicFrequency(ScaleNote.ZoHigh),
    //       getDiatonicFrequency(ScaleNote.NiHigh),
    //     ],
    //   ],
    //   [
    //     // This is an unlikely case where zo was never hit
    //     // before ni, so the attraction is not triggered.
    //     // Perhaps additional logic should handle this case to sharpen ke?
    //     'nkzn',
    //     Note.NiHigh,
    //     [
    //       QuantitativeNeume.Ison,
    //       QuantitativeNeume.Elaphron,
    //       QuantitativeNeume.Oligon,
    //       QuantitativeNeume.Oligon,
    //     ],
    //     [
    //       getDiatonicFrequency(ScaleNote.NiHigh),
    //       getDiatonicFrequency(ScaleNote.Ke),
    //       getDiatonicFrequency(ScaleNote.ZoHigh),
    //       getDiatonicFrequency(ScaleNote.NiHigh),
    //     ],
    //   ],
    //   [
    //     'znkzn',
    //     Note.ZoHigh,
    //     [
    //       QuantitativeNeume.Ison,
    //       QuantitativeNeume.Oligon,
    //       QuantitativeNeume.Elaphron,
    //       QuantitativeNeume.Oligon,
    //       QuantitativeNeume.Oligon,
    //     ],
    //     [
    //       getDiatonicFrequency(ScaleNote.ZoHigh),
    //       getDiatonicFrequency(ScaleNote.NiHigh),
    //       getDiatonicFrequency(ScaleNote.Ke, 5),
    //       getDiatonicFrequency(ScaleNote.ZoHigh),
    //       getDiatonicFrequency(ScaleNote.NiHigh),
    //     ],
    //   ],
    //   [
    //     'nzkkz',
    //     Note.NiHigh,
    //     [
    //       QuantitativeNeume.Ison,
    //       QuantitativeNeume.Apostrophos,
    //       QuantitativeNeume.Apostrophos,
    //       QuantitativeNeume.Ison,
    //       QuantitativeNeume.Oligon,
    //     ],
    //     [
    //       getDiatonicFrequency(ScaleNote.NiHigh),
    //       getDiatonicFrequency(ScaleNote.ZoHigh),
    //       getDiatonicFrequency(ScaleNote.Ke, 5),
    //       getDiatonicFrequency(ScaleNote.Ke, 5),
    //       getDiatonicFrequency(ScaleNote.ZoHigh),
    //     ],
    //   ],
    //   [
    //     'nzkn',
    //     Note.NiHigh,
    //     [
    //       QuantitativeNeume.Ison,
    //       QuantitativeNeume.Apostrophos,
    //       QuantitativeNeume.Apostrophos,
    //       QuantitativeNeume.PetastiPlusOligon,
    //     ],
    //     [
    //       getDiatonicFrequency(ScaleNote.NiHigh),
    //       getDiatonicFrequency(ScaleNote.ZoHigh),
    //       getDiatonicFrequency(ScaleNote.Ke, 5),
    //       getDiatonicFrequency(ScaleNote.NiHigh),
    //     ],
    //   ],
    // ])(
    //   'should calculate the correct ke attractions (%# - %s)',
    //   (
    //     name: string,
    //     startingNote: Note,
    //     notes: QuantitativeNeume[],
    //     expectedFrequencies: number[],
    //   ) => {
    //     const service = new PlaybackService();

    //     const options = getDefaultWorkspaceOptions();
    //     options.diatonicIntervals = [12, 10, 8];

    //     const elements: ScoreElement[] = [];

    //     elements.push(getModeKey(4, Scale.Diatonic, ScaleNote.Vou));
    //     elements.push(getMartyria({ auto: false, note: startingNote }));

    //     notes.forEach((x) => elements.push(getNote(x)));

    //     const events = service.computePlaybackSequence(elements, options, true);

    //     expect(events.map((x) => x.frequency)).toBeDeepCloseTo(
    //       expectedFrequencies,
    //       2,
    //     );
    //   },
    // );
  });

  it(`should not change frequency when on an ison`, () => {
    const service = new PlaybackService();
    const elements: ScoreElement[] = [];

    const skippedFthoras = [
      'GeneralSharp',
      'GeneralFlat',
      'Secondary',
      'Tertiary',
      'Bottom',
    ];

    elements.push(getModeKey(1, Scale.Diatonic, ScaleNote.Pa));
    elements.push(getNote(QuantitativeNeume.Ison, { ignoreAttractions: true }));
    elements.push(getNote(QuantitativeNeume.Ison, { ignoreAttractions: true }));
    const options = getDefaultWorkspaceOptions();
    for (const a of Object.values(Fthora)) {
      for (const b of Object.values(Fthora)) {
        if (skippedFthoras.some((x) => a.includes(x) || b.includes(x))) {
          continue; // Skip cases where no fthora is present
        }

        if (!a.endsWith('_Top') || !b.endsWith('_Top')) {
          continue; // Skip cases where fthora is not on top
        }
        (elements[1] as NoteElement).fthora = a;
        (elements[2] as NoteElement).fthora = b;

        if (a === Fthora.SoftChromaticPa_Top) {
          (elements[1] as NoteElement).chromaticFthoraNote = ScaleNote.Ke;
        }

        if (a === Fthora.SoftChromaticThi_Top) {
          (elements[1] as NoteElement).chromaticFthoraNote = ScaleNote.Thi;
        }

        if (a === Fthora.HardChromaticPa_Top) {
          (elements[1] as NoteElement).chromaticFthoraNote = ScaleNote.Pa;
        }

        if (b === Fthora.SoftChromaticPa_Top) {
          (elements[2] as NoteElement).chromaticFthoraNote = ScaleNote.Ke;
        }

        if (b === Fthora.SoftChromaticThi_Top) {
          (elements[2] as NoteElement).chromaticFthoraNote = ScaleNote.Thi;
        }

        if (b === Fthora.HardChromaticPa_Top) {
          (elements[2] as NoteElement).chromaticFthoraNote = ScaleNote.Pa;
        }

        const events = service.computePlaybackSequence(elements, options, true);

        expect(events[0].frequency).toBeCloseTo(events[1].frequency!, 2);
      }
    }
  });
});

it.each(['both', 'melody', 'ison'] as const)(
  'routes notes, held ison, changes and unison in %s mode',
  (mode) => {
    const events = new PlaybackService().computePlaybackSequence(
      [
        getModeKey(1, Scale.Diatonic, ScaleNote.Vou),
        getNote(QuantitativeNeume.Ison, { ison: Ison.Pa }),
        getNote(QuantitativeNeume.Oligon),
        getNote(QuantitativeNeume.Ison, { ison: Ison.Vou }),
        getNote(QuantitativeNeume.Oligon, { ison: Ison.Unison }),
      ],
      { ...getDefaultWorkspaceOptions(), mode },
      true,
    );
    const tracks = events.map((event) => selectTracks(event, mode));
    expect(events.map((e) => e.absoluteTime)).toEqual([0, 0.5, 1, 1.5]);
    expect(tracks.map((t) => t.melody)).toEqual(
      events.map((e) => (mode === 'ison' ? undefined : e.frequency)),
    );
    expect(tracks.map((t) => t.ison)).toEqual(
      mode === 'melody'
        ? Array(4).fill(undefined)
        : [
            events[0].isonFrequency,
            events[0].isonFrequency,
            events[0].frequency,
            events[3].frequency,
          ],
    );
    expect(tracks[3].unison).toBe(mode !== 'melody');
  },
);

it.each([{ frequencyDi: 196 }, { frequencyVou: 440 }])(
  'follows the default tuning when saved preferences have a former default: %o',
  (saved) => {
    const options = createPlaybackOptions(saved);
    expect(options.tuning).toEqual({ note: 'ni', frequency: 220 });
    expect(options).not.toHaveProperty('frequencyDi');
    expect(options).not.toHaveProperty('frequencyVou');
  },
);

it('keeps custom tunings saved by earlier versions and prefers the latest', () => {
  expect(createPlaybackOptions({ frequencyDi: 220 }).tuning).toEqual({
    note: 'di',
    frequency: 220,
  });
  expect(createPlaybackOptions({ frequencyVou: 300 }).tuning).toEqual({
    note: 'vou',
    frequency: 300,
  });
  const options = createPlaybackOptions({
    frequencyVou: 300,
    frequencyNi: 230,
  });
  expect(options.tuning).toEqual({ note: 'ni', frequency: 230 });
  expect(options).not.toHaveProperty('frequencyNi');
  expect(
    createPlaybackOptions({
      tuning: { note: 'ke', frequency: 400 },
      frequencyNi: 230,
    }).tuning,
  ).toEqual({ note: 'ke', frequency: 400 });
});

it.each([
  ['ni', 0],
  ['pa', 1],
  ['vou', 2],
  ['ga', 3],
  ['di', 4],
  ['ke', 5],
  ['zoHigh', 6],
] as const)(
  'plays the base note %s at its frequency and the rest around it',
  (note, step) => {
    const moria = [0, 14, 22, 30, 42, 56, 64];
    const events = new PlaybackService().computePlaybackSequence(
      [
        getModeKey(8, Scale.Diatonic, ScaleNote.Ni),
        getNote(QuantitativeNeume.Ison),
        ...Array.from({ length: 6 }, () => getNote(QuantitativeNeume.Oligon)),
      ],
      createPlaybackOptions({
        tuning: { note, frequency: 300 },
        diatonicIntervals: [14, 8, 8],
        useDefaultAttractionZo: false,
      }),
      true,
    );
    expect(events.map((e) => e.frequency)).toBeDeepCloseTo(
      moria.map((m) => 300 * 2 ** ((m - moria[step]) / 72)),
      8,
    );
  },
);

it('anchors the default Ni at 220 Hz and keeps the diatonic steps to Di', () => {
  const events = new PlaybackService().computePlaybackSequence(
    [
      getModeKey(8, Scale.Diatonic, ScaleNote.Ni),
      getNote(QuantitativeNeume.Ison),
      getNote(QuantitativeNeume.Oligon),
      getNote(QuantitativeNeume.Oligon),
      getNote(QuantitativeNeume.Oligon),
      getNote(QuantitativeNeume.Oligon),
    ],
    createPlaybackOptions(),
    true,
  );
  expect(events.map((e) => e.frequency)).toBeDeepCloseTo(
    [0, 12, 22, 30, 42].map((moria) => 220 * 2 ** (moria / 72)),
    8,
  );
});

function getDefaultWorkspaceOptions() {
  // Preserve the historic Di = 196 Hz fixtures.
  return createPlaybackOptions({ tuning: { note: 'di', frequency: 196 } });
}

function getModeKey(
  mode: number,
  scale: Scale,
  scaleNote: ScaleNote,
  options?: Partial<ModeKeyElement>,
) {
  const element = new ModeKeyElement();
  element.mode = mode;
  element.scale = scale;
  element.scaleNote = scaleNote;

  if (options) {
    Object.assign(element, options);
  }

  return element;
}

function getNote(base: QuantitativeNeume, options?: Partial<NoteElement>) {
  const element = new NoteElement();
  element.quantitativeNeume = base;

  if (options) {
    Object.assign(element, options);
  }

  return element;
}

function getMartyria(options?: Partial<MartyriaElement>) {
  const element = new MartyriaElement();

  if (options) {
    Object.assign(element, options);
  }

  return element;
}

function getTempoChange(bpm: number) {
  const element = new TempoElement();
  element.bpm = bpm;

  return element;
}

/**
 * Frequencies for a 12-10-8 diatonic scale
 */
const diatonicFrequencyMap = new Map<ScaleNote, number>([
  [ScaleNote.VouLow, 80.84],
  [ScaleNote.GaLow, 87.31],
  [ScaleNote.ThiLow, 98],
  [ScaleNote.KeLow, 110],
  [ScaleNote.Zo, 121.12],
  [ScaleNote.Ni, 130.81],
  [ScaleNote.Pa, 146.83],
  [ScaleNote.Vou, 161.67],
  [ScaleNote.Ga, 174.62],
  [ScaleNote.Thi, 196],
  [ScaleNote.Ke, 220],
  [ScaleNote.ZoHigh, 242.24],
  [ScaleNote.NiHigh, 261.63],
  [ScaleNote.PaHigh, 293.67],
  [ScaleNote.VouHigh, 323.35],
  [ScaleNote.GaHigh, 349.23],
  [ScaleNote.ThiHigh, 392],
  [ScaleNote.KeHigh, 440.01],
]);

/**
 * Returns the frequency for a note in the 12-10-8 diatonic scale
 */
function getDiatonicFrequency(note: ScaleNote, alterationMoria: number = 0) {
  return changeFrequency(diatonicFrequencyMap.get(note)!, alterationMoria);
}

function changeFrequency(currentFrequency: number, moria: number) {
  return currentFrequency * Math.pow(2, moria / 72);
}

describe('practice playback', () => {
  const service = new PlaybackService();
  function note(
    gorgon: GorgonNeume | null = null,
    quantity = QuantitativeNeume.Ison,
  ) {
    const element = new NoteElement();
    element.quantitativeNeume = quantity;
    element.gorgonNeume = gorgon;
    return element;
  }
  const silence = () => note(null, QuantitativeNeume.VareiaDotted);
  const gorgon = () => note(GorgonNeume.Gorgon_Top);
  const trigorgon = () => note(GorgonNeume.Trigorgon);
  function play(
    elements: ScoreElement[],
    range?: { start: number; end: number },
  ) {
    elements.forEach((element, index) => (element.index = index));
    return service.computePlaybackSequence(
      elements,
      getDefaultWorkspaceOptions(),
      false,
      range,
    );
  }
  it.each([
    {
      notes: [note(), trigorgon(), note(), note()],
      beats: [0.25, 0.25, 0.25, 0.25],
    },
    { notes: [silence(), gorgon(), note()], beats: [0.5, 0.5, 1] },
    {
      notes: [silence(), trigorgon(), note(), note(), note()],
      beats: [0.25, 0.25, 0.25, 0.25, 1],
    },
    { notes: [silence(), note(), gorgon(), note()], beats: [1, 0.5, 0.5, 1] },
    { notes: [note(), trigorgon()], beats: [0.25, 0.25] },
  ])('plays the written durations $beats in beats', ({ notes, beats }) => {
    const events = play(notes);
    expect(events.map((e) => (e.duration * e.bpm) / 60)).toEqual(beats);
    if (notes[0].quantitativeNeume === QuantitativeNeume.VareiaDotted) {
      expect(events[0].type).toBe('rest');
    }
  });

  it('retains pitches, ison and partial groups when clipping an inclusive selection', () => {
    const first = note(null, QuantitativeNeume.Oligon);
    first.ison = Ison.Pa;
    const elements = [first, trigorgon(), note(), note(), note()];
    const all = play(elements);
    const events = play(elements, { start: 1, end: 2 });
    expect(events.map((e) => e.elementIndex)).toEqual([1, 2]);
    expect(events[0]).toMatchObject({
      ...all[1],
      absoluteTime: 0,
      transportTime: 0,
    });
    expect(events[1].absoluteTime).toBe(events[0].duration);
    expect(events[1].transportTime).toBe(events[0].duration);
    expect(events[0].isonFrequency).toBeGreaterThan(0);
    expect(selectTracks(events[0], 'ison').melody).toBeUndefined();
    expect(selectTracks(events[0], 'melody').ison).toBeUndefined();
  });

  it('isolates a leading gorgon and ends the exercise before prose and the next unit', () => {
    function title() {
      const text = new TextBoxElement();
      text.runningMarkerRole = 'section';
      return text;
    }
    const elements = [
      title(),
      new ModeKeyElement(),
      note(),
      new TextBoxElement(),
      title(),
      new ModeKeyElement(),
      gorgon(),
      note(),
    ];
    const [a, b] = getPracticeUnits(elements);
    expect(a.end).toBe(2);
    const all = play(elements);
    expect(all.map((e) => e.duration)).toEqual([0.5, 0.25, 0.5]);
    expect(play(elements, a)).toEqual([all[0]]);
    expect(play(elements, b).map((e) => e.elementIndex)).toEqual([6, 7]);
  });
});

describe('klasma and gorgon', () => {
  const Q = QuantitativeNeume;
  function note(
    quantity: QuantitativeNeume,
    { klasma = false, gorgon = false, vareia = false } = {},
  ) {
    const element = new NoteElement();
    element.quantitativeNeume = quantity;
    element.timeNeume = klasma ? TimeNeume.Klasma_Top : null;
    element.gorgonNeume = gorgon ? GorgonNeume.Gorgon_Top : null;
    element.vareia = vareia;
    return element;
  }
  function beats(elements: ScoreElement[]) {
    elements.forEach((element, index) => (element.index = index));
    return new PlaybackService()
      .computePlaybackSequence(elements, getDefaultWorkspaceOptions(), false)
      .map((e) => (e.duration * e.bpm) / 60);
  }

  it.each([
    {
      name: 'a klasma followed by a gorgon',
      notes: [
        note(Q.Apostrophos, { klasma: true }),
        note(Q.Oligon, { gorgon: true }),
        note(Q.Ison),
      ],
      beats: [1.5, 0.5, 1],
    },
    {
      name: 'a klasma and a gorgon on the same neume',
      notes: [
        note(Q.Ison),
        note(Q.Oligon, { klasma: true, gorgon: true }),
        note(Q.Ison),
      ],
      beats: [0.5, 1.5, 1],
    },
    {
      // Reported passage: ison, apostrophos, oligon with klasma and gorgon.
      name: 'the first reported passage',
      notes: [
        note(Q.Ison, { vareia: true }),
        note(Q.Apostrophos),
        note(Q.Oligon, { klasma: true, gorgon: true }),
        note(Q.Oligon),
        note(Q.Elaphron),
        note(Q.Apostrophos, { klasma: true }),
      ],
      beats: [1, 0.5, 1.5, 1, 1, 2],
    },
    {
      // Reported passage: two neumes carrying both a klasma and a gorgon.
      name: 'the second reported passage',
      notes: [
        note(Q.Oligon),
        note(Q.Apostrophos, { vareia: true }),
        note(Q.Apostrophos, { klasma: true, gorgon: true }),
        note(Q.Apostrophos),
        note(Q.Oligon, { klasma: true, gorgon: true }),
        note(Q.Elaphron, { klasma: true }),
      ],
      beats: [1, 0.5, 1.5, 0.5, 1.5, 2],
    },
    {
      name: 'gorgons on consecutive notes',
      notes: [
        note(Q.Ison),
        note(Q.Apostrophos, { gorgon: true }),
        note(Q.Apostrophos, { gorgon: true }),
        note(Q.Apostrophos, { gorgon: true }),
        note(Q.Ison),
      ],
      beats: [0.5, 0.5, 0.5, 0.5, 1],
    },
    {
      name: 'a klasma and gorgon followed by another gorgon',
      notes: [
        note(Q.Ison),
        note(Q.Apostrophos, { klasma: true, gorgon: true }),
        note(Q.Oligon, { gorgon: true }),
        note(Q.Ison),
      ],
      beats: [0.5, 1, 0.5, 1],
    },
    {
      name: 'a klasma on oligon with kentimata',
      notes: [
        note(Q.OligonPlusKentemata, { klasma: true }),
        note(Q.OligonPlusKentemata, { gorgon: true }),
        note(Q.Ison),
      ],
      beats: [1, 2, 0.5, 0.5, 1],
    },
  ])('plays $name', ({ notes, beats: expected }) => {
    expect(beats(notes)).toEqual(expected);
  });

  it.each([TimeNeume.Klasma_Top, TimeNeume.Klasma_Bottom])(
    'keeps a %s on neumes with kentimata',
    (klasma) => {
      const element = new NoteElement();
      element.quantitativeNeume = Q.OligonPlusKentemata;
      element.timeNeume = klasma;
      expect(element.timeNeume).toBe(klasma);
    },
  );
});

describe('overlapping gorgon groups', () => {
  function note(gorgon: GorgonNeume | null = null, klasma = false) {
    const element = new NoteElement();
    element.quantitativeNeume = QuantitativeNeume.Ison;
    element.gorgonNeume = gorgon;
    element.timeNeume = klasma ? TimeNeume.Klasma_Top : null;
    return element;
  }
  function beats(elements: ScoreElement[]) {
    elements.forEach((element, index) => (element.index = index));
    return new PlaybackService()
      .computePlaybackSequence(elements, getDefaultWorkspaceOptions(), false)
      .map((e) => (e.duration * e.bpm) / 60);
  }
  const D = GorgonNeume.Digorgon;
  const T = GorgonNeume.Trigorgon;
  const third = 1 / 3;

  it.each([
    {
      name: 'digorgons on consecutive notes',
      notes: [note(), note(D), note(D), note(), note()],
      beats: [third, third, third, third, 1],
    },
    {
      name: 'a trigorgon starting on the last note of another',
      notes: [note(), note(T), note(), note(T), note(), note(), note()],
      beats: [0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 1],
    },
    {
      name: 'dotted gorgons on consecutive notes',
      notes: [
        note(),
        note(GorgonNeume.GorgonDottedLeft),
        note(GorgonNeume.GorgonDottedLeft),
        note(),
      ],
      beats: [2 * third, third, third, 1],
    },
    {
      name: 'a klasma followed by a digorgon',
      notes: [note(null, true), note(D), note(), note()],
      beats: [1 + third, third, third, 1],
    },
    {
      name: 'a klasma followed by a trigorgon',
      notes: [note(null, true), note(T), note(), note(), note()],
      beats: [1.25, 0.25, 0.25, 0.25, 1],
    },
  ])('plays $name', ({ notes, beats: expected }) => {
    const played = beats(notes);
    expect(played).toHaveLength(expected.length);
    played.forEach((value, i) => expect(value).toBeCloseTo(expected[i]));
  });
});

// Values from the Chrysanthine system as described by the Unicode
// technical note on Byzantine notation and the St. Anthony's Monastery
// braille notation guide.
describe('time signs', () => {
  function note(
    quantity: QuantitativeNeume = QuantitativeNeume.Ison,
    gorgon: GorgonNeume | null = null,
  ) {
    const element = new NoteElement();
    element.quantitativeNeume = quantity;
    element.gorgonNeume = gorgon;
    return element;
  }
  function beats(elements: ScoreElement[]) {
    elements.forEach((element, index) => (element.index = index));
    return new PlaybackService()
      .computePlaybackSequence(elements, getDefaultWorkspaceOptions(), false)
      .map((e) => (e.duration * e.bpm) / 60);
  }
  const ison = QuantitativeNeume.Ison;
  const rest = QuantitativeNeume.VareiaDotted;
  const third = 1 / 3;
  const fifth = 1 / 5;

  it.each([
    {
      name: 'gorgon',
      notes: [note(), note(ison, GorgonNeume.Gorgon_Top), note()],
      beats: [0.5, 0.5, 1],
    },
    {
      name: 'gorgon dotted left',
      notes: [note(), note(ison, GorgonNeume.GorgonDottedLeft), note()],
      beats: [2 * third, third, 1],
    },
    {
      name: 'gorgon dotted right',
      notes: [note(), note(ison, GorgonNeume.GorgonDottedRight), note()],
      beats: [third, 2 * third, 1],
    },
    {
      name: 'digorgon',
      notes: [note(), note(ison, GorgonNeume.Digorgon), note(), note()],
      beats: [third, third, third, 1],
    },
    {
      name: 'digorgon dotted left below',
      notes: [
        note(),
        note(ison, GorgonNeume.DigorgonDottedLeft1),
        note(),
        note(),
      ],
      beats: [0.5, 0.25, 0.25, 1],
    },
    {
      name: 'digorgon dotted left above',
      notes: [
        note(),
        note(ison, GorgonNeume.DigorgonDottedLeft2),
        note(),
        note(),
      ],
      beats: [0.25, 0.5, 0.25, 1],
    },
    {
      name: 'digorgon dotted right',
      notes: [
        note(),
        note(ison, GorgonNeume.DigorgonDottedRight),
        note(),
        note(),
      ],
      beats: [0.25, 0.25, 0.5, 1],
    },
    {
      name: 'trigorgon',
      notes: [
        note(),
        note(ison, GorgonNeume.Trigorgon),
        note(),
        note(),
        note(),
      ],
      beats: [0.25, 0.25, 0.25, 0.25, 1],
    },
    {
      name: 'trigorgon dotted left below',
      notes: [
        note(),
        note(ison, GorgonNeume.TrigorgonDottedLeft1),
        note(),
        note(),
        note(),
      ],
      beats: [2 * fifth, fifth, fifth, fifth, 1],
    },
    {
      name: 'trigorgon dotted left above',
      notes: [
        note(),
        note(ison, GorgonNeume.TrigorgonDottedLeft2),
        note(),
        note(),
        note(),
      ],
      beats: [fifth, 2 * fifth, fifth, fifth, 1],
    },
    {
      name: 'trigorgon dotted right',
      notes: [
        note(),
        note(ison, GorgonNeume.TrigorgonDottedRight),
        note(),
        note(),
        note(),
      ],
      beats: [fifth, fifth, fifth, 2 * fifth, 1],
    },
    {
      name: 'secondary trigorgon dotted right',
      notes: [
        note(),
        note(ison, GorgonNeume.TrigorgonDottedRightSecondary),
        note(),
        note(),
        note(),
      ],
      beats: [fifth, fifth, fifth, 2 * fifth, 1],
    },
    {
      name: 'argon',
      notes: [
        note(),
        note(QuantitativeNeume.KentemataPlusOligon, GorgonNeume.Argon),
        note(),
      ],
      beats: [0.5, 0.5, 2, 1],
    },
    {
      name: 'hemiolion',
      notes: [
        note(),
        note(QuantitativeNeume.KentemataPlusOligon, GorgonNeume.Hemiolion),
        note(),
      ],
      beats: [0.5, 0.5, 3, 1],
    },
    {
      name: 'diargon',
      notes: [
        note(),
        note(QuantitativeNeume.KentemataPlusOligon, GorgonNeume.Diargon),
        note(),
      ],
      beats: [0.5, 0.5, 4, 1],
    },
    {
      name: 'rests of one to four beats',
      notes: [
        note(rest),
        note(QuantitativeNeume.VareiaDotted2),
        note(QuantitativeNeume.VareiaDotted3),
        note(QuantitativeNeume.VareiaDotted4),
        note(),
      ],
      beats: [1, 2, 3, 4, 1],
    },
    {
      name: 'a rest with a gorgon',
      notes: [note(), note(rest, GorgonNeume.Gorgon_Top), note()],
      beats: [0.5, 0.5, 1],
    },
    {
      name: 'a rest with a digorgon',
      notes: [note(), note(rest, GorgonNeume.Digorgon), note(), note()],
      beats: [third, third, third, 1],
    },
    {
      name: 'a gorgon after a rest',
      notes: [note(rest), note(ison, GorgonNeume.Gorgon_Top), note()],
      beats: [0.5, 0.5, 1],
    },
    {
      name: 'a gorgon after a cross',
      notes: [
        note(),
        note(QuantitativeNeume.Cross),
        note(ison, GorgonNeume.Gorgon_Top),
        note(),
      ],
      beats: [0.5, 0, 0.5, 1],
    },
    {
      name: 'a gorgon after a breath mark',
      notes: [
        note(),
        note(QuantitativeNeume.Breath),
        note(ison, GorgonNeume.Gorgon_Top),
        note(),
      ],
      beats: [0.5, 0, 0.5, 1],
    },
  ])('plays a $name', ({ notes, beats: expected }) => {
    const actual = beats(notes);
    expect(actual).toHaveLength(expected.length);
    actual.forEach((value, index) =>
      expect(value).toBeCloseTo(expected[index]),
    );
  });

  it.each([
    [TimeNeume.Klasma_Top, 2],
    [TimeNeume.Hapli, 2],
    [TimeNeume.Dipli, 3],
    [TimeNeume.Tripli, 4],
    [TimeNeume.Tetrapli, 5],
  ])('lengthens a note with %s to %d beats', (timeNeume, expected) => {
    const element = note();
    element.timeNeume = timeNeume;
    expect(beats([element, note()])).toEqual([expected, 1]);
  });
});

describe('PlaybackService starting martyria without a mode key', () => {
  it.each([
    {
      label: 'Diatonic starting on Vou',
      note: Note.Vou,
      scale: Scale.Diatonic,
      expectedScaleNote: ScaleNote.Vou,
    },
    {
      label: 'Soft Chromatic starting on Di',
      note: Note.Thi,
      scale: Scale.SoftChromatic,
      expectedScaleNote: ScaleNote.Thi,
    },
    {
      label: 'Hard Chromatic starting on Pa',
      note: Note.Pa,
      scale: Scale.HardChromatic,
      expectedScaleNote: ScaleNote.Pa,
    },
    {
      label: 'Zygos starting on Di',
      note: Note.Thi,
      scale: Scale.Zygos,
      expectedScaleNote: ScaleNote.Thi,
    },
  ])(
    'plays the same frequencies as an equivalent mode key for $label',
    ({ note: startNote, scale, expectedScaleNote }) => {
      const service = new PlaybackService();
      const options = createPlaybackOptions();
      const melody = () => [
        getNote(QuantitativeNeume.Ison),
        getNote(QuantitativeNeume.Oligon),
        getNote(QuantitativeNeume.Oligon),
        getNote(QuantitativeNeume.Oligon),
      ];

      const viaMartyria: ScoreElement[] = [
        getMartyria({ auto: false, note: startNote, scale }),
        ...melody(),
      ];
      viaMartyria.forEach((e, i) => (e.index = i));

      const viaModeKey: ScoreElement[] = [
        getModeKey(1, scale, expectedScaleNote),
        ...melody(),
      ];
      viaModeKey.forEach((e, i) => (e.index = i));

      const martyriaEvents = service.computePlaybackSequence(
        viaMartyria,
        options,
        false,
      );
      const modeKeyEvents = service.computePlaybackSequence(
        viaModeKey,
        options,
        false,
      );

      expect(martyriaEvents.map((e) => e.frequency)).toBeDeepCloseTo(
        modeKeyEvents.map((e) => e.frequency),
        4,
      );
    },
  );
});

describe('createPlaybackOptions instrument defaults', () => {
  it('defaults to default instrument when omitted or invalid', () => {
    expect(createPlaybackOptions().instrument).toBe('default');
    expect(
      createPlaybackOptions({
        instrument: undefined,
      }).instrument,
    ).toBe('default');
    expect(
      createPlaybackOptions({
        instrument: 'legacy-unknown' as unknown as 'default',
      }).instrument,
    ).toBe('default');
  });

  it('preserves valid instrument selections', () => {
    expect(createPlaybackOptions({ instrument: 'choir' }).instrument).toBe(
      'choir',
    );
    expect(createPlaybackOptions({ instrument: 'flute' }).instrument).toBe(
      'flute',
    );
  });
});
