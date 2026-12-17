const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium',
    args:['--no-sandbox','--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({offline:true, viewport:{width:1280,height:800}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    // Supply the HTML from memory while keeping a secure context for Web Crypto.
    const origin = 'http://localhost/';
    await page.route(origin, route => route.fulfill({path:path.resolve('../../dist/model-review.html')}));
    page.on('request', r => {
      if (/^https?:/.test(r.url()) && r.url() !== origin) errors.push(r.url());
    });
    page.on('console', msg => { if (msg.type()==='error') errors.push(msg.text()); });
    const ready = async () => page.waitForFunction(()=>document.getElementById('message').hidden,null,{timeout:15000});
    await page.goto(origin);
    await ready();
    const archive = page.locator('#archive');
    await archive.setInputFiles({name:'other.zip', mimeType:'application/zip', buffer:Buffer.from('oops')});
    await page.waitForFunction(()=>document.getElementById('problem').textContent.includes('same release'));
    await archive.setInputFiles('../../dist/robosim-drafts.zip');
    await page.waitForFunction(()=>document.getElementById('section').textContent==='Package drafts');
    await ready();
    assert.equal(await page.locator('#count').textContent(),'5244');
    assert.equal(await page.locator('nav button[data-id]').count(),100);
    await page.click('.pager button:last-child');
    await page.locator('nav button[data-id]').first().click();
    await ready();
    assert.match(await page.locator('#number').textContent(),/^101 /);
    await page.fill('#query','RP2040');
    await page.click('button[data-id="RP2040"]');
    await ready();
    assert.equal(await page.locator('#total').textContent(),'57');
    assert.match(await page.locator('#type').textContent(),/Unverified draft/);
    await page.click('#info');
    assert.match(await page.locator('#note').textContent(),/estimates/);
    await page.keyboard.press('Escape');
    if (process.env.SHOTS) {
      fs.mkdirSync('.cache', {recursive:true});
      await page.screenshot({path:'.cache/draft.png'});
    }
    const [download] = await Promise.all([page.waitForEvent('download'),page.click('#download')]);
    assert.ok(fs.readFileSync(await download.path()).equals(fs.readFileSync('../../dist/packages/QFN/RP2040.glb')));
    await page.click('#switch');
    await ready();
    assert.equal(await page.locator('#title').textContent(),'Arduino Uno R3');
    assert.deepEqual(errors,[]);
    console.log('Offline ZIP rejection, loading, paging, search, draft warnings, export and kit switch passed.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
