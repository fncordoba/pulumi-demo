import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import * as AWS from 'aws-sdk';

@Injectable()
export class SqsConsumerService implements OnModuleInit, OnModuleDestroy {
  private sqs: AWS.SQS;
  private queueUrl: string;
  private pollingInterval: NodeJS.Timeout | null = null;
  private isPolling = false;

  constructor() {
    const endpoint = process.env.AWS_ENDPOINT || 'http://localstack:4566';
    this.queueUrl = process.env.FILE_EVENTS_QUEUE_URL || 'http://localstack:4566/000000000000/file-events-queue';

    this.sqs = new AWS.SQS({
      endpoint: endpoint,
      region: 'us-east-1',
      accessKeyId: 'test',
      secretAccessKey: 'test',
    });
  }

  onModuleInit() {
    console.log('🔄 Starting SQS polling...');
    this.startPolling();
  }

  onModuleDestroy() {
    this.stopPolling();
  }

  private startPolling() {
    if (this.isPolling) return;
    this.isPolling = true;

    const poll = async () => {
      try {
        const result = await this.sqs.receiveMessage({
          QueueUrl: this.queueUrl,
          MaxNumberOfMessages: 1,
          WaitTimeSeconds: 20,
          VisibilityTimeout: 30,
        }).promise();

        if (result.Messages && result.Messages.length > 0) {
          for (const message of result.Messages) {
            await this.handleMessage(message);
          }
        }
      } catch (error) {
        console.error('❌ Error polling SQS:', error);
      }

      if (this.isPolling) {
        // Continuar polling
        setTimeout(poll, 1000);
      }
    };

    poll();
  }

  private stopPolling() {
    this.isPolling = false;
    if (this.pollingInterval) {
      clearInterval(this.pollingInterval);
    }
  }

  private async handleMessage(message: AWS.SQS.Message) {
    try {
      console.log(`📨 Received message from SQS:`, message.Body);
      
      // Emitir evento para que WorkerController lo procese
      if (this.onMessage) {
        await this.onMessage(message);
      }

      // Eliminar mensaje de la queue
      await this.sqs.deleteMessage({
        QueueUrl: this.queueUrl,
        ReceiptHandle: message.ReceiptHandle!,
      }).promise();

      console.log('✅ Message processed and deleted from queue');
    } catch (error) {
      console.error('❌ Error processing message:', error);
    }
  }

  private onMessage: ((message: AWS.SQS.Message) => Promise<void>) | null = null;

  setMessageHandler(handler: (message: AWS.SQS.Message) => Promise<void>) {
    this.onMessage = handler;
  }
}

