import {
  downsample,
  encodeWavPcm16,
  floatToInt16,
  isSilent,
} from "@/lib/copilot/audio";

describe("copilot.audio", () => {
  it("downsamples 48k to 16k with interpolation", () => {
    const input = Float32Array.from({ length: 480 }, (_, i) => i / 480);
    const out = downsample(input, 48000);
    expect(out.length).toBe(160);
    expect(out[0]).toBeCloseTo(0);
    expect(out[1]).toBeCloseTo(3 / 480, 5);
  });

  it("returns the samples untouched at the same rate", () => {
    const input = new Float32Array([0.1, 0.2]);
    expect(downsample(input, 16000)).toBe(input);
  });

  it("converts float to int16 with clamping", () => {
    expect(floatToInt16(new Float32Array([0, 1, -1, 2]))).toEqual(
      new Int16Array([0, 32767, -32768, 32767]),
    );
  });

  it("encodes a valid WAV header", async () => {
    const blob = encodeWavPcm16(new Int16Array([0, 1000, -1000]), 16000);
    const arrayBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(blob);
    });
    const bytes = new Uint8Array(arrayBuffer);
    const header = String.fromCharCode(...bytes.slice(0, 4));
    expect(header).toBe("RIFF");
    expect(blob.size).toBe(44 + 6);
    expect(bytes[44]).toBe(0);
    expect(bytes[46]).toBe(0xe8); // 1000 = 0x03E8 little-endian
    expect(bytes[47]).toBe(3);
  });

  it("detects silence by peak", () => {
    expect(isSilent(new Float32Array([0.001, -0.001]))).toBe(true);
    expect(isSilent(new Float32Array([0.001, 0.5]))).toBe(false);
  });
});
