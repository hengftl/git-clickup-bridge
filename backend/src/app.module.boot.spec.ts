import { Test } from '@nestjs/testing';
import { AppModule } from './app.module';
import { PrismaService } from './database/prisma.service';

/**
 * Resolves the whole dependency graph without a database, so a missing provider or a module
 * import mistake fails here instead of crashing the server on deploy.
 */
describe('AppModule wiring', () => {
  it('resolves every provider and controller', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();
    expect(moduleRef).toBeDefined();
    await moduleRef.close();
  });
});
