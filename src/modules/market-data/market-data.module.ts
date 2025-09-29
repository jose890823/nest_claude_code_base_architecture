import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MarketDataController } from './controllers/market-data.controller';
import { MarketDataService } from './services/market-data.service';
import { DataCacheService } from './services/data-cache.service';
import { WebsocketClientService } from './services/websocket-client.service';
import { MockProviderService } from './providers/mock-provider.service';
import { TwelveDataProviderService } from './providers/twelve-data-provider.service';
import { Mt5ProviderService } from './providers/mt5-provider.service';
import { TradingViewProviderService } from './providers/tradingview-provider.service';
import { PriceTickEntity } from './entities/price-tick.entity';
import { MarketSessionEntity } from './entities/market-session.entity';
import { IMarketDataProvider } from './services/market-data.service';

@Module({
  imports: [
    // Importar entidades de TypeORM si la base de datos está disponible
    ...(process.env.DATABASE_URL || process.env.DB_HOST
      ? [TypeOrmModule.forFeature([PriceTickEntity, MarketSessionEntity])]
      : []),
  ],
  controllers: [MarketDataController],
  providers: [
    // Servicios principales
    MarketDataService,
    DataCacheService,
    WebsocketClientService,

    // Proveedores de datos
    MockProviderService,
    TwelveDataProviderService,
    Mt5ProviderService,
    TradingViewProviderService,

    // Factory para proveedores de datos con prioridad inteligente
    {
      provide: 'MARKET_DATA_PROVIDERS',
      useFactory: (
        mockProvider: MockProviderService,
        twelveDataProvider: TwelveDataProviderService,
        mt5Provider: Mt5ProviderService,
        tradingViewProvider: TradingViewProviderService,
      ): IMarketDataProvider[] => {
        const providers: IMarketDataProvider[] = [];

        // Prioridad 1: Twelve Data (si está configurado y habilitado)
        if (
          process.env.TWELVE_DATA_API_KEY &&
          process.env.TWELVE_DATA_ENABLED === 'true'
        ) {
          providers.push(twelveDataProvider);
        }

        // Prioridad 2: MT5 (si está configurado y habilitado)
        if (process.env.MT5_ENABLED === 'true' && process.env.MT5_BRIDGE_URL) {
          providers.push(mt5Provider);
        }

        // Prioridad 3: TradingView (si está configurado y habilitado)
        if (
          process.env.TRADINGVIEW_API_KEY &&
          process.env.TRADINGVIEW_ENABLED === 'true'
        ) {
          providers.push(tradingViewProvider);
        }

        // Fallback: MockProvider (siempre último para desarrollo/testing)
        providers.push(mockProvider);

        return providers;
      },
      inject: [
        MockProviderService,
        TwelveDataProviderService,
        Mt5ProviderService,
        TradingViewProviderService,
      ],
    },
  ],
  exports: [MarketDataService, DataCacheService, WebsocketClientService],
})
export class MarketDataModule {
  constructor(private readonly marketDataService: MarketDataService) {
    this.logModuleStatus();
  }

  private logModuleStatus(): void {
    // Log del estado del módulo al inicializar
    setTimeout(async () => {
      try {
        const stats = this.marketDataService.getServiceStats();

        console.log('\n📊 ===== MARKET DATA MODULE STATUS =====');
        console.log(`✅ Módulo Market Data inicializado`);
        console.log(`📡 Proveedores registrados: ${stats.providersCount}`);
        console.log(
          `🔌 Proveedores conectados: ${stats.connectedProviders.join(', ') || 'Ninguno'}`,
        );
        console.log(`📈 Cache inicializado: ${stats.cacheStats ? 'Sí' : 'No'}`);
        console.log(
          `🌐 WebSocket activo: ${stats.websocketStats ? 'Sí' : 'No'}`,
        );

        if (process.env.DATABASE_URL || process.env.DB_HOST) {
          console.log(`💾 Base de datos: Configurada`);
        } else {
          console.log(`💾 Base de datos: Fallback in-memory`);
        }

        console.log('\n📋 Endpoints disponibles:');
        console.log(
          '  GET    /market-data/health           - Estado del servicio',
        );
        console.log(
          '  GET    /market-data/symbols          - Símbolos disponibles',
        );
        console.log('  GET    /market-data/price/:symbol    - Precio actual');
        console.log(
          '  GET    /market-data/history/:symbol  - Datos históricos',
        );
        console.log(
          '  POST   /market-data/subscribe        - Crear suscripción',
        );
        console.log(
          '  DELETE /market-data/subscribe/:id    - Cancelar suscripción',
        );
        console.log(
          '  GET    /market-data/subscriptions    - Listar suscripciones',
        );
        console.log('  GET    /market-data/stats            - Estadísticas');

        console.log('\n🌐 WebSocket namespace: /market-data');
        console.log(
          '  Events: subscribe_symbols, unsubscribe_symbols, price_update',
        );

        console.log('\n📝 Configuración de proveedores:');

        // Twelve Data Provider (prioridad 1)
        if (
          process.env.TWELVE_DATA_API_KEY &&
          process.env.TWELVE_DATA_ENABLED === 'true'
        ) {
          console.log('  🔥 TwelveData: ✅ Activo (PRIORIDAD 1)');
        } else if (process.env.TWELVE_DATA_API_KEY) {
          console.log('  📊 TwelveData: Configurado pero deshabilitado');
        } else {
          console.log(
            '  📊 TwelveData: No configurado (requiere TWELVE_DATA_API_KEY)',
          );
        }

        // MT5 Provider (prioridad 2)
        if (process.env.MT5_ENABLED === 'true' && process.env.MT5_BRIDGE_URL) {
          console.log('  🚀 MetaTrader5: ✅ Activo (PRIORIDAD 2)');
        } else if (process.env.MT5_BRIDGE_URL) {
          console.log('  📈 MetaTrader5: Configurado pero deshabilitado');
        } else {
          console.log(
            '  📈 MetaTrader5: No configurado (requiere MT5_BRIDGE_URL)',
          );
        }

        // TradingView Provider (prioridad 3)
        if (
          process.env.TRADINGVIEW_API_KEY &&
          process.env.TRADINGVIEW_ENABLED === 'true'
        ) {
          console.log('  🌐 TradingView: ✅ Activo (PRIORIDAD 3)');
        } else if (process.env.TRADINGVIEW_API_KEY) {
          console.log('  📊 TradingView: Configurado pero deshabilitado');
        } else {
          console.log(
            '  📊 TradingView: No configurado (requiere TRADINGVIEW_API_KEY)',
          );
        }

        // Mock Provider (siempre fallback)
        console.log(
          '  🎭 MockProvider: ✅ Activo (FALLBACK - desarrollo/testing)',
        );

        console.log('=====================================\n');
      } catch (error) {
        console.error(
          '❌ Error obteniendo estado del módulo Market Data:',
          error,
        );
      }
    }, 1000); // Delay para asegurar que el servicio esté completamente inicializado
  }
}
