import { ClickUpService } from './clickup.service';
import { PrismaService } from '../../database/prisma.service';
export declare class ClickUpController {
    private readonly clickUpService;
    private readonly prisma;
    constructor(clickUpService: ClickUpService, prisma: PrismaService);
    verify(): Promise<{
        authenticated: boolean;
        user?: any;
    }>;
    saveToken(token: string): Promise<{
        success: boolean;
        message: string;
    }>;
    getWorkspaces(): Promise<any[]>;
    getSpaces(workspaceId: string): Promise<any[]>;
    getFolders(spaceId: string): Promise<any[]>;
    getListsInFolder(folderId: string): Promise<any[]>;
    getFolderlessLists(spaceId: string): Promise<any[]>;
    getTasksInList(listId: string): Promise<{
        id: any;
        title: any;
        status: any;
        url: any;
    }[]>;
}
