import { Module } from '@nestjs/common';
import { RepositoriesController } from './repositories.controller';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule],
  controllers: [RepositoriesController],
})
export class RepositoriesModule {}
