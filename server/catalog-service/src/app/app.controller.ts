import { Controller, Get, Param } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get('/v1/boxes')
  listBoxes() {
    return this.appService.listBoxes();
  }

  @Get('/v1/boxes/:boxId')
  getBox(@Param('boxId') boxId: string) {
    return this.appService.getBox(boxId);
  }

  @Get('/v1/boxes/:boxId/odds')
  getOdds(@Param('boxId') boxId: string) {
    return this.appService.getOdds(boxId);
  }

  @Get('/v1/odds-snapshots/:id')
  getSnapshot(@Param('id') id: string) {
    return this.appService.getSnapshot(id);
  }
}
