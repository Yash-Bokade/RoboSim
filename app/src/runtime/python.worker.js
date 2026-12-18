// Loaded as a classic blob worker in an opaque sandbox. All dependency bytes
// arrive before program startup. The worker has no HTTP or storage access.
let advance;
let serial = [];
const output = (text) => {
  if (serial.length < 64) serial.push(text.slice(0, 512));
};
const blob = code => URL.createObjectURL(new Blob([code], {type:"application/javascript"}));

async function start({program, assets, prelude}) {
  const [runtime, glue, wasm, zip, lock] = assets;
  importScripts(blob(glue));
  const { loadPyodide } = await import(blob(runtime));
  self.fetch = async url => {
    if (String(url.url ?? url) === "https://robosim.invalid/pyodide.asm.wasm")
      return new Response(wasm, {headers:{"Content-Type":"application/wasm"}});
    if (String(url.url ?? url) === "https://robosim.invalid/python_stdlib.zip")
      return new Response(zip, {headers:{"Content-Type":"application/zip"}});
    throw Error("Network access disabled");
  };
  const py = await loadPyodide({
    indexURL:"https://robosim.invalid/",
    lockFileContents:new TextDecoder().decode(lock),
    stdout:output, stderr:output, stdin:()=>null,
    jsglobals:Object.create(null),
  });
  py.globals.set("_source",program.code);
  py.globals.set("_prefix",program.prefix);
  py.globals.set("_rail",program.prefix==="D" ? 5 : 3.3);
  py.runPython(prelude);
  advance=py.globals.get("_advance");
}

self.onmessage = async ({data}) => {
  try {
    if (data.program) {
      await start(data);
      self.postMessage({type:"ready"});
    } else {
      serial=[];
      const outputs=JSON.parse(advance(data.ms, JSON.stringify(data.inputs)));
      self.postMessage({type:"frame",outputs,serial});
    }
  } catch (e) {
    self.postMessage({type:"error",message:String(e).slice(-800)});
  }
};
