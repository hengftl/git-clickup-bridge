import { IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class TriggerTestWebhookDto {
  @ApiPropertyOptional({ example: 'owner/repo-name' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  repositoryFullName?: string;
}
