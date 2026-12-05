// Offline operation: stop every API writer, take an encrypted backup, and retain old keys.
import { PrismaClient } from '@prisma/client';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const { Keyring }=require('../apps/api/dist/common/crypto.js');
const mode=process.argv[2];
if(!process.env.DATABASE_URL||!['--check','--apply'].includes(mode)||process.argv.length!==3){console.error('Usage: npm run rekey -- --check | --apply\nBuild the API, configure keyring and DATABASE_URL, stop all API writers and back up first.');process.exit(2);}
const db=new PrismaClient();
try{
  const ring=new Keyring(process.env.ENVVAULT_MASTER_KEY??'',process.env.ENVVAULT_EXTRA_KEYS||'{}',process.env.ENVVAULT_ACTIVE_KEY_VERSION||'1');
  if(mode==='--apply'&&ring.activeVersion===1)throw new Error('Choose a new active key');
  let checked=0,rewritten=0;
  // One transaction holds a global advisory lock for the check/migration. A failure rolls back every record.
  await db.$transaction(async tx=>{
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(238194736)`;
    let cursor;
    for(;;){
      const records=await tx.secret.findMany({orderBy:{id:'asc'},take:100,...(cursor?{cursor:{id:cursor},skip:1}:{})});
      if(!records.length)break;
      for(const record of records){
        const value=ring.decrypt(record,record);checked++;
        if(mode==='--apply'&&record.keyVersion!==ring.activeVersion){await tx.secret.update({where:{id:record.id},data:{...ring.encrypt(record,value),updatedAt:record.updatedAt}});rewritten++;}
        let revision;
        for(;;){
          const versions=await tx.secretVersion.findMany({where:{secretId:record.id,...(revision===undefined?{}:{revision:{gt:revision}})},orderBy:{revision:'asc'},take:100});
          if(!versions.length)break;
          for(const version of versions){const previous=ring.decrypt(record,version);checked++;if(mode==='--apply'&&version.keyVersion!==ring.activeVersion){await tx.secretVersion.update({where:{secretId_revision:{secretId:record.id,revision:version.revision}},data:ring.encrypt(record,previous)});rewritten++;}}
          revision=versions.at(-1).revision;
        }
      }
      cursor=records.at(-1).id;
    }
  },{maxWait:10000,timeout:900000});
  console.log(`Verified ${checked} encrypted records; rewritten ${rewritten}. Active key version ${ring.activeVersion}.`);
}catch{console.error('Key migration failed; transaction rolled back. Verify keys, database access and maintenance window.');process.exitCode=1;}
finally{await db.$disconnect();}
