import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from './public.decorator';
import { safeCompareStrings } from './crypto.util';

@Injectable()
export class ApiAuthGuard implements CanActivate {
  private readonly logger = new Logger(ApiAuthGuard.name);
  private warnedUnprotected = false;

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const expectedToken = process.env.API_AUTH_TOKEN?.trim();
    if (!expectedToken) {
      if (!this.warnedUnprotected) {
        this.warnedUnprotected = true;
        this.logger.warn(
          'API_AUTH_TOKEN is not set. Management API endpoints are currently accessible without authentication. Set API_AUTH_TOKEN in production.',
        );
      }
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const authHeader: string | undefined = request.headers?.authorization;
    const apiKeyHeader: string | undefined = request.headers?.['x-api-key'];

    let providedToken = '';
    if (authHeader?.startsWith('Bearer ')) {
      providedToken = authHeader.slice(7).trim();
    } else if (typeof apiKeyHeader === 'string') {
      providedToken = apiKeyHeader.trim();
    }

    if (!providedToken || !safeCompareStrings(providedToken, expectedToken)) {
      throw new UnauthorizedException('Valid API authentication token is required.');
    }

    return true;
  }
}
