import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import { createLabServer } from '../server/index.mjs';
import { project } from '../src/lab';

const credentials = {email:'student@example.com',password:'a-long-lab-password'};

async function fixture(t, sharedPath?: string, publicOrigin?:string) {
  const root = sharedPath || mkdtempSync(join(tmpdir(), 'robosim-test-'));
  const db = join(root,'data','projects.db');
  const dist = join(root,'dist');
  mkdirSync(dist,{recursive:true});
  const server = createLabServer({database:db, dist, origin:publicOrigin});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const base = 'http://127.0.0.1:'+server.address().port;
  const close = async () => {
    if (server.listening) {
      server.close();
      await once(server,'close');
    }
  };
  t.after(async () => {
    await close();
    if (!sharedPath) rmSync(root,{recursive:true,force:true});
  });

  function client() {
    let cookie = '';
    return async (path:string,method='GET',body?:unknown,status=200,headers:Record<string,string>={}) => {
      const res = await fetch(base+'/api/'+path, {
        method,
        headers: {'Content-Type':'application/json',Cookie:cookie,'X-RoboSim':'1',...headers},
        body:method==='GET'?undefined:JSON.stringify(body || {}),
      });
      const result = await res.json();
      assert.equal(res.status,status, method+' '+path+' '+JSON.stringify(result));
      assert.equal(res.headers.get('cache-control'),'no-store');
      if (res.headers.has('set-cookie')) {
        const setCookie = res.headers.get('set-cookie')!;
        assert.match(setCookie,/HttpOnly; SameSite=Lax/);
        if(publicOrigin) assert.match(setCookie,/Secure/);
        cookie = setCookie.split(';')[0];
      }
      return result;
    };
  }
  return {base,client,db,root,close,dist};
}

test('sessions use salted hashes, reject invalid credentials and are revocable', async t => {
  const {client,db} = await fixture(t,undefined,'https://lab.example');
  const account = client();
  assert.deepEqual(await account('session'),{user:null});
  await account('auth/register','POST',{...credentials,password:'short'},400);
  await account('auth/register','POST',credentials);
  assert.deepEqual(await account('session'),{user:{email:credentials.email}});
  await client()('auth/register','POST',{...credentials,email:'STUDENT@example.COM'},409);
  await client()('auth/login','POST',{...credentials,password:'not-the-right-password'},401);
  const database = new DatabaseSync(db);
  const user = database.prepare('SELECT secret, salt FROM users').get()!;
  assert.equal((user.secret as Uint8Array).length,64);
  assert.notEqual(user.salt,credentials.password);
  const digest = database.prepare('SELECT digest FROM sessions').get()!.digest as string;
  assert.match(digest,/^[a-f0-9]{64}$/);
  await account('auth/logout','POST');
  assert.equal(database.prepare('SELECT COUNT(*) AS n FROM sessions').get()!.n,0);
  await account('projects','GET',null,401);
  await account('auth/login','POST',credentials);
  database.prepare('UPDATE sessions SET expires=0').run();
  assert.deepEqual(await account('session'),{user:null});
  database.close();
});

test('project history survives restarts, denies other users and prevents lost updates',async t => {
  const first = await fixture(t);
  const a = first.client();
  await a('auth/register','POST',credentials);
  const document = project('Test rover');
  const {id,revision} = await a('projects','POST',{document});
  assert.equal(revision,1);
  await first.close();
  const {client} = await fixture(t,first.root);
  const owner = client(), other = client();
  await owner('auth/login','POST',credentials);
  await other('auth/register','POST',{...credentials,email:'teacher@example.com'});
  assert.deepEqual((await other('projects')).projects,[]);
  const path = 'projects/'+id;
  for (const suffix of ['', '/versions', '/versions/1']) await other(path+suffix,'GET',null,404);
  await other(path,'PUT',{document,revision},404);
  await other(path,'DELETE',null,404);
  assert.deepEqual((await owner(path)).document,document);
  const modified = {...document,title:'Revised rover'};
  await owner(path,'PUT',{document:modified,revision});
  await owner(path,'PUT',{document,revision},409);
  assert.equal((await owner(path)).document.title,modified.title);
  assert.deepEqual((await owner(path+'/versions')).versions.map(v=>v.revision),[2,1]);
  assert.deepEqual((await owner(path+'/versions/1')).document,document);
  for(let revision=2;revision<27;revision++) await owner(path,'PUT',{document,revision});
  assert.equal((await owner(path+'/versions')).versions.length,25);
  await owner(path+'/versions/1','GET',null,404);
  await owner(path,'DELETE');
  await owner(path,'GET',null,404);
  await owner(path+'/versions/27','GET',null,404);
});

test('share snapshots can be read by link, only the creator lists or revokes',async t=>{
  const {client,db} = await fixture(t);
  const owner=client(), guest=client(), reader=client();
  await owner('auth/register','POST',credentials);
  const document = project('A student rover');
  const link = await guest('shares','POST',{document});
  assert.match(link.token,/^[\w-]{43}$/);
  assert.ok(link.expires>Date.now());
  assert.deepEqual((await guest('shares')).shares,[link]);
  assert.deepEqual((await reader('shares')).shares,[]);
  const url = 'shares/'+link.token;
  await owner(url,'DELETE',null,404);
  await reader(url,'DELETE',null,404);
  await reader(url,'PUT',{document},404);
  assert.deepEqual((await reader(url)).document,document);
  await guest(url,'DELETE');
  await reader(url,'GET',null,404);
  const shared = await owner('shares','POST',{document});
  assert.equal(shared.expires,null);
  await guest('shares/'+shared.token,'DELETE',null,404);
  await owner('shares/'+shared.token,'DELETE');
  const expired = await guest('shares','POST',{document});
  const database = new DatabaseSync(db);
  database.prepare('UPDATE shares SET expires=1').run();
  database.close();
  await reader('shares/'+expired.token,'GET',null,404);
  assert.deepEqual((await guest('shares')).shares,[]);
});

test('protects private API boundaries and refuses malformed documents',async t=>{
  const {client} = await fixture(t);
  const owner = client();
  const document = project('Private');
  await owner('auth/register','POST',credentials,403,{Origin:'https://bad.example'});
  await owner('auth/register','POST',credentials,403,{'X-RoboSim':'0'});
  await owner('auth/register','POST',credentials,415,{'Content-Type':'text/plain'});
  await owner('auth/register','POST',{...credentials,password:'x'.repeat(3000)},413);
  await owner('auth/register','POST',credentials);
  await owner('projects','GET',null,403,{'Sec-Fetch-Site':'cross-site'});
  for (const patch of [
    {title:' '},{items:[document.items[0],document.items[0]]},{language:-1},
    {links:[{from:'missing.A',to:'uno.D13',color:'#aabbcc'}]},
    {config:{apiKey:'private'}},{chatHistory:['do not store']},
    {items:[{...document.items[0],mesh:{}}]},
  ]) await owner('projects','POST',{document:{...document,...patch}},422);
  await owner('shares','POST',{document:{...document,token:'private'}},422);
  assert.deepEqual((await owner('projects')).projects,[]);
});

test('serves only files under dist, with worker and glTF MIME types',async t=>{
  const {base,dist,db} = await fixture(t);
  writeFileSync(join(dist,'index.html'),'<title>RoboSim</title>');
  writeFileSync(join(dist,'robot.glb'),'glTF');
  writeFileSync(join(dist,'sim.wasm'),'wasm');
  symlinkSync(db,join(dist,'escape'));
  assert.equal(await (await fetch(base)).text(),'<title>RoboSim</title>');
  assert.equal((await fetch(base+'/robot.glb',{method:'HEAD'})).headers.get('content-type'),'model/gltf-binary');
  assert.equal((await fetch(base+'/sim.wasm')).headers.get('content-type'),'application/wasm');
  for(const path of ['/.env','/%2e%2e%2fdata%2fprojects.db','/escape','/unknown','/server/index.mjs'])
    assert.equal((await fetch(base+path)).status,404);
});

test('share and save enforce the byte limit including multibyte content', async t => {
  const {client} = await fixture(t);
  const owner = client();
  const doc = project('Large rover');
  const bytes = 8 * 1024 * 1024;
  const empty = JSON.stringify({...doc, notes:''});
  const document = {...doc, notes:'⚡'.repeat(Math.floor((bytes - Buffer.byteLength(empty))/3))};
  await owner('auth/register','POST',credentials);
  await owner('projects','POST',{document});
  document.notes += '⚡';
  await owner('projects','POST',{document},413);
  await owner('shares','POST',{document},413);
});

test('sharing a motor assembly preserves mesh geometry and isolates snapshots',async t=>{
  const {client} = await fixture(t);
  const account=client(), recipient=client();
  await account('auth/register','POST',credentials);
  const document = project('Offset load');
  document.items.push({id:'box',kind:'custom',name:'Load',pos:[0,40,0],rot:[0,0,0],scale:1,
    mesh:{vertices:[[0,0,0],[15,0,0],[0,15,0]],faces:[[0,1,2]],color:'#756fe9'}});
  const {id} = await account('projects','POST',{document});
  const {token} = await account('shares','POST',{document});
  await account('projects/'+id,'PUT',{document:{...document,title:'Changed'},revision:1});
  await account('projects/'+id,'DELETE');
  const url = 'shares/'+token;
  assert.deepEqual((await recipient(url)).document,document);
  await account(url,'DELETE');
  await recipient(url,'GET',null,404);
  document.items.at(-1)!.mesh!.faces[0][2]=10000;
  await recipient('shares','POST',{document},422);
});
