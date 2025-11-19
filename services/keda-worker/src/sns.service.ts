import { Injectable } from '@nestjs/common';
import * as AWS from 'aws-sdk';

@Injectable()
export class SnsService {
  private sns: AWS.SNS;

  constructor() {
    const endpoint = process.env.AWS_ENDPOINT || 'http://localstack:4566';
    
    this.sns = new AWS.SNS({
      endpoint: endpoint,
      region: 'us-east-1',
      accessKeyId: 'test',
      secretAccessKey: 'test',
    });
  }

  async publishToWorkerEventsTopic(message: any): Promise<void> {
    const topicArn = process.env.WORKER_EVENTS_TOPIC_ARN;
    
    if (!topicArn) {
      throw new Error('WORKER_EVENTS_TOPIC_ARN not configured');
    }

    await this.sns.publish({
      TopicArn: topicArn,
      Message: JSON.stringify(message),
      MessageAttributes: {
        eventType: {
          DataType: 'String',
          StringValue: message.eventType,
        },
      },
    }).promise();

    console.log(`📤 Published to worker-events-topic:`, message);
  }
}

