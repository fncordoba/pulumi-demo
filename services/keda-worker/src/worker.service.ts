import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { SnsService } from './sns.service';

@Injectable()
export class WorkerService {
  constructor(
    private prisma: PrismaService,
    private sns: SnsService,
  ) {}

  async processFileEvent(message: any): Promise<void> {
    try {
      // Parsear el mensaje (puede venir como string o objeto)
      const event = typeof message === 'string' ? JSON.parse(message) : message;
      
      console.log(`📥 Processing event:`, event);

      if (event.eventType === 'FILE_INGESTED') {
        const { id, fileName } = event;

        // Actualizar status en DB
        const updated = await this.prisma.fileRecord.update({
          where: { id },
          data: { status: 'PROCESSED_BY_KEDA' },
        });

        console.log(`✅ Updated DB record:`, updated);

        // Publicar en SNS worker-events-topic
        await this.sns.publishToWorkerEventsTopic({
          eventType: 'WORKER_DONE',
          id: updated.id,
          fileName: updated.fileName,
        });
      }
    } catch (error) {
      console.error(`❌ Error processing event:`, error);
      throw error;
    }
  }
}

