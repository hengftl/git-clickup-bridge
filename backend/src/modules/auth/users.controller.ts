import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Patch, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { Role } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { MinRole } from '../../common/security/roles';

export class UpdateUserRoleDto {
  @IsEnum(Role)
  role!: Role;
}

const USER_PUBLIC_SELECT = {
  id: true,
  githubLogin: true,
  name: true,
  email: true,
  avatarUrl: true,
  role: true,
  lastLoginAt: true,
  createdAt: true,
};

@ApiTags('Users')
@Controller('users')
export class UsersController {
  constructor(private readonly prisma: PrismaService) {}

  @MinRole(Role.ADMIN)
  @Get()
  @ApiOperation({ summary: 'List registered users (admin)' })
  list() {
    return this.prisma.user.findMany({ select: USER_PUBLIC_SELECT, orderBy: { createdAt: 'asc' } });
  }

  @MinRole(Role.ADMIN)
  @Patch(':id/role')
  @ApiOperation({ summary: "Change a user's role (admin)" })
  async updateRole(@Param('id') id: string, @Body() body: UpdateUserRoleDto, @Req() req: any) {
    const actor = req.auth;
    if (actor?.userId === id) {
      throw new BadRequestException("You can't change your own role. Ask another admin.");
    }

    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target) throw new NotFoundException('User not found');

    const updated = await this.prisma.user.update({
      where: { id },
      data: { role: body.role },
      select: USER_PUBLIC_SELECT,
    });

    await this.prisma.auditLog.create({
      data: {
        userId: actor?.userId ?? null,
        action: 'USER_ROLE_CHANGED',
        entityType: 'User',
        entityId: id,
        details: {
          githubLogin: target.githubLogin,
          from: target.role,
          to: body.role,
          by: actor?.githubLogin || actor?.kind || 'unknown',
        },
      },
    });
    return updated;
  }
}
