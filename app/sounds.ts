// A short impact excites a few resonances in the piece and the board.
// Frequency, relative amplitude, decay time in seconds.
const wood = [
  [315, 0.36, 0.012],
  [574, 0.48, 0.008],
  [972, 0.27, 0.006],
  [1612, 0.2, 0.003],
  [2460, 0.12, 0.002],
];
const click = [
  [799, 0.22, 0.006],
  [1428, 0.52, 0.004],
  [2140, 0.39, 0.0035],
  [3216, 0.28, 0.002],
  [4671, 0.19, 0.0013],
];

export function impactSamples(rate: number, capture: boolean) {
  const samples = new Float32Array(Math.ceil(rate * (capture ? 0.108 : 0.08)));
  let seed = 147;
  function strike(start: number, modes: number[][], volume: number, grit: number) {
    let noise = 0;
    const offset = Math.round(start * rate);
    for (let i = offset; i < samples.length; i++) {
      const t = (i - offset) / rate;
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      noise = 0.58 * noise + 0.42 * (seed / 2147483648 - 1);
      let value = grit * noise * Math.exp(-t / 0.0025);
      for (const [hz, amp, decay] of modes)
        value += amp * Math.sin(2 * Math.PI * hz * t) * Math.exp(-t / decay);
      samples[i] += volume * value * (1 - Math.exp(-t / 0.00015));
    }
  }
  if (capture) {
    // Piece against piece, then a slightly heavier landing.
    strike(0, click, 0.34, 0.95);
    strike(0.023, wood, 0.245, 0.48);
  } else {
    strike(0, wood, 0.105, 0.22);
  }
  return samples;
}

let context: AudioContext | undefined;
const sounds = new Map<boolean, AudioBuffer>();
let fanfare: Promise<AudioBuffer | undefined> | undefined;

export function enableAudio() {
  if (!window.AudioContext) return;
  context ??= new AudioContext({ latencyHint: "interactive" });
  if (context.state === "suspended") void context.resume().catch(() => {});
}

export function soundMove(capture = false) {
  if (!context || context.state !== "running") return;
  let buffer = sounds.get(capture);
  if (!buffer) {
    const samples = impactSamples(context.sampleRate, capture);
    buffer = context.createBuffer(1, samples.length, context.sampleRate);
    buffer.copyToChannel(samples, 0);
    sounds.set(capture, buffer);
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start();
}

// Decode once during play so a win can sound right after the final piece lands.
export function prepareVictory() {
  const audio = context;
  if (!audio) return;
  return (fanfare ??= fetch("/victory.mp3")
    .then((response) => response.arrayBuffer())
    .then((bytes) => audio.decodeAudioData(bytes))
    .catch(() => {
      fanfare = undefined;
      return undefined;
    }));
}

export function soundVictory() {
  const audio = context;
  if (!audio || audio.state !== "running") return;
  const output = audio.createGain();
  output.gain.value = 0.46;
  output.connect(audio.destination);
  let stopped = false;
  void prepareVictory()?.then((buffer) => {
    if (!buffer || stopped || document.hidden) return;
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(output);
    source.start();
  });
  return () => {
    stopped = true;
    output.disconnect();
  };
}
