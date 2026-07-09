import { Module } from '@nestjs/common';
import { PrometheusModule, makeCounterProvider } from '@willsoto/nestjs-prometheus';
import { MetricsController } from './metrics.controller';
import { MetricsService } from './metrics.service';

@Module({
  imports: [
    PrometheusModule.register({
      defaultMetrics: {
        enabled: true,
      },
    }),
  ],
  controllers: [MetricsController],
  providers: [
    makeCounterProvider({
      name: 'user_profiles_created_total',
      help: 'Total number of user profiles created',
    }),
    makeCounterProvider({
      name: 'user_profiles_updated_total',
      help: 'Total number of user profiles updated',
    }),
    makeCounterProvider({
      name: 'user_profiles_deleted_total',
      help: 'Total number of user profiles deleted',
    }),
    MetricsService,
  ],
  exports: [MetricsService],
})
export class MetricsModule {}
