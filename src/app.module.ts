import { Module, Logger } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ModuleLoaderService } from './shared/module-loader.service';
import { DatabaseModule } from './shared/database.module';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

// Importar módulos estáticamente por simplicidad
import { UsersModule } from './modules/users/users.module';
import { MarketDataModule } from './modules/market-data/market-data.module';
import { AITradingModule } from './modules/ai-trading/ai-trading.module';

@Module({
  imports: [DatabaseModule, UsersModule, MarketDataModule, AITradingModule],
  controllers: [AppController],
  providers: [
    AppService,
    ModuleLoaderService,
    {
      provide: APP_INTERCEPTOR,
      useClass: ResponseInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: HttpExceptionFilter,
    },
  ],
})
export class AppModule {
  private static readonly logger = new Logger(AppModule.name);

  constructor() {
    AppModule.logger.log('📦 AppModule inicializado con módulos estáticos');
    AppModule.logger.log(
      '💾 DatabaseModule configurado con PostgreSQL y fallback',
    );
    AppModule.logger.log('✅ Módulos cargados: Users, MarketData, AITrading');
    AppModule.logger.log('🔧 Interceptores y filtros configurados');
  }
}
// Reinicio para cargar nueva configuración Claude
