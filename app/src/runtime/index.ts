import type {Project} from "../lab";
import type {Handlers, Inputs, Program, Reply, Tick} from "./types";
import {python} from "./python";

export function controller(doc:Project) {
  const target=doc.firmware?.format==="hex" ? "uno" : doc.firmware?.format==="uf2" ? "pico" : undefined;
  return doc.items.find(i=>target ? i.kind===target : ["uno","pico","esp"].includes(i.kind));
}

function isolatedVM(program:Program, receive:(reply:Reply)=>void) {
  const worker=new Worker(new URL("./runtime.worker.ts",import.meta.url),{type:"module"});
  worker.onmessage=e=>receive(e.data);
  worker.onerror=e=>receive({type:"error",message:e.message||"Could not start virtual board"});
  worker.postMessage(program);
  return {tick:(data:Tick)=>worker.postMessage(data),stop:()=>worker.terminate()};
}

// Keep at most one simulation step in flight and coalesce subsequent frames.
// This bounds memory and lets low-power hosts run firmware below real time.
export function createRuntime(doc:Project, handlers:Handlers) {
  const target=controller(doc);
  const program:Program={
    language:doc.language,code:doc.programs[doc.language],
    prefix:target?.kind==="pico"?"GP":target?.kind==="esp"?"GPIO":"D",
    firmware:doc.firmware
  };
  let running=true, ready=false, busy=false, last=-1;
  let firstStep=true;
  let pending:Tick|undefined;
  let timeout:ReturnType<typeof setTimeout>;
  let engine:ReturnType<typeof isolatedVM>|undefined;
  let lastPins:Inputs={};
  function stop(){
    running=false;
    clearTimeout(timeout);
    pending=undefined;
    engine?.stop();
  }
  function fail(msg:string){
    if (!running) return;
    stop();
    handlers.error(msg.slice(-800));
  }
  function flush(){
    if (!running || !pending || !ready || busy) return;
    busy=true;
    timeout=setTimeout(()=>fail("Program exceeded the time limit. Use a timer, sleep or delay."),firstStep?12000:4000);
    firstStep=false;
    engine!.tick(pending);
    pending=undefined;
  }
  function receive(reply:Reply){
    if (!running) return;
    clearTimeout(timeout);
    if(reply?.type==="error") return fail(String(reply.message));
    if (reply?.type==="ready" && !ready) {
      ready=true;
      handlers.ready?.();
    } else if (reply?.type==="frame" && busy) {
      busy=false;
      const {outputs,serial}=reply;
      if(!outputs || typeof outputs!=="object" || Array.isArray(outputs) ||
         Object.keys(outputs).length>128 || !Array.isArray(serial) || serial.length>64 ||
         !serial.every(s=>typeof s==="string" && s.length<=512))
        return fail("Excessive or invalid output from virtual board.");
      const rail=program.prefix==="D"?5:3.3;
      for(const [name,v] of Object.entries(outputs)){
        if (!/^(?:D|GP|GPIO|A)\d{1,2}$/.test(name) || !Number.isFinite(v) || v<0 || v>rail)
          return fail("Invalid output pin or voltage.");
      }
      for(const name in lastPins) if (!(name in outputs)) handlers.release?.(name);
      for(const [name,v] of Object.entries(outputs)) if(lastPins[name]!==v) handlers.pin(name,v);
      lastPins=outputs;
      serial.forEach(s=>handlers.serial(s));
      handlers.frame?.();
    } else return fail("Unexpected response from virtual board.");
    flush();
  }
  function tick(seconds:number,inputs:Inputs){
    if (!running || !Number.isFinite(seconds) || seconds<0 || seconds<last) return;
    last=seconds;
    pending={ms:Math.round(seconds*1000),inputs};
    flush();
  }
  try {
    timeout=setTimeout(()=>fail("Virtual board failed to load. Check the runtime files."),60000);
    if(program.firmware && !target)
      throw Error("Add a matching "+(program.firmware.format==="hex"?"Uno":"Pico")+" controller before running firmware.");
    if(!program.firmware && program.code.length>256*1024) throw Error("Source exceeds 256 KiB");
    engine=program.language===1 && !program.firmware ? python(program,receive) : isolatedVM(program,receive);
  } catch (error) {
    queueMicrotask(()=>fail(String(error)));
  }
  return {tick,stop};
}
