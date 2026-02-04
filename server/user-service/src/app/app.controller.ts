import { Body, Controller, Get, Headers, Patch } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get('/v1/users/me')
  me(@Headers('x-credential-id') credentialId?: string) {
    return this.appService.getMe(credentialId);
  }

  @Patch('/v1/users/me')
  updateMe(
    @Headers('x-credential-id') credentialId: string | undefined,
    @Body() body: { name?: string; avatarUrl?: string; preferences?: Record<string, unknown> },
  ) {
    return this.appService.updateMe(credentialId, body);
  }
}
