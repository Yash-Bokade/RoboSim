import type { Firmware } from "./types";

export const MAX_IMAGE = 2 * 1024 * 1024;
const FLASH = 0x10000000;

// Intel HEX addresses are bytes. AVR program counters are words.
export function parseHex(source: string): Uint16Array<ArrayBuffer> {
  const flash = new Uint8Array(32768).fill(255);
  const touched = new Set<number>();
  let base = 0, eof = false;
  for (const [n,raw] of source.trim().split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (eof || !/^:(?:[\da-f]{2}){5,260}$/i.test(line)) throw Error(`Invalid HEX record on line ${n+1}`);
    const bytes = line.slice(1).match(/../g)!.map(byte => parseInt(byte, 16));
    const [length, hi, lo, type] = bytes;
    if (bytes.length !== length+5 || bytes.reduce((a,b)=>a+b,0)%256) throw Error(`HEX length or checksum mismatch on line ${n+1}`);
    if (type===0) {
      const addr = base + hi*256 + lo;
      if (addr + length > flash.length) throw Error("Firmware exceeds Uno flash (32 KiB)");
      for (let i=0;i<length;i++) {
        if (touched.has(addr+i)) throw Error("Overlapping HEX records");
        flash[addr+i]=bytes[4+i];
        touched.add(addr+i);
      }
    } else if (type===1 && !length && !hi && !lo) eof=true;
    else if ((type===2 || type===4) && length===2 && !hi && !lo)
      base=(bytes[4]*256+bytes[5]) * (type===2 ? 16 : 65536);
    else if ((type!==3 && type!==5) || length!==4) throw Error("Unsupported HEX record");
  }
  if (!eof || !touched.has(0) || !touched.has(1)) throw Error("Missing HEX reset vector or end record");
  return new Uint16Array(flash.buffer);
}

export function parseUf2(bytes: Uint8Array) {
  if (!bytes.length || bytes.length%512 || bytes.length>MAX_IMAGE) throw Error("Expected a Pico UF2 up to 2 MiB");
  const flash = new Uint8Array(MAX_IMAGE).fill(255);
  const loaded = new Set<number>();
  const seen = new Set<number>();
  for (let off=0;off<bytes.length;off+=512) {
    const view = new DataView(bytes.buffer,bytes.byteOffset+off,512);
    const read = (i: number) => view.getUint32(i,true);
    if (read(0)!==0x0a324655 || read(4)!==0x9e5d5157 || read(508)!==0x0ab16f30)
      throw Error("Invalid UF2 magic");
    const flags=read(8), addr=read(12)-FLASH, size=read(16), n=read(20), total=read(24);
    if ((flags&1) || ((flags&0x2000) && read(28)!==0xe48bff56) || size!==256 ||
        addr<0 || addr%256 || addr+size>MAX_IMAGE || total!==bytes.length/512 ||
        n>=total || seen.has(n) || loaded.has(addr)) throw Error("Expected non-overlapping RP2040 flash blocks");
    loaded.add(addr);
    seen.add(n);
    flash.set(bytes.subarray(off+32,off+32+size),addr);
  }
  // Standard Pico SDK image has a 256-byte boot stage followed by the vector table.
  const vectors = new DataView(flash.buffer,256);
  const sp=vectors.getUint32(0,true), pc=vectors.getUint32(4,true);
  if (sp<0x20000000 || sp>0x20042000 || sp%4 || !(pc&1) || !loaded.has((pc-FLASH)&~255))
    throw Error("Expected Pico SDK stack and Thumb reset vector at 0x10000100");
  return {flash,sp,pc};
}

export function decode(firmware: Firmware) {
  if (!firmware || typeof firmware.data!=="string" || firmware.data.length > Math.ceil(MAX_IMAGE/3)*4)
    throw Error("Firmware exceeds 2 MiB");
  const raw = atob(firmware.data);
  if (firmware.format==="hex") return parseHex(raw);
  if (firmware.format==="uf2") return parseUf2(Uint8Array.from(raw, c=>c.charCodeAt(0)));
  throw Error("Select a .hex or .uf2 image");
}

export async function image(file: File): Promise<Firmware> {
  if (!/\.(hex|uf2)$/i.test(file.name) || file.size>MAX_IMAGE) throw Error("Choose a .hex or .uf2 file up to 2 MiB");
  const bytes = new Uint8Array(await file.arrayBuffer());
  let raw="";
  for (let i=0;i<bytes.length;i+=16384) raw+=String.fromCharCode(...bytes.subarray(i,i+16384));
  const firmware: Firmware={name:file.name.slice(-100),format:/\.hex$/i.test(file.name)?"hex":"uf2",data:btoa(raw)};
  decode(firmware);
  return firmware;
}
