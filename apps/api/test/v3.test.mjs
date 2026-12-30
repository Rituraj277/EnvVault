import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomBytes,randomUUID} from 'node:crypto';
import {Keyring,encryptSecret,decryptSecret} from '../src/common/crypto.ts';
import {callbackUrl,validSubject} from '../src/sso/oidc-flow.ts';
import {parseDotenv} from '../../web/lib/dotenv.ts';
const key=()=>randomBytes(32).toString('hex');
const context={id:randomUUID(),environmentId:randomUUID(),name:'TOKEN'};
test('keyring reads original ciphertext and writes authenticated V3 version',()=>{const first=key(),second=key();const old=encryptSecret(Buffer.from(first,'hex'),context,'old');const ring=new Keyring(first,JSON.stringify({2:second}),'2');assert.equal(ring.decrypt(context,old),'old');const updated=ring.encrypt(context,'new');assert.equal(updated.keyVersion,2);assert.equal(ring.decrypt(context,updated),'new');assert.throws(()=>ring.decrypt(context,{...updated,keyVersion:1}));assert.throws(()=>new Keyring(first).decrypt(context,updated));});
test('rejects invalid or duplicate keyring versions',()=>{const first=key();for(const extra of ['[]','null','{"1":"'+key()+'"}','{"2":"'+first+'"}','{"02":"'+key()+'"}'])assert.throws(()=>new Keyring(first,extra));assert.throws(()=>new Keyring(first,'{}','2'));});
test('version is bound to AAD even using same key',()=>{const buffer=Buffer.from(key(),'hex');const data=encryptSecret(buffer,context,'private',2);assert.equal(decryptSecret(buffer,context,data),'private');assert.throws(()=>decryptSecret(buffer,context,{...data,keyVersion:3}));});
test('callback URL ignores arbitrary host and path',()=>{assert.equal(callbackUrl('https://vault.example','https://evil.example/?code=abc&state=def').href,'https://vault.example/api/auth/oidc/callback?code=abc&state=def');assert.equal(callbackUrl('https://vault.example','/anything').href,'https://vault.example/api/auth/oidc/callback');});
test('subject is a non-empty bounded ASCII string',()=>{assert.equal(validSubject('account_123'),true);for(const value of [undefined,'','a'.repeat(256),'x\n','é'])assert.equal(validSubject(value),false);});
test('dotenv parser handles comments, quoting, literal expansion and empty values',()=>{assert.deepEqual(parseDotenv('# note\r\nexport A="one\\ntwo"\nB=abc # note\nC=\'x#y\'\nD=${HOME}\nE='),[{name:'A',value:'one\ntwo'},{name:'B',value:'abc'},{name:'C',value:'x#y'},{name:'D',value:'${HOME}'},{name:'E',value:''}]);});
test('dotenv rejects duplicates, syntax errors, multiline and NUL without exposing values',()=>{for(const input of ['A=1\nA=2','bad-name=secret','A="unclosed','A="one\ntwo"','A=x\0','\n# empty'])assert.throws(()=>parseDotenv(input));});

test('retire legacy key only after all records are re-encrypted',()=>{const first=key(),second=key();const ring=new Keyring(first,JSON.stringify({2:second}),'2');const record=ring.encrypt(context,'active');const retired=new Keyring('',JSON.stringify({2:second}),'2');assert.equal(retired.decrypt(context,record),'active');assert.throws(()=>retired.decrypt(context,encryptSecret(Buffer.from(first,'hex'),context,'legacy')));assert.throws(()=>new Keyring('','{}','1'));});
