import { Mp3Encoder } from 'virtual:lamejs';
import { describe, expect, it } from 'vitest';

import { ModeKeyElement, NoteElement } from '@/models/Element';
import { QuantitativeNeume } from '@/models/Neumes';

import { renderSamples } from './Mp3Export';
import {
  annexBToAvcc,
  buildAudioSpecificConfig,
  buildAvcDecoderConfigRecord,
  buildVpcCConfig,
  Mp4Muxer,
  parseMp3Frames,
  parseVp9CodecString,
} from './Mp4Muxer';
import { createPlaybackOptions, PlaybackService } from './PlaybackService';

interface Mp4Box {
  type: string;
  offset: number;
  headerSize: number;
  size: number;
  dataStart: number;
  dataEnd: number;
}

function readFourCC(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(
    bytes[offset],
    bytes[offset + 1],
    bytes[offset + 2],
    bytes[offset + 3],
  );
}

function readUint64(view: DataView, offset: number): number {
  const high = view.getUint32(offset, false);
  const low = view.getUint32(offset + 4, false);
  return high * 0x100000000 + low;
}

function parseBoxes(
  bytes: Uint8Array,
  start = 0,
  end = bytes.byteLength,
): Mp4Box[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const boxes: Mp4Box[] = [];
  let offset = start;

  while (offset + 8 <= end) {
    const rawSize = view.getUint32(offset, false);
    const type = readFourCC(bytes, offset + 4);
    let size = rawSize;
    let headerSize = 8;

    if (rawSize === 1) {
      size = readUint64(view, offset + 8);
      headerSize = 16;
    } else if (rawSize === 0) {
      size = end - offset;
    }

    expect(size).toBeGreaterThanOrEqual(headerSize);
    expect(offset + size).toBeLessThanOrEqual(end);

    boxes.push({
      type,
      offset,
      headerSize,
      size,
      dataStart: offset + headerSize,
      dataEnd: offset + size,
    });
    offset += size;
  }

  expect(offset).toBe(end);
  return boxes;
}

function findBox(boxes: readonly Mp4Box[], type: string): Mp4Box {
  const found = boxes.find((b) => b.type === type);
  expect(found, `expected box "${type}"`).toBeDefined();
  return found!;
}

function extractTrackSamples(bytes: Uint8Array, stbl: Mp4Box): Uint8Array[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const stblChildren = parseBoxes(bytes, stbl.dataStart, stbl.dataEnd);

  const stsz = findBox(stblChildren, 'stsz');
  const uniformSize = view.getUint32(stsz.dataStart + 4, false);
  const sampleCount = view.getUint32(stsz.dataStart + 8, false);
  const sizes: number[] = [];
  for (let i = 0; i < sampleCount; i++) {
    sizes.push(
      uniformSize !== 0
        ? uniformSize
        : view.getUint32(stsz.dataStart + 12 + i * 4, false),
    );
  }

  const stsc = findBox(stblChildren, 'stsc');
  const stscCount = view.getUint32(stsc.dataStart + 4, false);
  const stscEntries: Array<{ firstChunk: number; samplesPerChunk: number }> =
    [];
  for (let i = 0; i < stscCount; i++) {
    stscEntries.push({
      firstChunk: view.getUint32(stsc.dataStart + 8 + i * 12, false),
      samplesPerChunk: view.getUint32(stsc.dataStart + 12 + i * 12, false),
    });
  }

  const stco = stblChildren.find((b) => b.type === 'stco');
  const co64 = stblChildren.find((b) => b.type === 'co64');
  expect(stco != null || co64 != null).toBe(true);

  const chunkOffsets: number[] = [];
  if (stco) {
    const count = view.getUint32(stco.dataStart + 4, false);
    for (let i = 0; i < count; i++) {
      chunkOffsets.push(view.getUint32(stco.dataStart + 8 + i * 4, false));
    }
  } else if (co64) {
    const count = view.getUint32(co64.dataStart + 4, false);
    for (let i = 0; i < count; i++) {
      chunkOffsets.push(readUint64(view, co64.dataStart + 8 + i * 8));
    }
  }

  const samples: Uint8Array[] = [];
  let sampleIdx = 0;
  for (let chunkIdx = 0; chunkIdx < chunkOffsets.length; chunkIdx++) {
    const oneBasedChunk = chunkIdx + 1;
    let samplesInChunk = stscEntries[0].samplesPerChunk;
    for (const entry of stscEntries) {
      if (entry.firstChunk <= oneBasedChunk) {
        samplesInChunk = entry.samplesPerChunk;
      } else {
        break;
      }
    }
    let pos = chunkOffsets[chunkIdx];
    for (let j = 0; j < samplesInChunk; j++) {
      const len = sizes[sampleIdx++];
      samples.push(bytes.subarray(pos, pos + len));
      pos += len;
    }
  }

  expect(sampleIdx).toBe(sampleCount);
  return samples;
}

function readDescriptor(bytes: Uint8Array, offset: number) {
  const tag = bytes[offset++];
  let length = 0;
  let byte = 0;
  do {
    byte = bytes[offset++];
    length = (length << 7) | (byte & 0x7f);
  } while ((byte & 0x80) !== 0);
  return {
    tag,
    length,
    dataStart: offset,
    dataEnd: offset + length,
  };
}

describe('Mp4Muxer', () => {
  it('muxes avc1 + AAC-LC (0x40) with valid ISO BMFF boxes and exact sample offsets', () => {
    const sps = new Uint8Array([0x67, 0x42, 0xe0, 0x1f, 0x8d, 0x68, 0x05]);
    const pps = new Uint8Array([0x68, 0xce, 0x3c, 0x80]);
    const avcC = buildAvcDecoderConfigRecord([sps], [pps]);

    const muxer = new Mp4Muxer({
      video: {
        codec: 'avc1',
        width: 1280,
        height: 720,
        timescale: 90000,
        description: avcC,
      },
      audio: {
        codec: 'aac',
        sampleRate: 44100,
        numberOfChannels: 1,
        bitrate: 128000,
      },
    });

    const videoPayloads = [
      new Uint8Array([0, 0, 0, 4, 0x65, 0x88, 0x01, 0x02]),
      new Uint8Array([0, 0, 0, 3, 0x41, 0x9a, 0x03]),
      new Uint8Array([0, 0, 0, 3, 0x41, 0x9a, 0x04]),
      new Uint8Array([0, 0, 0, 5, 0x65, 0x88, 0x05, 0x06, 0x07]),
    ];
    const videoDurations = [22500, 22500, 45000, 45000]; // 1.5s total
    let videoTime = 0;
    for (let i = 0; i < videoPayloads.length; i++) {
      muxer.addVideoSample({
        data: videoPayloads[i],
        duration: videoDurations[i],
        isKeyframe: i === 0 || i === 3,
        timestampSeconds: videoTime,
      });
      videoTime += videoDurations[i] / 90000;
    }

    const audioPayloads: Uint8Array[] = [];
    for (let i = 0; i < 65; i++) {
      const frame = new Uint8Array(64 + (i % 7));
      frame.fill((i + 17) & 0xff);
      audioPayloads.push(frame);
      muxer.addAudioSample({
        data: frame,
        duration: 1024,
        isKeyframe: true,
        timestampSeconds: (i * 1024) / 44100,
      });
    }

    const mp4 = muxer.finalize();
    const view = new DataView(mp4.buffer, mp4.byteOffset, mp4.byteLength);
    const topBoxes = parseBoxes(mp4);
    expect(topBoxes.map((b) => b.type)).toEqual(['ftyp', 'moov', 'mdat']);

    // ftyp brands
    const ftyp = findBox(topBoxes, 'ftyp');
    expect(readFourCC(mp4, ftyp.dataStart)).toBe('isom');
    const brands: string[] = [];
    for (let pos = ftyp.dataStart + 8; pos < ftyp.dataEnd; pos += 4) {
      brands.push(readFourCC(mp4, pos));
    }
    expect(brands).toEqual(['isom', 'iso2', 'avc1', 'mp41']);

    // moov -> mvhd + 2 traks
    const moov = findBox(topBoxes, 'moov');
    const moovChildren = parseBoxes(mp4, moov.dataStart, moov.dataEnd);
    const mvhd = findBox(moovChildren, 'mvhd');
    expect(mp4[mvhd.dataStart]).toBe(0); // version 0
    expect(view.getUint32(mvhd.dataStart + 12, false)).toBe(1000); // timescale
    const expectedDurationMs = Math.round(((65 * 1024) / 44100) * 1000);
    expect(view.getUint32(mvhd.dataStart + 16, false)).toBe(expectedDurationMs);
    expect(view.getUint32(mvhd.dataStart + 96, false)).toBe(3); // next_track_ID

    const traks = moovChildren.filter((b) => b.type === 'trak');
    expect(traks).toHaveLength(2);

    // Video track checks
    const videoTrakChildren = parseBoxes(
      mp4,
      traks[0].dataStart,
      traks[0].dataEnd,
    );
    const videoTkhd = findBox(videoTrakChildren, 'tkhd');
    expect(view.getUint32(videoTkhd.dataStart + 12, false)).toBe(1); // track_ID
    expect(view.getUint32(videoTkhd.dataStart + 76, false) >>> 16).toBe(1280);
    expect(view.getUint32(videoTkhd.dataStart + 80, false) >>> 16).toBe(720);

    const videoMdia = findBox(videoTrakChildren, 'mdia');
    const videoMdiaChildren = parseBoxes(
      mp4,
      videoMdia.dataStart,
      videoMdia.dataEnd,
    );
    const videoMdhd = findBox(videoMdiaChildren, 'mdhd');
    expect(view.getUint32(videoMdhd.dataStart + 12, false)).toBe(90000);
    expect(view.getUint32(videoMdhd.dataStart + 16, false)).toBe(135000);

    const videoHdlr = findBox(videoMdiaChildren, 'hdlr');
    expect(readFourCC(mp4, videoHdlr.dataStart + 8)).toBe('vide');

    const videoMinf = findBox(videoMdiaChildren, 'minf');
    const videoMinfChildren = parseBoxes(
      mp4,
      videoMinf.dataStart,
      videoMinf.dataEnd,
    );
    const vmhd = findBox(videoMinfChildren, 'vmhd');
    expect(mp4[vmhd.dataStart + 3]).toBe(1); // flags = 1

    const videoStbl = findBox(videoMinfChildren, 'stbl');
    const videoStblChildren = parseBoxes(
      mp4,
      videoStbl.dataStart,
      videoStbl.dataEnd,
    );

    // stsd -> avc1 -> avcC + colr
    const videoStsd = findBox(videoStblChildren, 'stsd');
    const avc1List = parseBoxes(
      mp4,
      videoStsd.dataStart + 8,
      videoStsd.dataEnd,
    );
    const avc1 = findBox(avc1List, 'avc1');
    expect(view.getUint16(avc1.dataStart + 24, false)).toBe(1280);
    expect(view.getUint16(avc1.dataStart + 26, false)).toBe(720);
    const avc1Children = parseBoxes(mp4, avc1.dataStart + 78, avc1.dataEnd);
    const avcCBox = findBox(avc1Children, 'avcC');
    expect(
      Array.from(mp4.subarray(avcCBox.dataStart, avcCBox.dataEnd)),
    ).toEqual(Array.from(avcC));
    findBox(avc1Children, 'colr');

    // stts run-length entries: (2, 22500), (2, 45000)
    const videoStts = findBox(videoStblChildren, 'stts');
    expect(view.getUint32(videoStts.dataStart + 4, false)).toBe(2);
    expect(view.getUint32(videoStts.dataStart + 8, false)).toBe(2);
    expect(view.getUint32(videoStts.dataStart + 12, false)).toBe(22500);
    expect(view.getUint32(videoStts.dataStart + 16, false)).toBe(2);
    expect(view.getUint32(videoStts.dataStart + 20, false)).toBe(45000);

    // stss keyframes: 1-based indices [1, 4]
    const stss = findBox(videoStblChildren, 'stss');
    expect(view.getUint32(stss.dataStart + 4, false)).toBe(2);
    expect(view.getUint32(stss.dataStart + 8, false)).toBe(1);
    expect(view.getUint32(stss.dataStart + 12, false)).toBe(4);

    // Extract every video sample from mdat using stco/stsc/stsz
    const extractedVideo = extractTrackSamples(mp4, videoStbl);
    expect(extractedVideo.map((s) => Array.from(s))).toEqual(
      videoPayloads.map((s) => Array.from(s)),
    );

    // Audio track checks
    const audioTrakChildren = parseBoxes(
      mp4,
      traks[1].dataStart,
      traks[1].dataEnd,
    );
    const audioMdia = findBox(audioTrakChildren, 'mdia');
    const audioMdiaChildren = parseBoxes(
      mp4,
      audioMdia.dataStart,
      audioMdia.dataEnd,
    );
    const audioMdhd = findBox(audioMdiaChildren, 'mdhd');
    expect(view.getUint32(audioMdhd.dataStart + 12, false)).toBe(44100);
    expect(view.getUint32(audioMdhd.dataStart + 16, false)).toBe(65 * 1024);

    const audioHdlr = findBox(audioMdiaChildren, 'hdlr');
    expect(readFourCC(mp4, audioHdlr.dataStart + 8)).toBe('soun');

    const audioMinf = findBox(audioMdiaChildren, 'minf');
    const audioMinfChildren = parseBoxes(
      mp4,
      audioMinf.dataStart,
      audioMinf.dataEnd,
    );
    findBox(audioMinfChildren, 'smhd');
    const audioStbl = findBox(audioMinfChildren, 'stbl');
    const audioStblChildren = parseBoxes(
      mp4,
      audioStbl.dataStart,
      audioStbl.dataEnd,
    );

    // stsd -> mp4a -> esds (AAC-LC objectTypeIndication = 0x40, ASC = [0x12, 0x08])
    const audioStsd = findBox(audioStblChildren, 'stsd');
    const mp4aList = parseBoxes(
      mp4,
      audioStsd.dataStart + 8,
      audioStsd.dataEnd,
    );
    const mp4a = findBox(mp4aList, 'mp4a');
    expect(view.getUint16(mp4a.dataStart + 16, false)).toBe(1); // mono
    expect(view.getUint16(mp4a.dataStart + 18, false)).toBe(16); // 16-bit
    expect(view.getUint32(mp4a.dataStart + 24, false) >>> 16).toBe(44100);

    const mp4aChildren = parseBoxes(mp4, mp4a.dataStart + 28, mp4a.dataEnd);
    const esds = findBox(mp4aChildren, 'esds');
    const esDescr = readDescriptor(mp4, esds.dataStart + 4);
    expect(esDescr.tag).toBe(0x03);
    const decConfig = readDescriptor(mp4, esDescr.dataStart + 3);
    expect(decConfig.tag).toBe(0x04);
    expect(mp4[decConfig.dataStart]).toBe(0x40); // AAC-LC
    expect(mp4[decConfig.dataStart + 1]).toBe(0x15); // AudioStream
    const decSpecific = readDescriptor(mp4, decConfig.dataStart + 13);
    expect(decSpecific.tag).toBe(0x05);
    expect(
      Array.from(mp4.subarray(decSpecific.dataStart, decSpecific.dataEnd)),
    ).toEqual([0x12, 0x08]);

    const slConfig = readDescriptor(mp4, decConfig.dataEnd);
    expect(slConfig.tag).toBe(0x06);
    expect(mp4[slConfig.dataStart]).toBe(0x02);

    // Extract every audio sample from mdat using stco/stsc/stsz
    const extractedAudio = extractTrackSamples(mp4, audioStbl);
    expect(extractedAudio.map((s) => Array.from(s))).toEqual(
      audioPayloads.map((s) => Array.from(s)),
    );
  });

  it('muxes vp09 + real lamejs MP3 frames (objectTypeIndication = 0x6B)', () => {
    const note = new NoteElement();
    note.quantitativeNeume = QuantitativeNeume.Ison;
    const events = new PlaybackService().computePlaybackSequence(
      [new ModeKeyElement(), note],
      createPlaybackOptions(),
      false,
    );
    const encoder = new Mp3Encoder(1, 44100, 128);
    const chunks: Uint8Array[] = [];
    for (const block of renderSamples(events, createPlaybackOptions())) {
      const encoded = encoder.encodeBuffer(block);
      if (encoded.length) {
        chunks.push(new Uint8Array(encoded));
      }
    }
    const flushed = encoder.flush();
    if (flushed.length) {
      chunks.push(new Uint8Array(flushed));
    }
    const rawMp3 = new Uint8Array(
      chunks.reduce((acc, part) => acc + part.byteLength, 0),
    );
    let writePos = 0;
    for (const part of chunks) {
      rawMp3.set(part, writePos);
      writePos += part.byteLength;
    }

    const mp3Frames = parseMp3Frames(rawMp3);
    expect(mp3Frames.length).toBeGreaterThan(10);

    const vp9 = parseVp9CodecString('vp09.00.31.08');
    const muxer = new Mp4Muxer({
      video: {
        codec: 'vp09',
        width: 832,
        height: 1076,
        timescale: 90000,
        vp9Profile: vp9.profile,
        vp9Level: vp9.level,
        vp9BitDepth: vp9.bitDepth,
      },
      audio: {
        codec: 'mp3',
        sampleRate: 44100,
        numberOfChannels: 1,
        bitrate: 128000,
      },
    });

    const vp9Frame0 = new Uint8Array([0x82, 0x49, 0x83, 0x42, 0x00, 0x01]);
    const vp9Frame1 = new Uint8Array([0x86, 0x01, 0x02, 0x03]);
    muxer.addVideoSample({
      data: vp9Frame0,
      duration: 27000,
      isKeyframe: true,
      timestampSeconds: 0,
    });
    muxer.addVideoSample({
      data: vp9Frame1,
      duration: 27000,
      isKeyframe: false,
      timestampSeconds: 0.3,
    });

    let samplePos = 0;
    for (const frame of mp3Frames) {
      muxer.addAudioSample({
        data: frame.data,
        duration: frame.sampleCount,
        isKeyframe: true,
        timestampSeconds: samplePos / frame.sampleRate,
      });
      samplePos += frame.sampleCount;
    }

    const mp4 = muxer.finalize();
    const topBoxes = parseBoxes(mp4);
    expect(topBoxes.map((b) => b.type)).toEqual(['ftyp', 'moov', 'mdat']);

    const moov = findBox(topBoxes, 'moov');
    const traks = parseBoxes(mp4, moov.dataStart, moov.dataEnd).filter(
      (b) => b.type === 'trak',
    );
    expect(traks).toHaveLength(2);

    // Check vp09 / vpcC
    const videoMdia = findBox(
      parseBoxes(mp4, traks[0].dataStart, traks[0].dataEnd),
      'mdia',
    );
    const videoMinf = findBox(
      parseBoxes(mp4, videoMdia.dataStart, videoMdia.dataEnd),
      'minf',
    );
    const videoStbl = findBox(
      parseBoxes(mp4, videoMinf.dataStart, videoMinf.dataEnd),
      'stbl',
    );
    const videoStsd = findBox(
      parseBoxes(mp4, videoStbl.dataStart, videoStbl.dataEnd),
      'stsd',
    );
    const vp09 = findBox(
      parseBoxes(mp4, videoStsd.dataStart + 8, videoStsd.dataEnd),
      'vp09',
    );
    const vp09Children = parseBoxes(mp4, vp09.dataStart + 78, vp09.dataEnd);
    const vpcC = findBox(vp09Children, 'vpcC');
    expect(mp4[vpcC.dataStart]).toBe(1); // FullBox version 1
    expect(Array.from(mp4.subarray(vpcC.dataStart + 4, vpcC.dataEnd))).toEqual(
      Array.from(buildVpcCConfig({ profile: 0, level: 31, bitDepth: 8 })),
    );

    // Check mp4a / esds with objectTypeIndication = 0x6B and no 0x05 sub-descriptor
    const audioMdia = findBox(
      parseBoxes(mp4, traks[1].dataStart, traks[1].dataEnd),
      'mdia',
    );
    const audioMinf = findBox(
      parseBoxes(mp4, audioMdia.dataStart, audioMdia.dataEnd),
      'minf',
    );
    const audioStbl = findBox(
      parseBoxes(mp4, audioMinf.dataStart, audioMinf.dataEnd),
      'stbl',
    );
    const audioStsd = findBox(
      parseBoxes(mp4, audioStbl.dataStart, audioStbl.dataEnd),
      'stsd',
    );
    const mp4a = findBox(
      parseBoxes(mp4, audioStsd.dataStart + 8, audioStsd.dataEnd),
      'mp4a',
    );
    const esds = findBox(
      parseBoxes(mp4, mp4a.dataStart + 28, mp4a.dataEnd),
      'esds',
    );
    const esDescr = readDescriptor(mp4, esds.dataStart + 4);
    const decConfig = readDescriptor(mp4, esDescr.dataStart + 3);
    expect(mp4[decConfig.dataStart]).toBe(0x6b); // MPEG-1 Audio (MP3)
    expect(decConfig.length).toBe(13); // No DecoderSpecificInfo (0x05)
    const slConfig = readDescriptor(mp4, decConfig.dataEnd);
    expect(slConfig.tag).toBe(0x06);

    const extractedMp3 = extractTrackSamples(mp4, audioStbl);
    expect(extractedMp3).toHaveLength(mp3Frames.length);
    for (let i = 0; i < extractedMp3.length; i++) {
      expect(extractedMp3[i][0]).toBe(0xff);
      expect(extractedMp3[i][1] & 0xfe).toBe(0xfa);
      expect(Array.from(extractedMp3[i])).toEqual(
        Array.from(mp3Frames[i].data),
      );
    }
  });

  it('converts Annex B H.264 streams to AVCC and synthesizes avcC automatically', () => {
    const annexBKeyframe = new Uint8Array([
      0,
      0,
      0,
      1,
      0x67,
      0x42,
      0x00,
      0x1f,
      0x9a, // SPS
      0,
      0,
      0,
      1,
      0x68,
      0xce,
      0x3c,
      0x80, // PPS
      0,
      0,
      0,
      1,
      0x65,
      0x88,
      0x11,
      0x22, // IDR slice
    ]);
    const annexBDelta = new Uint8Array([0, 0, 1, 0x41, 0x9a, 0x33]);

    const converted = annexBToAvcc(annexBKeyframe);
    expect(converted.sps).toHaveLength(1);
    expect(converted.pps).toHaveLength(1);
    expect(Array.from(converted.data)).toEqual([
      0, 0, 0, 4, 0x65, 0x88, 0x11, 0x22,
    ]);

    const muxer = new Mp4Muxer({
      video: { codec: 'avc1', width: 640, height: 480, timescale: 90000 },
    });
    muxer.addVideoSample({
      data: annexBKeyframe,
      duration: 45000,
      isKeyframe: true,
    });
    muxer.addVideoSample({
      data: annexBDelta,
      duration: 45000,
      isKeyframe: false,
    });

    const mp4 = muxer.finalize();
    const topBoxes = parseBoxes(mp4);
    const moov = findBox(topBoxes, 'moov');
    const trak = findBox(parseBoxes(mp4, moov.dataStart, moov.dataEnd), 'trak');
    const mdia = findBox(parseBoxes(mp4, trak.dataStart, trak.dataEnd), 'mdia');
    const minf = findBox(parseBoxes(mp4, mdia.dataStart, mdia.dataEnd), 'minf');
    const stbl = findBox(parseBoxes(mp4, minf.dataStart, minf.dataEnd), 'stbl');

    const stsd = findBox(parseBoxes(mp4, stbl.dataStart, stbl.dataEnd), 'stsd');
    const avc1 = findBox(
      parseBoxes(mp4, stsd.dataStart + 8, stsd.dataEnd),
      'avc1',
    );
    const avcC = findBox(
      parseBoxes(mp4, avc1.dataStart + 78, avc1.dataEnd),
      'avcC',
    );
    expect(mp4[avcC.dataStart]).toBe(1); // configurationVersion
    expect(mp4[avcC.dataStart + 1]).toBe(0x42); // Baseline profile
    expect(mp4[avcC.dataStart + 3]).toBe(0x1f); // Level 3.1

    const samples = extractTrackSamples(mp4, stbl);
    expect(samples.map((s) => Array.from(s))).toEqual([
      [0, 0, 0, 4, 0x65, 0x88, 0x11, 0x22],
      [0, 0, 0, 3, 0x41, 0x9a, 0x33],
    ]);
  });

  it('writes valid 64-bit co64 chunk offsets when requested', () => {
    const muxer = new Mp4Muxer({
      video: {
        codec: 'vp09',
        width: 320,
        height: 240,
      },
      audio: {
        codec: 'aac',
        sampleRate: 44100,
        numberOfChannels: 1,
      },
      forceCo64: true,
    });

    const v0 = new Uint8Array([1, 2, 3, 4, 5]);
    const a0 = new Uint8Array([9, 8, 7, 6]);
    muxer.addVideoSample({ data: v0, duration: 90000, isKeyframe: true });
    muxer.addAudioSample({ data: a0, duration: 1024, isKeyframe: true });

    const mp4 = muxer.finalize();
    const topBoxes = parseBoxes(mp4);
    const moov = findBox(topBoxes, 'moov');
    const traks = parseBoxes(mp4, moov.dataStart, moov.dataEnd).filter(
      (b) => b.type === 'trak',
    );

    const videoStbl = findBox(
      parseBoxes(
        mp4,
        findBox(
          parseBoxes(
            mp4,
            findBox(
              parseBoxes(mp4, traks[0].dataStart, traks[0].dataEnd),
              'mdia',
            ).dataStart,
            findBox(
              parseBoxes(mp4, traks[0].dataStart, traks[0].dataEnd),
              'mdia',
            ).dataEnd,
          ),
          'minf',
        ).dataStart,
        findBox(
          parseBoxes(
            mp4,
            findBox(
              parseBoxes(mp4, traks[0].dataStart, traks[0].dataEnd),
              'mdia',
            ).dataStart,
            findBox(
              parseBoxes(mp4, traks[0].dataStart, traks[0].dataEnd),
              'mdia',
            ).dataEnd,
          ),
          'minf',
        ).dataEnd,
      ),
      'stbl',
    );
    const videoStblChildren = parseBoxes(
      mp4,
      videoStbl.dataStart,
      videoStbl.dataEnd,
    );
    expect(videoStblChildren.some((b) => b.type === 'co64')).toBe(true);
    expect(videoStblChildren.some((b) => b.type === 'stco')).toBe(false);

    expect(
      extractTrackSamples(mp4, videoStbl).map((s) => Array.from(s)),
    ).toEqual([[1, 2, 3, 4, 5]]);
  });

  it('builds exact AudioSpecificConfig bytes and validates inputs', () => {
    expect(Array.from(buildAudioSpecificConfig(44100, 1))).toEqual([
      0x12, 0x08,
    ]);
    expect(Array.from(buildAudioSpecificConfig(44100, 2))).toEqual([
      0x12, 0x10,
    ]);
    expect(Array.from(buildAudioSpecificConfig(48000, 1))).toEqual([
      0x11, 0x88,
    ]);
    expect(() => buildAudioSpecificConfig(12345, 1)).toThrow(RangeError);
    expect(() => buildAudioSpecificConfig(44100, 0)).toThrow(RangeError);
    expect(() => new Mp4Muxer({})).toThrow();
    expect(() =>
      new Mp4Muxer({
        video: { codec: 'vp09', width: 320, height: 240 },
      }).finalize(),
    ).toThrow();
  });
});
