import { Mp3Encoder } from 'virtual:lamejs';

import {
  DEFAULT_PLAYBACK_INSTRUMENT,
  type EnvelopeSpec,
  getInstrumentProfile,
  type InstrumentProfile,
  normalizePlaybackInstrument,
  type PlaybackInstrument,
  type VoiceRole,
} from './Instruments';
import {
  getBeatTimes,
  type PlaybackOptions,
  type PlaybackSequenceEvent,
  selectTracks,
} from './PlaybackService';

export const MP3_SAMPLE_RATE = 44100;

const sampleRate = MP3_SAMPLE_RATE;
const blockSize = 1152;
const release = 0.12;
const gain = (db: number) => 10 ** ((db - 7) / 20);

export type Mix = Pick<
  PlaybackOptions,
  'mode' | 'volumeMelody' | 'volumeIson'
> & {
  instrument?: PlaybackInstrument;
};

interface PcmVoice {
  attack(time: number, frequency: number, end: number): void;
  stop(time: number): void;
  sample(time: number): number;
}

// Render the default voice from the playback clock without allocating an
// AudioBuffer for the whole score or switching the live audio context.
class Voice implements PcmVoice {
  private start = 0;
  private end = 0;
  private frequency = 0;
  private transition = 0;

  constructor(
    private volume: number,
    private click = false,
    private sine = false,
  ) {}

  attack(time: number, frequency: number, end: number) {
    // Ramp out the previous sample over the attack to avoid clicks at pitch changes.
    this.transition = this.sample(time);
    this.start = time;
    this.frequency = frequency;
    this.end = end;
  }

  stop(time: number) {
    this.end = Math.min(this.end, time);
  }

  sample(time: number) {
    const tail = this.click ? 0.03 : release;
    if (!this.frequency || time >= this.end + tail) {
      return 0;
    }
    const age = time - this.start;
    const phase = (age * this.frequency) % 1;
    const wave = this.sine
      ? Math.sin(2 * Math.PI * phase)
      : 1 - 4 * Math.abs(((phase + 0.25) % 1) - 0.5);
    const envelope = this.click
      ? Math.min(age / 0.001, Math.max(0, 1 - age / 0.06))
      : Math.min(age / 0.005, Math.max(0.3, 1 - 7 * age));
    const fade = Math.min(1, (this.end + tail - time) / tail);
    return (
      this.volume * wave * envelope * fade * fade +
      this.transition * Math.max(0, 1 - age / 0.005)
    );
  }
}

type BiquadType = 'lowpass' | 'bandpass' | 'peaking';

class BiquadFilter {
  private b0 = 1;
  private b1 = 0;
  private b2 = 0;
  private a1 = 0;
  private a2 = 0;
  private z1 = 0;
  private z2 = 0;

  constructor(
    private readonly type: BiquadType,
    frequencyHz: number,
    q = 1,
    gainDb = 0,
  ) {
    this.configure(frequencyHz, q, gainDb);
  }

  configure(frequencyHz: number, q = 1, gainDb = 0) {
    const freq = Math.max(20, Math.min(sampleRate * 0.45, frequencyHz));
    const w0 = (2 * Math.PI * freq) / sampleRate;
    const cosW0 = Math.cos(w0);
    const sinW0 = Math.sin(w0);
    const alpha = sinW0 / (2 * Math.max(0.1, q));

    let b0: number;
    let b1: number;
    let b2: number;
    let a0: number;
    let a1: number;
    let a2: number;

    if (this.type === 'lowpass') {
      b0 = (1 - cosW0) / 2;
      b1 = 1 - cosW0;
      b2 = (1 - cosW0) / 2;
      a0 = 1 + alpha;
      a1 = -2 * cosW0;
      a2 = 1 - alpha;
    } else if (this.type === 'bandpass') {
      b0 = alpha;
      b1 = 0;
      b2 = -alpha;
      a0 = 1 + alpha;
      a1 = -2 * cosW0;
      a2 = 1 - alpha;
    } else {
      const a = 10 ** (gainDb / 40);
      b0 = 1 + alpha * a;
      b1 = -2 * cosW0;
      b2 = 1 - alpha * a;
      a0 = 1 + alpha / a;
      a1 = -2 * cosW0;
      a2 = 1 - alpha / a;
    }

    this.b0 = b0 / a0;
    this.b1 = b1 / a0;
    this.b2 = b2 / a0;
    this.a1 = a1 / a0;
    this.a2 = a2 / a0;
  }

  reset() {
    this.z1 = 0;
    this.z2 = 0;
  }

  process(x: number): number {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }
}

function evalAdsr(age: number, env: EnvelopeSpec): number {
  if (age <= 0) {
    return 0;
  }
  if (age < env.attack) {
    return age / env.attack;
  }
  const decayAge = age - env.attack;
  const tau = Math.max(0.005, env.decay / 2.5);
  return env.sustain + (1 - env.sustain) * Math.exp(-decayAge / tau);
}

class InstrumentPcmVoice implements PcmVoice {
  private start = 0;
  private end = 0;
  private frequency = 0;
  private transition = 0;
  private lastOutput = 0;
  private filterUpdateCounter = 0;
  private noiseState: number;

  private readonly partials: readonly number[];
  private readonly detuneRatios: readonly number[];
  private readonly phases: Float64Array;
  private readonly oscScale: number;
  private readonly envelope: EnvelopeSpec;
  private readonly dynFilter: BiquadFilter | null;
  private readonly formantFilters: readonly BiquadFilter[];
  private readonly lowpass: BiquadFilter;
  private readonly breathFilter: BiquadFilter | null;

  constructor(
    private readonly volume: number,
    private readonly profile: InstrumentProfile,
    private readonly role: VoiceRole,
  ) {
    this.partials = profile.partials;
    this.detuneRatios = profile.detuneCents.map((cents) => 2 ** (cents / 1200));
    this.phases = new Float64Array(this.detuneRatios.length);
    for (let i = 0; i < this.phases.length; i++) {
      this.phases[i] = i / this.phases.length;
    }

    const partialL2 = Math.sqrt(
      this.partials.reduce((total, amp) => total + amp * amp, 0),
    );
    this.oscScale =
      1 / (Math.max(1, partialL2) * Math.sqrt(this.detuneRatios.length));

    this.envelope = profile.envelope[role];
    this.dynFilter = profile.filterEnvelope
      ? new BiquadFilter(
          'lowpass',
          profile.filterEnvelope.baseFrequencyHz,
          profile.filterEnvelope.q,
        )
      : null;
    this.formantFilters = (profile.formants ?? []).map(
      (formant) =>
        new BiquadFilter(
          'peaking',
          formant.frequencyHz,
          formant.q,
          formant.gainDb,
        ),
    );
    this.lowpass = new BiquadFilter('lowpass', profile.lowpassHz[role], 0.707);
    this.breathFilter = profile.breathNoise
      ? new BiquadFilter(
          'bandpass',
          profile.breathNoise.centerHz,
          profile.breathNoise.q,
        )
      : null;
    this.noiseState = role === 'melody' ? 0x12345678 : 0x9abcdef1;
  }

  private nextNoise(): number {
    let x = this.noiseState;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.noiseState = x >>> 0;
    return (this.noiseState / 0xffffffff) * 2 - 1;
  }

  private resetFilters() {
    this.dynFilter?.reset();
    for (const filter of this.formantFilters) {
      filter.reset();
    }
    this.lowpass.reset();
    this.breathFilter?.reset();
  }

  attack(time: number, frequency: number, end: number) {
    this.transition = this.lastOutput;
    if (this.lastOutput === 0) {
      this.resetFilters();
    }
    this.start = time;
    this.frequency = frequency;
    this.end = end;
    this.filterUpdateCounter = 0;
  }

  stop(time: number) {
    this.end = Math.min(this.end, time);
  }

  sample(time: number): number {
    if (this.volume === 0 || !this.frequency) {
      this.lastOutput = 0;
      return 0;
    }

    const tail = this.envelope.release;
    if (time >= this.end + tail) {
      this.lastOutput = 0;
      return 0;
    }

    const age = Math.max(0, time - this.start);

    let ampEnv: number;
    if (time <= this.end) {
      ampEnv = evalAdsr(age, this.envelope);
    } else {
      const levelAtEnd = evalAdsr(
        Math.max(0, this.end - this.start),
        this.envelope,
      );
      const fade = Math.max(0, 1 - (time - this.end) / tail);
      ampEnv = levelAtEnd * fade * fade;
    }

    let vibMul = 1;
    if (this.profile.vibrato) {
      const vib = this.profile.vibrato[this.role];
      const ramp =
        vib.delaySec > 0
          ? Math.min(1, Math.max(0, (age - vib.delaySec) / 0.25))
          : 1;
      if (ramp > 0) {
        const cents =
          vib.depthCents * ramp * Math.sin(2 * Math.PI * vib.rateHz * age);
        vibMul = 2 ** (cents / 1200);
      }
    }

    const harmonicDecayFactor =
      this.profile.harmonicDecay > 0
        ? Math.exp(-age * this.profile.harmonicDecay)
        : 1;

    let sum = 0;
    for (let v = 0; v < this.detuneRatios.length; v++) {
      const voiceFreq = this.frequency * this.detuneRatios[v] * vibMul;
      let phase = this.phases[v] + voiceFreq / sampleRate;
      if (phase >= 1) {
        phase -= Math.floor(phase);
      }
      this.phases[v] = phase;

      const theta = 2 * Math.PI * phase;
      const s1 = Math.sin(theta);
      const c1 = Math.cos(theta);
      const twoCos = 2 * c1;
      let sPrev2 = 0;
      let sPrev1 = s1;
      let voiceSum = this.partials[0] * s1;
      let decay = harmonicDecayFactor;
      for (let k = 1; k < this.partials.length; k++) {
        if ((k + 1) * voiceFreq >= 18000) {
          break;
        }
        const sCur = twoCos * sPrev1 - sPrev2;
        sPrev2 = sPrev1;
        sPrev1 = sCur;
        voiceSum += this.partials[k] * decay * sCur;
        decay *= harmonicDecayFactor;
      }
      sum += voiceSum;
    }

    if (this.profile.pcmTransient) {
      const transient = this.profile.pcmTransient;
      if (age < transient.decaySec * 5) {
        sum +=
          transient.level *
          Math.exp(-age / transient.decaySec) *
          Math.sin(
            2 * Math.PI * this.frequency * transient.frequencyRatio * age,
          );
      }
    }

    let signal = sum * this.oscScale;
    if (this.dynFilter && this.profile.filterEnvelope) {
      if (this.filterUpdateCounter <= 0) {
        const fe = this.profile.filterEnvelope;
        let fLevel: number;
        if (time <= this.end) {
          fLevel = evalAdsr(age, fe);
        } else {
          const atEnd = evalAdsr(Math.max(0, this.end - this.start), fe);
          const fFade = Math.max(0, 1 - (time - this.end) / fe.release);
          fLevel = atEnd * fFade;
        }
        this.dynFilter.configure(
          fe.baseFrequencyHz * 2 ** (fe.octaves * fLevel),
          fe.q,
        );
        this.filterUpdateCounter = 32;
      }
      this.filterUpdateCounter--;
      signal = this.dynFilter.process(signal);
    }

    signal *= ampEnv;
    for (let f = 0; f < this.formantFilters.length; f++) {
      signal = this.formantFilters[f].process(signal);
    }
    signal = this.lowpass.process(signal);

    let breathSample = 0;
    if (this.profile.breathNoise && this.breathFilter) {
      const breath = this.profile.breathNoise;
      let bEnv: number;
      if (time <= this.end) {
        bEnv = evalAdsr(age, breath);
      } else {
        const atEnd = evalAdsr(Math.max(0, this.end - this.start), breath);
        const bFade = Math.max(0, 1 - (time - this.end) / breath.release);
        bEnv = atEnd * bFade * bFade;
      }
      const scale = this.role === 'ison' ? breath.level * 0.55 : breath.level;
      breathSample = this.breathFilter.process(this.nextNoise()) * bEnv * scale;
    }

    const out =
      this.volume * (signal + breathSample) * this.profile.pcmGain +
      this.transition * Math.max(0, 1 - age / 0.008);
    this.lastOutput = out;
    return out;
  }
}

function createPcmVoice(
  volume: number,
  instrument: PlaybackInstrument,
  role: VoiceRole,
): PcmVoice {
  if (instrument === DEFAULT_PLAYBACK_INSTRUMENT) {
    return new Voice(volume);
  }
  return new InstrumentPcmVoice(volume, getInstrumentProfile(instrument), role);
}

export function* renderSamples(
  events: readonly PlaybackSequenceEvent[],
  mix: Mix,
) {
  if (!events.length) {
    return;
  }
  const last = events[events.length - 1];
  const end = last.absoluteTime + last.duration;
  if (
    !Number.isFinite(end) ||
    events.some((e) => !(e.bpm > 0) || !Number.isFinite(e.bpm))
  ) {
    throw new RangeError('Invalid score timing');
  }
  const instrument = normalizePlaybackInstrument(mix.instrument);
  const beats = getBeatTimes(events, 'absoluteTime');
  const melody = createPcmVoice(gain(mix.volumeMelody), instrument, 'melody');
  const ison = createPcmVoice(gain(mix.volumeIson), instrument, 'ison');
  const click = new Voice(gain(mix.volumeMelody - 2), true);
  const beat = new Voice(gain(mix.volumeMelody - 12), true, true);
  const tail =
    instrument === DEFAULT_PLAYBACK_INSTRUMENT
      ? release
      : Math.max(
          getInstrumentProfile(instrument).envelope.melody.release,
          getInstrumentProfile(instrument).envelope.ison.release,
        );
  const length = Math.ceil((end + tail) * sampleRate);
  let index = 0;
  let beatIndex = 0;
  let currentIson = 0;
  for (let offset = 0; offset < length; offset += blockSize) {
    const samples = new Int16Array(Math.min(blockSize, length - offset));
    for (let i = 0; i < samples.length; i++) {
      const time = (offset + i) / sampleRate;
      while (index < events.length && events[index].absoluteTime <= time) {
        const event = events[index++];
        const start = event.absoluteTime;
        if (event.type === 'click') {
          click.attack(start, 1568, start + 0.04);
        } else if (event.type === 'note') {
          const tracks = selectTracks(event, mix.mode);
          if (tracks.melody) {
            melody.attack(start, tracks.melody, start + event.duration);
          }
          if (tracks.ison === 0) {
            ison.stop(start);
            currentIson = 0;
          } else if (
            tracks.ison &&
            (tracks.unison || tracks.ison !== currentIson)
          ) {
            ison.attack(start, tracks.ison, end);
            currentIson = tracks.unison ? -1 : tracks.ison;
          }
        }
      }
      while (beatIndex < beats.length && beats[beatIndex] <= time) {
        const start = beats[beatIndex++];
        beat.attack(start, 784, start + 0.03);
      }
      const value =
        melody.sample(time) +
        ison.sample(time) +
        click.sample(time) +
        beat.sample(time);
      samples[i] = Math.round(Math.max(-1, Math.min(1, value)) * 32767);
    }
    yield samples;
  }
}

export async function exportMp3(
  events: readonly PlaybackSequenceEvent[],
  mix: Mix,
) {
  const encoder = new Mp3Encoder(1, sampleRate, 128);
  const parts: BlobPart[] = [];
  let nextYield = performance.now() + 30;
  for (const block of renderSamples(events, mix)) {
    const encoded = encoder.encodeBuffer(block);
    if (encoded.length) {
      parts.push(new Uint8Array(encoded));
    }
    // Let the editor repaint and respond to touches on long scores.
    if (performance.now() >= nextYield) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      nextYield = performance.now() + 30;
    }
  }
  parts.push(new Uint8Array(encoder.flush()));
  return new Blob(parts, { type: 'audio/mpeg' });
}
