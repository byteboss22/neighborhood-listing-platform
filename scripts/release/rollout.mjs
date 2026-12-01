import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { GateFailure, baseUrl, smoke } from './smoke.mjs';

/** Promotion failures are ambiguous: attempt recovery even if promote itself throws. */
export async function rollout({stable,candidate,production,verify,promote,rollback,record=(code)=>{void code;}}) {
  if(stable.url===candidate.url)throw new GateFailure('RELEASE_IDENTICAL_DEPLOYMENTS');
  await verify(stable.url,stable.commit);
  await verify(production,stable.commit);
  await verify(candidate.url,candidate.commit);
  record('PRE_PROMOTION_PASSED');
  try {
    await promote(candidate.url);
    await verify(production,candidate.commit);
    record('RELEASE_PASSED');
    return;
  } catch {
    record('POST_PROMOTION_FAILED');
    try {
      await rollback(stable.url);
      await verify(production,stable.commit);
      record('ROLLBACK_RECOVERY_VERIFIED');
    } catch {
      record('ROLLBACK_RECOVERY_FAILED');
      throw new GateFailure('RELEASE_ROLLBACK_FAILED');
    }
    throw new GateFailure('RELEASE_FAILED_ROLLED_BACK');
  }
}
async function main() {
  if(process.env.RELEASE_AUTOMATION_ENABLED!=='true' || process.env.RELEASE_GIT_AUTO_DEPLOY_DISABLED!=='true')throw new GateFailure('RELEASE_DISABLED');
  for(const name of ['VERCEL_TOKEN','VERCEL_ORG_ID','VERCEL_PROJECT_ID','RELEASE_PRODUCTION_URL','RELEASE_STABLE_URL','RELEASE_CANDIDATE_URL','SMOKE_EXPECTED_SHA']) {
    if(!process.env[name])throw new GateFailure('RELEASE_CONFIGURATION_MISSING');
  }
  const production=baseUrl(process.env.RELEASE_PRODUCTION_URL);
  const stableUrl=baseUrl(process.env.RELEASE_STABLE_URL);
  const candidateUrl=baseUrl(process.env.RELEASE_CANDIDATE_URL);
  const commit=process.env.SMOKE_EXPECTED_SHA;
  if(!/^[a-f0-9]{40}$/.test(commit))throw new GateFailure('RELEASE_EXPECTED_SHA_REQUIRED');
  async function deployment(url,immutable=true) {
    const host=new URL(url).hostname;
    // Only immutable Vercel deployment URLs may be submitted for promotion/rollback.
    if(immutable && !host.endsWith('.vercel.app'))throw new GateFailure('RELEASE_IMMUTABLE_URL_REQUIRED');
    const response=await fetch(`https://api.vercel.com/v13/deployments/${encodeURIComponent(host)}?teamId=${encodeURIComponent(process.env.VERCEL_ORG_ID)}`,{headers:{Authorization:`Bearer ${process.env.VERCEL_TOKEN}`},signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw new GateFailure('RELEASE_DEPLOYMENT_LOOKUP_FAILED');
    const data=await response.json();
    if(data.projectId!==process.env.VERCEL_PROJECT_ID || data.readyState!=='READY' || data.target!=='production' || (immutable && data.url!==host))throw new GateFailure('RELEASE_WRONG_PROJECT_TARGET_OR_STATE');
    const sha=data.meta?.releaseCommitSha;
    if(!/^[a-f0-9]{40}$/.test(sha??''))throw new GateFailure('RELEASE_DEPLOYMENT_SHA_MISSING');
    return {url,commit:sha,id:data.id};
  }
  const stable=await deployment(stableUrl);
  const candidate=await deployment(candidateUrl);
  const current=await deployment(production,false);
  if(!stable.id || current.id!==stable.id)throw new GateFailure('RELEASE_STABLE_NOT_CURRENT_PRODUCTION');
  if(candidate.commit!==commit)throw new GateFailure('RELEASE_CANDIDATE_SHA_MISMATCH');
  function command(action,url) {
    const result=spawnSync('vercel',[action,url,'--yes','--scope',process.env.VERCEL_ORG_ID,'--token',process.env.VERCEL_TOKEN],{encoding:'utf8',timeout:240000});
    // Do not print provider stderr, arguments or credentials to release evidence.
    if(result.error || result.status!==0)throw new GateFailure('RELEASE_PROVIDER_COMMAND_FAILED');
  }
  async function verify(url,expectedCommit) {
    for(let attempt=0;attempt<5;attempt++) {
      try { return await smoke({url,expectedCommit}); }
      catch(error) { if(attempt===4)throw error; await new Promise(resolve=>setTimeout(resolve,2000)); }
    }
  }
  await rollout({stable,candidate,production,verify,
    promote:url=>command('promote',url),rollback:url=>command('rollback',url),record:code=>console.log(code)});
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  main().catch(error=>{console.error(`RELEASE_GATE_FAIL: ${error instanceof GateFailure?error.code:'RELEASE_SETUP_FAILURE'}`);process.exitCode=1;});
}
