import { describe, expect, it } from 'vitest';

import { MartyriaElement, NoteElement } from '@/models/Element';
import {
  Fthora,
  Ison,
  Note,
  QuantitativeNeume,
  TempoSign,
} from '@/models/Neumes';
import { getNeumeValue } from '@/models/NeumeValues';
import {
  getNoteValue,
  getScaleNoteFromValue,
  Scale,
  ScaleNote,
} from '@/models/Scales';

import {
  AnalysisService,
  type FthoraNode,
  type IsonNode,
  type MartyriaNode,
  NodeType,
  type TempoNode,
} from './AnalysisService';

describe('AnalysisService martyria fthoras', () => {
  it('targets the note reached by an attached quantitative neume', () => {
    const martyria = new MartyriaElement();
    martyria.auto = false;
    martyria.note = Note.Pa;
    martyria.alignRight = true;
    martyria.quantitativeNeume = QuantitativeNeume.OligonPlusKentimaAbove;
    martyria.quantitativeNeumeFthora = Fthora.Zygos_Top;

    const nodes = AnalysisService.analyze([martyria], false);
    const fthoraNode = nodes.find(
      (node): node is FthoraNode => node.nodeType === NodeType.FthoraNode,
    );

    expect(fthoraNode?.physicalNote).toBe(
      getScaleNoteFromValue(
        getNoteValue(martyria.note) +
          getNeumeValue(martyria.quantitativeNeume)!,
      ),
    );
  });
});

describe('AnalysisService martyria tempos', () => {
  it.each([
    ['tempoLeft', TempoSign.Slow],
    ['tempo', TempoSign.SlowAbove],
    ['tempoRight', TempoSign.Slow],
  ] as const)('uses the default BPM for %s', (placement, sign) => {
    const martyria = new MartyriaElement();
    martyria.alignRight = true;
    martyria.index = 3;
    martyria[placement] = sign;

    const nodes = AnalysisService.analyze([martyria], false);
    const tempoNodes = nodes.filter(
      (node): node is TempoNode => node.nodeType === NodeType.TempoNode,
    );

    expect(tempoNodes).toEqual([
      { nodeType: NodeType.TempoNode, elementIndex: 3, bpm: 80 },
    ]);
  });

  it('does not change tempo for a martyria without a tempo sign', () => {
    const martyria = new MartyriaElement();
    martyria.alignRight = true;
    martyria.bpm = 60;

    const nodes = AnalysisService.analyze([martyria], false);

    expect(nodes.some((node) => node.nodeType === NodeType.TempoNode)).toBe(
      false,
    );
  });
});

describe('AnalysisService ison indicators', () => {
  it('resolves low Ga to its physical and virtual playback notes', () => {
    const note = new NoteElement();
    note.ison = Ison.GaLow;

    const nodes = AnalysisService.analyze([note], false);
    const isonNode = nodes.find(
      (node): node is IsonNode => node.nodeType === NodeType.IsonNode,
    );

    expect(isonNode?.unison).toBe(false);
    expect(isonNode?.physicalNote).toBe(ScaleNote.GaLow);
    expect(isonNode?.virtualNote).toBe(ScaleNote.GaLow);
  });
});

describe('AnalysisService manual starting martyria', () => {
  it('emits a MartyriaNode with note and scale for a manual martyria and omits it for auto', () => {
    const manual = new MartyriaElement();
    manual.auto = false;
    manual.note = Note.Vou;
    manual.scale = Scale.HardChromatic;
    manual.index = 0;

    const auto = new MartyriaElement();
    auto.auto = true;
    auto.index = 1;

    const nodes = AnalysisService.analyze([manual, auto], false);
    const martyriaNodes = nodes.filter(
      (node): node is MartyriaNode => node.nodeType === NodeType.MartyriaNode,
    );

    expect(martyriaNodes).toEqual([
      {
        nodeType: NodeType.MartyriaNode,
        elementIndex: 0,
        physicalNote: ScaleNote.Vou,
        virtualNote: ScaleNote.Vou,
        scale: Scale.HardChromatic,
      },
    ]);
  });
});
