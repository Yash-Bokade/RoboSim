import runtime from "pyodide/pyodide.mjs?url";
import glue from "pyodide/pyodide.asm.js?url";
import wasm from "pyodide/pyodide.asm.wasm?url";
import zip from "pyodide/python_stdlib.zip?url";
import lock from "pyodide/pyodide-lock.json?url";
import workerScript from "./python.worker.js?raw";
import prelude from "./python.py?raw";
import type {Program, Reply, Tick} from "./types";

// Pyodide has a JavaScript bridge. Use an opaque origin and deny network
// access at the browser boundary, even if guest code reaches the bridge.
// The only message channel accepts the same narrow protocol as QuickJS.
const sandbox = `<!doctype html><meta http-equiv="Content-Security-Policy"
 content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:; connect-src blob:">
<script>
addEventListener("message", ({source, ports, data}) => {
  if (source !== parent || !ports[0]) return;
  const port = ports[0];
  const fail = msg => port.postMessage({type:"error",message:msg});
  try {
    const url = URL.createObjectURL(new Blob([data.workerScript], {type:"application/javascript"}));
    const worker = new Worker(url);
    worker.onerror = e => fail(e.message || "Could not start Python");
    worker.onmessage = e => port.postMessage(e.data);
    port.onmessage = e => worker.postMessage(e.data);
    worker.postMessage(data, data.assets);
  } catch (e) { fail(String(e)); }
}, {once:true});
</script>`;

export function python(program:Program, receive:(reply:Reply)=>void) {
  const frame=document.createElement("iframe");
  frame.hidden=true;
  frame.title="Python sandbox";
  frame.sandbox.add("allow-scripts");
  const channel=new MessageChannel();
  const controller=new AbortController();
  const {signal}=controller;
  channel.port1.onmessage=e=>receive(e.data);
  frame.onload=async()=>{
    try {
      const assets=await Promise.all([runtime,glue,wasm,zip,lock].map(async url=>{
        // Vite serves JavaScript through its HMR transform in development.
        // The sandbox needs the unmodified Emscripten sources instead.
        if(import.meta.env.DEV && (url===glue || url===runtime)){
          const source=url===glue
            ? (await import("pyodide/pyodide.asm.js?raw")).default
            : (await import("pyodide/pyodide.mjs?raw")).default;
          return new TextEncoder().encode(source).buffer;
        }
        const res=await fetch(url,{signal});
        if(!res.ok) throw Error("Could not load Python runtime");
        return res.arrayBuffer();
      }));
      if (!signal.aborted) frame.contentWindow!.postMessage(
        {workerScript,program,prelude,assets},"*",[channel.port2,...assets]);
    } catch(e) {
      if(!signal.aborted) receive({type:"error",message:String(e)});
    }
  };
  frame.srcdoc=sandbox;
  document.body.appendChild(frame);
  return {
    tick(data:Tick){channel.port1.postMessage(data)},
    stop(){controller.abort();channel.port1.close();frame.remove()}
  };
}
