import { Controller, Get, Post, Body, Param, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { ClickUpService } from './clickup.service';
import { PrismaService } from '../../database/prisma.service';
import { encryptSecret } from '../../common/security/crypto.util';
import { SaveClickUpTokenDto } from './dto/clickup.dto';

@ApiTags('ClickUp')
@Controller('clickup')
export class ClickUpController {
  constructor(
    private readonly clickUpService: ClickUpService,
    private readonly prisma: PrismaService,
  ) {}

  @ApiOperation({ summary: 'Verify ClickUp authentication status' })
  @Get('verify')
  async verify() {
    return this.clickUpService.verifyAuth();
  }

  @ApiOperation({ summary: 'Save ClickUp API Personal Token' })
  @Post('token')
  async saveToken(@Body() body: SaveClickUpTokenDto) {
    const token = body.token?.trim();
    if (!token) {
      throw new BadRequestException('ClickUp API token is required.');
    }
    const encrypted = encryptSecret(token);
    await this.prisma.integration.upsert({
      where: { provider: 'clickup' },
      create: { provider: 'clickup', encryptedKey: encrypted, isActive: true },
      update: { encryptedKey: encrypted, isActive: true },
    });
    return { success: true, message: 'ClickUp token securely stored.' };
  }

  @ApiOperation({ summary: 'List available Workspaces (Teams)' })
  @Get('workspaces')
  async getWorkspaces() {
    return this.clickUpService.getWorkspaces();
  }

  @ApiOperation({ summary: 'List Spaces in Workspace' })
  @Get('workspaces/:workspaceId/spaces')
  async getSpaces(@Param('workspaceId') workspaceId: string) {
    return this.clickUpService.getSpaces(workspaceId);
  }

  @ApiOperation({ summary: 'List Folders in Space' })
  @Get('spaces/:spaceId/folders')
  async getFolders(@Param('spaceId') spaceId: string) {
    return this.clickUpService.getFolders(spaceId);
  }

  @ApiOperation({ summary: 'List Lists in Folder' })
  @Get('folders/:folderId/lists')
  async getListsInFolder(@Param('folderId') folderId: string) {
    return this.clickUpService.getListsInFolder(folderId);
  }

  @ApiOperation({ summary: 'List Folderless Lists in Space' })
  @Get('spaces/:spaceId/lists')
  async getFolderlessLists(@Param('spaceId') spaceId: string) {
    return this.clickUpService.getFolderlessLists(spaceId);
  }

  @ApiOperation({ summary: 'List active tasks in list' })
  @Get('lists/:listId/tasks')
  async getTasksInList(@Param('listId') listId: string) {
    return this.clickUpService.getTasksInList(listId);
  }
}
