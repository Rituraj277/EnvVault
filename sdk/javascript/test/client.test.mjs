import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { EnvVaultClient, EnvVaultError } from '../index.js';
const token='a'.repeat(64);
async function serve(handler,run){const server=createServer(handler);await new Promise(r=>server.listen(0,'127.0.0.1',r));try{await run(`http://127.0.0.1:${server.address().port}`);}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}}
test('retrieves scoped variables without prototype pollution',async()=>serve((req,res)=>{assert.equal(req.url,'/api/cli/secrets');assert.equal(req.headers.authorization,`Bearer ${token}`);res.end(JSON.stringify({secrets:[{name:'__proto__',value:'literal'},{name:'TOKEN',value:'abc'}]}));},async url=>{const client=new EnvVaultClient({url,token});const env=await client.getEnvironment();assert.equal(Object.getPrototypeOf(env),null);assert.equal(env.__proto__,'literal');assert.equal(env.TOKEN,'abc');}));
test('rejects non-TLS origins, credentials and invalid tokens',()=>{for(const url of ['http://example.com','https://user:pass@example.com','https://example.com/path','ftp://localhost'])assert.throws(()=>new EnvVaultClient({url,token}),EnvVaultError);assert.throws(()=>new EnvVaultClient({url:'https://example.com',token:'bad'}));});
test('does not follow redirects or surface server bodies',async()=>{let calls=0;await serve((req,res)=>{calls++;res.writeHead(302,{Location:'/leak'});res.end(token);},async url=>{await assert.rejects(new EnvVaultClient({url,token}).getSecrets(),error=>error instanceof EnvVaultError&&!error.message.includes(token));assert.equal(calls,1);});});
test('rejects malformed and duplicate secret data',async()=>serve((req,res)=>res.end(JSON.stringify({secrets:[{name:'A',value:'a'},{name:'A',value:'b'}]})),async url=>{await assert.rejects(new EnvVaultClient({url,token}).getSecrets(),EnvVaultError);}));
test('HTTP errors expose only status',async()=>serve((req,res)=>{res.writeHead(401);res.end(token);},async url=>{await assert.rejects(new EnvVaultClient({url,token}).getSecrets(),error=>error.status===401&&!error.message.includes(token));}));
