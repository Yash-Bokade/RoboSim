import {
  CPU, avrInstruction, AVRIOPort, portBConfig, portCConfig, portDConfig, PinState,
  AVRTimer, timer0Config, timer1Config, timer2Config, AVRADC, adcConfig, AVRUSART, usart0Config,
} from "avr8js";
import { Simulator, GPIOPinState } from "rp2040js";
import type { Engine, Firmware, Frame } from "./types";
import { decode } from "./firmware";

function serialSink(frame: Frame) {
  let line="";
  return (value: number) => {
    if (value===10 || line.length>=256) {
      if (frame.serial.length<64) frame.serial.push(line);
      line="";
    }
    if (value!==10 && value!==13) line+=String.fromCharCode(value);
  };
}

// Bound work per UI tick. If the host falls behind the chip runs slower, never
// jumping over instructions. The worker only consumes cycles on simulation ticks.
export function emulate(firmware: Firmware): Engine {
  const program=decode(firmware);
  const frame: Frame={outputs:{},serial:[]};
  const receive=serialSink(frame);
  if (program instanceof Uint16Array) {
    const cpu=new CPU(program);
    const ports=[new AVRIOPort(cpu,portDConfig), new AVRIOPort(cpu,portBConfig), new AVRIOPort(cpu,portCConfig)];
    for (const config of [timer0Config,timer1Config,timer2Config]) new AVRTimer(cpu,config);
    const adc=new AVRADC(cpu,adcConfig);
    const serial=new AVRUSART(cpu,usart0Config,16e6);
    serial.onByteTransmit=receive;
    return { advance({ms,inputs}) {
      frame.serial=[];
      frame.outputs={};
      for (let i=0;i<20;i++) {
        const pin=i<14?'D'+i:'A'+(i-14);
        const voltage=inputs[pin]??0;
        ports[i<8?0:i<14?1:2].setPin(i<14?i%8:i-14,voltage>=2.5);
        if (i>=14) adc.channelValues[i-14]=voltage;
      }
      const target=Math.min(Math.round(ms*16000),cpu.cycles+1_600_000);
      while (cpu.cycles<target) {
        avrInstruction(cpu);
        cpu.tick();
      }
      for (let i=0;i<20;i++) {
        const pin=i<14?'D'+i:'A'+(i-14);
        const state=ports[i<8?0:i<14?1:2].pinState(i<14?i%8:i-14);
        if (state!==PinState.Input) frame.outputs[pin]=state===PinState.Low?0:5;
      }
      return frame;
    }};
  }
  const {rp2040:chip,clock}=new Simulator();
  chip.flash.set(program.flash);
  chip.core.VTOR=0x10000100;
  chip.core.SP=program.sp;
  chip.core.PC=program.pc & ~1;
  chip.uart[0].onByte=receive;
  chip.logger={debug(){},info(){},warn(){},error(_name,msg){throw Error(msg)}};
  chip.onBreak=()=>{throw Error("Pico hit a breakpoint or unsupported instruction")};
  let elapsed=0;
  return { advance({ms,inputs}) {
    frame.serial=[];
    frame.outputs={};
    for (const p of chip.gpio) p.setInputValue((inputs["GP"+p.index]??0)>=1.65);
    const target=Math.min(ms*1e6,elapsed+4_000_000);
    let budget=500000;
    while (elapsed<target && --budget) {
      const ns=chip.core.waiting ? Math.min(target-elapsed,clock.nanosToNextAlarm) :
        Math.max(1,chip.core.executeInstruction())*1e9/chip.clkSys;
      clock.tick(ns);
      elapsed+=ns;
    }
    for (const p of chip.gpio) {
      if (p.value===GPIOPinState.High || p.value===GPIOPinState.Low) frame.outputs["GP"+p.index]=p.value===GPIOPinState.High ? 3.3 : 0;
    }
    return frame;
  }};
}
