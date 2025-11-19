import { Controller, OnModuleInit } from '@nestjs/common';
import { WorkerService } from './worker.service';
import { SqsConsumerService } from './sqs-consumer.service';
import * as AWS from 'aws-sdk';

@Controller()
export class WorkerController implements OnModuleInit {
  constructor(
    private readonly workerService: WorkerService,
    private readonly sqsConsumer: SqsConsumerService,
  ) {}

  onModuleInit() {
    // Configurar el handler de mensajes
    this.sqsConsumer.setMessageHandler(async (message: AWS.SQS.Message) => {
      await this.handleMessage(message);
    });
  }

  async handleMessage(message: AWS.SQS.Message) {
    await this.workerService.processFileEvent(message.Body);
  }
}
