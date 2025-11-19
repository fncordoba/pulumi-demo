import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  async onModuleInit() {
    try {
      await this.$connect();
      // Crear la tabla si no existe
      await this.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS FileRecord (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          fileName TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'INGESTED',
          createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);
      console.log('✅ Database initialized');
    } catch (error) {
      console.error('❌ Error initializing database:', error);
      // Intentar de nuevo después de un segundo
      setTimeout(() => this.onModuleInit(), 1000);
    }
  }
}

