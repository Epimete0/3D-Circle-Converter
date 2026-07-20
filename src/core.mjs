export const FPS = 24;
export const MAX_VIDEO_SECONDS = 300;
export const COMPONENTS = Object.freeze([[32, 256], [32, 512], [64, 1024]]);

export function normalizeBinName(value) {
  const stem = String(value ?? "")
    .replace(/\.[^.]+$/, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
  return `${stem || "CIRCULO"}.BIN`;
}

export function validateDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    throw new Error("No fue posible leer la duración del video.");
  }
  if (seconds > MAX_VIDEO_SECONDS) {
    throw new Error("El video supera el máximo de 5 minutos. Divídelo antes de convertir.");
  }
  return seconds;
}

export function polarSourcePoint(centerX, centerY, radius, radialRatio, angularRatio) {
  const angle = angularRatio * Math.PI * 2;
  const distance = radius * radialRatio;
  const clean = (number) => Math.abs(number) < 1e-10 ? 0 : Math.round(number * 1e10) / 1e10;
  return {
    x: clean(centerX + distance * Math.cos(angle)),
    y: clean(centerY + distance * Math.sin(angle)),
  };
}

export function formatRemaining(seconds) {
  if (!Number.isFinite(seconds) || seconds < 60) return "menos de 1 min";
  return `aprox. ${Math.ceil(seconds / 60)} min`;
}

function paddedLength(length) {
  return (length + 3) & ~3;
}

export class BinBuilder {
  constructor() {
    this.chunks = [];
    this.byteLength = 0;
    this.componentCount = 0;
  }

  addComponent(jpeg) {
    const bytes = jpeg instanceof Uint8Array ? jpeg : new Uint8Array(jpeg);
    if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 ||
        bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9) {
      throw new Error("El navegador produjo una imagen JPEG incompatible.");
    }
    const padded = paddedLength(bytes.length);
    const block = new Uint8Array(4 + padded);
    new DataView(block.buffer).setUint32(0, padded, true);
    block.set(bytes, 4);
    this.chunks.push(block);
    this.byteLength += block.length;
    this.componentCount += 1;
  }

  addFrame(components) {
    if (!Array.isArray(components) || components.length !== 3) {
      throw new Error("Cada cuadro debe contener tres componentes.");
    }
    components.forEach((component) => this.addComponent(component));
  }

  finish() {
    if (!this.componentCount || this.componentCount % 3 !== 0) {
      throw new Error("El archivo termina con un cuadro incompleto.");
    }
    const footer = new Uint8Array(12);
    this.chunks.push(footer);
    this.byteLength += footer.length;
    return new Blob(this.chunks, { type: "application/octet-stream" });
  }
}

export function buildBin(frames) {
  const builder = new BinBuilder();
  frames.forEach((frame) => builder.addFrame(frame));
  const total = builder.byteLength + 12;
  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of builder.chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }
  return output;
}

export function jpegSamplingFactors(bytes) {
  for (let position = 2; position + 10 < bytes.length;) {
    if (bytes[position] !== 0xff) { position += 1; continue; }
    const marker = bytes[position + 1];
    if (marker === 0xc0 || marker === 0xc2) {
      const count = bytes[position + 9];
      const factors = [];
      for (let index = 0; index < count; index += 1) {
        factors.push(bytes[position + 11 + index * 3]);
      }
      return factors;
    }
    if (marker === 0xd8 || marker === 0xd9) { position += 2; continue; }
    const length = (bytes[position + 2] << 8) | bytes[position + 3];
    if (length < 2) break;
    position += 2 + length;
  }
  return [];
}

