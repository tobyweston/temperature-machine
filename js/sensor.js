// What a DS18B20 sensor sends, and how to read it. Mirrors the server's ds18b20/Parser.scala.

export const RESOLUTIONS = {9: 0x1f, 10: 0x3f, 11: 0x5f, 12: 0x7f};

export const hex = byte => byte.toString(16).padStart(2, '0');

/** The sensor's own checksum: CRC-8 with the 1-Wire polynomial. */
export function crc(bytes) {
  let result = 0;
  for (let byte of bytes) {
    for (let bit = 0; bit < 8; bit++) {
      const mix = (result ^ byte) & 1;
      result >>= 1;
      if (mix) result ^= 0x8c;
      byte >>= 1;
    }
  }
  return result;
}

/** The nine bytes the sensor holds for a temperature. Lower resolutions round down to a coarser step. */
export function scratchpad(celsius, bits = 12) {
  const step = 2 ** (12 - bits);
  const sixteenths = Math.floor(celsius * 16 / step) * step & 0xffff;
  const bytes = [sixteenths & 0xff, sixteenths >> 8, 0x4b, 0x46, RESOLUTIONS[bits], 0xff, 0x05, 0x10];
  return [...bytes, crc(bytes)];
}

/** Two bytes, smallest first, as a signed number of sixteenths of a degree. */
export function sixteenths([low, high]) {
  const value = high << 8 | low;
  return value > 0x7fff ? value - 0x10000 : value;
}
