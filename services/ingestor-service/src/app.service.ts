import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { SnsService } from './sns.service';

@Injectable()
export class AppService {
  constructor(
    private prisma: PrismaService,
    private sns: SnsService,
  ) {}

  async processS3Event(fileName: string) {
    // 1. Guardar en DB
    const record = await this.prisma.fileRecord.create({
      data: {
        fileName,
        status: 'INGESTED',
      },
    });

    console.log(`💾 Saved to DB:`, record);

    // 2. Publicar en SNS
    await this.sns.publishToFileEventsTopic({
      eventType: 'FILE_INGESTED',
      id: record.id,
      fileName: record.fileName,
    });

    return record;
  }
}

