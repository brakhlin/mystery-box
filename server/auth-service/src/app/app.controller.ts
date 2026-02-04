import { Body, Controller, Get, Post } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Post('/v1/auth/register')
  register(@Body() body: { email: string; password: string }) {
    return this.appService.register(body.email, body.password);
  }

  @Post('/v1/auth/login')
  login(@Body() body: { email: string; password: string }) {
    return this.appService.login(body.email, body.password);
  }

  @Post('/v1/auth/refresh')
  refresh() {
    return this.appService.refresh();
  }

  @Post('/v1/auth/logout')
  logout() {
    return { ok: true };
  }

  @Get('/v1/auth/me')
  me() {
    return this.appService.me();
  }

  @Get('/.well-known/jwks.json')
  jwks() {
    return this.appService.jwks();
  }
}
