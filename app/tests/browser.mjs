// Exercise the built app with a temporary database. No AI requests leave Chromium.
import { chromium } from "playwright";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { createLabServer } from "../server/index.mjs";

const server = createLabServer({ database: ":memory:", origin: "" });
server.listen(0, "127.0.0.1");
await once(server, "listening");
const origin = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
page.setDefaultTimeout(40000);
const errors = [],
  key = "test-lab-key-only",
  leaks = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("request", (r) => {
  if (r.url().startsWith(origin) && JSON.stringify([r.headers(), r.postData(), r.url()]).includes(key))
    leaks.push(r.url());
});
const button = (name, root = page) => root.getByRole("button", { name, exact: true });
const dialog = page.getByRole("dialog");
const click = async (name, root = page) => button(name, root).click();
const project = async (name) => {
  await click("Projects");
  await dialog.getByText(name, { exact: true }).first().click();
  await page.waitForFunction(
    (title) => document.querySelector('[aria-label="Project name"]').value === title,
    name,
  );
};
const run = () => page.locator("header .run").click();
const reset = () => page.locator("header").getByLabel("Reset", { exact: true }).click();
const field = (name) => page.getByLabel(name, { exact: true });
const checkLog = async (text, timeout = 15000) => {
  await page.getByRole("log").getByText(text, { exact: true }).first().waitFor({ timeout });
};
const log = console.log;
try {
  await page.goto(origin);
  await project("LED Starter");
  await click("Robotics Lab");
  await page.locator(".training-rate select").selectOption("8");
  await click("Start training");
  await page.getByText("Reward · episode 500", { exact: true }).waitFor({ timeout: 60000 });
  log("Trained 500 episodes");
  await click("Save training");
  await click("Test policy");
  await run();
  await page.waitForFunction(() =>
    document.querySelector(".course-note")?.textContent.includes("Policy delivered") ||
    document.querySelector("footer .status")?.textContent.includes("Check project"),
    undefined, {timeout:180000});
  assert.match(await page.locator(".course-note").innerText(), /Policy delivered/);
  assert.equal(await page.locator(".metrics strong").last().innerText(), "1");
  await reset();
  log("Learned policy delivered the parcel");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel("Rover controller").waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.setViewportSize({width:1440,height:950});
  await project("Warehouse Rover");
  await click("Code");
  await click("Serial Monitor");
  for (const [language, text] of [
    ["0", "Rover online"],
    ["2", "JS ready"],
    ["1", "Python ready"],
  ]) {
    await field("Programming language").selectOption(language);
    if (language === "2")
      await field("Source code").fill('digitalWrite(13,HIGH); console.log("JS ready");');
    if (language === "1")
      await field("Source code").fill(
        'from machine import Pin\nPin(13,Pin.OUT).on()\nprint("Python ready")',
      );
    await run();
    await checkLog(text, 65000);
    await reset();
    log("Serial output", text);
  }
  await field("Programming language").selectOption("2");
  await field("Source code").fill("while(true){}");
  await click("Console");
  await run();
  await page
    .getByRole("log")
    .getByText(/time limit/)
    .first()
    .waitFor();
  await reset();
  log("Watchdog stopped runaway source");
  await project("Motor pendulum");
  await click("Zero g");
  await run();
  await page.waitForFunction(() => document.querySelector("footer").innerText.includes("00:00:01"));
  assert.match(await page.locator(".shaft-telemetry").innerText(), /Angle\s+0.0°/);
  await click("Earth");
  await page.waitForFunction(
    () => parseFloat(document.querySelectorAll(".shaft-telemetry dd")[1].textContent) < -10,
  );
  await reset();
  log("Live gravity changed angle at fixed motor power");
  await click("Project menu");
  await click("Import");
  assert.equal(await dialog.locator("select").last().locator("option").count(), 26);
  await field("Import file").setInputFiles({
    name: "test-load.obj",
    mimeType: "text/plain",
    buffer: Buffer.from("v 0 0 0\nv 12 0 0\nv 0 22 0\nv 0 0 16\nf 1 3 2\nf 1 2 4\nf 2 3 4\nf 3 1 4\n"),
  });
  await click("+ Servo");
  await field("Motor profile").selectOption("stepper");
  await run();
  await page.waitForFunction(
    () => Math.abs(parseFloat(document.querySelectorAll(".shaft-telemetry dd")[1].textContent)) > 1,
  );
  await reset();
  log("OBJ mounted on a motor and rotated");
  await click("AI assistant");
  let calls = 0;
  await page.route("https://api.openai.com/**", async (route) => {
    const r = route.request();
    if (r.method() === "POST") {
      calls++;
      if (r.headers().authorization !== "Bearer " + key) errors.push("Missing test key");
      if (r.postData().includes(key)) errors.push("Key in prompt");
    }
    const content = JSON.stringify({
      explanation: "Add a resistor",
      actions: [{ op: "add", id: "rNew", kind: "resistor", pos: [55, 10, 0], resistance: 470 }],
    });
    await route.fulfill({
      status: 200,
      headers: {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Headers": "content-type,authorization",
        "Access-Control-Allow-Methods": "POST,OPTIONS",
      },
      json: { choices: [{ message: { content } }] },
    });
  });
  await click("Build", dialog);
  await dialog.getByLabel("API key").fill(key);
  await field("Message").fill("Add a 470 ohm resistor");
  await click("Preview", dialog);
  await click("Apply changes");
  assert.equal(calls, 1);
  assert.match(await page.locator(".footer-parts").innerText(), /5 components/);
  await click("Undo");
  assert.match(await page.locator(".footer-parts").innerText(), /4 components/);
  await click("Redo");
  assert.equal(calls, 1);
  assert.ok(await button("Run").isEnabled());
  log("BYOK preview, apply, undo and redo");
  await click("Export");
  for (const [type, extension] of [
    ["JSON", ".json"],
    ["GLB", ".glb"],
    ["STL", ".stl"],
    ["OBJ", ".obj"],
    ["CSV", ".csv"],
  ]) {
    await dialog.locator(".export-option").filter({ hasText: type }).click();
    const pending = page.waitForEvent("download");
    await click("Export", dialog);
    const file = await pending;
    assert.ok(file.suggestedFilename().endsWith(extension));
    const data = await readFile(await file.path());
    assert.ok(data.byteLength > 40);
    if (type === "JSON") {
      assert.ok(!data.toString().includes(key));
      assert.equal(JSON.parse(data).items.length, 5);
    }
    if (type === "GLB") assert.equal(data.readUInt32LE(), 0x46546c67);
  }
  await click("Close", dialog);
  log("JSON, GLB, STL, OBJ, CSV downloads");
  await page.reload();
  await field("Project name").waitFor();
  assert.equal(await field("Project name").inputValue(), "Motor pendulum");
  assert.match(await page.locator(".footer-parts").innerText(), /5 components/);
  await click("AI assistant");
  assert.equal(await dialog.getByLabel("API key").inputValue(), "");
  await click("Close", dialog);
  await click("Account");
  await click("Create an account");
  await field("Email").fill("lab@example.org");
  await field("Password").fill("temporary-lab-pass");
  await click("Create account");
  await click("Save as new project");
  await click("Save version");
  await click("Save v2");
  await dialog.getByText(/Saved .* as v2/).waitFor();
  await click("Version history of Motor pendulum");
  await click("Open v1");
  await click("Share");
  await click("Create share link");
  await field("Share link").waitFor();
  const url = await field("Share link").inputValue();
  const guest = await browser.newPage();
  await guest.goto(url);
  await guest.waitForFunction(() =>
    document.querySelector('[aria-label="Project name"]')?.value?.includes("copy"),
  );
  assert.ok(await button("Run", guest).isEnabled());
  await click("Revoke Motor pendulum");
  await click("Revoke link");
  await dialog.getByText("Link revoked.").waitFor();
  const revoked = await guest.request.get(origin + "/api/shares/" + url.split("=")[1]);
  assert.equal(revoked.status(), 404);
  await guest.close();
  await click("Close", dialog);
  log("Reload, account, revisions, guest copy and revocation");
  await click("Mechanical CAD");
  await click("Add Uno mounting holes");
  await click("Add to Build");
  await page
    .locator(".footer-parts")
    .getByText(/6 components/)
    .waitFor();
  await click("PCB designer");
  await page.locator("main svg").first().waitFor();
  log("CAD to Build and PCB view");
  assert.deepEqual(errors, []);
  assert.deepEqual(leaks, []);
  log("Integrated Chromium checks passed");
} catch (err) {
  console.error(errors, (await page.locator("body").innerText()).slice(-1100));
  await page.screenshot({ path: "test-results/failure.png", timeout: 5000 }).catch(() => {});
  throw err;
} finally {
  await browser.close();
  server.close();
}
