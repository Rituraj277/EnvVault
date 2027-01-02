import { Body, Controller, Delete, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { SessionGuard } from '../auth/session.guard';
import type { AuthenticatedRequest } from '../common/request';
import { TokensService } from './tokens.service';
import { TokenDto } from './tokens.dto';
const uuid=new ParseUUIDPipe({version:'4'});
@Controller('environments/:environmentId/tokens') @UseGuards(SessionGuard)
export class TokensController {
  constructor(private readonly tokens:TokensService){}
  @Get() list(@Req() r:AuthenticatedRequest,@Param('environmentId',uuid) e:string){return this.tokens.list(r.vaultUser.id,e);}
  @Post() create(@Req() r:AuthenticatedRequest,@Param('environmentId',uuid) e:string,@Body() d:TokenDto){return this.tokens.create(r.vaultUser.id,e,d);}
  @Delete(':id') @HttpCode(204) revoke(@Req() r:AuthenticatedRequest,@Param('environmentId',uuid) e:string,@Param('id',uuid) id:string){return this.tokens.revoke(r.vaultUser.id,e,id);}
}
@Controller('cli')
export class CliController {
  constructor(private readonly tokens:TokensService){}
  @Get('secrets') export(@Headers('authorization') authorization:string|undefined){return this.tokens.export(authorization);}
}
