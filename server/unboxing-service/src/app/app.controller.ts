import { Body, Controller, Get, Post } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get('/v1/provably-fair/status')
  status() {
    return this.appService.status();
  }

  @Post('/v1/provably-fair/client-seed')
  setSeed(@Body() body: { userId: string; clientSeed: string }) {
    return this.appService.setClientSeed(body.userId, body.clientSeed);
  }

  @Post('/v1/provably-fair/rotate')
  rotate() {
    return this.appService.rotateSeed();
  }

  @Post('/v1/unbox')
  unbox(@Body() body: { userId: string; boxId: string; referenceId: string }) {
    return this.appService.unbox(body.userId, body.boxId, body.referenceId);
  }
}
