import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Post('/v1/assets/wallet/reservations')
  reserve(@Body() body: { userId: string; amountCents: number; currency: string; referenceId: string }) {
    return this.appService.reserve(body);
  }

  @Post('/v1/assets/wallet/reservations/:id/capture')
  capture(@Param('id') id: string, @Body() body: { referenceId: string }) {
    return this.appService.capture(id, body.referenceId);
  }

  @Post('/v1/assets/wallet/reservations/:id/cancel')
  cancel(@Param('id') id: string, @Body() body: { referenceId: string }) {
    return this.appService.cancel(id, body.referenceId);
  }

  @Post('/v1/assets/wallet/credit')
  credit(@Body() body: { userId: string; amountCents: number; currency: string; referenceId: string }) {
    return this.appService.credit(body);
  }

  @Post('/v1/assets/wallet/debit')
  debit(@Body() body: { userId: string; amountCents: number; currency: string; referenceId: string }) {
    return this.appService.debit(body);
  }

  @Post('/v1/assets/credit')
  creditInventory(@Body() body: { userId: string; itemId: string; sellValueCents: number; currency: string; referenceId: string }) {
    return this.appService.creditInventory(body);
  }

  @Get('/v1/assets')
  listAssets(@Query('userId') userId: string) {
    return this.appService.listInventory(userId);
  }

  @Get('/v1/assets/wallet/balance')
  getBalance(@Query('userId') userId: string) {
    return this.appService.getBalance(userId);
  }
}
