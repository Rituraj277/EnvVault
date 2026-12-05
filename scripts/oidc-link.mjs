// Run with the configured database connection and verified provider subject.
import { PrismaClient } from '@prisma/client';
const [action,email,subject,...rest]=process.argv.slice(2);
const issuer=process.env.ENVVAULT_OIDC_ISSUER;
if(!process.env.DATABASE_URL||!issuer||!email||rest.length||!['link','unlink'].includes(action)||(action==='link'&&!/^[\x21-\x7e]{1,255}$/.test(subject??''))||(action==='unlink'&&subject!==undefined)){
  console.error('Usage: npm run oidc:link -- link <existing-email> <verified-provider-subject>\n       npm run oidc:link -- unlink <existing-email>\nSet DATABASE_URL and ENVVAULT_OIDC_ISSUER.');process.exit(2);
}
const db=new PrismaClient();
try{
  await db.$transaction(async tx=>{
    const user=await tx.user.findUnique({where:{email:email.trim().toLowerCase()}});
    if(!user)throw new Error('Account not found');
    await tx.$queryRaw`SELECT id FROM "User" WHERE id=${user.id}::uuid FOR UPDATE`;
    if(action==='link')await tx.oidcIdentity.create({data:{issuer,subject,userId:user.id}});
    else {await tx.oidcIdentity.deleteMany({where:{issuer,userId:user.id}});await tx.session.deleteMany({where:{userId:user.id}});}
  });
  console.log(action==='link'?'Linked existing account to verified provider subject.':'Unlinked provider identity and revoked local sessions.');
}catch{console.error('Operation failed. Check the account, existing identity binding and database configuration.');process.exitCode=1;}
finally{await db.$disconnect();}
