const {chromium}=require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const file = path.resolve(process.argv[2] || '../../dist/model-review.html');
(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']});
  try {
    if(process.env.SHOTS) fs.mkdirSync('.cache', {recursive:true});
    const page = await browser.newPage({viewport:{width:1366,height:768},offline:true});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e); console.error(e)});
    page.on('request',req=>{ if (/^https?:/.test(req.url())) errors.push(req.url()); });
    page.on('console',m=>{if(m.type()==="error") {errors.push(m.text()); console.error(m.text())}});
    await page.setContent(fs.readFileSync(file, 'utf8'));
    const ready = () => page.waitForFunction(()=>document.getElementById('message').hidden,null,{timeout:10000});
    await ready();
    assert.equal(await page.locator('#title').textContent(),'Arduino Uno R3');
    assert.equal(await page.locator('#total').textContent(),'44');
    assert.equal(await page.locator('#faces').textContent(),require('../../assets/uno-r3/part.json').triangles.toLocaleString('en-US'));
    await page.click('#pins');
    await page.click('[data-angle="top"]');
    await page.waitForTimeout(200);
    if(process.env.SHOTS) await page.screenshot({path:'.cache/top.png'});
    const pos = await page.locator('#overlay').evaluate(canvas=>{
      const ctx = canvas.getContext('2d'), {width,height}=canvas;
      const {data} = ctx.getImageData(0,0,width,height);
      for(let i=0;i<data.length;i+=4){
        if(data[i]===120 && data[i+1]===243 && data[i+2]===222) return [(i/4)%width,Math.floor(i/4/width)];
      }
    });
    assert.ok(pos);
    const screen = await page.locator('#gl').boundingBox();
    await page.mouse.move(screen.x+pos[0],screen.y+pos[1]);
    assert.match(await page.locator('#tip').innerText(),/mm$/);
    await page.click('[data-angle="bottom"]');
    await page.click('[data-angle="front"]');
    await page.click('#pins');
    await page.click('#fit');
    await page.waitForTimeout(250);
    if(process.env.SHOTS) await page.screenshot({path:'.cache/iso.png'});
    await page.click('#info');
    assert.ok(await page.locator('#notes').isVisible());
    await page.keyboard.press('Escape');
    const [download]=await Promise.all([page.waitForEvent('download'),page.click('#download')]);
    assert.equal(download.suggestedFilename(),'uno-r3.glb');
    assert.ok(fs.readFileSync(await download.path()).equals(fs.readFileSync('../../assets/uno-r3/model.glb')));
    await page.keyboard.press('/');
    await page.keyboard.type('Pico');
    assert.equal(await page.locator('#count').textContent(),'1');
    await page.keyboard.press('Enter');
    await ready();
    assert.match(await page.locator('#title').textContent(),/Pico/);
    await page.fill('#query','');
    for (const item of await page.locator('nav button').all()){
      await item.evaluate(button => button.click());
      await ready();
      assert.equal(await item.textContent(),await page.locator('#title').textContent());
      assert.match(await page.locator('#dims').textContent(),/mm$/);
      if (process.env.SHOTS && (await item.textContent()).includes('circuit')) await page.screenshot({path:'.cache/bench.png'});
    }
    await page.setViewportSize({width:390,height:844});
    await page.click('#menu');
    await page.fill('#query','breadboard');
    await page.click('nav button[data-id=breadboard-400]');
    await ready();
    assert.equal(await page.locator('#total').textContent(),'400');
    if(process.env.SHOTS) await page.screenshot({path:'.cache/mobile.png'});
    assert.deepEqual(errors,[]);
    console.log('Offline export, contacts, cameras, all models, search and mobile controls passed.');
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1});
