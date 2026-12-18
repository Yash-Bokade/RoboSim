import type { QuickJSWASMModule } from "quickjs-emscripten";
import type { Engine, Program } from "./types";

// Small, explicitly identified Arduino source dialect. No preprocessor, pointer
// operations or toolchain. Both dialects run inside the same isolated QuickJS VM.
export function sketch(code: string) {
  const strings: string[]=[];
  const cleaned=code.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,
    token => token.startsWith('/') ? token.replace(/[^\n]/g,' ') : `__literal_${strings.push(token)-1}__`);
  if (!/\b(?:setup|loop|main)\s*\(/.test(cleaned)) throw Error("Define setup(), loop() or main(), or upload compiled firmware.");
  const types="(?:unsigned\\s+)?(?:void|char|bool|boolean|int|short|long|float|double|byte|String|u?int(?:8|16|32)_t)";
  const functions=new RegExp('\\b'+types+'\\s+(\\w+)\\s*\\(([^(){};]*)\\)\\s*\\{','g');
  const declaration=new RegExp('\\b(const\\s+)?'+types+'\\s+(?=[a-zA-Z_$])','g');
  const tasks=new Set<string>();
  let source=cleaned
    .replace(/^\s*#include\s*<(?:Arduino|Servo)\.h>\s*$/gm,'')
    .replace(/^\s*#define[ \t]+(\w+)[ \t]+(.+)$/gm,"const $1 = ($2);")
    .replace(functions,(_full,name:string,args:string) => {
      const star=['setup','loop','main'].includes(name) || _full.startsWith("void") ? '*' : '';
      if (star) tasks.add(name);
      return `function${star} ${name}(${args.trim()==='void'?'':args.replace(declaration,'')}) {`;
    })
    .replace(declaration,(_,immutable)=> immutable?'const ':'let ')
    .replace(/\bServo\s+(\w+)\s*;/g, 'const $1 = new Servo();')
    .replace(/\bdelayMicroseconds\s*\(([^()]+)\)/g,'yield (($1)/1000)')
    .replace(/\bdelay\s*\(/g,'yield (')
    .replace(/(?<!function\* )(?<!\.)\b(\w+)\s*\(/g,(call,name)=>tasks.has(name)?'yield* '+call:call)
    .replace(/\b([0-9]+)(?:UL|L|U)\b/g,'$1');
  if (/^\s*#/m.test(source)) throw Error("External headers require an uploaded firmware image.");
  source=source.replace(/__literal_(\d+)__/g,(_,i)=>strings[i]??'');
  return source;
}

// This entire prelude is evaluated in the guest VM. It has no host objects,
// filesystem, timers or networking. Simulated delays advance only on tick().
const prelude = `
"use strict";
let __now=0,__target=0,__next=0,__inputs={},__serial=[],__pins=Object.create(null);
let __timers=new Map(), __sequence=1, __task=null, __started=false;
const HIGH=1,LOW=0,INPUT=0,OUTPUT=1,INPUT_PULLUP=2,LED_BUILTIN=13;
const A0="A0",A1="A1",A2="A2",A3="A3",A4="A4",A5="A5";
function __id(p) {
  const name=String(p).toUpperCase();
  if (/^(D|A|GP|GPIO)[0-9]{1,2}$/.test(name)) return name;
  if (!/^[0-9]{1,2}$/.test(name)) throw Error("Unknown pin "+name);
  return __prefix+name;
}
function pinMode(pin,mode){ if(mode===INPUT_PULLUP) __pins[__id(pin)]=__rail; else if(mode===INPUT) delete __pins[__id(pin)]; }
function digitalWrite(pin,value){ __pins[__id(pin)]=value?__rail:0; }
function digitalRead(pin){ const p=__id(pin); return Number((__pins[p]??__inputs[p]??0)>=__rail/2); }
function analogWrite(pin,value){ __pins[__id(pin)]=Math.min(255,Math.max(0,Number(value)))*__rail/255; }
function analogRead(pin){
  const key=__prefix==="D" && Number.isInteger(pin) && pin>=0 && pin<=5 ? "A"+pin : __id(pin);
  return Math.round(Math.min(1,Math.max(0,(__inputs[key]??0)/__rail))*1023);
}
class Servo {
  attach(pin){
    if(__rail!==5) throw Error("Use an Uno for the 5 V Servo adapter");
    this.pin=__id(pin);
    this.write(90);
  }
  write(degrees){
    if(!this.pin) throw Error("Call attach(pin) before write(angle)");
    this.angle=constrain(degrees,0,180);
    // The circuit adapter reserves zero volts for releasing the joint.
    __pins[this.pin]=Math.max(.001,this.angle*5/180);
  }
  read(){return this.angle;}
  attached(){return !!this.pin;}
  detach(){delete __pins[this.pin];this.pin=null;}
}
function rangeMeters(){return Math.max(0,__inputs.RANGE_M??0);}
function pulseIn(pin,level,timeout=1000000) {
  const us=Math.round((__inputs["ECHO_"+__id(pin)]??0)*2e6/343);
  return level && us>0 && us<=timeout ? us : 0;
}
function millis(){return Math.floor(__now);}
function micros(){return Math.floor(1000*__now);}
function constrain(v,lo,hi){return Math.min(hi,Math.max(lo,v));}
function map(v,a,b,c,d){return c+Math.trunc((v-a)*(d-c)/(b-a));}
function __log(...values){
  if(__serial.length>=64) throw Error("Too much serial output. Add a delay.");
  __serial.push(values.join(" ").slice(0,512));
}
const console={log:__log,info:__log,warn:__log,error:__log};
let __line="";
const Serial={
  begin(){},
  print(v){__line=(__line+String(v)).slice(0,512);},
  println(v=""){__log(__line+String(v));__line="";}
};
const board={rangeMeters,pulseIn,millis,digitalWrite,digitalRead,analogWrite,analogRead,pin(p) {
  return {on:()=>digitalWrite(p,1),off:()=>digitalWrite(p,0),
    toggle:()=>digitalWrite(p,!digitalRead(p)),write:v=>digitalWrite(p,v),
    read:()=>digitalRead(p),pwm:v=>analogWrite(p,v)};
}};
function __timer(fn,ms,repeat){
  if(__timers.size>=128) throw Error("Too many timers");
  const dt=Math.max(1,Number(ms)||1);
  const id=__sequence++;
  __timers.set(id,{fn,repeat,dt,at:__now+dt});
  return id;
}
function setInterval(fn,ms){return __timer(fn,ms,true);}
function setTimeout(fn,ms){return __timer(fn,ms,false);}
function clearInterval(id){__timers.delete(id);}
const clearTimeout=clearInterval;
function __step(end,inputs){
  __inputs=inputs;
  let budget=1024;
  if(!__started) {
    __started=true;
    if (__sketch) {
      __task=(function*(){
        if (typeof main==="function") {yield* main();return;}
        if (typeof setup==="function") yield* setup();
        if (typeof loop==="function") while(true){
          const start=__now;
          yield* loop();
          if(start===__now) yield 1;
        }
      })();
    } else {
      if (typeof setup==="function") setup();
      if (typeof loop==="function") setInterval(loop,16);
    }
  }
  while(__task && __next<=end) {
    if(--budget<0) throw Error("Too many operations in one tick. Add a delay.");
    __now=__next;
    const r=__task.next();
    if(r.done) __task=null;
    else __next+=Math.max(1,Number(r.value)||1);
  }
  while (__timers.size) {
    let soon=end+1,key=null;
    for (const [id,t] of __timers) if(t.at<soon){soon=t.at;key=id;}
    if(key===null || soon>end) break;
    if(--budget<0) throw Error("Too many timer callbacks");
    const timer=__timers.get(key);
    __now=timer.at;
    if(timer.repeat) timer.at+=timer.dt;
    else __timers.delete(key);
    timer.fn();
  }
  __now=end;
  if(__line) Serial.println();
  const data=JSON.stringify({outputs:__pins,serial:__serial});
  __serial=[];
  return data;
}`;

// A fresh VM per run prevents code, heap and globals crossing projects.
export function quickEngine(module: QuickJSWASMModule, program: Program): Engine {
  const vm=module.newContext();
  vm.runtime.setMemoryLimit(16*1024*1024);
  vm.runtime.setMaxStackSize(512*1024);
  // Count QuickJS VM interrupt polls. A suspended browser worker or a cold
  // WebAssembly compiler must not consume the student's execution budget.
  // The host also terminates stalled worker requests independently.
  let polls=0;
  vm.runtime.setInterruptHandler(()=>++polls>128);
  function evaluate(text: string) {
    const result=vm.evalCode(text,"student.js",{type:"global"});
    if (result.error) {
      let description="Program failed";
      try { description=vm.getProp(result.error,"message").consume(h=>vm.getString(h)) || description; }
      finally { result.error.dispose(); }
      if (description==="interrupted") throw Error("Program exceeded the time limit. Use a timer or delay.");
      throw Error(description.slice(0,500));
    }
    return result.value.consume(h=>vm.typeof(h)==="string"?vm.getString(h):"");
  }
  let started=false;
  return {
    advance({ms,inputs}) {
      polls=0;
      if(!started) {
        started=true;
        const cpp=program.language!==2;
        const config=`const __sketch=${cpp},__prefix="${program.prefix}",__rail=${program.prefix==="D"?5:3.3};`;
        evaluate(config+prelude);
        evaluate("__inputs="+JSON.stringify(inputs));
        evaluate(cpp?sketch(program.code):program.code);
      }
      const output=evaluate(`__step(${ms},${JSON.stringify(inputs)})`);
      if (!output || output.length>65536) throw Error("Invalid or oversized output from program");
      return JSON.parse(output);
    },
    close:()=>vm.dispose()
  };
}
