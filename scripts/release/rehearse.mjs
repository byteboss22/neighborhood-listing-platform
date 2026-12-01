import { spawnSync } from 'node:child_process';
import { mkdtempSync,mkdirSync,writeFileSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { stripVTControlCharacters } from 'node:util';
import { join } from 'node:path';
import { smoke } from './smoke.mjs';
import { rollout } from './rollout.mjs';
const dir=mkdtempSync(join(tmpdir(),'release-failure-'));
mkdirSync('release-evidence',{recursive:true});
const report=[];
const expected={
  'build-types':{exit:2,diagnostic:/error TS2322:/},
  unit:{exit:1,diagnostic:/AssertionError \[ERR_ASSERTION\]/},
  migration:{exit:1,diagnostic:/MIGRATION_BLOCKED SQLSTATE=42P07/},
  rls:{exit:1,diagnostic:/Missing expected rejection/},
  a11y:{exit:1,diagnostic:/"id": "button-name"/},
  flow:{exit:1,diagnostic:/expect\(locator\).toContainText\(expected\) failed/},
};
function fail(name,program,args,options={}) {
  const r=spawnSync(program,args,{encoding:'utf8',timeout:60000,...options});
  const log=stripVTControlCharacters((r.stdout??'')+(r.stderr??'')).replaceAll(process.cwd(),'<checkout>').replaceAll(dir,'<temporary-fixture>');
  writeFileSync(`release-evidence/blocked-${name}.txt`,log);
  if(r.error || r.status!==expected[name].exit || !expected[name].diagnostic.test(log))throw new Error(`Failure probe did not produce a controlled rejection: ${name}`);
  report.push({gate:name,exit:r.status,expected_diagnostic_verified:true,scope:'intentional isolated negative fixture, not a production incident'});
  console.log(`EXPECTED_BLOCK ${name} exit=${r.status}`);
}
try {
  const bad=join(dir,'bad.ts');writeFileSync(bad,'const releaseGate: number = "intentional wrong type";\n');
  fail('build-types','./node_modules/.bin/tsc',['--noEmit','--skipLibCheck','--strict',bad]);
  fail('unit',process.execPath,['--input-type=module','--eval',`import assert from 'node:assert/strict';assert.equal(1,2,'intentional failed release assertion');`]);
  fail('migration',process.execPath,['--input-type=module','--eval',`import {PGlite} from '@electric-sql/pglite'; const db=new PGlite(); try {await db.exec('CREATE TABLE release_probe(id integer); CREATE TABLE release_probe(id integer)');} catch(e){console.error('MIGRATION_BLOCKED SQLSTATE='+e.code+' '+e.message);process.exitCode=1;} finally{await db.close();}`]);
  fail('rls',process.execPath,['--import','tsx','--input-type=module','--eval',`import assert from 'node:assert/strict';import {lab6Database} from './tests/helpers/lab6Database.ts';const {db,as}=await lab6Database();try {await db.exec('GRANT SELECT(created_at) ON properties TO anon');await as('anon');await assert.rejects(db.query('SELECT created_at FROM properties'),e=>e.code==='42501');} finally {await db.close();}`]);
  for(const [gate,probe] of [['a11y','a11y'],['flow','flow']])fail(gate,'./node_modules/.bin/playwright',['test','--config=playwright.failure-probe.config.ts'],{env:{...process.env,RELEASE_FAILURE_PROBE:probe}});
  // Exercise the exact smoke/controller functions without any hosted network or credential.
  try {await smoke({url:'https://fixture.vercel.app',expectedCommit:'a'.repeat(40),fetcher:async()=>new Response('{}',{status:503})});throw new Error('unexpected smoke success');}
  catch(e){if(e.code!=='SMOKE_HTTP_503')throw e;writeFileSync('release-evidence/blocked-smoke.txt',`RELEASE_GATE_FAIL: ${e.code}\n`);report.push({gate:'smoke',failure:e.code,scope:'injected HTTP 503; no live request'});}
  const events=[];let promoted=false;
  try {await rollout({stable:{url:'https://old.vercel.app',commit:'a'.repeat(40)},candidate:{url:'https://new.vercel.app',commit:'b'.repeat(40)},production:'https://fixture.vercel.app',verify:async(_url,sha)=>{if(promoted && sha.startsWith('b'))throw new Error('controlled smoke failure');},promote:async()=>{promoted=true;},rollback:async()=>{},record:code=>events.push(code)});throw new Error('unexpected release success');}
  catch(e){if(e.code!=='RELEASE_FAILED_ROLLED_BACK')throw e;writeFileSync('release-evidence/blocked-rollback.txt',events.join('\n')+`\nRELEASE_GATE_FAIL: ${e.code}\n`);report.push({gate:'rollback',failure:e.code,events,scope:'mock hosting adapter, not a Vercel routing change'});}
  writeFileSync('release-evidence/failure-rehearsal.json',JSON.stringify({recorded_at:new Date().toISOString(),probes:report},null,2)+'\n');
  console.log('PASS: all eight controlled denial/recovery probes behaved as expected.');
} finally {rmSync(dir,{recursive:true,force:true});}
