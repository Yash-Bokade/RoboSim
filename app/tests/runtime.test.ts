import assert from "node:assert/strict";
import {test} from "node:test";
import {readFile} from "node:fs/promises";
import {getQuickJS} from "quickjs-emscripten";
import {loadPyodide} from "pyodide";
import {emulate} from "../src/runtime/emulator";
import {parseHex, parseUf2, image} from "../src/runtime/firmware";
import {quickEngine, sketch} from "../src/runtime/quick";
import {makeProject} from "../src/templates";
import {starter} from "../src/lab";

test("Arduino and C++ starter delays resume exactly at each simulation boundary", async()=>{
  const engine=await getQuickJS();
  for(const language of [0,3]){
    const board=quickEngine(engine,{language,code:starter[language],prefix:"D"});
    try {
      const step=(ms:number)=>board.advance({ms,inputs:{}});
      assert.equal(step(0).outputs.D13,5);
      assert.equal(step(499).outputs.D13,5);
      assert.equal(step(500).outputs.D13,0);
      assert.equal(step(1000).outputs.D13,5);
    } finally { board.close?.() }
  }
  assert.throws(()=>sketch("#include <WiFi.h>\nvoid setup() {}"),/header/);
});

test("JS timers sample new inputs, emit serial and operate at the board rail",async()=>{
  const engine=await getQuickJS();
  for(const prefix of ["D","GP","GPIO"] as const) {
    const code=`
      console.log(typeof fetch,typeof localStorage,typeof process);
      const led=board.pin(2);
      setInterval(()=> {
        led.write(board.digitalRead(3));
        console.log(board.analogRead('A0'),board.rangeMeters(),pulseIn(8,HIGH));
      },50);`;
    const board=quickEngine(engine,{language:2,code,prefix});
    try {
      assert.deepEqual(board.advance({ms:0,inputs:{}}).serial,["undefined undefined undefined"]);
      const volts=prefix==="D"?5:3.3;
      const frame=board.advance({ms:50,inputs:{[prefix+"3"]:volts,A0:volts,RANGE_M:1.715,["ECHO_"+prefix+"8"]:1.715}});
      assert.equal(frame.outputs[prefix+"2"],volts);
      assert.deepEqual(frame.serial,["1023 1.715 10000"]);
      assert.equal(board.advance({ms:100,inputs:{}}).outputs[prefix+"2"],0);
    } finally { board.close?.() }
  }
});

test("QuickJS interrupts runaway programs and isolates fresh boards",async()=>{
  const engine=await getQuickJS();
  for(const [code,error] of [
    ["globalThis.marker=1;while(true){}",/time limit/],
    ["for(let i=0;i<1000;i++) console.log(i)",/serial output/],
    ["if(globalThis.marker===1) console.log(1); else throw Error('fresh');",/fresh/]
  ] as const) {
    const board=quickEngine(engine,{language:2,code,prefix:"D"});
    try {assert.throws(()=>board.advance({ms:10,inputs:{}}),error)}
    finally {board.close?.()}
  }
});

test("Intel HEX verifies checksums, overlap and EOF before executing ATmega328P GPIO code",async()=>{
  // sbi DDRB,5; sbi PORTB,5; rjmp .
  const bytes=[6,0,0,0,0x25,0x9a,0x2d,0x9a,0xff,0xcf];
  const record=":"+Buffer.from([...bytes,(-bytes.reduce((a,b)=>a+b))&255]).toString("hex");
  const source=record+"\n:00000001FF";
  assert.throws(()=>parseHex(source.replace("2d","2c")),/checksum/);
  assert.throws(()=>parseHex(record),/end record/);
  assert.throws(()=>parseHex(record+"\n"+source),/Overlapping/);
  const board=emulate(await image(new File([source],"pin.hex")));
  assert.equal(board.advance({ms:1,inputs:{}}).outputs.D13,5);
});

function pico() {
  const bytes=new Uint8Array(512);
  const block=new DataView(bytes.buffer);
  [0x0a324655,0x9e5d5157,0x2000,0x10000100,256,0,1,0xe48bff56,
    0x20042000,0x10000109].forEach((v,i)=>block.setUint32(i*4,v,true));
  // Thumb code selects SIO for GP0, enables its output and drives it high.
  [0x4803,0x2105,0x6041,0x4803,0x2101,0x6241,0x6141,0xe7fe]
    .forEach((v,i)=>block.setUint16(i*2+40,v,true));
  block.setUint32(56,0x40014000,true);
  block.setUint32(60,0xd0000000,true);
  block.setUint32(508,0x0ab16f30,true);
  return bytes;
}

test("Pico UF2 checks target and reset vector before running Cortex-M0+ GPIO",async()=>{
  const bytes=pico();
  const board=emulate(await image(new File([bytes],"pin.uf2")));
  assert.equal(board.advance({ms:0.01,inputs:{}}).outputs.GP0,3.3);
  bytes[36]&=254;
  assert.throws(()=>parseUf2(bytes),/reset/);
  bytes[28]=0;
  assert.throws(()=>parseUf2(bytes),/non-overlapping/);
  bytes[0]=0;
  assert.throws(()=>parseUf2(bytes),/magic/);
});

test("CPython executes the starter, helper sleeps and analog sensor input",async()=>{
  const serial:string[]=[];
  const py=await loadPyodide({stdout:s=>serial.push(s)});
  const prelude=await readFile(new URL("../src/runtime/python.py",import.meta.url),"utf8");
  py.globals.set("_rail",5);
  py.globals.set("_prefix","D");
  py.globals.set("_source",starter[1]);
  py.runPython(prelude);
  const step=(ms:number,inputs={})=>{
    py.globals.set("_inputs_json",JSON.stringify(inputs));
    return JSON.parse(py.runPython(`_advance(${ms},_inputs_json)`));
  };
  assert.equal(step(0).D13,5);
  assert.equal(step(499).D13,5);
  assert.equal(step(500).D13,0);
  assert.equal(step(1000).D13,5);
  assert.deepEqual(serial,["Rover online","Rover online"]);
  py.globals.set("_source",`import time, machine, board
p=machine.Pin(2,machine.Pin.OUT)
def blink():
    p.on()
    time.sleep_ms(10)
    p.off()
blink()
print(machine.ADC('A0').read_u16(),time.ticks_ms(),board.range_m(),machine.time_pulse_us(8,1))`);
  py.runPython(prelude);
  assert.equal(step(9).D2,5);
  assert.equal(step(10,{A0:5,RANGE_M:1.715,ECHO_D8:1.715}).D2,0);
  assert.equal(serial.at(-1),"65535 10 1.715 10000");
  py.globals.set("_source",makeProject(5).programs[1]);
  py.runPython(prelude);
  assert.ok(step(10,{ECHO_D3:.5}).D5>0);
  assert.equal(step(70,{ECHO_D3:.2}).D5,0);
  assert.equal(step(120,{ECHO_D3:.15}).D6,0);
  assert.equal(step(175,{}).D6,0);
  assert.equal(serial.at(-1),"No echo. Stopped.");
});

test("Servo source drives the 5 V adapter, yields in helpers, then releases the pin",async()=>{
  const code=`#include <Servo.h>
Servo arm;
void rotate(int angle) {
  arm.write(angle);
  Serial.print("Angle: ");
  Serial.println(arm.read());
  delay(25);
}
void setup() { arm.attach(9); }
void loop() {
  rotate(90);
  arm.write(180);
  delay(25);
  arm.detach();
  delay(25);
}`;
  const board=quickEngine(await getQuickJS(),{language:0,code,prefix:"D"});
  try {
    assert.deepEqual(board.advance({ms:1,inputs:{}}),{outputs:{D9:2.5},serial:["Angle: 90"]});
    assert.equal(board.advance({ms:25,inputs:{}}).outputs.D9,5);
    assert.equal(board.advance({ms:50,inputs:{}}).outputs.D9,undefined);
  } finally {board.close?.()}
});
