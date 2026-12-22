import { RepositoriesController } from './repositories.controller';

describe('RepositoriesController.findAll', () => {
  const received = new Date('2026-12-20T10:00:00Z');
  let prisma: any;
  let controller: RepositoriesController;

  beforeEach(() => {
    prisma = {
      repository: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'r1', fullName: 'acme/api', webhookSecret: 'encrypted' },
          { id: 'r2', fullName: 'acme/web', webhookSecret: null },
        ]),
      },
      webhookEvent: {
        groupBy: jest.fn().mockResolvedValue([{ repositoryId: 'r1', _max: { createdAt: received } }]),
      },
    };
    controller = new RepositoriesController(prisma, {} as any);
  });

  it('reports the last webhook per repository, without the secret', async () => {
    expect(await controller.findAll()).toEqual([
      { id: 'r1', fullName: 'acme/api', hasWebhookSecret: true, lastWebhookAt: received },
      { id: 'r2', fullName: 'acme/web', hasWebhookSecret: false, lastWebhookAt: null },
    ]);
  });

  it("doesn't count test events sent from the dashboard", async () => {
    await controller.findAll();
    expect(prisma.webhookEvent.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { repositoryId: { in: ['r1', 'r2'] }, NOT: { deliveryId: { startsWith: 'test_' } } },
      }),
    );
  });

  it('skips the lookup when there are no repositories', async () => {
    prisma.repository.findMany.mockResolvedValue([]);
    expect(await controller.findAll()).toEqual([]);
    expect(prisma.webhookEvent.groupBy).not.toHaveBeenCalled();
  });
});
