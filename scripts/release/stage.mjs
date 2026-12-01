import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
// Deploying is deliberately opt-in and limited to a separately configured test project.
if(process.env.RELEASE_AUTOMATION_ENABLED!=='true' || process.env.RELEASE_GIT_AUTO_DEPLOY_DISABLED!=='true') {
  console.error('RELEASE_GATE_FAIL: RELEASE_DISABLED');process.exit(1);
}
for(const key of ['VERCEL_TOKEN','VERCEL_PROJECT_ID','VERCEL_ORG_ID','GITHUB_SHA','GITHUB_OUTPUT']) {
  if(!process.env[key]){console.error('RELEASE_GATE_FAIL: RELEASE_CONFIGURATION_MISSING');process.exit(1);}
}
if(!/^[a-f0-9]{40}$/.test(process.env.GITHUB_SHA)){console.error('RELEASE_GATE_FAIL: RELEASE_EXPECTED_SHA_REQUIRED');process.exit(1);}
mkdirSync('.vercel',{recursive:true});
writeFileSync('.vercel/project.json',JSON.stringify({projectId:process.env.VERCEL_PROJECT_ID,orgId:process.env.VERCEL_ORG_ID}));
const result=spawnSync('vercel',['deploy','--prod','--skip-domain','--yes',
  '--token',process.env.VERCEL_TOKEN,'--scope',process.env.VERCEL_ORG_ID,
  '--meta',`releaseCommitSha=${process.env.GITHUB_SHA}`,
  '--env',`RELEASE_COMMIT_SHA=${process.env.GITHUB_SHA}`,
  '--build-env',`RELEASE_COMMIT_SHA=${process.env.GITHUB_SHA}`],{encoding:'utf8',timeout:600000,maxBuffer:4*1024*1024});
const url=result.stdout?.trim();
if(result.error || result.status!==0 || !/^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(url??'')) {
  console.error('RELEASE_GATE_FAIL: RELEASE_STAGE_FAILED');process.exit(1);
}
appendFileSync(process.env.GITHUB_OUTPUT,`candidate_url=${url}\n`);
console.log('STAGED_CANDIDATE_READY');
