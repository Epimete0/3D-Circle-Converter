import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("C:/Users/healt/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright");
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAS0lEQVR4nO3PQQ0AIBDAsAP/nuGNAvZoFSzZOjNnyNi1dwfgUQBeBeBVAF4F4FMAXgXgVQBeBeBVAF4F4FMAXgXgVQBeBeBVAF4F4FkAXgXgVQAeAYLsAX9WWL8AAAAASUVORK5CYII=",
  "base64",
);

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1050 } });
const errors = [];
page.on("pageerror", error => errors.push(error.message));
await page.goto("http://127.0.0.1:4173", { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "De tu pantalla al círculo." }).waitFor();
await page.locator("#file-input").setInputFiles({ name: "Tierra demo.png", mimeType: "image/png", buffer: png });
await page.locator("#edit-view").waitFor({ state: "visible" });
assert.equal(await page.locator("#output-name").inputValue(), "TIERRADE");
assert.match(await page.locator("#file-facts").innerText(), /10\.0 s/);
await page.getByRole("button", { name: /Convertir a formato 3D Circle/ }).waitFor();
await page.getByRole("button", { name: /Convertir a formato 3D Circle/ }).click();
await page.locator("#done-view").waitFor({ state: "visible", timeout: 30_000 });
assert.match(await page.locator("#result-data").innerText(), /240/);
assert.match(await page.locator("#result-data").innerText(), /720/);
assert.equal(await page.locator("#download-button").getAttribute("download"), "TIERRADE.BIN");
const downloadPromise = page.waitForEvent("download");
await page.locator("#download-button").click();
const download = await downloadPromise;
await download.saveAs(path.resolve("browser-test.BIN"));
await page.screenshot({ path: path.resolve("browser-home.png"), fullPage: true });
assert.deepEqual(errors, []);
await browser.close();
