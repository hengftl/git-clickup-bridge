import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class SaveClickUpTokenDto {
  @ApiProperty({ example: 'pk_00000000_YOUR_TOKEN' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  token: string;
}
