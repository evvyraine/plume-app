// PCM16 keeps the saved waveform aligned with the 16 kHz ASR input.
export function wav(chunks: Int16Array<ArrayBuffer>[]) {
  const n = chunks.reduce((sum, x) => sum + x.length, 0),
    h = new DataView(new ArrayBuffer(44));
  const label = (offset: number, s: string) =>
    [...s].forEach((c, i) => h.setUint8(offset + i, c.charCodeAt(0)));
  label(0, "RIFF");
  h.setUint32(4, 36 + n * 2, true);
  label(8, "WAVEfmt ");
  h.setUint32(16, 16, true);
  [1, 1].forEach((v, i) => h.setUint16(20 + i * 2, v, true));
  h.setUint32(24, 16000, true);
  h.setUint32(28, 32000, true);
  h.setUint16(32, 2, true);
  h.setUint16(34, 16, true);
  label(36, "data");
  h.setUint32(40, n * 2, true);
  return new Blob([h, ...chunks], { type: "audio/wav" });
}
export async function mono(file: File) {
  const decoder = new OfflineAudioContext(1, 1, 16000);
  const audio = await decoder.decodeAudioData(await file.arrayBuffer());
  if (audio.numberOfChannels === 1) return audio.getChannelData(0);
  const x = new Float32Array(audio.length);
  for (let i = 0; i < audio.numberOfChannels; i++) {
    const channel = audio.getChannelData(i);
    for (let j = 0; j < x.length; j++)
      x[j] += channel[j] / audio.numberOfChannels;
  }
  return x;
}
export function sourceURL(text: string) {
  return URL.createObjectURL(new Blob([text], { type: "text/javascript" }));
}
