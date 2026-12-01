import { pathToFileURL } from 'node:url';
import { parsePublicListings } from '../../src/schemas/listingPersistence.ts';
import { sponsorDecisionSchema } from '../../src/schemas/sponsorTransport.ts';

export class GateFailure extends Error {
  constructor(code) { super(code); this.code = code; }
}
export function baseUrl(value) {
  const url=new URL(value);
  if(url.username || url.password || url.search || url.hash || url.pathname!=='/' ||
    !(url.protocol==='https:' || (url.protocol==='http:' && ['127.0.0.1','localhost'].includes(url.hostname)))) throw new GateFailure('SMOKE_INVALID_URL');
  return url.origin;
}
export async function smoke({url,expectedCommit,fetcher=fetch}) {
  const base=baseUrl(url);
  if(!/^[a-f0-9]{40}$/.test(expectedCommit ?? ''))throw new GateFailure('SMOKE_EXPECTED_SHA_REQUIRED');
  async function request(path,json=true) {
    let response;
    try { response=await fetcher(base+path,{redirect:'manual',signal:AbortSignal.timeout(15000)}); }
    catch { throw new GateFailure('SMOKE_NETWORK_FAILURE'); }
    if(response.status!==200)throw new GateFailure(`SMOKE_HTTP_${response.status}`);
    if(!json)return response;
    if(!response.headers.get('content-type')?.includes('application/json'))throw new GateFailure('SMOKE_NOT_JSON');
    try { return await response.json(); } catch { throw new GateFailure('SMOKE_BAD_JSON'); }
  }
  const health=await request('/api/health');
  if(health.status!=='ok' || health.commit!==expectedCommit)throw new GateFailure('SMOKE_COMMIT_OR_HEALTH_MISMATCH');
  const page=await request('/',false);
  if(!page.headers.get('content-type')?.includes('text/html'))throw new GateFailure('SMOKE_NOT_HTML');
  const parsed=parsePublicListings(await request('/api/listings'));
  if(!parsed || !parsed.properties.length)throw new GateFailure('SMOKE_LISTINGS_CONTRACT');
  const pids=new Set(parsed.properties.map(p=>p.property_id));
  const sids=new Set(parsed.sponsors.map(s=>s.sponsor_id));
  if(pids.size!==parsed.properties.length || sids.size!==parsed.sponsors.length ||
    parsed.relationships.some(r=>!pids.has(r.property_id)||!sids.has(r.sponsor_id)))throw new GateFailure('SMOKE_LISTINGS_REFERENCES');
  const decisions=[];
  for(const [property_id,kind,sponsor_id,matched_by] of [
    ['maple-court-apartment','sponsor','example-maintenance','zip'],
    ['cedar-window-studio','sponsor','example-gardens','radius'],
    ['cedar-garden-townhouse','house',undefined,undefined],
  ]) {
    const parsedDecision=sponsorDecisionSchema.safeParse(await request(`/api/sponsor-placement?${new URLSearchParams({property_id,placement:'property-card'})}`));
    if(!parsedDecision.success)throw new GateFailure('SMOKE_SPONSOR_CONTRACT');
    const decision=parsedDecision.data;
    if(decision.kind!==kind || decision.sponsor_id!==sponsor_id || decision.matched_by!==matched_by ||
      (kind==='sponsor' && decision.disclosure!=='Sponsored'))throw new GateFailure('SMOKE_SPONSOR_OUTCOME');
    decisions.push(kind);
  }
  return {status:'passed',commit:expectedCommit,properties:parsed.properties.length,decisions,mode:'read-only fictional fixture smoke'};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  smoke({url:process.env.SMOKE_BASE_URL,expectedCommit:process.env.SMOKE_EXPECTED_SHA})
    .then(result=>console.log(JSON.stringify(result)))
    .catch(error=>{console.error(`RELEASE_GATE_FAIL: ${error instanceof GateFailure?error.code:'SMOKE_SETUP_FAILURE'}`);process.exitCode=1;});
}
