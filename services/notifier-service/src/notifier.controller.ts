import { Controller, OnModuleInit } from '@nestjs/common';
import { SqsConsumerService } from './sqs-consumer.service';
import * as AWS from 'aws-sdk';

@Controller()
export class NotifierController implements OnModuleInit {
  constructor(private readonly sqsConsumer: SqsConsumerService) {}

  onModuleInit() {
    this.sqsConsumer.setMessageHandler(async (message: AWS.SQS.Message) => {
      await this.handleMessage(message);
    });
  }

  async handleMessage(message: AWS.SQS.Message) {
    try {
      const event = typeof message.Body === 'string' ? JSON.parse(message.Body) : message.Body;
      
      if (event.eventType === 'WORKER_DONE') {
        console.log(`[Notifier] ✅ Worker terminó de procesar el archivo ${event.fileName} (id=${event.id})`);
      } else {
        console.log(`[Notifier] 📨 Received event:`, event);
      }
    } catch (error) {
      console.error(`[Notifier] ❌ Error processing message:`, error);
    }
  }
}
