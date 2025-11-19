import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

// Provider para LocalStack
const localstack = new aws.Provider("localstack", {
    accessKey: "test",
    secretKey: "test",
    region: "us-east-1",
    s3UsePathStyle: true,
    endpoints: [
        { s3: "http://localhost:4566" },
        { sns: "http://localhost:4566" },
        { sqs: "http://localhost:4566" },
    ],
    skipCredentialsValidation: true,
    skipMetadataApiCheck: true,
    skipRequestingAccountId: true,
});

// S3 Bucket
const demoBucket = new aws.s3.Bucket("demo-bucket", {
    bucket: "demo-bucket",
}, { provider: localstack });

// SNS Topics
const fileEventsTopic = new aws.sns.Topic("file-events-topic", {
    name: "file-events-topic",
}, { provider: localstack });

const workerEventsTopic = new aws.sns.Topic("worker-events-topic", {
    name: "worker-events-topic",
}, { provider: localstack });

// SQS Dead Letter Queues
const fileEventsDlq = new aws.sqs.Queue("file-events-dlq", {
    name: "file-events-dlq",
}, { provider: localstack });

const workerEventsDlq = new aws.sqs.Queue("worker-events-dlq", {
    name: "worker-events-dlq",
}, { provider: localstack });

// SQS Queues con DLQ y redrive policy
const fileEventsQueue = new aws.sqs.Queue("file-events-queue", {
    name: "file-events-queue",
    redrivePolicy: pulumi.interpolate`{"deadLetterTargetArn":"${fileEventsDlq.arn}","maxReceiveCount":3}`,
    receiveWaitTimeSeconds: 20,
}, { provider: localstack });

const workerEventsQueue = new aws.sqs.Queue("worker-events-queue", {
    name: "worker-events-queue",
    redrivePolicy: pulumi.interpolate`{"deadLetterTargetArn":"${workerEventsDlq.arn}","maxReceiveCount":3}`,
    receiveWaitTimeSeconds: 20,
}, { provider: localstack });

// Policy para permitir que SNS publique en SQS (DEBE crearse ANTES de las suscripciones)
const fileEventsQueuePolicy = new aws.sqs.QueuePolicy("file-events-queue-policy", {
    queueUrl: fileEventsQueue.url,
    policy: pulumi.interpolate`{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": "*",
      "Action": "sqs:SendMessage",
      "Resource": "${fileEventsQueue.arn}",
      "Condition": {
        "ArnEquals": {
          "aws:SourceArn": "${fileEventsTopic.arn}"
        }
      }
    }
  ]
}`,
}, { provider: localstack, dependsOn: [fileEventsQueue, fileEventsTopic] });

const workerEventsQueuePolicy = new aws.sqs.QueuePolicy("worker-events-queue-policy", {
    queueUrl: workerEventsQueue.url,
    policy: pulumi.interpolate`{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": "*",
      "Action": "sqs:SendMessage",
      "Resource": "${workerEventsQueue.arn}",
      "Condition": {
        "ArnEquals": {
          "aws:SourceArn": "${workerEventsTopic.arn}"
        }
      }
    }
  ]
}`,
}, { provider: localstack, dependsOn: [workerEventsQueue, workerEventsTopic] });

// SNS Topic Subscriptions (SQS suscrito a SNS) - DESPUÉS de las políticas
const fileEventsSubscription = new aws.sns.TopicSubscription("file-events-subscription", {
    topic: fileEventsTopic.arn,
    protocol: "sqs",
    endpoint: fileEventsQueue.arn,
    rawMessageDelivery: true,
}, { provider: localstack, dependsOn: [fileEventsQueuePolicy, fileEventsQueue, fileEventsTopic] });

const workerEventsSubscription = new aws.sns.TopicSubscription("worker-events-subscription", {
    topic: workerEventsTopic.arn,
    protocol: "sqs",
    endpoint: workerEventsQueue.arn,
    rawMessageDelivery: true,
}, { provider: localstack, dependsOn: [workerEventsQueuePolicy, workerEventsQueue, workerEventsTopic] });

// S3 Bucket Notification (SNS cuando se sube archivo)
const bucketNotification = new aws.s3.BucketNotification("bucket-notification", {
    bucket: demoBucket.id,
    topics: [{
        topicArn: fileEventsTopic.arn,
        events: ["s3:ObjectCreated:*"],
    }],
}, { provider: localstack, dependsOn: [demoBucket, fileEventsTopic] });

// Outputs
export const bucketName = demoBucket.id;
export const fileEventsTopicArn = fileEventsTopic.arn;
export const fileEventsQueueUrl = fileEventsQueue.url;
export const workerEventsTopicArn = workerEventsTopic.arn;
export const workerEventsQueueUrl = workerEventsQueue.url;
export const fileEventsDlqUrl = fileEventsDlq.url;
export const workerEventsDlqUrl = workerEventsDlq.url;

