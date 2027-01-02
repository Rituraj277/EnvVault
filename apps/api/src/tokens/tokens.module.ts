import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { TokensController, CliController } from './tokens.controller';
import { TokensService } from './tokens.service';
@Module({imports:[AuthModule],controllers:[TokensController,CliController],providers:[TokensService]})
export class TokensModule {}
