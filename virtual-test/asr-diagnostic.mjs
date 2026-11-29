// Research diagnostic for generated eSpeak fixtures ONLY, never user recordings.
// Executed inside the isolated virtual test container after synthetic-audio.py.
import assert from "node:assert/strict";
import { readFile,writeFile } from "node:fs/promises";
import { join } from "node:path";
import { localSpeech,reviewedTranscript } from "../src/speech/local.ts";
import { resolveSafeIntent } from "../src/safety/fixtures.ts";

assert.equal(process.env.VIRTUAL_AUDIO,"/tmp/stickerbox-audio");
assert.equal(process.env.VIRTUAL_RESULTS,"/results");
assert.equal(process.env.CLOUD_ENABLED,"false");
assert.equal(process.env.PRINT_ENABLED,"false");
assert.equal(localSpeech.ready(),true);
const rows=[];
for(const [locale,expected] of [["en","a cat"],["de","eine Katze"]]){
  const audio=await readFile(join("/tmp/stickerbox-audio",locale+".webm"));
  const row={locale,expected,rawSyntheticTranscript:null,reviewed:false,correctIntent:false};
  const started=performance.now();
  try{
    const raw=await localSpeech.recognize(audio,"matroska",locale,AbortSignal.timeout(60000));
    row.rawSyntheticTranscript=raw;
    try{
      const phrase=reviewedTranscript(raw,locale);
      row.reviewed=true;
      const result=resolveSafeIntent(phrase,locale);
      row.correctIntent=result.ok&&result.fixture.id==="cat";
    }catch{row.error="asr_not_reviewed";}
  }catch(error){row.error=typeof error?.code==="string"?error.code:"recognition_failed";}
  finally{audio.fill(0);}
  row.elapsedMs=Math.round(performance.now()-started);
  rows.push(row);
  console.log(JSON.stringify(row));
}
await writeFile("/results/synthetic-asr-diagnostic.json",JSON.stringify({scope:"generated nonpersonal synthetic speech only",rows},null,2));
assert.ok(rows.every(row=>row.correctIntent),"Synthetic ASR did not resolve both target intents");
