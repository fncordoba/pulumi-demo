import { Module } from '@nestjs/common';
import { NotifierController } from './notifier.controller';
import { SqsConsumerService } from './sqs-consumer.service';

@Module({
  imports: [],
  controllers: [NotifierController],
  providers: [SqsConsumerService],
})
export class AppModule {}
