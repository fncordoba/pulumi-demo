import { Module } from '@nestjs/common';
import { WorkerController } from './worker.controller';
import { WorkerService } from './worker.service';
import { PrismaService } from './prisma.service';
import { SnsService } from './sns.service';
import { SqsConsumerService } from './sqs-consumer.service';

@Module({
  imports: [],
  controllers: [WorkerController],
  providers: [WorkerService, PrismaService, SnsService, SqsConsumerService],
})
export class AppModule {}
