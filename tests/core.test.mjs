import test from "node:test";
import assert from "node:assert/strict";

import {
  MAX_VIDEO_SECONDS,
  BinBuilder,
  buildBin,
  formatRemaining,
  jpegSamplingFactors,
  normalizeBinName,
  polarSourcePoint,
  validateDuration,
} from "../src/core.mjs";

test("normaliza el nombre al formato corto de la tarjeta", () => {
  assert.equal(normalizeBinName("Vídeo tierra final.mp4"), "VIDEOTIE.BIN");
  assert.equal(normalizeBinName("***.png"), "CIRCULO.BIN");
  assert.equal(normalizeBinName(null), "CIRCULO.BIN");
});

test("rechaza videos que superan cinco minutos", () => {
  assert.equal(MAX_VIDEO_SECONDS, 300);
  assert.throws(() => validateDuration(300.01), /5 minutos/);
  assert.throws(() => validateDuration(0), /duración/);
  assert.throws(() => validateDuration(Number.NaN), /duración/);
  assert.doesNotThrow(() => validateDuration(300));
});

test("calcula puntos polares desde el centro hasta el borde", () => {
  assert.deepEqual(polarSourcePoint(100, 80, 40, 0, 0), { x: 100, y: 80 });
  assert.deepEqual(polarSourcePoint(100, 80, 40, 1, 0), { x: 140, y: 80 });
  assert.deepEqual(polarSourcePoint(100, 80, 40, 1, 0.25), { x: 100, y: 120 });
});

test("empaqueta componentes con longitud, relleno y pie final", () => {
  const a = new Uint8Array([0xff, 0xd8, 1, 0xff, 0xd9]);
  const b = new Uint8Array([0xff, 0xd8, 2, 3, 0xff, 0xd9]);
  const c = new Uint8Array([0xff, 0xd8, 4, 5, 6, 0xff, 0xd9]);
  const output = buildBin([[a, b, c]]);
  const view = new DataView(output.buffer, output.byteOffset, output.byteLength);

  assert.equal(view.getUint32(0, true), 8);
  assert.deepEqual([...output.slice(-12)], Array(12).fill(0));
  assert.equal(output.byteLength, (4 + 8) + (4 + 8) + (4 + 8) + 12);
});

test("muestra el tiempo restante en lenguaje breve", () => {
  assert.equal(formatRemaining(0), "menos de 1 min");
  assert.equal(formatRemaining(Number.NaN), "menos de 1 min");
  assert.equal(formatRemaining(61), "aprox. 2 min");
});

test("rechaza componentes y cuadros incompletos", () => {
  const builder = new BinBuilder();
  assert.throws(() => builder.addComponent(new Uint8Array([1, 2, 3, 4])), /JPEG incompatible/);
  assert.throws(() => builder.finish(), /cuadro incompleto/);
  assert.throws(() => builder.addFrame([]), /tres componentes/);
  assert.throws(() => builder.addFrame(null), /tres componentes/);

  const valid = new Uint8Array([0xff, 0xd8, 1, 0xff, 0xd9]);
  const complete = new BinBuilder();
  complete.addFrame([valid.buffer, valid, valid]);
  const blob = complete.finish();
  assert.equal(blob.size, 48);
});

test("reconoce factores de muestreo JPEG 4:2:0", () => {
  const jpeg = new Uint8Array([
    0xff, 0xd8,
    0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x20, 0x00, 0x20, 0x03,
    0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01,
    0xff, 0xd9,
  ]);
  assert.deepEqual(jpegSamplingFactors(jpeg), [0x22, 0x11, 0x11]);
  assert.deepEqual(jpegSamplingFactors(new Uint8Array([0xff, 0xd8, 0xff, 0xd9])), []);
  assert.deepEqual(jpegSamplingFactors(new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00,
    0xff, 0xd9, 0, 0, 0, 0, 0, 0,
  ])), []);
  assert.deepEqual(jpegSamplingFactors(new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x01, 0, 0, 0, 0, 0, 0, 0,
  ])), []);
});
