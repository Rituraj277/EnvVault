const MAX_BYTES = 12 * 1024 * 1024;
const TOKEN = /^[a-f0-9]{64}$/;
const NAME = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/;
export class EnvVaultError extends Error {
  constructor(message, status) { super(message); this.name = 'EnvVaultError'; this.status = status; }
}
function endpoint(value) {
  let u;
  try { u = new URL(value); } catch { throw new EnvVaultError('Expected an HTTP(S) origin.'); }
  if (u.username || u.password || u.pathname !== '/' || u.search || u.hash || !['https:', 'http:'].includes(u.protocol) || (u.protocol === 'http:' && !['localhost','127.0.0.1','[::1]'].includes(u.hostname))) throw new EnvVaultError('Use an HTTPS origin (HTTP is allowed only on loopback).');
  return new URL('/api/cli/secrets',u).href;
}
async function read(response) {
  const reader = response.body?.getReader();
  if (!reader) throw new EnvVaultError('Missing secret response.');
  let size=0;const parts=[];
  try {
    for (;;) {
      const {done,value}=await reader.read();if(done)break;
      size+=value.byteLength;if(size>MAX_BYTES)throw new EnvVaultError('Secret response too large.');parts.push(value);
    }
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts,size)));
  } finally { await reader.cancel().catch(()=>{});reader.releaseLock(); }
}
export class EnvVaultClient {
  #url; #token; #timeout;
  constructor({url,token,timeoutMs=30000}) {
    this.#url=endpoint(url);
    if(typeof token!=='string'||!TOKEN.test(token))throw new EnvVaultError('Expected a 64-character service token.');
    if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>120000)throw new EnvVaultError('Invalid timeout.');
    this.#token=token;this.#timeout=timeoutMs;
  }
  static fromEnv(env=process.env) { return new EnvVaultClient({url:env.ENVVAULT_URL,token:env.ENVVAULT_TOKEN}); }
  async getSecrets() {
    try {
      const response=await fetch(this.#url,{headers:{Accept:'application/json',Authorization:`Bearer ${this.#token}`},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(this.#timeout)});
      if(!response.ok){await response.body?.cancel();throw new EnvVaultError(`EnvVault returned HTTP ${response.status}.`,response.status);}
      const payload=await read(response);
      if(!Array.isArray(payload?.secrets)||payload.secrets.length>500)throw new EnvVaultError('Invalid secret response.');
      const seen=new Set();const result=[];
      for(const item of payload.secrets){
        if(typeof item?.name!=='string'||!NAME.test(item.name)||seen.has(item.name)||typeof item.value!=='string'||item.value.includes('\0')||Buffer.byteLength(item.value,'utf8')>16384)throw new EnvVaultError('Invalid secret response.');
        seen.add(item.name);result.push({name:item.name,value:item.value});
      }
      return result;
    } catch(error){if(error instanceof EnvVaultError)throw error;throw new EnvVaultError('Unable to retrieve secrets.');}
  }
  async getEnvironment() { return Object.assign(Object.create(null),Object.fromEntries((await this.getSecrets()).map(({name,value})=>[name,value]))); }
}
