import * as Tone from 'tone';
import { ToneEvent } from 'tone';
import { shallowRef } from 'vue';

import { EventBus } from '@/eventBus';
import type {
  PlaybackOptions,
  PlaybackSequenceEvent,
} from '@/services/audio/PlaybackService';

import {
  getBeatTimes,
  type PlaybackMode,
  selectTracks,
} from './PlaybackService';

export enum AudioServiceEventNames {
  EventPlay = 'EventPlay',
  Stop = 'Stop',
}

export enum AudioState {
  Playing = 'Playing',
  Stopped = 'Stopped',
  Paused = 'Paused',
}

export class AudioService {
  // Scales for debugging
  diatonicScale = [12, 10, 8, 12, 12, 10, 8];
  hardChromaticScale = [6, 20, 4, 12, 6, 20, 4];
  softChromaticScale = [8, 14, 8, 12, 8, 14, 8];

  synth: Tone.Synth | Tone.FMSynth | null = null;
  isonSynth: Tone.Synth | Tone.FMSynth | null = null;

  // Only sum after limiting each voice independently. -7 dB leaves headroom
  // even if both tracks peak simultaneously and in phase.
  private output: Tone.Volume | null = null;
  private melodyLimiter: Tone.Limiter | null = null;
  private isonLimiter: Tone.Limiter | null = null;
  // Rhythm-only units: a click per sign and a softer click per beat.
  private clickSynth: Tone.Synth | null = null;
  private beatSynth: Tone.Synth | null = null;
  private mode: PlaybackMode = 'both';

  setMode(mode: PlaybackMode) {
    if (this.state === AudioState.Playing && mode !== this.mode) {
      if (mode === 'melody') {
        this.isonSynth?.triggerRelease();
        this.currentIsonFrequency = 0;
      } else if (mode === 'ison') {
        this.synth?.triggerRelease();
      }
    }
    this.mode = mode;
  }

  private releaseTracks(time?: number) {
    if (this.mode !== 'melody') {
      this.isonSynth?.triggerRelease(time);
    }
    if (this.mode !== 'ison') {
      this.synth?.triggerRelease(time);
    }
    this.currentIsonFrequency = 0;
  }

  private currentIsonFrequency = 0;

  part: Tone.Part | null = null;

  toneEvents: ToneEvent[] = [];

  private readonly playbackState = shallowRef(AudioState.Stopped);
  get state() {
    return this.playbackState.value;
  }
  private set state(value: AudioState) {
    this.playbackState.value = value;
  }

  currentEvent: PlaybackSequenceEvent | null = null;

  loggingEnabled: boolean =
    import.meta.env.VITE_AUDIO_SERVICE_LOGGING_ENABLED === 'true';

  constructor() {
    // Synths are created lazily after a user gesture so browsers do not block
    // Tone's AudioContext during app startup.
  }

  private getOutput(): Tone.Volume {
    if (this.output == null) {
      this.output = new Tone.Volume(-7).toDestination();
    }

    return this.output;
  }

  private getSynth(): Tone.Synth | Tone.FMSynth {
    if (this.synth == null) {
      this.melodyLimiter = new Tone.Limiter(-1).connect(this.getOutput());
      this.synth = new Tone.Synth().connect(this.melodyLimiter);
    }

    return this.synth;
  }

  private getIsonSynth(): Tone.Synth | Tone.FMSynth {
    if (this.isonSynth == null) {
      this.isonLimiter = new Tone.Limiter(-1).connect(this.getOutput());
      this.isonSynth = new Tone.Synth().connect(this.isonLimiter);
      this.isonSynth.volume.value = -4;
    }

    return this.isonSynth;
  }

  private getClickSynths() {
    if (this.clickSynth == null || this.beatSynth == null) {
      const envelope = {
        attack: 0.001,
        decay: 0.06,
        sustain: 0,
        release: 0.03,
      };
      this.clickSynth = new Tone.Synth({
        oscillator: { type: 'triangle' },
        envelope,
      }).connect(this.melodyLimiter ?? this.getOutput());
      this.beatSynth = new Tone.Synth({
        oscillator: { type: 'sine' },
        envelope,
      }).connect(this.melodyLimiter ?? this.getOutput());
    }
    return { click: this.clickSynth, beat: this.beatSynth };
  }

  private async initializeAudio(): Promise<{
    synth: Tone.Synth | Tone.FMSynth;
    isonSynth: Tone.Synth | Tone.FMSynth;
  }> {
    // Create the synths first so Tone's real AudioContext is materialized
    // (getContext() swaps out the DummyContext), then resume that context.
    // Resuming before any node exists would only resume the DummyContext.
    const synth = this.getSynth();
    const isonSynth = this.getIsonSynth();

    // On iPhone and iPad, web audio is silenced by the ring/silent switch
    // unless the page says it plays media, like a music app.
    const audioSession = (
      navigator as Navigator & { audioSession?: { type: string } }
    ).audioSession;
    if (audioSession) {
      audioSession.type = 'playback';
    }

    await Tone.start();

    return { synth, isonSynth };
  }

  dispose() {
    this.stop();

    this.synth?.dispose();
    this.isonSynth?.dispose();
    this.output?.dispose();
    this.melodyLimiter?.dispose();
    this.isonLimiter?.dispose();
    this.clickSynth?.dispose();
    this.beatSynth?.dispose();
  }

  private practicing = false;

  setPracticeLoop(enabled: boolean) {
    if (this.practicing) {
      Tone.getTransport().loop = enabled;
    }
  }

  private readonly onLoopEnd = (time: number) => {
    this.releaseTracks(time);
  };

  async play(
    events: PlaybackSequenceEvent[],
    options: PlaybackOptions,
    startAt: PlaybackSequenceEvent | undefined,
    practiceLoop?: boolean,
  ) {
    const { synth, isonSynth } = await this.initializeAudio();

    this.stop();

    this.currentEvent = null;
    this.mode = options.mode;
    synth.volume.value = options.volumeMelody;
    isonSynth.volume.value = options.volumeIson;
    const clicks = this.getClickSynths();
    clicks.click.volume.value = options.volumeMelody - 2;
    clicks.beat.volume.value = options.volumeMelody - 12;

    this.currentIsonFrequency = 0;

    this.state = AudioState.Playing;

    Tone.getTransport().bpm.value = startAt?.bpm ?? 60;

    for (const event of events) {
      Tone.getTransport().bpm.value = event.bpm;

      if (event.type === 'note') {
        const toneEvent = new ToneEvent((time) => {
          if (this.state !== AudioState.Playing) {
            return;
          }
          Tone.getTransport().bpm.value = event.bpm;

          this.currentEvent = event;

          const { melody, ison, unison } = selectTracks(event, this.mode);
          if (melody != null && Number.isFinite(melody)) {
            synth.triggerAttackRelease(melody, event.duration, time);
          }
          if (ison != null && Number.isFinite(ison)) {
            if (ison === 0) {
              if (this.currentIsonFrequency !== 0) {
                isonSynth.triggerRelease(time);
              }
            } else if (unison || ison !== this.currentIsonFrequency) {
              isonSynth.triggerAttack(ison, time);
            }
            this.currentIsonFrequency = unison ? -1 : ison;
          }

          EventBus.$emit(AudioServiceEventNames.EventPlay, event);

          if (this.loggingEnabled) {
            console.groupCollapsed('AudioService', 'note event');
            console.log('time', time);
            console.log('duration', event.duration);
            console.log('frequency', event.frequency);
            console.log('event', event);
            console.groupEnd();
          }
        });

        toneEvent.start(event.transportTime);
        this.toneEvents.push(toneEvent);
      } else if (event.type === 'click') {
        const toneEvent = new ToneEvent((time) => {
          if (this.state !== AudioState.Playing) {
            return;
          }
          this.currentEvent = event;
          Tone.getTransport().bpm.value = event.bpm;
          clicks.click.triggerAttackRelease(1568, 0.04, time);
          EventBus.$emit(AudioServiceEventNames.EventPlay, event);
        });

        toneEvent.start(event.transportTime);
        this.toneEvents.push(toneEvent);
      } else if (event.type === 'rest') {
        const toneEvent = new ToneEvent((time) => {
          if (this.state !== AudioState.Playing) {
            return;
          }
          this.currentEvent = event;
          Tone.getTransport().bpm.value = event.bpm;
          EventBus.$emit(AudioServiceEventNames.EventPlay, event);

          if (this.loggingEnabled) {
            console.groupCollapsed('AudioService', 'rest event');
            console.log('time', time);
            console.log('duration', event.duration);
            console.log('event', event);
            console.groupEnd();
          }
        });

        toneEvent.start(event.transportTime);
        this.toneEvents.push(toneEvent);
      }
    }

    // A steady beat under each run of rhythm-only signs keeps the tempo audible.
    for (const beatTime of getBeatTimes(events)) {
      const toneEvent = new ToneEvent((time) => {
        if (this.state === AudioState.Playing) {
          clicks.beat.triggerAttackRelease(784, 0.03, time);
        }
      });
      toneEvent.start(beatTime);
      this.toneEvents.push(toneEvent);
    }

    const finishEvent = new ToneEvent((time) => {
      if (this.loggingEnabled) {
        console.log('AudioService', 'playback finished', time);
      }

      this.clearPracticeLoop();
      Tone.getTransport().stop();

      this.releaseTracks(time);

      EventBus.$emit(AudioServiceEventNames.Stop);

      this.state = AudioState.Stopped;
    });

    const lastEvent = events[events.length - 1];
    const endTime = lastEvent.transportTime + lastEvent.duration;
    // Convert the end to ticks while the last event's tempo is active.
    // Tone wraps before dispatching events there, including finishEvent.
    if (practiceLoop !== undefined) {
      this.practicing = true;
      const transport = Tone.getTransport();
      transport.setLoopPoints(0, endTime);
      transport.on('loopEnd', this.onLoopEnd);
      this.setPracticeLoop(practiceLoop);
    }
    finishEvent.start(endTime);
    this.toneEvents.push(finishEvent);

    const startTime = startAt != null ? startAt.transportTime : 0;

    Tone.getTransport().bpm.value = startAt?.bpm ?? 60;

    Tone.getTransport().seconds = Math.max(startTime, 0);

    Tone.getTransport().start();
  }

  private clearPracticeLoop() {
    if (this.practicing) {
      this.setPracticeLoop(false);
      Tone.getTransport().off('loopEnd', this.onLoopEnd);
      this.practicing = false;
    }
  }

  stop() {
    if (this.loggingEnabled) {
      console.log('AudioService', 'stop');
    }

    if (
      this.synth != null ||
      this.isonSynth != null ||
      this.toneEvents.length > 0
    ) {
      this.clearPracticeLoop();
      // Reset the transport
      Tone.getTransport().stop();
      Tone.getTransport().position = 0;
      Tone.getTransport().cancel();

      // Stop the synths
      if (this.state === AudioState.Playing) {
        this.releaseTracks();
      }

      this.toneEvents.forEach((e) => e.dispose());
      this.toneEvents = [];
    }

    EventBus.$emit(AudioServiceEventNames.Stop);
    this.state = AudioState.Stopped;
  }

  pause() {
    if (this.state === AudioState.Playing) {
      if (this.loggingEnabled) {
        console.groupCollapsed('AudioService', 'pause');
        console.log('transport position', Tone.getTransport().seconds);
        console.groupEnd();
      }

      Tone.getTransport().stop();

      this.releaseTracks();

      this.state = AudioState.Paused;
    }
  }

  resume() {
    if (this.state === AudioState.Paused) {
      Tone.getTransport().position = this.currentEvent?.transportTime ?? 0;

      if (this.loggingEnabled) {
        console.group('AudioService', 'resume');
        console.log('transport position', Tone.getTransport().seconds);
        console.groupEnd();
      }

      Tone.getTransport().start();

      this.state = AudioState.Playing;
    }
  }

  togglePause() {
    if (this.state === AudioState.Paused) {
      this.resume();
    } else if (this.state === AudioState.Playing) {
      this.pause();
    }
  }

  jumpToEvent(event: PlaybackSequenceEvent) {
    if (this.loggingEnabled) {
      console.groupCollapsed('AudioService', 'jump to');
      console.log('transportTime', event.transportTime);
      console.log('event', event);
      console.groupEnd();
    }

    Tone.getTransport().bpm.value = event.bpm;
    Tone.getTransport().position = event.transportTime;
  }

  nextNote(currentFrequency: number, moria: number) {
    return currentFrequency * Math.pow(2, moria / 72);
  }

  createVoiceSynth() {
    //{w:"triangle",v:.3,a:.05,s:1}
    //[{w:"triangle",v:0.6,a:0.05,s:0.5,},{w:"sine",v:1,f:0.8,d:0.2,s:0.2,g:1,}],
    //{g:0,w:"sine",t:1,f:0,v:0.5,a:0,h:0.01,d:0.01,s:0,r:0.05,p:1,q:1,k:0};
    return new Tone.FMSynth({
      oscillator: {
        type: 'triangle',
        volume: 0.6,
      },
      envelope: {
        attack: 0.05,
        sustain: 0.5,
        decay: 0.01,
        release: 0.05,
      },
      modulation: {
        type: 'sine',
        volume: 1,
      },
      modulationEnvelope: {
        decay: 0.2,
        sustain: 0.2,
        release: 0.05,
      },
      modulationIndex: 0.8,
    });
  }

  async playTestTone(frequency: number) {
    const { synth } = await this.initializeAudio();

    synth.volume.value = 0;
    Tone.getTransport().bpm.value = 120;
    const now = Tone.now();

    synth.triggerAttackRelease(frequency, '2n', now);
  }

  // For debugging
  async playScale(scale: number[]) {
    const synth = new Tone.Synth().toDestination();

    await Tone.start();

    let currentFrequency = 261.63;
    let now = Tone.now();

    for (const interval of scale) {
      synth.triggerAttackRelease(currentFrequency, '8n', now);
      currentFrequency = this.nextNote(currentFrequency, interval);
      now += 0.5;
    }
    synth.triggerAttackRelease(currentFrequency, '8n', now);
  }

  playDiatonicScale() {
    return this.playScale(this.diatonicScale);
  }

  playHardChromaticScale() {
    return this.playScale(this.hardChromaticScale);
  }

  playSoftChromaticScale() {
    return this.playScale(this.softChromaticScale);
  }
}
