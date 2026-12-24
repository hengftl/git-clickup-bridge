import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseEnumPipe,
  Put,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Matches } from 'class-validator';
import { AIKeyProvider, Role } from '@prisma/client';
import { MinRole } from '../../common/security/roles';
import { AIKeysService } from './ai-keys.service';

export class SaveAIKeyDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(/^[\x21-\x7e]{20,512}$/, { message: "That doesn't look like an API key." })
  apiKey!: string;
}

/** AI keys belong to a person, not to the API token. */
function requireUserId(req: any): string {
  const userId = req.auth?.userId;
  if (!userId) throw new BadRequestException('Sign in with GitHub to manage your AI keys.');
  return userId;
}

@ApiTags('Settings')
@Controller('settings/ai-keys')
export class AIKeysController {
  constructor(private readonly aiKeys: AIKeysService) {}

  @Get()
  @ApiOperation({ summary: 'My saved AI keys (never the keys themselves)' })
  list(@Req() req: any) {
    return this.aiKeys.listForUser(requireUserId(req));
  }

  @MinRole(Role.DEVELOPER)
  @Put(':provider')
  @ApiOperation({ summary: 'Save my own AI key, used for the repositories I added' })
  save(
    @Param('provider', new ParseEnumPipe(AIKeyProvider)) provider: AIKeyProvider,
    @Body() body: SaveAIKeyDto,
    @Req() req: any,
  ) {
    return this.aiKeys.save(requireUserId(req), provider, body.apiKey);
  }

  @MinRole(Role.VIEWER)
  @Delete(':provider')
  @ApiOperation({ summary: 'Remove my own AI key' })
  remove(
    @Param('provider', new ParseEnumPipe(AIKeyProvider)) provider: AIKeyProvider,
    @Req() req: any,
  ) {
    return this.aiKeys.remove(requireUserId(req), provider);
  }
}
