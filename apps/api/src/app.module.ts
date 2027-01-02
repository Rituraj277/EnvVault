import { Controller, Get, Module, ServiceUnavailableException } from '@nestjs/common';
import { CommonModule } from './common/common.module';
import { PrismaService } from './common/prisma.service';
import { AuthModule } from './auth/auth.module';
import { ProjectsModule } from './projects/projects.module';
import { SecretsModule } from './secrets/secrets.module';
import { TeamModule } from './teams/team.module';
import { TokensModule } from './tokens/tokens.module';

@Controller('health')
class HealthController {
  constructor(private readonly db: PrismaService) {}
  @Get() async health() {
    try { await this.db.$queryRaw`SELECT 1`; return { status: 'ok', version: '4.0.0' }; }
    catch { throw new ServiceUnavailableException('Database unavailable.'); }
  }
}
@Module({ imports: [CommonModule, AuthModule, ProjectsModule, SecretsModule, TeamModule, TokensModule], controllers: [HealthController] })
export class AppModule {}
