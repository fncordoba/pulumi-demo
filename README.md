# 🚀 Event-Driven Demo: NestJS + Pulumi + LocalStack + KEDA

Proyecto completo que demuestra una arquitectura event-driven usando:
- **LocalStack** (S3, SNS, SQS, DLQ)
- **Pulumi** para infraestructura como código
- **NestJS** con 3 microservicios
- **KEDA** para auto-scaling basado en SQS
- **SQLite** para persistencia

## 📋 Flujo Completo

```
S3 PUT → Ingestor Service → DB (SQLite)
         ↓
      SNS (file-events-topic)
         ↓
      SQS (file-events-queue)
         ↓
   KEDA Worker → Update DB → SNS (worker-events-topic)
                                    ↓
                                 SQS (worker-events-queue)
                                    ↓
                              Notifier Service (log)
```

## 🏗️ Estructura del Proyecto

```
/event-driven-demo
├── infra/                    # Pulumi (TypeScript)
│   ├── Pulumi.yaml
│   ├── Pulumi.dev.yaml
│   ├── index.ts
│   └── package.json
├── services/
│   ├── ingestor-service/     # Recibe evento S3, escribe DB, publica SNS
│   ├── keda-worker/          # KEDA consume SQS, update DB, publica SNS
│   └── notifier-service/     # Escucha segundo SNS/SQS y hace log
├── keda/                     # Manifiestos YAML opcionales
│   ├── scaledobject.yaml
│   └── deployment.yaml
├── docker-compose.yml
└── README.md
```

## 🚀 Inicio Rápido

### Opción 1: Script Automático (Recomendado)

```bash
./scripts/setup.sh
```

Este script:
- Verifica Docker
- Levanta LocalStack
- Configura la infraestructura con Pulumi
- Te muestra los próximos pasos

### Opción 2: Manual

#### 1. Prerrequisitos

- Node.js 20+
- Docker y Docker Compose
- Pulumi CLI (`npm install -g @pulumi/pulumi`)

#### 2. Levantar LocalStack

```bash
docker-compose up -d localstack
```

Espera unos segundos a que LocalStack esté listo. Verifica con:

```bash
curl http://localhost:4566/_localstack/health
```

#### 3. Crear Infraestructura con Pulumi

```bash
cd infra
npm install
pulumi stack init dev
pulumi up --yes
```

Esto creará:
- S3 Bucket: `demo-bucket`
- SNS Topics: `file-events-topic`, `worker-events-topic`
- SQS Queues: `file-events-queue`, `worker-events-queue`
- DLQs: `file-events-dlq`, `worker-events-dlq`

**Nota:** Los outputs de Pulumi mostrarán los ARNs y URLs. Si necesitas actualizar las variables de entorno en `docker-compose.yml`, puedes hacerlo manualmente o usar los valores por defecto que ya están configurados.

### 4. Levantar Servicios NestJS

```bash
# Desde la raíz del proyecto
docker-compose up -d
```

O levantar servicios individuales:

```bash
docker-compose up -d ingestor-service
docker-compose up -d keda-worker
docker-compose up -d notifier-service
```

### 5. Simular un S3 Upload

```bash
curl -X POST http://localhost:3001/api/simulate-upload \
  -H "Content-Type: application/json" \
  -d '{"fileName": "clientes.csv"}'
```

### 6. Ver los Logs

```bash
# Ver todos los logs
docker-compose logs -f

# Ver logs de un servicio específico
docker-compose logs -f ingestor-service
docker-compose logs -f keda-worker
docker-compose logs -f notifier-service
```

## 📊 Flujo Esperado

Cuando ejecutes el curl, deberías ver en los logs:

1. **Ingestor Service:**
   ```
   💾 Saved to DB: { id: 1, fileName: 'clientes.csv', status: 'INGESTED' }
   📤 Published to file-events-topic: { eventType: 'FILE_INGESTED', id: 1, fileName: 'clientes.csv' }
   ```

2. **KEDA Worker:**
   ```
   📨 Received message from SQS: {"eventType":"FILE_INGESTED","id":1,"fileName":"clientes.csv"}
   📥 Processing event: { eventType: 'FILE_INGESTED', id: 1, fileName: 'clientes.csv' }
   ✅ Updated DB record: { id: 1, fileName: 'clientes.csv', status: 'PROCESSED_BY_KEDA' }
   📤 Published to worker-events-topic: { eventType: 'WORKER_DONE', id: 1, fileName: 'clientes.csv' }
   ```

3. **Notifier Service:**
   ```
   [Notifier] ✅ Worker terminó de procesar el archivo clientes.csv (id=1)
   ```

## 🔧 Desarrollo Local (sin Docker)

### Ingestor Service

```bash
cd services/ingestor-service
npm install
npx prisma generate
npx prisma migrate dev
npm run start:dev
```

### KEDA Worker

```bash
cd services/keda-worker
npm install
npx prisma generate
npx prisma migrate dev
npm run start:dev
```

### Notifier Service

```bash
cd services/notifier-service
npm install
npm run start:dev
```

**Importante:** Asegúrate de que LocalStack esté corriendo y que hayas ejecutado `pulumi up` antes de iniciar los servicios.

## 🎯 KEDA (Opcional - para Kubernetes)

Si quieres probar KEDA en un cluster Kubernetes (k3d, minikube, etc.):

```bash
# Aplicar los manifiestos
kubectl apply -f keda/deployment.yaml
kubectl apply -f keda/scaledobject.yaml

# Ver el ScaledObject
kubectl get scaledobject

# Ver los pods escalando
kubectl get pods -w
```

**Nota:** En este demo, KEDA Worker funciona sin Kubernetes usando `@golevelup/nestjs-sqs` que consume directamente de SQS.

## 🗄️ Base de Datos

Los servicios `ingestor-service` y `keda-worker` comparten la misma base de datos SQLite ubicada en `./shared-db/shared.db`. Esto permite que el worker actualice los registros creados por el ingestor.

En producción, usarías una base de datos compartida (PostgreSQL, MySQL, etc.) con conexiones concurrentes adecuadas.

## 🔍 Verificar Infraestructura

### Listar buckets S3

```bash
aws --endpoint-url=http://localhost:4566 s3 ls
```

### Listar topics SNS

```bash
aws --endpoint-url=http://localhost:4566 sns list-topics
```

### Listar queues SQS

```bash
aws --endpoint-url=http://localhost:4566 sqs list-queues
```

### Ver mensajes en una queue

```bash
aws --endpoint-url=http://localhost:4566 sqs receive-message \
  --queue-url http://localhost:4566/000000000000/file-events-queue
```

## 🧹 Limpieza

```bash
# Detener servicios
docker-compose down

# Eliminar infraestructura
cd infra
pulumi destroy --yes

# Limpiar volúmenes (opcional)
docker-compose down -v
```

## 📝 Notas Importantes

1. **LocalStack:** Todos los servicios AWS están simulados localmente. No se usa AWS real.

2. **DLQ (Dead Letter Queue):** Si un mensaje falla 3 veces (maxReceiveCount), se mueve automáticamente a la DLQ.

3. **KEDA:** En este demo, el worker consume directamente de SQS usando `@golevelup/nestjs-sqs`. Los manifiestos KEDA están listos para usar si quieres escalar en Kubernetes.

4. **SQLite:** Cada servicio tiene su propia DB. En producción, usarías una DB compartida (PostgreSQL, etc.).

5. **Variables de Entorno:** Los servicios usan valores por defecto que funcionan con LocalStack. Si cambias algo en Pulumi, actualiza `docker-compose.yml`.

## 🎓 Para la Demo

Este proyecto está diseñado para demostrar:
- ✅ Arquitectura event-driven completa
- ✅ S3 → SNS → SQS → Worker → SNS → SQS → Notifier
- ✅ DLQ y reintentos automáticos
- ✅ Infraestructura como código con Pulumi
- ✅ Microservicios desacoplados
- ✅ Auto-scaling con KEDA (opcional)
- ✅ Todo funcionando localmente sin AWS real

¡Perfecto para tu charla! 🚀

