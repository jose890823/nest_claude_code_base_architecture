import {
  Injectable,
  Logger,
  Inject,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PriceTickEntity } from '../entities/price-tick.entity';
import { MarketSessionEntity } from '../entities/market-session.entity';
import {
  PriceDataDto,
  PriceTickDto,
  MarketStatus,
} from '../dto/price-data.dto';
import {
  HistoricalDataQueryDto,
  HistoricalDataResponseDto,
  MarketSymbolDto,
} from '../dto/historical-data.dto';
import {
  MarketSubscriptionDto,
  SubscriptionStatusDto,
} from '../dto/market-subscription.dto';
import { DataCacheService } from './data-cache.service';
import { WebsocketClientService } from './websocket-client.service';

export interface IMarketDataProvider {
  name: string;
  isConnected(): boolean;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  subscribeToSymbol(symbol: string): Promise<void>;
  unsubscribeFromSymbol(symbol: string): Promise<void>;
  getCurrentPrice(symbol: string): Promise<PriceDataDto | null>;
  getHistoricalData(
    query: HistoricalDataQueryDto,
  ): Promise<HistoricalDataResponseDto>;
  getAvailableSymbols(): Promise<MarketSymbolDto[]>;
}

@Injectable()
export class MarketDataService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MarketDataService.name);
  private providers: Map<string, IMarketDataProvider> = new Map();
  private activeSubscriptions: Map<string, SubscriptionStatusDto> = new Map();
  private isInitialized = false;

  constructor(
    @InjectRepository(PriceTickEntity, 'default')
    private priceTickRepository: Repository<PriceTickEntity>,
    @InjectRepository(MarketSessionEntity, 'default')
    private marketSessionRepository: Repository<MarketSessionEntity>,
    private cacheService: DataCacheService,
    private websocketService: WebsocketClientService,
    @Inject('MARKET_DATA_PROVIDERS')
    private injectedProviders: IMarketDataProvider[] = [],
  ) {}

  async onModuleInit() {
    this.logger.log('🚀 Inicializando MarketDataService...');

    try {
      // Registrar proveedores inyectados
      for (const provider of this.injectedProviders) {
        this.registerProvider(provider);
      }

      // Conectar proveedores automáticamente
      await this.connectProviders();

      // Inicializar cache
      await this.cacheService.initialize();

      // Inicializar WebSocket service
      await this.websocketService.initialize();

      this.isInitialized = true;
      this.logger.log('✅ MarketDataService inicializado correctamente');
      this.logger.log(
        `📡 Proveedores registrados: ${Array.from(this.providers.keys()).join(', ')}`,
      );
    } catch (error) {
      this.logger.error('❌ Error inicializando MarketDataService:', error);
      throw error;
    }
  }

  async onModuleDestroy() {
    this.logger.log('🔄 Cerrando MarketDataService...');

    // Desconectar todos los proveedores
    for (const [name, provider] of this.providers) {
      try {
        await provider.disconnect();
        this.logger.log(`✅ Proveedor ${name} desconectado`);
      } catch (error) {
        this.logger.error(`❌ Error desconectando proveedor ${name}:`, error);
      }
    }

    // Cerrar WebSocket service
    await this.websocketService.destroy();

    this.logger.log('✅ MarketDataService cerrado correctamente');
  }

  /**
   * Registra un proveedor de datos de mercado
   */
  registerProvider(provider: IMarketDataProvider): void {
    if (this.providers.has(provider.name)) {
      this.logger.warn(
        `⚠️ Proveedor ${provider.name} ya está registrado, sobrescribiendo...`,
      );
    }

    this.providers.set(provider.name, provider);
    this.logger.log(`✅ Proveedor ${provider.name} registrado`);
  }

  /**
   * Obtiene el precio actual de un símbolo
   */
  async getCurrentPrice(
    symbol: string,
    providerName?: string,
  ): Promise<PriceDataDto | null> {
    try {
      // Intentar obtener desde cache primero
      const cachedPrice = await this.cacheService.getPrice(symbol);
      if (cachedPrice && this.isFreshPrice(cachedPrice)) {
        return cachedPrice;
      }

      // Obtener desde proveedor
      const provider = this.getProvider(providerName);
      if (!provider) {
        throw new Error(`No hay proveedores disponibles para ${symbol}`);
      }

      const price = await provider.getCurrentPrice(symbol);
      if (price) {
        // Guardar en cache
        await this.cacheService.setPrice(symbol, price);

        // Guardar tick en base de datos si está disponible
        if (this.priceTickRepository) {
          await this.savePriceTick(symbol, price);
        }
      }

      return price;
    } catch (error) {
      this.logger.error(`Error obteniendo precio para ${symbol}:`, error);
      throw error;
    }
  }

  /**
   * Obtiene datos históricos
   */
  async getHistoricalData(
    query: HistoricalDataQueryDto,
    providerName?: string,
  ): Promise<HistoricalDataResponseDto> {
    try {
      const provider = this.getProvider(providerName);
      if (!provider) {
        throw new Error(
          `No hay proveedores disponibles para obtener datos históricos`,
        );
      }

      return await provider.getHistoricalData(query);
    } catch (error) {
      this.logger.error(`Error obteniendo datos históricos:`, error);
      throw error;
    }
  }

  /**
   * Obtiene la lista de símbolos disponibles
   */
  async getAvailableSymbols(providerName?: string): Promise<MarketSymbolDto[]> {
    try {
      const provider = this.getProvider(providerName);
      if (!provider) {
        return [];
      }

      return await provider.getAvailableSymbols();
    } catch (error) {
      this.logger.error(`Error obteniendo símbolos disponibles:`, error);
      return [];
    }
  }

  /**
   * Suscribirse a actualizaciones en tiempo real
   */
  async subscribe(
    subscription: MarketSubscriptionDto,
  ): Promise<SubscriptionStatusDto> {
    try {
      const subscriptionId = this.generateSubscriptionId();

      // Crear status de suscripción
      const status: SubscriptionStatusDto = {
        subscriptionId,
        status: 'active',
        activeSymbols: subscription.symbols,
        messageCount: 0,
        lastMessage: new Date(),
      };

      // Suscribirse a cada símbolo en todos los proveedores conectados
      for (const symbol of subscription.symbols) {
        for (const [providerName, provider] of this.providers) {
          if (provider.isConnected()) {
            try {
              await provider.subscribeToSymbol(symbol);
              this.logger.log(`✅ Suscrito a ${symbol} en ${providerName}`);
            } catch (error) {
              this.logger.error(
                `❌ Error suscribiendo a ${symbol} en ${providerName}:`,
                error,
              );
            }
          }
        }
      }

      // Registrar WebSocket si se proporciona sessionId
      if (subscription.sessionId) {
        await this.websocketService.registerSubscription(
          subscription.sessionId,
          subscription.symbols,
          subscriptionId,
        );
      }

      this.activeSubscriptions.set(subscriptionId, status);
      this.logger.log(
        `✅ Suscripción ${subscriptionId} creada para: ${subscription.symbols.join(', ')}`,
      );

      return status;
    } catch (error) {
      this.logger.error(`Error creando suscripción:`, error);
      throw error;
    }
  }

  /**
   * Desuscribirse de actualizaciones
   */
  async unsubscribe(subscriptionId: string): Promise<void> {
    try {
      const subscription = this.activeSubscriptions.get(subscriptionId);
      if (!subscription) {
        throw new Error(`Suscripción ${subscriptionId} no encontrada`);
      }

      // Desuscribirse de cada símbolo
      for (const symbol of subscription.activeSymbols) {
        for (const [providerName, provider] of this.providers) {
          if (provider.isConnected()) {
            try {
              await provider.unsubscribeFromSymbol(symbol);
              this.logger.log(`✅ Desuscrito de ${symbol} en ${providerName}`);
            } catch (error) {
              this.logger.error(
                `❌ Error desuscribiendo de ${symbol} en ${providerName}:`,
                error,
              );
            }
          }
        }
      }

      // Eliminar de WebSocket service
      await this.websocketService.removeSubscription(subscriptionId);

      this.activeSubscriptions.delete(subscriptionId);
      this.logger.log(`✅ Suscripción ${subscriptionId} eliminada`);
    } catch (error) {
      this.logger.error(
        `Error eliminando suscripción ${subscriptionId}:`,
        error,
      );
      throw error;
    }
  }

  /**
   * Obtiene el estado de una suscripción
   */
  getSubscriptionStatus(subscriptionId: string): SubscriptionStatusDto | null {
    return this.activeSubscriptions.get(subscriptionId) || null;
  }

  /**
   * Obtiene todas las suscripciones activas
   */
  getAllSubscriptions(): SubscriptionStatusDto[] {
    return Array.from(this.activeSubscriptions.values());
  }

  /**
   * Procesa un tick de precio recibido de un proveedor
   */
  async processPriceTick(tick: PriceTickDto): Promise<void> {
    try {
      // Actualizar cache
      const priceData: PriceDataDto = {
        symbol: tick.symbol,
        bid: tick.type === 'bid' ? tick.price : 0,
        ask: tick.type === 'ask' ? tick.price : 0,
        spread: 0, // Se calculará cuando tengamos ambos precios
        volume: tick.volume,
        timestamp: tick.timestamp,
        marketStatus: MarketStatus.OPEN,
      };

      await this.cacheService.setPrice(tick.symbol, priceData);

      // Guardar en base de datos
      if (this.priceTickRepository) {
        await this.savePriceTick(tick.symbol, priceData);
      }

      // Notificar a suscriptores WebSocket
      await this.websocketService.broadcastPriceUpdate(tick.symbol, priceData);

      // Actualizar contador de mensajes en suscripciones
      this.updateSubscriptionCounters(tick.symbol);
    } catch (error) {
      this.logger.error(`Error procesando tick para ${tick.symbol}:`, error);
    }
  }

  /**
   * Obtiene estadísticas del servicio
   */
  getServiceStats() {
    return {
      isInitialized: this.isInitialized,
      providersCount: this.providers.size,
      connectedProviders: Array.from(this.providers.entries())
        .filter(([_, provider]) => provider.isConnected())
        .map(([name]) => name),
      activeSubscriptions: this.activeSubscriptions.size,
      cacheStats: this.cacheService.getStats(),
      websocketStats: this.websocketService.getStats(),
    };
  }

  // Métodos privados

  private async connectProviders(): Promise<void> {
    this.logger.log('🔌 Conectando proveedores automáticamente...');

    const connectionPromises = Array.from(this.providers.entries()).map(
      async ([name, provider]) => {
        try {
          if (!provider.isConnected()) {
            await provider.connect();
            this.logger.log(`✅ Proveedor ${name} conectado exitosamente`);
          } else {
            this.logger.log(`ℹ️ Proveedor ${name} ya estaba conectado`);
          }
        } catch (error) {
          this.logger.error(`❌ Error conectando proveedor ${name}:`, error);
        }
      },
    );

    await Promise.allSettled(connectionPromises);

    const connectedCount = Array.from(this.providers.values()).filter(
      (provider) => provider.isConnected(),
    ).length;

    this.logger.log(
      `📡 ${connectedCount}/${this.providers.size} proveedores conectados`,
    );
  }

  private getProvider(providerName?: string): IMarketDataProvider | null {
    if (providerName) {
      const provider = this.providers.get(providerName);
      if (provider && provider.isConnected()) {
        return provider;
      }
      return null;
    }

    // Inteligent fallback: obtener el primer proveedor conectado por prioridad
    // Los providers están ordenados por prioridad en el module (TwelveData → MT5 → TradingView → Mock)
    for (const [_, provider] of this.providers) {
      if (provider.isConnected()) {
        return provider;
      }
    }

    return null;
  }

  private async getProviderWithFallback<T>(
    operation: (provider: IMarketDataProvider) => Promise<T>,
    operationName: string,
    maxRetries = 3,
  ): Promise<T> {
    const connectedProviders = Array.from(this.providers.values()).filter(
      (provider) => provider.isConnected(),
    );

    if (connectedProviders.length === 0) {
      throw new Error('No hay proveedores conectados disponibles');
    }

    let lastError: Error = new Error('No se ejecutó ningún intento');

    for (const provider of connectedProviders) {
      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          this.logger.debug(
            `🔄 ${operationName} con ${provider.name} (intento ${attempt}/${maxRetries})`,
          );

          const result = await operation(provider);

          if (provider.name !== connectedProviders[0].name) {
            this.logger.warn(
              `⚠️ ${operationName} exitoso con fallback: ${provider.name}`,
            );
          }

          return result;
        } catch (error) {
          lastError = error;
          this.logger.warn(
            `❌ ${operationName} falló con ${provider.name} (intento ${attempt}/${maxRetries}):`,
            error.message,
          );

          if (attempt < maxRetries) {
            // Exponential backoff
            await new Promise((resolve) =>
              setTimeout(resolve, Math.pow(2, attempt) * 1000),
            );
          }
        }
      }
    }

    throw new Error(
      `${operationName} falló con todos los proveedores. Último error: ${lastError.message}`,
    );
  }

  private isFreshPrice(price: PriceDataDto, maxAgeMs = 5000): boolean {
    const now = new Date();
    const priceAge = now.getTime() - price.timestamp.getTime();
    return priceAge <= maxAgeMs;
  }

  private async savePriceTick(
    symbol: string,
    priceData: PriceDataDto,
  ): Promise<void> {
    try {
      // Guardar tick de bid
      if (priceData.bid > 0) {
        const bidTick = this.priceTickRepository.create({
          symbol,
          price: priceData.bid,
          type: 'bid',
          volume: priceData.volume,
          spread: priceData.spread,
          timestamp: priceData.timestamp,
          marketStatus: priceData.marketStatus,
          provider: priceData.provider,
        });
        await this.priceTickRepository.save(bidTick);
      }

      // Guardar tick de ask
      if (priceData.ask > 0) {
        const askTick = this.priceTickRepository.create({
          symbol,
          price: priceData.ask,
          type: 'ask',
          volume: priceData.volume,
          spread: priceData.spread,
          timestamp: priceData.timestamp,
          marketStatus: priceData.marketStatus,
          provider: priceData.provider,
        });
        await this.priceTickRepository.save(askTick);
      }
    } catch (error) {
      this.logger.error(`Error guardando tick en BD para ${symbol}:`, error);
    }
  }

  private generateSubscriptionId(): string {
    return `sub_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private updateSubscriptionCounters(symbol: string): void {
    for (const [subscriptionId, subscription] of this.activeSubscriptions) {
      if (subscription.activeSymbols.includes(symbol)) {
        subscription.messageCount++;
        subscription.lastMessage = new Date();
      }
    }
  }
}
