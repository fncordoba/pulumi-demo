import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaService } from './prisma.service';
import { SnsService } from './sns.service';

@Module({
  imports: [],
  controllers: [AppController],
  providers: [AppService, PrismaService, SnsService],
})
export class AppModule {}

