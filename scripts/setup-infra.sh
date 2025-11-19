#!/bin/bash

set -e

ENDPOINT="http://localhost:4566"
REGION="us-east-1"

echo "🏗️ Creando infraestructura en LocalStack..."

# Configurar AWS CLI para LocalStack
export AWS_ACCESS_KEY_ID=test
export AWS_SECRET_ACCESS_KEY=test
export AWS_DEFAULT_REGION=$REGION

# S3 Bucket
echo "📦 Creando S3 bucket..."
aws --endpoint-url=$ENDPOINT s3 mb s3://demo-bucket 2>/dev/null || echo "Bucket ya existe"

# SNS Topics
echo "📢 Creando SNS topics..."
FILE_TOPIC_ARN=$(aws --endpoint-url=$ENDPOINT sns create-topic --name file-events-topic --output text --query 'TopicArn' 2>/dev/null || aws --endpoint-url=$ENDPOINT sns list-topics --output text | grep file-events-topic | awk '{print $2}')
WORKER_TOPIC_ARN=$(aws --endpoint-url=$ENDPOINT sns create-topic --name worker-events-topic --output text --query 'TopicArn' 2>/dev/null || aws --endpoint-url=$ENDPOINT sns list-topics --output text | grep worker-events-topic | awk '{print $2}')

echo "  ✅ file-events-topic: $FILE_TOPIC_ARN"
echo "  ✅ worker-events-topic: $WORKER_TOPIC_ARN"

# SQS Dead Letter Queues
echo "💀 Creando DLQs..."
FILE_DLQ_URL=$(aws --endpoint-url=$ENDPOINT sqs create-queue --queue-name file-events-dlq --output text --query 'QueueUrl' 2>/dev/null || aws --endpoint-url=$ENDPOINT sqs get-queue-url --queue-name file-events-dlq --output text --query 'QueueUrl')
WORKER_DLQ_URL=$(aws --endpoint-url=$ENDPOINT sqs create-queue --queue-name worker-events-dlq --output text --query 'QueueUrl' 2>/dev/null || aws --endpoint-url=$ENDPOINT sqs get-queue-url --queue-name worker-events-dlq --output text --query 'QueueUrl')

FILE_DLQ_ARN=$(aws --endpoint-url=$ENDPOINT sqs get-queue-attributes --queue-url $FILE_DLQ_URL --attribute-names QueueArn --output text --query 'Attributes.QueueArn')
WORKER_DLQ_ARN=$(aws --endpoint-url=$ENDPOINT sqs get-queue-attributes --queue-url $WORKER_DLQ_URL --attribute-names QueueArn --output text --query 'Attributes.QueueArn')

# SQS Queues con DLQ
echo "📬 Creando SQS queues..."
FILE_QUEUE_URL=$(aws --endpoint-url=$ENDPOINT sqs create-queue \
  --queue-name file-events-queue \
  --attributes "{\"RedrivePolicy\":\"{\\\"deadLetterTargetArn\\\":\\\"$FILE_DLQ_ARN\\\",\\\"maxReceiveCount\\\":3}\",\"ReceiveMessageWaitTimeSeconds\":\"20\"}" \
  --output text --query 'QueueUrl' 2>/dev/null || aws --endpoint-url=$ENDPOINT sqs get-queue-url --queue-name file-events-queue --output text --query 'QueueUrl')

WORKER_QUEUE_URL=$(aws --endpoint-url=$ENDPOINT sqs create-queue \
  --queue-name worker-events-queue \
  --attributes "{\"RedrivePolicy\":\"{\\\"deadLetterTargetArn\\\":\\\"$WORKER_DLQ_ARN\\\",\\\"maxReceiveCount\\\":3}\",\"ReceiveMessageWaitTimeSeconds\":\"20\"}" \
  --output text --query 'QueueUrl' 2>/dev/null || aws --endpoint-url=$ENDPOINT sqs get-queue-url --queue-name worker-events-queue --output text --query 'QueueUrl')

FILE_QUEUE_ARN=$(aws --endpoint-url=$ENDPOINT sqs get-queue-attributes --queue-url $FILE_QUEUE_URL --attribute-names QueueArn --output text --query 'Attributes.QueueArn')
WORKER_QUEUE_ARN=$(aws --endpoint-url=$ENDPOINT sqs get-queue-attributes --queue-url $WORKER_QUEUE_URL --attribute-names QueueArn --output text --query 'Attributes.QueueArn')

echo "  ✅ file-events-queue: $FILE_QUEUE_URL"
echo "  ✅ worker-events-queue: $WORKER_QUEUE_URL"

# Queue Policies
echo "🔐 Configurando políticas de queues..."
TMP_DIR=$(mktemp -d)
FILE_POLICY_FILE="$TMP_DIR/file-policy.json"
WORKER_POLICY_FILE="$TMP_DIR/worker-policy.json"

cat > "$FILE_POLICY_FILE" <<EOF
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": "*",
    "Action": "sqs:SendMessage",
    "Resource": "$FILE_QUEUE_ARN",
    "Condition": {
      "ArnEquals": {
        "aws:SourceArn": "$FILE_TOPIC_ARN"
      }
    }
  }]
}
EOF

cat > "$WORKER_POLICY_FILE" <<EOF
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": "*",
    "Action": "sqs:SendMessage",
    "Resource": "$WORKER_QUEUE_ARN",
    "Condition": {
      "ArnEquals": {
        "aws:SourceArn": "$WORKER_TOPIC_ARN"
      }
    }
  }]
}
EOF

FILE_POLICY_JSON=$(cat $FILE_POLICY_FILE | jq -c . 2>/dev/null || cat $FILE_POLICY_FILE | tr -d '\n')
WORKER_POLICY_JSON=$(cat $WORKER_POLICY_FILE | jq -c . 2>/dev/null || cat $WORKER_POLICY_FILE | tr -d '\n')

aws --endpoint-url=$ENDPOINT sqs set-queue-attributes \
  --queue-url "$FILE_QUEUE_URL" \
  --attributes "{\"Policy\":$FILE_POLICY_JSON}" >/dev/null 2>&1

aws --endpoint-url=$ENDPOINT sqs set-queue-attributes \
  --queue-url "$WORKER_QUEUE_URL" \
  --attributes "{\"Policy\":$WORKER_POLICY_JSON}" >/dev/null 2>&1
rm -rf $TMP_DIR

# SNS Subscriptions
echo "🔗 Suscribiendo queues a topics..."
FILE_QUEUE_ARN=$(aws --endpoint-url=$ENDPOINT sqs get-queue-attributes --queue-url $FILE_QUEUE_URL --attribute-names QueueArn --output text --query 'Attributes.QueueArn')
WORKER_QUEUE_ARN=$(aws --endpoint-url=$ENDPOINT sqs get-queue-attributes --queue-url $WORKER_QUEUE_URL --attribute-names QueueArn --output text --query 'Attributes.QueueArn')

aws --endpoint-url=$ENDPOINT sns subscribe \
  --topic-arn $FILE_TOPIC_ARN \
  --protocol sqs \
  --notification-endpoint "$FILE_QUEUE_ARN" \
  --attributes '{"RawMessageDelivery":"true"}' \
  >/dev/null 2>&1 && echo "  ✅ file-events suscrito" || echo "  (Suscripción file-events ya existe)"

aws --endpoint-url=$ENDPOINT sns subscribe \
  --topic-arn $WORKER_TOPIC_ARN \
  --protocol sqs \
  --notification-endpoint "$WORKER_QUEUE_ARN" \
  --attributes '{"RawMessageDelivery":"true"}' \
  >/dev/null 2>&1 && echo "  ✅ worker-events suscrito" || echo "  (Suscripción worker-events ya existe)"

# S3 Notification
echo "🔔 Configurando notificación S3..."
aws --endpoint-url=$ENDPOINT s3api put-bucket-notification-configuration \
  --bucket demo-bucket \
  --notification-configuration "{\"TopicConfigurations\":[{\"TopicArn\":\"$FILE_TOPIC_ARN\",\"Events\":[\"s3:ObjectCreated:*\"]}]}" \
  >/dev/null 2>&1 || echo "  (Notificación S3 ya configurada)"

echo ""
echo "✅ ¡Infraestructura creada exitosamente!"
echo ""
echo "📋 Resumen:"
echo "  Bucket: demo-bucket"
echo "  File Events Topic: $FILE_TOPIC_ARN"
echo "  File Events Queue: $FILE_QUEUE_URL"
echo "  Worker Events Topic: $WORKER_TOPIC_ARN"
echo "  Worker Events Queue: $WORKER_QUEUE_URL"

