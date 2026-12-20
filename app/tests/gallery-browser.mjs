// Run after npm run build. The server uses an isolated SQLite database and no external service.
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
  executablePath: process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
page.setDefaultTimeout(60000);
const dialog = page.getByRole("dialog");
const errors = [];
const drafts = [];
page.on("pageerror", e => errors.push(e.message));
page.on("response", r => {
  if (r.url().includes("/drafts/")) drafts.push(r.url());
  if (r.status() >= 400) errors.push(r.url() + " " + r.status());
});
const click = (name, root = page) => root.getByRole("button", { name, exact: true }).click();
const ready = async (root = page) => {
  const model = root.locator("[data-model-state]").first();
  await model.waitFor();
  await model.evaluate(el => new Promise(resolve => {
    if (el.dataset.modelState !== "loading") return resolve();
    const observer = new MutationObserver(() => {
      if (el.dataset.modelState !== "loading") { observer.disconnect(); resolve(); }
    });
    observer.observe(el, { attributes: true });
    setTimeout(() => {observer.disconnect();resolve();}, 30000);
  }));
  assert.equal(await model.getAttribute("data-model-state"), "ready");
};
const checkProject = async name => {
  await page.waitForFunction(title => document.querySelector('[aria-label="Project name"]')?.value === title, name);
  assert.equal(await page.locator(".gallery-bar").count(),1);
  await ready();
};
const capture = async name => {
  if (process.env.GALLERY_SCREENSHOTS)
    await page.screenshot({path: process.env.GALLERY_SCREENSHOTS + "/" + name + ".png"});
};
const exported = async label => {
  await click("Export");
  await click(label, dialog);
  const pending = page.waitForEvent("download");
  await click("Export", dialog);
  const data = await readFile(await (await pending).path());
  await click("Close", dialog);
  return data;
};
try {
  await page.goto(origin);
  await checkProject("Scout 01");
  assert.equal(await page.locator(".hardware-part").count(), 26);
  await capture("scout");
  const glb = await exported("3D assembly · GLB");
  assert.equal(glb.toString("ascii",0,4), "glTF");
  assert.equal(glb.length, glb.readUInt32LE(8));
  const json = JSON.parse(glb.toString("utf8",20,20+glb.readUInt32LE(12)));
  assert.ok(json.meshes.length >= 8);
  assert.ok(json.nodes.some(n => n.name === "Left TT motor"));
  console.log("Scout opens and exports the full assembly");
  await click("Examples");
  const cards = dialog.locator("[data-example]");
  const count = await cards.count();
  assert.ok(count > 100);
  const names = await cards.locator("strong").allTextContents();
  assert.equal(new Set(names).size, count);
  await capture("examples");
  await click("PCB", dialog);
  assert.equal(await cards.count(), 10);
  await click("All", dialog);
  await dialog.getByRole("searchbox").fill("First Light");
  await dialog.locator('[data-example="bench"]').click();
  await checkProject("First Light");
  await page.locator("header .run").click();
  await page.locator("header .run:disabled").waitFor();
  await capture("first-light");
  await page.locator("header").getByLabel("Reset", {exact:true}).click();
  const bench = JSON.parse(await exported("Editable RoboSim project · JSON"));
  assert.equal(bench.exampleId, "bench");
  assert.equal(bench.items.filter(i => i.modelId?.startsWith("bench:")).length, 7);
  console.log(count, "examples and editable First Light");
  await click("3D models");
  assert.equal(await dialog.locator("[data-model]").count(),26);
  await ready(dialog);
  await capture("models");
  await dialog.getByRole("searchbox").fill("sg90");
  await dialog.locator('[data-model="sg90"]').click();
  await ready(dialog);
  await click("Open separately",dialog);
  await checkProject("SG90 micro servo with twin-arm horn");
  assert.equal(drafts.length,0);
  await click("3D models");
  await dialog.getByRole("button",{name:/IC drafts/}).click();
  await dialog.getByRole("searchbox").fill("RP2040");
  await dialog.locator('[data-model="RP2040"]').click();
  await ready(dialog);
  await capture("draft");
  await click("Add to workspace",dialog);
  await ready();
  await page.waitForFunction(() => document.querySelector(".autosave")?.title === "Saved on this device");
  await page.reload();
  await checkProject("SG90 micro servo with twin-arm horn");
  const modelDoc = JSON.parse(await exported("Editable RoboSim project · JSON"));
  assert.deepEqual(modelDoc.items.map(i=>i.modelId),["sg90","draft:RP2040"]);
  console.log("Standalone hardware and KiCad package survive reload and export");
  for (const [width,height] of [[740,740], [360,740], [390,844]]) {
    await page.setViewportSize({width,height});
    for (const name of ["Examples","3D models"]) {
      const hit = await page.getByRole("button",{name,exact:true}).evaluate(el=>{
        const r=el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      });
      assert.ok(hit, name + " should be accessible at " + width + "px");
    }
  }
  await click("Examples");
  await capture("examples-mobile");
  await dialog.locator('[data-example="scout"]').click();
  await checkProject("Scout 01");
  await click("3D models");
  await ready(dialog);
  await capture("models-mobile");
  assert.ok(await page.evaluate(()=> document.documentElement.scrollWidth <= innerWidth));
  await click("Close",dialog);
  await page.goto(origin + "/#example=bench");
  await checkProject("First Light");
  assert.deepEqual(errors,[]);
  console.log("Mobile access and direct lesson links passed");
} finally {
  await browser.close();
  server.close();
}
