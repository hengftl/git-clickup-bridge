import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { UsersController } from './users.controller';
import { GitHubOAuthService } from './github-oauth.service';

@Module({
  controllers: [AuthController, UsersController],
  providers: [GitHubOAuthService],
  exports: [GitHubOAuthService],
})
export class AuthModule {}
