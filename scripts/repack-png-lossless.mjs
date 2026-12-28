// Optional offline optimization: preserve every PNG chunk except IDAT and
// verify the exact decompressed scanline bytes. No resampling, palette changes,
// metadata stripping, or lossy encoding. Dry-run unless --apply is explicit.
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync, deflateSync, crc32 } from 'node:zlib';

const SIGNATURE = Buffer.from([137,80,78,71,13,10,26,10]);

export function repackPng(bytes) {
  if (!bytes.subarray(0,8).equals(SIGNATURE)) throw new Error('Not PNG');
  const chunks = [];
  for(let pos=8;pos<bytes.length;){
    if(pos+12>bytes.length) throw new Error('Truncated PNG header');
    const length=bytes.readUInt32BE(pos), end=pos+length+12;
    if(end>bytes.length) throw new Error('Truncated PNG chunk');
    const type=bytes.toString('ascii',pos+4,pos+8);
    if(crc32(bytes.subarray(pos+4,end-4))!==bytes.readUInt32BE(end-4)) throw new Error('Invalid PNG CRC');
    chunks.push({type,raw:bytes.subarray(pos,end),data:bytes.subarray(pos+8,end-4)});
    pos=end;
  }
  const first=chunks.findIndex(c=>c.type==='IDAT'), last=chunks.findLastIndex(c=>c.type==='IDAT');
  if(first<0 || chunks.slice(first,last+1).some(c=>c.type!=='IDAT')) throw new Error('Unexpected IDAT layout');
  const raw=inflateSync(Buffer.concat(chunks.slice(first,last+1).map(c=>c.data)));
  const compressed=deflateSync(raw,{level:9});
  if(!inflateSync(compressed).equals(raw)) throw new Error('Scanline mismatch');
  const chunk=Buffer.alloc(compressed.length+12);
  chunk.writeUInt32BE(compressed.length,0);
  chunk.write('IDAT',4,'ascii');
  compressed.copy(chunk,8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4,chunk.length-4)),chunk.length-4);
  const candidate=Buffer.concat([SIGNATURE,...chunks.slice(0,first).map(c=>c.raw),chunk,...chunks.slice(last+1).map(c=>c.raw)]);
  return candidate.length < bytes.length ? candidate : bytes;
}
function* pngs(path){
  if(statSync(path).isFile()){if(path.toLowerCase().endsWith('.png'))yield path;return;}
  for(const entry of readdirSync(path,{withFileTypes:true})){
    if(entry.isDirectory()) yield* pngs(join(path,entry.name));
    else if(entry.isFile()&&entry.name.toLowerCase().endsWith('.png'))yield join(path,entry.name);
  }
}
if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file:').href) {
  const apply=process.argv.includes('--apply');
  const root=process.argv.slice(2).find(a=>!a.startsWith('--')) ?? 'public/models/props/nature-pack';
  let files=0, savings=0;
  for(const path of pngs(root)){
    const original=readFileSync(path), packed=repackPng(original);
    const gain=original.length-packed.length;
    if(gain<1024)continue;
    files++;savings+=gain;
    if(apply)writeFileSync(path,packed);
    console.log(path, gain, 'bytes saved');
  }
  console.log(apply?'Applied':'Dry run', {files, savings});
}
