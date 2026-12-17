import {newQuickJSWASMModule,newVariant,RELEASE_SYNC} from "quickjs-emscripten";
import wasm from "@jitl/quickjs-wasmfile-release-sync/wasm?url";
import {quickEngine} from "./quick";
import {emulate} from "./emulator";
import type {Engine, Program, Tick, Reply} from "./types";

let engine: Engine;
const send=(message:Reply)=>self.postMessage(message);
self.onmessage=async ({data}:MessageEvent<Program|Tick>)=>{
  try {
    if ("code" in data) {
      engine=data.firmware ? emulate(data.firmware) :
        quickEngine(await newQuickJSWASMModule(newVariant(RELEASE_SYNC,{wasmLocation:new URL(wasm,self.location.href).href})),data);
      send({type:"ready"});
    } else send({...engine.advance(data),type:"frame"});
  } catch(error) {
    send({type:"error",message:error instanceof Error ? error.message : String(error)});
  }
};
