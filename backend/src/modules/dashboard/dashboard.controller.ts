import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PrismaService } from '../../database/prisma.service';

@ApiTags('Dashboard')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly prisma: PrismaService) {}

  @ApiOperation({ summary: 'Get aggregated dashboard metrics and summary' })
  @Get('stats')
  async getStats() {
    const [
      totalRepositories,
      totalCommits,
      totalTasksCreated,
      totalTasksUpdated,
      pendingReview,
      failedSyncs,
    ] = await Promise.all([
      this.prisma.repository.count({ where: { isActive: true } }),
      this.prisma.commit.count(),
      this.prisma.taskSuggestion.count({ where: { status: 'SYNCED', action: 'CREATE_TASK' } }),
      this.prisma.taskSuggestion.count({ where: { status: 'SYNCED', action: 'UPDATE_TASK' } }),
      this.prisma.taskSuggestion.count({ where: { status: 'PENDING_REVIEW' } }),
      this.prisma.syncLog.count({ where: { status: 'FAILED' } }),
    ]);

    const recentActivities = await this.prisma.commit.findMany({
      take: 6,
      orderBy: { createdAt: 'desc' },
      include: {
        repository: {
          select: { id: true, fullName: true, name: true, owner: true, isActive: true },
        },
        suggestions: true,
      },
    });

    const recentTasks = await this.prisma.clickUpTask.findMany({
      take: 6,
      orderBy: { createdAt: 'desc' },
      include: {
        repository: {
          select: { id: true, fullName: true, name: true, owner: true, isActive: true },
        },
      },
    });

    return {
      overview: {
        totalRepositories,
        totalCommits,
        totalTasksCreated,
        totalTasksUpdated,
        pendingReview,
        failedSyncs,
      },
      recentActivities,
      recentTasks,
    };
  }

  @ApiOperation({ summary: 'Get activity charts data' })
  @Get('charts')
  async getCharts() {
    // Generate 7-day commit & sync distribution
    const days: Array<{ date: string; commits: number; tasks: number }> = [];
    const now = new Date();

    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dayStr = d.toISOString().split('T')[0];
      
      const start = new Date(`${dayStr}T00:00:00.000Z`);
      const end = new Date(`${dayStr}T23:59:59.999Z`);

      const [commits, tasks] = await Promise.all([
        this.prisma.commit.count({
          where: { createdAt: { gte: start, lte: end } },
        }),
        this.prisma.taskSuggestion.count({
          where: { status: 'SYNCED', createdAt: { gte: start, lte: end } },
        }),
      ]);

      days.push({
        date: dayStr,
        commits,
        tasks,
      });
    }

    return days;
  }
}
