import { Controller, Post, Body } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Post('simulate-upload')
  async simulateUpload(@Body() body: { fileName: string }) {
    return await this.appService.processS3Event(body.fileName);
  }

  @Post('s3/event')
  async handleS3Event(@Body() body: any) {
    // En LocalStack, los eventos S3 pueden llegar aquí
    // Por simplicidad, extraemos el fileName del evento
    const fileName = body.Records?.[0]?.s3?.object?.key || 'unknown';
    return await this.appService.processS3Event(fileName);
  }
}

