// Pure-TypeScript ISO BMFF (MP4) muxer supporting H.264 (avc1/avcC),
// VP9 (vp09/vpcC), AAC-LC (mp4a/esds 0x40), and MPEG-1/2 Layer III MP3
// (mp4a/esds 0x6B/0x69) with fast-start (ftyp -> moov -> mdat) layout.

export type Mp4VideoCodec = 'avc1' | 'vp09';
export type Mp4AudioCodec = 'aac' | 'mp3';

export interface Mp4VideoTrackConfig {
  codec: Mp4VideoCodec;
  width: number;
  height: number;
  timescale?: number;
  // Raw AVCDecoderConfigurationRecord bytes for avc1, or vpcC payload bytes
  // for vp09. Optional for Annex B avc1 (derived from SPS/PPS) and for vp09
  // (built from profile/level/bitDepth).
  description?: Uint8Array;
  vp9Profile?: number;
  vp9Level?: number;
  vp9BitDepth?: number;
}

export interface Mp4AudioTrackConfig {
  codec: Mp4AudioCodec;
  sampleRate: number;
  numberOfChannels: number;
  bitrate?: number;
  // Optional AudioSpecificConfig bytes for AAC-LC (esds tag 0x05).
  description?: Uint8Array;
}

export interface Mp4MuxerOptions {
  video?: Mp4VideoTrackConfig;
  audio?: Mp4AudioTrackConfig;
  movieTimescale?: number;
  // Optional hint for forcing 64-bit co64 chunk offsets (primarily for testing).
  forceCo64?: boolean;
}

export interface Mp4Sample {
  data: Uint8Array;
  // Duration in the track's timescale ticks (positive integer).
  duration: number;
  isKeyframe: boolean;
  // Optional presentation timestamp in seconds for A/V chunk interleaving.
  timestampSeconds?: number;
}

interface InternalSample {
  data: Uint8Array;
  duration: number;
  isKeyframe: boolean;
  timestampSeconds: number;
}

interface TrackChunk {
  relativeOffset: number;
  sampleCount: number;
}

interface OrderedChunk {
  track: 'video' | 'audio';
  samples: InternalSample[];
}

const DEFAULT_MOVIE_TIMESCALE = 1000;
const DEFAULT_VIDEO_TIMESCALE = 90000;
const DEFAULT_AUDIO_BITRATE = 128000;
const CHUNK_INTERVAL_SECONDS = 0.5;
const UINT32_MAX = 0xffffffff;

const UNITY_MATRIX = [
  0x00010000, 0, 0, 0, 0x00010000, 0, 0, 0, 0x40000000,
] as const;

const AAC_SAMPLE_RATES = [
  96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025,
  8000, 7350,
] as const;

// MPEG-1 Layer III bitrates (kbps) indexed by 4-bit header field.
const MPEG1_LAYER3_BITRATES = [
  0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0,
] as const;

// MPEG-2 / MPEG-2.5 Layer III bitrates (kbps) indexed by 4-bit header field.
const MPEG2_LAYER3_BITRATES = [
  0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0,
] as const;

const MPEG1_SAMPLE_RATES = [44100, 48000, 32000] as const;
const MPEG2_SAMPLE_RATES = [22050, 24000, 16000] as const;
const MPEG25_SAMPLE_RATES = [11025, 12000, 8000] as const;

function writeFourCC(target: Uint8Array, offset: number, fourcc: string) {
  for (let i = 0; i < 4; i++) {
    target[offset + i] = fourcc.charCodeAt(i) & 0xff;
  }
}

function writeUint16(view: DataView, offset: number, value: number) {
  view.setUint16(offset, value & 0xffff, false);
}

function writeUint32(view: DataView, offset: number, value: number) {
  view.setUint32(offset, value >>> 0, false);
}

function writeUint64(view: DataView, offset: number, value: number) {
  const high = Math.floor(value / 0x100000000);
  const low = value >>> 0;
  view.setUint32(offset, high >>> 0, false);
  view.setUint32(offset + 4, low, false);
}

function writeMatrix(view: DataView, offset: number) {
  for (let i = 0; i < UNITY_MATRIX.length; i++) {
    writeUint32(view, offset + i * 4, UNITY_MATRIX[i]);
  }
}

function concatBytes(parts: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  let total = 0;
  for (const part of parts) {
    total += part.byteLength;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

function box(type: string, ...payloads: Uint8Array[]): Uint8Array<ArrayBuffer> {
  let payloadSize = 0;
  for (const part of payloads) {
    payloadSize += part.byteLength;
  }
  const totalSize = 8 + payloadSize;
  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);
  writeUint32(view, 0, totalSize);
  writeFourCC(out, 4, type);
  let offset = 8;
  for (const part of payloads) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

function fullBox(
  type: string,
  version: number,
  flags: number,
  ...payloads: Uint8Array[]
): Uint8Array<ArrayBuffer> {
  const header = new Uint8Array(4);
  header[0] = version & 0xff;
  header[1] = (flags >>> 16) & 0xff;
  header[2] = (flags >>> 8) & 0xff;
  header[3] = flags & 0xff;
  return box(type, header, ...payloads);
}

function encodeDescriptorLength(length: number): Uint8Array<ArrayBuffer> {
  const bytes: number[] = [];
  let remaining = length;
  do {
    bytes.unshift(remaining & 0x7f);
    remaining >>>= 7;
  } while (remaining > 0);
  for (let i = 0; i < bytes.length - 1; i++) {
    bytes[i] |= 0x80;
  }
  return new Uint8Array(bytes);
}

function descriptor(
  tag: number,
  ...payloads: Uint8Array[]
): Uint8Array<ArrayBuffer> {
  const body = concatBytes(payloads);
  const lenBytes = encodeDescriptorLength(body.byteLength);
  const out = new Uint8Array(1 + lenBytes.byteLength + body.byteLength);
  out[0] = tag & 0xff;
  out.set(lenBytes, 1);
  out.set(body, 1 + lenBytes.byteLength);
  return out;
}

// Build a 2-byte ISO 14496-3 AudioSpecificConfig for AAC-LC (object type 2).
export function buildAudioSpecificConfig(
  sampleRate: number,
  numberOfChannels: number,
): Uint8Array<ArrayBuffer> {
  const freqIndex = AAC_SAMPLE_RATES.indexOf(
    sampleRate as (typeof AAC_SAMPLE_RATES)[number],
  );
  if (freqIndex < 0) {
    throw new RangeError(`Unsupported AAC sample rate: ${sampleRate}`);
  }
  if (numberOfChannels < 1 || numberOfChannels > 7) {
    throw new RangeError(`Unsupported AAC channel count: ${numberOfChannels}`);
  }
  const objectType = 2; // AAC-LC
  const out = new Uint8Array(2);
  out[0] = ((objectType & 0x1f) << 3) | ((freqIndex & 0x0e) >> 1);
  out[1] = ((freqIndex & 0x01) << 7) | ((numberOfChannels & 0x0f) << 3);
  return out;
}

// Parse VP9 codec string (e.g. "vp09.00.31.08" or "vp09.00.10.08") into
// numeric profile, level, and bitDepth fields for vpcC.
export function parseVp9CodecString(codec: string): {
  profile: number;
  level: number;
  bitDepth: number;
} {
  const parts = codec.split('.');
  const profile = parts.length > 1 ? Number.parseInt(parts[1], 10) : 0;
  const level = parts.length > 2 ? Number.parseInt(parts[2], 10) : 31;
  const bitDepth = parts.length > 3 ? Number.parseInt(parts[3], 10) : 8;
  return {
    profile: Number.isFinite(profile) ? profile : 0,
    level: Number.isFinite(level) ? level : 31,
    bitDepth: Number.isFinite(bitDepth) ? bitDepth : 8,
  };
}

// Build the 8-byte payload of a version-1 vpcC box (after version + flags).
export function buildVpcCConfig(options?: {
  profile?: number;
  level?: number;
  bitDepth?: number;
  chromaSubsampling?: number;
  fullRange?: boolean;
  colourPrimaries?: number;
  transferCharacteristics?: number;
  matrixCoefficients?: number;
}): Uint8Array<ArrayBuffer> {
  const profile = options?.profile ?? 0;
  const level = options?.level ?? 31;
  const bitDepth = options?.bitDepth ?? 8;
  const chromaSubsampling = options?.chromaSubsampling ?? 1;
  const fullRange = options?.fullRange ? 1 : 0;
  const out = new Uint8Array(8);
  out[0] = profile & 0xff;
  out[1] = level & 0xff;
  out[2] =
    ((bitDepth & 0x0f) << 4) | ((chromaSubsampling & 0x07) << 1) | fullRange;
  out[3] = (options?.colourPrimaries ?? 1) & 0xff; // BT.709
  out[4] = (options?.transferCharacteristics ?? 1) & 0xff; // BT.709
  out[5] = (options?.matrixCoefficients ?? 1) & 0xff; // BT.709
  // codecIntializationDataSize = 0 (2 bytes)
  out[6] = 0;
  out[7] = 0;
  return out;
}

// Split an Annex B H.264 access unit into 4-byte length-prefixed AVCC NAL units
// while extracting SPS (NAL type 7) and PPS (NAL type 8) parameter sets.
export function annexBToAvcc(data: Uint8Array): {
  data: Uint8Array<ArrayBuffer>;
  sps: Uint8Array<ArrayBuffer>[];
  pps: Uint8Array<ArrayBuffer>[];
} {
  const nalRanges: Array<{ start: number; end: number }> = [];
  let i = 0;
  let nalStart = -1;

  while (i < data.byteLength) {
    let startCodeLen = 0;
    if (
      i + 3 < data.byteLength &&
      data[i] === 0 &&
      data[i + 1] === 0 &&
      data[i + 2] === 0 &&
      data[i + 3] === 1
    ) {
      startCodeLen = 4;
    } else if (
      i + 2 < data.byteLength &&
      data[i] === 0 &&
      data[i + 1] === 0 &&
      data[i + 2] === 1
    ) {
      startCodeLen = 3;
    }

    if (startCodeLen > 0) {
      if (nalStart >= 0 && i > nalStart) {
        nalRanges.push({ start: nalStart, end: i });
      }
      i += startCodeLen;
      nalStart = i;
    } else {
      i++;
    }
  }

  if (nalStart >= 0 && data.byteLength > nalStart) {
    nalRanges.push({ start: nalStart, end: data.byteLength });
  }

  const sps: Uint8Array<ArrayBuffer>[] = [];
  const pps: Uint8Array<ArrayBuffer>[] = [];
  const avccParts: Uint8Array[] = [];

  for (const range of nalRanges) {
    const nal = data.subarray(range.start, range.end);
    if (nal.byteLength === 0) {
      continue;
    }
    const nalType = nal[0] & 0x1f;
    if (nalType === 7) {
      sps.push(new Uint8Array(nal));
      continue;
    }
    if (nalType === 8) {
      pps.push(new Uint8Array(nal));
      continue;
    }
    const prefixed = new Uint8Array(4 + nal.byteLength);
    writeUint32(new DataView(prefixed.buffer), 0, nal.byteLength);
    prefixed.set(nal, 4);
    avccParts.push(prefixed);
  }

  return {
    data: concatBytes(avccParts),
    sps,
    pps,
  };
}

function looksLikeAnnexB(data: Uint8Array): boolean {
  if (data.byteLength >= 4) {
    if (data[0] === 0 && data[1] === 0 && data[2] === 0 && data[3] === 1) {
      return true;
    }
  }
  if (data.byteLength >= 3) {
    if (data[0] === 0 && data[1] === 0 && data[2] === 1) {
      return true;
    }
  }
  return false;
}

// Build an ISO/IEC 14496-15 AVCDecoderConfigurationRecord from SPS/PPS NALs.
export function buildAvcDecoderConfigRecord(
  spsList: readonly Uint8Array[],
  ppsList: readonly Uint8Array[],
): Uint8Array<ArrayBuffer> {
  if (spsList.length === 0 || spsList[0].byteLength < 4) {
    throw new Error('Cannot build avcC without a valid SPS NAL unit');
  }
  const sps0 = spsList[0];
  let totalSize = 7;
  for (const sps of spsList) {
    totalSize += 2 + sps.byteLength;
  }
  for (const pps of ppsList) {
    totalSize += 2 + pps.byteLength;
  }

  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);
  out[0] = 1; // configurationVersion
  out[1] = sps0[1]; // AVCProfileIndication
  out[2] = sps0[2]; // profile_compatibility
  out[3] = sps0[3]; // AVCLevelIndication
  out[4] = 0xff; // 6 reserved bits (1) + lengthSizeMinusOne (3 -> 4 bytes)
  out[5] = 0xe0 | (spsList.length & 0x1f);

  let offset = 6;
  for (const sps of spsList) {
    writeUint16(view, offset, sps.byteLength);
    offset += 2;
    out.set(sps, offset);
    offset += sps.byteLength;
  }

  out[offset++] = ppsList.length & 0xff;
  for (const pps of ppsList) {
    writeUint16(view, offset, pps.byteLength);
    offset += 2;
    out.set(pps, offset);
    offset += pps.byteLength;
  }

  return out;
}

export interface ParsedMp3Frame {
  data: Uint8Array<ArrayBuffer>;
  sampleCount: number;
  sampleRate: number;
  bitrateBps: number;
}

// Parse a contiguous MPEG-1/2/2.5 Layer III byte stream into individual MP3
// frames suitable for storing one-frame-per-sample inside an MP4 mdat box.
export function parseMp3Frames(bytes: Uint8Array): ParsedMp3Frame[] {
  const frames: ParsedMp3Frame[] = [];
  let offset = 0;

  while (offset + 4 <= bytes.byteLength) {
    if (bytes[offset] !== 0xff || (bytes[offset + 1] & 0xe0) !== 0xe0) {
      offset++;
      continue;
    }

    const b1 = bytes[offset + 1];
    const b2 = bytes[offset + 2];
    const versionBits = (b1 >> 3) & 0x03;
    const layerBits = (b1 >> 1) & 0x03;
    const bitrateIndex = (b2 >> 4) & 0x0f;
    const sampleRateIndex = (b2 >> 2) & 0x03;
    const padding = (b2 >> 1) & 0x01;

    // Layer III only (layerBits === 1), excluding reserved version/bitrate/rate.
    if (
      versionBits === 1 ||
      layerBits !== 1 ||
      bitrateIndex === 0 ||
      bitrateIndex === 15 ||
      sampleRateIndex === 3
    ) {
      offset++;
      continue;
    }

    const isMpeg1 = versionBits === 3;
    const bitrateKbps = isMpeg1
      ? MPEG1_LAYER3_BITRATES[bitrateIndex]
      : MPEG2_LAYER3_BITRATES[bitrateIndex];
    const sampleRate =
      versionBits === 3
        ? MPEG1_SAMPLE_RATES[sampleRateIndex]
        : versionBits === 2
          ? MPEG2_SAMPLE_RATES[sampleRateIndex]
          : MPEG25_SAMPLE_RATES[sampleRateIndex];
    const bitrateBps = bitrateKbps * 1000;
    const sampleCount = isMpeg1 ? 1152 : 576;
    const frameLength =
      Math.floor(((isMpeg1 ? 144 : 72) * bitrateBps) / sampleRate) + padding;

    if (frameLength < 4 || offset + frameLength > bytes.byteLength) {
      break;
    }

    frames.push({
      data: new Uint8Array(bytes.subarray(offset, offset + frameLength)),
      sampleCount,
      sampleRate,
      bitrateBps,
    });
    offset += frameLength;
  }

  return frames;
}

export class Mp4Muxer {
  private readonly movieTimescale: number;
  private readonly forceCo64: boolean;
  private readonly videoConfig?: Required<
    Pick<Mp4VideoTrackConfig, 'codec' | 'width' | 'height' | 'timescale'>
  > & {
    description?: Uint8Array;
    vp9Profile: number;
    vp9Level: number;
    vp9BitDepth: number;
  };
  private readonly audioConfig?: Required<
    Pick<
      Mp4AudioTrackConfig,
      'codec' | 'sampleRate' | 'numberOfChannels' | 'bitrate'
    >
  > & {
    description?: Uint8Array;
  };

  private readonly videoSamples: InternalSample[] = [];
  private readonly audioSamples: InternalSample[] = [];
  private videoAccumulatedTicks = 0;
  private audioAccumulatedTicks = 0;
  private avcSps: Uint8Array<ArrayBuffer>[] = [];
  private avcPps: Uint8Array<ArrayBuffer>[] = [];

  constructor(options: Mp4MuxerOptions) {
    if (!options.video && !options.audio) {
      throw new Error('Mp4Muxer requires at least one video or audio track');
    }
    this.movieTimescale = options.movieTimescale ?? DEFAULT_MOVIE_TIMESCALE;
    this.forceCo64 = options.forceCo64 ?? false;

    if (options.video) {
      if (options.video.width <= 0 || options.video.height <= 0) {
        throw new RangeError('Video dimensions must be positive');
      }
      this.videoConfig = {
        codec: options.video.codec,
        width: options.video.width,
        height: options.video.height,
        timescale: options.video.timescale ?? DEFAULT_VIDEO_TIMESCALE,
        description: options.video.description
          ? new Uint8Array(options.video.description)
          : undefined,
        vp9Profile: options.video.vp9Profile ?? 0,
        vp9Level: options.video.vp9Level ?? 31,
        vp9BitDepth: options.video.vp9BitDepth ?? 8,
      };
    }

    if (options.audio) {
      if (
        options.audio.sampleRate <= 0 ||
        options.audio.numberOfChannels <= 0
      ) {
        throw new RangeError(
          'Audio sampleRate and numberOfChannels must be positive',
        );
      }
      this.audioConfig = {
        codec: options.audio.codec,
        sampleRate: options.audio.sampleRate,
        numberOfChannels: options.audio.numberOfChannels,
        bitrate: options.audio.bitrate ?? DEFAULT_AUDIO_BITRATE,
        description: options.audio.description
          ? new Uint8Array(options.audio.description)
          : undefined,
      };
    }
  }

  public setVideoDescription(description: Uint8Array) {
    if (!this.videoConfig) {
      throw new Error('Video track is not configured');
    }
    this.videoConfig.description = new Uint8Array(description);
  }

  public setAudioDescription(description: Uint8Array) {
    if (!this.audioConfig) {
      throw new Error('Audio track is not configured');
    }
    this.audioConfig.description = new Uint8Array(description);
  }

  public addVideoSample(sample: Mp4Sample) {
    if (!this.videoConfig) {
      throw new Error('Video track is not configured');
    }
    const duration = Math.max(1, Math.round(sample.duration));
    let sampleData = new Uint8Array(sample.data);

    // If H.264 samples arrive in Annex B format without an explicit avcC
    // description, convert to 4-byte length-prefixed AVCC and capture SPS/PPS.
    if (
      this.videoConfig.codec === 'avc1' &&
      !this.videoConfig.description &&
      looksLikeAnnexB(sampleData)
    ) {
      const converted = annexBToAvcc(sampleData);
      if (converted.sps.length > 0) {
        this.avcSps = converted.sps;
      }
      if (converted.pps.length > 0) {
        this.avcPps = converted.pps;
      }
      if (converted.data.byteLength === 0) {
        return;
      }
      sampleData = converted.data;
    }

    const fallbackTimestamp =
      this.videoAccumulatedTicks / this.videoConfig.timescale;
    const timestampSeconds =
      sample.timestampSeconds != null &&
      Number.isFinite(sample.timestampSeconds)
        ? sample.timestampSeconds
        : fallbackTimestamp;

    this.videoSamples.push({
      data: sampleData,
      duration,
      isKeyframe: sample.isKeyframe,
      timestampSeconds,
    });
    this.videoAccumulatedTicks += duration;
  }

  public addAudioSample(sample: Mp4Sample) {
    if (!this.audioConfig) {
      throw new Error('Audio track is not configured');
    }
    const duration = Math.max(1, Math.round(sample.duration));
    const fallbackTimestamp =
      this.audioAccumulatedTicks / this.audioConfig.sampleRate;
    const timestampSeconds =
      sample.timestampSeconds != null &&
      Number.isFinite(sample.timestampSeconds)
        ? sample.timestampSeconds
        : fallbackTimestamp;

    this.audioSamples.push({
      data: new Uint8Array(sample.data),
      duration,
      isKeyframe: true,
      timestampSeconds,
    });
    this.audioAccumulatedTicks += duration;
  }

  public finalize(): Uint8Array<ArrayBuffer> {
    const hasVideo = this.videoConfig != null && this.videoSamples.length > 0;
    const hasAudio = this.audioConfig != null && this.audioSamples.length > 0;

    if (!hasVideo && !hasAudio) {
      throw new Error('Cannot finalize MP4 with no samples');
    }

    const ftyp = this.buildFtyp(hasVideo);
    const { orderedChunks, videoChunks, audioChunks, mdatPayloadSize } =
      this.planInterleavedChunks(hasVideo, hasAudio);

    const mdatHeaderSize = 8 + mdatPayloadSize <= UINT32_MAX ? 8 : 16;
    let useCo64 =
      this.forceCo64 ||
      ftyp.byteLength + mdatHeaderSize + mdatPayloadSize > UINT32_MAX;

    let moovPass1 = this.buildMoov(
      hasVideo,
      hasAudio,
      videoChunks,
      audioChunks,
      0,
      useCo64,
    );
    let mdatDataStart = ftyp.byteLength + moovPass1.byteLength + mdatHeaderSize;

    const maxRelativeOffset = Math.max(
      videoChunks.at(-1)?.relativeOffset ?? 0,
      audioChunks.at(-1)?.relativeOffset ?? 0,
    );
    if (!useCo64 && mdatDataStart + maxRelativeOffset > UINT32_MAX) {
      useCo64 = true;
      moovPass1 = this.buildMoov(
        hasVideo,
        hasAudio,
        videoChunks,
        audioChunks,
        0,
        true,
      );
      mdatDataStart = ftyp.byteLength + moovPass1.byteLength + mdatHeaderSize;
    }

    const moov = this.buildMoov(
      hasVideo,
      hasAudio,
      videoChunks,
      audioChunks,
      mdatDataStart,
      useCo64,
    );

    const mdatHeader = this.buildMdatHeader(mdatPayloadSize, mdatHeaderSize);
    const totalSize =
      ftyp.byteLength +
      moov.byteLength +
      mdatHeader.byteLength +
      mdatPayloadSize;

    const out = new Uint8Array(totalSize);
    let offset = 0;
    out.set(ftyp, offset);
    offset += ftyp.byteLength;
    out.set(moov, offset);
    offset += moov.byteLength;
    out.set(mdatHeader, offset);
    offset += mdatHeader.byteLength;

    for (const chunk of orderedChunks) {
      for (const sample of chunk.samples) {
        out.set(sample.data, offset);
        offset += sample.data.byteLength;
      }
    }

    return out;
  }

  private buildFtyp(hasVideo: boolean): Uint8Array<ArrayBuffer> {
    const brands =
      hasVideo && this.videoConfig?.codec === 'avc1'
        ? ['isom', 'iso2', 'avc1', 'mp41']
        : ['isom', 'iso2', 'mp41'];
    const payload = new Uint8Array(8 + brands.length * 4);
    const view = new DataView(payload.buffer);
    writeFourCC(payload, 0, 'isom');
    writeUint32(view, 4, 0x00000200);
    for (let i = 0; i < brands.length; i++) {
      writeFourCC(payload, 8 + i * 4, brands[i]);
    }
    return box('ftyp', payload);
  }

  private buildMdatHeader(
    payloadSize: number,
    headerSize: number,
  ): Uint8Array<ArrayBuffer> {
    const header = new Uint8Array(headerSize);
    const view = new DataView(header.buffer);
    if (headerSize === 8) {
      writeUint32(view, 0, 8 + payloadSize);
      writeFourCC(header, 4, 'mdat');
    } else {
      writeUint32(view, 0, 1);
      writeFourCC(header, 4, 'mdat');
      writeUint64(view, 8, 16 + payloadSize);
    }
    return header;
  }

  private planInterleavedChunks(hasVideo: boolean, hasAudio: boolean) {
    const orderedChunks: OrderedChunk[] = [];
    const videoChunks: TrackChunk[] = [];
    const audioChunks: TrackChunk[] = [];

    let vIdx = 0;
    let aIdx = 0;
    let currentBucket = 0;

    while (
      (hasVideo && vIdx < this.videoSamples.length) ||
      (hasAudio && aIdx < this.audioSamples.length)
    ) {
      const nextVideoTime =
        hasVideo && vIdx < this.videoSamples.length
          ? this.videoSamples[vIdx].timestampSeconds
          : Infinity;
      const nextAudioTime =
        hasAudio && aIdx < this.audioSamples.length
          ? this.audioSamples[aIdx].timestampSeconds
          : Infinity;
      const earliestTime = Math.min(nextVideoTime, nextAudioTime);
      const minBucket = Math.floor(
        Math.max(0, earliestTime) / CHUNK_INTERVAL_SECONDS,
      );
      if (minBucket > currentBucket) {
        currentBucket = minBucket;
      }
      const bucketEnd = (currentBucket + 1) * CHUNK_INTERVAL_SECONDS;

      if (hasVideo && vIdx < this.videoSamples.length) {
        const samples: InternalSample[] = [];
        while (
          vIdx < this.videoSamples.length &&
          (this.videoSamples[vIdx].timestampSeconds < bucketEnd ||
            !hasAudio ||
            aIdx >= this.audioSamples.length)
        ) {
          samples.push(this.videoSamples[vIdx++]);
        }
        if (samples.length > 0) {
          orderedChunks.push({ track: 'video', samples });
        }
      }

      if (hasAudio && aIdx < this.audioSamples.length) {
        const samples: InternalSample[] = [];
        while (
          aIdx < this.audioSamples.length &&
          (this.audioSamples[aIdx].timestampSeconds < bucketEnd ||
            !hasVideo ||
            vIdx >= this.videoSamples.length)
        ) {
          samples.push(this.audioSamples[aIdx++]);
        }
        if (samples.length > 0) {
          orderedChunks.push({ track: 'audio', samples });
        }
      }

      currentBucket++;
    }

    let relativeOffset = 0;
    for (const chunk of orderedChunks) {
      const entry: TrackChunk = {
        relativeOffset,
        sampleCount: chunk.samples.length,
      };
      if (chunk.track === 'video') {
        videoChunks.push(entry);
      } else {
        audioChunks.push(entry);
      }
      for (const sample of chunk.samples) {
        relativeOffset += sample.data.byteLength;
      }
    }

    return {
      orderedChunks,
      videoChunks,
      audioChunks,
      mdatPayloadSize: relativeOffset,
    };
  }

  private buildMoov(
    hasVideo: boolean,
    hasAudio: boolean,
    videoChunks: readonly TrackChunk[],
    audioChunks: readonly TrackChunk[],
    mdatDataStart: number,
    useCo64: boolean,
  ): Uint8Array<ArrayBuffer> {
    const videoDurationSec =
      hasVideo && this.videoConfig
        ? this.videoAccumulatedTicks / this.videoConfig.timescale
        : 0;
    const audioDurationSec =
      hasAudio && this.audioConfig
        ? this.audioAccumulatedTicks / this.audioConfig.sampleRate
        : 0;
    const movieDurationTicks = Math.max(
      1,
      Math.round(
        Math.max(videoDurationSec, audioDurationSec) * this.movieTimescale,
      ),
    );

    const tracks: Uint8Array[] = [];
    let nextTrackId = 1;

    if (hasVideo && this.videoConfig) {
      const trackId = nextTrackId++;
      const trackMovieDuration = Math.max(
        1,
        Math.round(videoDurationSec * this.movieTimescale),
      );
      tracks.push(
        this.buildVideoTrack(
          trackId,
          trackMovieDuration,
          videoChunks,
          mdatDataStart,
          useCo64,
        ),
      );
    }

    if (hasAudio && this.audioConfig) {
      const trackId = nextTrackId++;
      const trackMovieDuration = Math.max(
        1,
        Math.round(audioDurationSec * this.movieTimescale),
      );
      tracks.push(
        this.buildAudioTrack(
          trackId,
          trackMovieDuration,
          audioChunks,
          mdatDataStart,
          useCo64,
        ),
      );
    }

    const mvhd = this.buildMvhd(movieDurationTicks, nextTrackId);
    return box('moov', mvhd, ...tracks);
  }

  private buildMvhd(
    duration: number,
    nextTrackId: number,
  ): Uint8Array<ArrayBuffer> {
    const useV1 = duration > UINT32_MAX;
    const payload = new Uint8Array(useV1 ? 108 : 96);
    const view = new DataView(payload.buffer);
    let offset = 0;

    if (useV1) {
      writeUint64(view, offset, 0); // creation_time
      offset += 8;
      writeUint64(view, offset, 0); // modification_time
      offset += 8;
      writeUint32(view, offset, this.movieTimescale);
      offset += 4;
      writeUint64(view, offset, duration);
      offset += 8;
    } else {
      writeUint32(view, offset, 0); // creation_time
      offset += 4;
      writeUint32(view, offset, 0); // modification_time
      offset += 4;
      writeUint32(view, offset, this.movieTimescale);
      offset += 4;
      writeUint32(view, offset, duration);
      offset += 4;
    }

    writeUint32(view, offset, 0x00010000); // rate = 1.0
    offset += 4;
    writeUint16(view, offset, 0x0100); // volume = 1.0
    offset += 2;
    offset += 10; // reserved
    writeMatrix(view, offset);
    offset += 36;
    offset += 24; // pre_defined
    writeUint32(view, offset, nextTrackId);

    return fullBox('mvhd', useV1 ? 1 : 0, 0, payload);
  }

  private buildTkhd(
    trackId: number,
    durationInMovieTimescale: number,
    width: number,
    height: number,
    isAudio: boolean,
  ): Uint8Array<ArrayBuffer> {
    const useV1 = durationInMovieTimescale > UINT32_MAX;
    const payload = new Uint8Array(useV1 ? 92 : 80);
    const view = new DataView(payload.buffer);
    let offset = 0;

    if (useV1) {
      writeUint64(view, offset, 0); // creation_time
      offset += 8;
      writeUint64(view, offset, 0); // modification_time
      offset += 8;
      writeUint32(view, offset, trackId);
      offset += 4;
      offset += 4; // reserved
      writeUint64(view, offset, durationInMovieTimescale);
      offset += 8;
    } else {
      writeUint32(view, offset, 0); // creation_time
      offset += 4;
      writeUint32(view, offset, 0); // modification_time
      offset += 4;
      writeUint32(view, offset, trackId);
      offset += 4;
      offset += 4; // reserved
      writeUint32(view, offset, durationInMovieTimescale);
      offset += 4;
    }

    offset += 8; // reserved
    writeUint16(view, offset, 0); // layer
    offset += 2;
    writeUint16(view, offset, isAudio ? 1 : 0); // alternate_group
    offset += 2;
    writeUint16(view, offset, isAudio ? 0x0100 : 0x0000); // volume
    offset += 2;
    offset += 2; // reserved
    writeMatrix(view, offset);
    offset += 36;
    writeUint32(view, offset, (width << 16) >>> 0);
    offset += 4;
    writeUint32(view, offset, (height << 16) >>> 0);

    // flags: track_enabled (0x1) | track_in_movie (0x2)
    return fullBox('tkhd', useV1 ? 1 : 0, 0x000003, payload);
  }

  private buildMdhd(
    timescale: number,
    duration: number,
  ): Uint8Array<ArrayBuffer> {
    const useV1 = duration > UINT32_MAX;
    const payload = new Uint8Array(useV1 ? 32 : 20);
    const view = new DataView(payload.buffer);
    let offset = 0;

    if (useV1) {
      writeUint64(view, offset, 0);
      offset += 8;
      writeUint64(view, offset, 0);
      offset += 8;
      writeUint32(view, offset, timescale);
      offset += 4;
      writeUint64(view, offset, duration);
      offset += 8;
    } else {
      writeUint32(view, offset, 0);
      offset += 4;
      writeUint32(view, offset, 0);
      offset += 4;
      writeUint32(view, offset, timescale);
      offset += 4;
      writeUint32(view, offset, duration);
      offset += 4;
    }

    writeUint16(view, offset, 0x55c4); // 'und'
    writeUint16(view, offset + 2, 0); // pre_defined

    return fullBox('mdhd', useV1 ? 1 : 0, 0, payload);
  }

  private buildHdlr(
    handlerType: 'vide' | 'soun',
    name: string,
  ): Uint8Array<ArrayBuffer> {
    const nameBytes = new Uint8Array(name.length + 1);
    for (let i = 0; i < name.length; i++) {
      nameBytes[i] = name.charCodeAt(i) & 0x7f;
    }
    const payload = new Uint8Array(20 + nameBytes.byteLength);
    writeFourCC(payload, 4, handlerType);
    payload.set(nameBytes, 20);
    return fullBox('hdlr', 0, 0, payload);
  }

  private buildDinf(): Uint8Array<ArrayBuffer> {
    const url = fullBox('url ', 0, 0x000001);
    const count = new Uint8Array(4);
    writeUint32(new DataView(count.buffer), 0, 1);
    const dref = fullBox('dref', 0, 0, count, url);
    return box('dinf', dref);
  }

  private buildColr(): Uint8Array<ArrayBuffer> {
    // ISO/IEC 14496-12 colour_type = 'nclx', BT.709 primaries/transfer/matrix.
    const payload = new Uint8Array(11);
    const view = new DataView(payload.buffer);
    writeFourCC(payload, 0, 'nclx');
    writeUint16(view, 4, 1); // colour_primaries: BT.709
    writeUint16(view, 6, 1); // transfer_characteristics: BT.709
    writeUint16(view, 8, 1); // matrix_coefficients: BT.709
    payload[10] = 0x00; // full_range_flag = 0 (limited range YUV)
    return box('colr', payload);
  }

  private buildVideoSampleEntry(): Uint8Array<ArrayBuffer> {
    const config = this.videoConfig!;
    const fixed = new Uint8Array(78);
    const view = new DataView(fixed.buffer);
    writeUint16(view, 6, 1); // data_reference_index
    writeUint16(view, 24, config.width);
    writeUint16(view, 26, config.height);
    writeUint32(view, 28, 0x00480000); // horizresolution = 72 dpi
    writeUint32(view, 32, 0x00480000); // vertresolution = 72 dpi
    writeUint16(view, 40, 1); // frame_count
    writeUint16(view, 74, 0x0018); // depth = 24
    writeUint16(view, 76, 0xffff); // pre_defined = -1

    let codecBox: Uint8Array;
    if (config.codec === 'avc1') {
      const avcCData =
        config.description ??
        buildAvcDecoderConfigRecord(this.avcSps, this.avcPps);
      codecBox = box('avcC', avcCData);
    } else {
      let vpccPayload: Uint8Array;
      if (config.description && config.description.byteLength === 8) {
        vpccPayload = config.description;
      } else if (config.description && config.description.byteLength === 12) {
        // Strip version/flags header if caller supplied a 12-byte FullBox body.
        vpccPayload = config.description.subarray(4);
      } else {
        vpccPayload = buildVpcCConfig({
          profile: config.vp9Profile,
          level: config.vp9Level,
          bitDepth: config.vp9BitDepth,
        });
      }
      codecBox = fullBox('vpcC', 1, 0, vpccPayload);
    }

    return box(config.codec, fixed, codecBox, this.buildColr());
  }

  private buildAudioSampleEntry(trackId: number): Uint8Array<ArrayBuffer> {
    const config = this.audioConfig!;
    const fixed = new Uint8Array(28);
    const view = new DataView(fixed.buffer);
    writeUint16(view, 6, 1); // data_reference_index
    writeUint16(view, 16, config.numberOfChannels);
    writeUint16(view, 18, 16); // sample size (bits)
    writeUint32(view, 24, (config.sampleRate << 16) >>> 0);

    let maxSampleSize = 0;
    for (const sample of this.audioSamples) {
      if (sample.data.byteLength > maxSampleSize) {
        maxSampleSize = sample.data.byteLength;
      }
    }

    const objectTypeIndication =
      config.codec === 'aac' ? 0x40 : config.sampleRate >= 32000 ? 0x6b : 0x69;

    const decConfigHeader = new Uint8Array(13);
    const decView = new DataView(decConfigHeader.buffer);
    decConfigHeader[0] = objectTypeIndication;
    decConfigHeader[1] = 0x15; // streamType = 5 (AudioStream), reserved = 1
    const bufferSize = Math.min(0xffffff, maxSampleSize || 6144);
    decConfigHeader[2] = (bufferSize >>> 16) & 0xff;
    decConfigHeader[3] = (bufferSize >>> 8) & 0xff;
    decConfigHeader[4] = bufferSize & 0xff;
    writeUint32(decView, 5, config.bitrate); // maxBitrate
    writeUint32(decView, 9, config.bitrate); // avgBitrate

    const decConfigChildren: Uint8Array[] = [decConfigHeader];
    if (config.codec === 'aac') {
      const asc =
        config.description ??
        buildAudioSpecificConfig(config.sampleRate, config.numberOfChannels);
      decConfigChildren.push(descriptor(0x05, asc));
    }

    const esHeader = new Uint8Array(3);
    writeUint16(new DataView(esHeader.buffer), 0, trackId);
    esHeader[2] = 0x00;

    const slConfig = descriptor(0x06, new Uint8Array([0x02]));
    const decConfig = descriptor(0x04, ...decConfigChildren);
    const esDescr = descriptor(0x03, esHeader, decConfig, slConfig);
    const esds = fullBox('esds', 0, 0, esDescr);

    return box('mp4a', fixed, esds);
  }

  private buildStsd(sampleEntry: Uint8Array): Uint8Array<ArrayBuffer> {
    const count = new Uint8Array(4);
    writeUint32(new DataView(count.buffer), 0, 1);
    return fullBox('stsd', 0, 0, count, sampleEntry);
  }

  private buildStts(
    samples: readonly InternalSample[],
  ): Uint8Array<ArrayBuffer> {
    const entries: Array<{ count: number; delta: number }> = [];
    for (const sample of samples) {
      const last = entries.at(-1);
      if (last && last.delta === sample.duration) {
        last.count++;
      } else {
        entries.push({ count: 1, delta: sample.duration });
      }
    }
    const payload = new Uint8Array(4 + entries.length * 8);
    const view = new DataView(payload.buffer);
    writeUint32(view, 0, entries.length);
    for (let i = 0; i < entries.length; i++) {
      writeUint32(view, 4 + i * 8, entries[i].count);
      writeUint32(view, 8 + i * 8, entries[i].delta);
    }
    return fullBox('stts', 0, 0, payload);
  }

  private buildStss(
    samples: readonly InternalSample[],
  ): Uint8Array<ArrayBuffer> {
    const syncIndices: number[] = [];
    for (let i = 0; i < samples.length; i++) {
      if (samples[i].isKeyframe) {
        syncIndices.push(i + 1);
      }
    }
    const payload = new Uint8Array(4 + syncIndices.length * 4);
    const view = new DataView(payload.buffer);
    writeUint32(view, 0, syncIndices.length);
    for (let i = 0; i < syncIndices.length; i++) {
      writeUint32(view, 4 + i * 4, syncIndices[i]);
    }
    return fullBox('stss', 0, 0, payload);
  }

  private buildStsc(chunks: readonly TrackChunk[]): Uint8Array<ArrayBuffer> {
    const entries: Array<{
      firstChunk: number;
      samplesPerChunk: number;
      sampleDescIndex: number;
    }> = [];
    for (let i = 0; i < chunks.length; i++) {
      const last = entries.at(-1);
      if (!last || last.samplesPerChunk !== chunks[i].sampleCount) {
        entries.push({
          firstChunk: i + 1,
          samplesPerChunk: chunks[i].sampleCount,
          sampleDescIndex: 1,
        });
      }
    }
    const payload = new Uint8Array(4 + entries.length * 12);
    const view = new DataView(payload.buffer);
    writeUint32(view, 0, entries.length);
    for (let i = 0; i < entries.length; i++) {
      writeUint32(view, 4 + i * 12, entries[i].firstChunk);
      writeUint32(view, 8 + i * 12, entries[i].samplesPerChunk);
      writeUint32(view, 12 + i * 12, entries[i].sampleDescIndex);
    }
    return fullBox('stsc', 0, 0, payload);
  }

  private buildStsz(
    samples: readonly InternalSample[],
  ): Uint8Array<ArrayBuffer> {
    const payload = new Uint8Array(8 + samples.length * 4);
    const view = new DataView(payload.buffer);
    writeUint32(view, 0, 0); // variable sample size
    writeUint32(view, 4, samples.length);
    for (let i = 0; i < samples.length; i++) {
      writeUint32(view, 8 + i * 4, samples[i].data.byteLength);
    }
    return fullBox('stsz', 0, 0, payload);
  }

  private buildChunkOffsets(
    chunks: readonly TrackChunk[],
    mdatDataStart: number,
    useCo64: boolean,
  ): Uint8Array<ArrayBuffer> {
    if (useCo64) {
      const payload = new Uint8Array(4 + chunks.length * 8);
      const view = new DataView(payload.buffer);
      writeUint32(view, 0, chunks.length);
      for (let i = 0; i < chunks.length; i++) {
        writeUint64(view, 4 + i * 8, mdatDataStart + chunks[i].relativeOffset);
      }
      return fullBox('co64', 0, 0, payload);
    }

    const payload = new Uint8Array(4 + chunks.length * 4);
    const view = new DataView(payload.buffer);
    writeUint32(view, 0, chunks.length);
    for (let i = 0; i < chunks.length; i++) {
      writeUint32(view, 4 + i * 4, mdatDataStart + chunks[i].relativeOffset);
    }
    return fullBox('stco', 0, 0, payload);
  }

  private buildVideoTrack(
    trackId: number,
    movieDuration: number,
    chunks: readonly TrackChunk[],
    mdatDataStart: number,
    useCo64: boolean,
  ): Uint8Array<ArrayBuffer> {
    const config = this.videoConfig!;
    const tkhd = this.buildTkhd(
      trackId,
      movieDuration,
      config.width,
      config.height,
      false,
    );
    const mdhd = this.buildMdhd(config.timescale, this.videoAccumulatedTicks);
    const hdlr = this.buildHdlr('vide', 'VideoHandler');
    const vmhd = fullBox('vmhd', 0, 0x000001, new Uint8Array(8));
    const stbl = box(
      'stbl',
      this.buildStsd(this.buildVideoSampleEntry()),
      this.buildStts(this.videoSamples),
      this.buildStss(this.videoSamples),
      this.buildStsc(chunks),
      this.buildStsz(this.videoSamples),
      this.buildChunkOffsets(chunks, mdatDataStart, useCo64),
    );
    const minf = box('minf', vmhd, this.buildDinf(), stbl);
    const mdia = box('mdia', mdhd, hdlr, minf);
    return box('trak', tkhd, mdia);
  }

  private buildAudioTrack(
    trackId: number,
    movieDuration: number,
    chunks: readonly TrackChunk[],
    mdatDataStart: number,
    useCo64: boolean,
  ): Uint8Array<ArrayBuffer> {
    const config = this.audioConfig!;
    const tkhd = this.buildTkhd(trackId, movieDuration, 0, 0, true);
    const mdhd = this.buildMdhd(config.sampleRate, this.audioAccumulatedTicks);
    const hdlr = this.buildHdlr('soun', 'SoundHandler');
    const smhd = fullBox('smhd', 0, 0, new Uint8Array(4));
    const stbl = box(
      'stbl',
      this.buildStsd(this.buildAudioSampleEntry(trackId)),
      this.buildStts(this.audioSamples),
      this.buildStsc(chunks),
      this.buildStsz(this.audioSamples),
      this.buildChunkOffsets(chunks, mdatDataStart, useCo64),
    );
    const minf = box('minf', smhd, this.buildDinf(), stbl);
    const mdia = box('mdia', mdhd, hdlr, minf);
    return box('trak', tkhd, mdia);
  }
}
