import { Injectable, UnauthorizedException, BadRequestException, InternalServerErrorException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { VaultConfig } from '../common/config';
import { audit, environmentAccess, lockProject } from '../common/access';
import { createSessionToken, sha256 } from '../common/crypto';
import { DatabaseRateLimiter } from '../common/db-rate-limit';
import { TokenDto } from './tokens.dto';
import { isExpired } from '../common/lifecycle';
const meta={id:true,label:true,createdAt:true,expiresAt:true,lastUsedAt:true} as const;
@Injectable()
export class TokensService {
  constructor(private readonly db:PrismaService,private readonly config:VaultConfig,private readonly limiter:DatabaseRateLimiter){}
  list(userId:string,env:string){return this.db.$transaction(async tx=>{await environmentAccess(tx,userId,env,'manage');return tx.serviceToken.findMany({where:{environmentId:env},select:meta,orderBy:{createdAt:'desc'}});});}
  create(userId:string,env:string,dto:TokenDto){return this.db.$transaction(async tx=>{
    const e=await environmentAccess(tx,userId,env,'manage');const {token,tokenHash}=createSessionToken();const expiresAt=new Date(Date.now()+dto.days*86400000);
    const result=await tx.serviceToken.create({data:{environmentId:env,label:dto.label.trim(),tokenHash,expiresAt},select:meta});await audit(tx,e.projectId,userId,'token.created',result.id);return {...result,token};
  });}
  async revoke(userId:string,env:string,id:string){await this.db.$transaction(async tx=>{const e=await environmentAccess(tx,userId,env,'manage');await tx.serviceToken.delete({where:{id,environmentId:env}});await audit(tx,e.projectId,userId,'token.revoked',id);});}
  async export(authorization:string|undefined){
    const token=authorization?.match(/^Bearer ([0-9a-f]{64})$/)?.[1];if(!token)throw new UnauthorizedException('A valid service token is required.');
    await this.limiter.check('service-export',token,1200,120,60);
    const tokenHash=sha256(token);const candidate=await this.db.serviceToken.findUnique({where:{tokenHash},select:{environment:{select:{projectId:true}}}});if(!candidate)throw new UnauthorizedException('Invalid or expired service token.');
    return this.db.$transaction(async tx=>{
      await lockProject(tx,candidate.environment.projectId);
      const stored=await tx.serviceToken.findUnique({where:{tokenHash},include:{environment:{select:{projectId:true}}}});
      if(!stored||stored.expiresAt<=new Date()||stored.environment.projectId!==candidate.environment.projectId)throw new UnauthorizedException('Invalid or expired service token.');
      const records=await tx.secret.findMany({where:{environmentId:stored.environmentId},orderBy:{name:'asc'},take:501});
      if(records.length>500)throw new BadRequestException('CLI export supports up to 500 secrets per environment.');
      const now=new Date();
      if(records.some(record=>isExpired(record.expiresAt,now)))throw new ConflictException('Environment contains an expired secret. Renew or remove it before exporting.');
      let secrets:{name:string;value:string}[];try{secrets=records.map(r=>({name:r.name,value:this.config.keyring.decrypt(r,r)}));}catch{throw new InternalServerErrorException('Unable to decrypt the environment.');}
      if(Buffer.byteLength(JSON.stringify({secrets}),'utf8')>12*1024*1024)throw new BadRequestException('CLI export exceeds the 12 MiB response limit.');
      await tx.serviceToken.update({where:{id:stored.id},data:{lastUsedAt:now}});
      await audit(tx,stored.environment.projectId,`token:${stored.id}`,'environment.exported',stored.environmentId);return {secrets};
    });
  }
}
