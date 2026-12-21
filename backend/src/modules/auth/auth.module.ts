import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { UsersController } from './users.controller';
import { GitHubAccountsController } from './github-accounts.controller';
import { GitHubOAuthService } from './github-oauth.service';
import { GitHubAccountsService } from './github-accounts.service';

@Module({
  controllers: [AuthController, UsersController, GitHubAccountsController],
  providers: [GitHubOAuthService, GitHubAccountsService],
  exports: [GitHubOAuthService, GitHubAccountsService],
})
export class AuthModule {}
