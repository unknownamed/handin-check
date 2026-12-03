import assert from "node:assert/strict";
import test from "node:test";
import {compare, fingerprint, format, validate} from "./compare.js";

const record=(name,hash,size=1)=>({name,size,sha256:hash.repeat(64)});
const receipt=files=>({format,files});
test("identical names have priority over duplicate-content alternate names",()=>{
  const a=receipt([record("a","c"),record("b","c")]);
  const b=receipt([record("a","c"),record("z","c")]);
  assert.deepEqual(compare(a,b).map(r=>[r.kind,r.before.name,r.after.name]),[["renamed","b","z"],["same","a","a"]]);
});
test("equal size does not hide new contents",()=>{
  assert.equal(compare(receipt([record("a","c")]),receipt([record("a","d")]))[0].kind,"changed");
});
test("a swap is visible as two different names with matching bytes",()=>{
  assert.deepEqual(compare(receipt([record("a","a"),record("b","b")]),receipt([record("a","b"),record("b","a")])).map(r=>r.kind),["renamed","renamed"]);
});
test("missing and added are separate",()=>{
  assert.deepEqual(compare(receipt([record("x","a")]),receipt([record("y","b")])).map(r=>r.kind),["missing","added"]);
});
test("malformed receipts are rejected",()=>{
  for(const sample of [null,receipt([]),receipt([record("a/b","a")]),receipt([record("x","h")]),receipt([record("x","c",-2)]),receipt([record("x","c"),record("x","a")])]){
    assert.throws(()=>validate(sample));
  }
});
test("size participates in matching even when an imported receipt has inconsistent metadata",()=>{
  assert.deepEqual(compare(receipt([record("a","b",1)]),receipt([record("z","b",2)])).map(r=>r.kind),["missing","added"]);
});
test("hashes match published empty-byte and abc SHA-256 check values",async()=>{
  const r=await fingerprint([new File(["abc"],"abc.txt"),new File([],"empty")]);
  assert.deepEqual(r.files.map(f=>f.sha256),["ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad","e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"]);
});
test("a receipt round trip preserves empty-file matching and Unicode names",async()=>{
  const r=await fingerprint([new File([],"과제.txt")]);
  assert.equal(compare(r,JSON.parse(JSON.stringify(r)))[0].kind,"same");
});
test("rejects an oversized file before trying to read it",async()=>{
  await assert.rejects(fingerprint([{size:65*1024*1024,name:"large",arrayBuffer(){throw Error("Read large file");}}]),/64 MiB/);
});
test("duplicate files on only one side are not silently swallowed",()=>{
  const a=receipt([record("a","9"),record("b","9"),record("c","9")]);
  const b=receipt([record("d","9")]);
  const rows=compare(a,b);
  assert.equal(rows.filter(r=>r.kind==="missing").length,2);
  assert.equal(rows.find(r=>r.kind==="renamed").before.name,"a");
});
