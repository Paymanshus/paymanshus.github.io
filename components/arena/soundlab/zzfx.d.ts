declare module 'zzfx' {
  export const ZZFX: {
    volume: number;
    sampleRate: number;
    buildSamples: (...params: number[]) => number[];
  };
  export function zzfx(...params: number[]): AudioBufferSourceNode;
}
