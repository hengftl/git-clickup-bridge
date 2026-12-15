import { PrismaService } from '../../database/prisma.service';
export declare class SettingsController {
    private readonly prisma;
    constructor(prisma: PrismaService);
    getSettings(): Promise<{
        ai: {
            provider: string;
            model: string;
            hasApiKey: boolean;
            baseURL: string;
        };
        clickup: {
            isConfigured: boolean;
            source: string;
        };
        system: {
            appVersion: string;
            environment: string;
        };
    }>;
}
