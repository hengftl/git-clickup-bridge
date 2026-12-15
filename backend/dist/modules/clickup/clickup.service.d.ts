import { PrismaService } from '../../database/prisma.service';
export interface ClickUpTaskPayload {
    name: string;
    description: string;
    priority?: number;
    status?: string;
    tags?: string[];
}
export declare class ClickUpService {
    private readonly prisma;
    private readonly logger;
    private readonly baseUrl;
    constructor(prisma: PrismaService);
    getApiToken(): Promise<string>;
    private request;
    verifyAuth(): Promise<{
        authenticated: boolean;
        user?: any;
    }>;
    getWorkspaces(): Promise<any[]>;
    getSpaces(teamId: string): Promise<any[]>;
    getFolders(spaceId: string): Promise<any[]>;
    getFolderlessLists(spaceId: string): Promise<any[]>;
    getListsInFolder(folderId: string): Promise<any[]>;
    createTask(listId: string, payload: ClickUpTaskPayload): Promise<any>;
    updateTask(taskId: string, payload: Partial<ClickUpTaskPayload>): Promise<any>;
    addComment(taskId: string, commentText: string): Promise<any>;
    getTasksInList(listId: string): Promise<{
        id: any;
        title: any;
        status: any;
        url: any;
    }[]>;
}
