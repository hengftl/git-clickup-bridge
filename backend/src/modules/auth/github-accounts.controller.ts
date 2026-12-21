import {
  BadGatewayException,
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { Role } from '@prisma/client';
import { MinRole } from '../../common/security/roles';
import { GitHubAccountsService, GitHubApiError } from './github-accounts.service';
import { GitHubOAuthService } from './github-oauth.service';

export class ConnectRepositoryDto {
  @IsString()
  @Matches(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/, { message: 'fullName must be "owner/repo".' })
  fullName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  targetListId?: string;
}

/** The signed-in GCB user; linked accounts belong to a person, not to the API token. */
function requireUserId(req: any): string {
  const userId = req.auth?.userId;
  if (!userId) {
    throw new BadRequestException('Sign in with GitHub to manage linked GitHub accounts.');
  }
  return userId;
}

/** GitHub errors are upstream failures, not GCB server errors. */
async function upstream<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (err) {
    if (err instanceof GitHubApiError) throw new BadGatewayException(err.message);
    throw err;
  }
}

@ApiTags('GitHub Accounts')
@Controller('github/accounts')
export class GitHubAccountsController {
  constructor(
    private readonly accounts: GitHubAccountsService,
    private readonly oauth: GitHubOAuthService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'My linked GitHub accounts' })
  list(@Req() req: any) {
    return this.accounts.listForUser(requireUserId(req));
  }

  @MinRole(Role.VIEWER)
  @Delete(':id')
  @ApiOperation({ summary: 'Unlink one of my GitHub accounts (not the primary one)' })
  unlink(@Param('id') id: string, @Req() req: any) {
    return this.accounts.unlink(requireUserId(req), id);
  }

  @MinRole(Role.VIEWER)
  @Delete(':id/token')
  @ApiOperation({ summary: "Remove GCB's repository access for one of my GitHub accounts" })
  removeRepoAccess(@Param('id') id: string, @Req() req: any) {
    return this.accounts.removeRepoAccess(requireUserId(req), id);
  }

  @Get(':id/repos')
  @ApiOperation({ summary: 'Repositories this account can see on GitHub' })
  listRepos(@Param('id') id: string, @Req() req: any) {
    return upstream(() => this.accounts.listRepositories(requireUserId(req), id));
  }

  @MinRole(Role.DEVELOPER)
  @Post(':id/repos')
  @ApiOperation({ summary: 'Add a repository to GCB from this account (creates the webhook)' })
  connect(@Param('id') id: string, @Body() body: ConnectRepositoryDto, @Req() req: any) {
    return upstream(() =>
      this.accounts.connectRepository(requireUserId(req), id, body.fullName, {
        targetListId: body.targetListId,
        fallbackBaseUrl: this.oauth.appUrl(req),
      }),
    );
  }
}
