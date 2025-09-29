import { Injectable, Logger } from '@nestjs/common';
import { IMarketDataProvider } from '../services/market-data.service';
import { PriceDataDto, MarketStatus } from '../dto/price-data.dto';
import {
  HistoricalDataQueryDto,
  HistoricalDataResponseDto,
  CandlestickDataDto,
  MarketSymbolDto,
} from '../dto/historical-data.dto';
import { TimeFrame } from '../dto/market-subscription.dto';

@Injectable()
export class MockProviderService implements IMarketDataProvider {
  readonly name = 'MockProvider';
  private readonly logger = new Logger(MockProviderService.name);
  private connected = false;
  private priceUpdateInterval: NodeJS.Timeout | null = null;
  private subscribedSymbols = new Set<string>();

  // Datos simulados
  private readonly MOCK_SYMBOLS: MarketSymbolDto[] = [
    {
      symbol: 'EURUSD',
      description: 'Euro vs US Dollar',
      digits: 5,
      pipSize: 0.0001,
      typicalSpread: 1.5,
      tradingEnabled: true,
    },
    {
      symbol: 'GBPUSD',
      description: 'British Pound vs US Dollar',
      digits: 5,
      pipSize: 0.0001,
      typicalSpread: 2.0,
      tradingEnabled: true,
    },
    {
      symbol: 'USDJPY',
      description: 'US Dollar vs Japanese Yen',
      digits: 3,
      pipSize: 0.01,
      typicalSpread: 1.8,
      tradingEnabled: true,
    },
    {
      symbol: 'USDCHF',
      description: 'US Dollar vs Swiss Franc',
      digits: 5,
      pipSize: 0.0001,
      typicalSpread: 2.2,
      tradingEnabled: true,
    },
    {
      symbol: 'AUDUSD',
      description: 'Australian Dollar vs US Dollar',
      digits: 5,
      pipSize: 0.0001,
      typicalSpread: 1.9,
      tradingEnabled: true,
    },
  ];

  private readonly BASE_PRICES: Record<string, number> = {
    EURUSD: 1.085,
    GBPUSD: 1.268,
    USDJPY: 149.5,
    USDCHF: 0.882,
    AUDUSD: 0.664,
  };

  isConnected(): boolean {
    return this.connected;
  }

  async connect(): Promise<void> {
    if (this.connected) {
      this.logger.warn('⚠️ MockProvider ya está conectado');
      return;
    }

    this.logger.log('🔌 Conectando MockProvider...');

    // Simular tiempo de conexión
    await new Promise((resolve) => setTimeout(resolve, 1000));

    this.connected = true;
    this.startPriceSimulation();

    this.logger.log('✅ MockProvider conectado exitosamente');
  }

  async disconnect(): Promise<void> {
    if (!this.connected) {
      this.logger.warn('⚠️ MockProvider ya está desconectado');
      return;
    }

    this.logger.log('🔌 Desconectando MockProvider...');

    this.stopPriceSimulation();
    this.subscribedSymbols.clear();
    this.connected = false;

    this.logger.log('✅ MockProvider desconectado');
  }

  async subscribeToSymbol(symbol: string): Promise<void> {
    if (!this.connected) {
      throw new Error('MockProvider no está conectado');
    }

    if (!this.BASE_PRICES[symbol]) {
      throw new Error(`Símbolo ${symbol} no está disponible en MockProvider`);
    }

    this.subscribedSymbols.add(symbol);
    this.logger.log(`✅ Suscrito a ${symbol} en MockProvider`);
  }

  async unsubscribeFromSymbol(symbol: string): Promise<void> {
    this.subscribedSymbols.delete(symbol);
    this.logger.log(`✅ Desuscrito de ${symbol} en MockProvider`);
  }

  async getCurrentPrice(symbol: string): Promise<PriceDataDto | null> {
    if (!this.connected) {
      throw new Error('MockProvider no está conectado');
    }

    const basePrice = this.BASE_PRICES[symbol];
    if (!basePrice) {
      return null;
    }

    const symbolInfo = this.MOCK_SYMBOLS.find((s) => s.symbol === symbol);
    const spread = symbolInfo
      ? symbolInfo.typicalSpread * symbolInfo.pipSize
      : 0.0002;

    // Generar precio con variación aleatoria
    const variation = (Math.random() - 0.5) * 0.001; // Variación de ±0.1%
    const currentPrice = basePrice + basePrice * variation;

    const bid = currentPrice - spread / 2;
    const ask = currentPrice + spread / 2;

    return {
      symbol,
      bid,
      ask,
      spread,
      volume: Math.floor(Math.random() * 1000000) + 500000,
      timestamp: new Date(),
      marketStatus: this.getMarketStatus(),
      provider: this.name,
    };
  }

  async getHistoricalData(
    query: HistoricalDataQueryDto,
  ): Promise<HistoricalDataResponseDto> {
    if (!this.connected) {
      throw new Error('MockProvider no está conectado');
    }

    const basePrice = this.BASE_PRICES[query.symbol];
    if (!basePrice) {
      throw new Error(`Símbolo ${query.symbol} no disponible`);
    }

    // Generar datos históricos simulados
    const candlesticks = this.generateMockCandlesticks(
      basePrice,
      query.timeFrame,
      query.startDate,
      query.endDate,
      query.limit,
    );

    return {
      symbol: query.symbol,
      timeFrame: query.timeFrame,
      count: candlesticks.length,
      startDate: candlesticks[0]?.timestamp || new Date(),
      endDate: candlesticks[candlesticks.length - 1]?.timestamp || new Date(),
      data: candlesticks,
      provider: this.name,
      retrievedAt: new Date(),
    };
  }

  async getAvailableSymbols(): Promise<MarketSymbolDto[]> {
    if (!this.connected) {
      throw new Error('MockProvider no está conectado');
    }

    return [...this.MOCK_SYMBOLS];
  }

  // Métodos privados para simulación

  private startPriceSimulation(): void {
    // Generar actualizaciones de precio cada 1-3 segundos
    this.priceUpdateInterval = setInterval(
      async () => {
        for (const symbol of this.subscribedSymbols) {
          try {
            const price = await this.getCurrentPrice(symbol);
            if (price) {
              // Aquí se podría emitir el evento a los suscriptores
              this.logger.debug(
                `📈 Precio simulado para ${symbol}: ${price.bid}/${price.ask}`,
              );
            }
          } catch (error) {
            this.logger.error(
              `Error generando precio simulado para ${symbol}:`,
              error,
            );
          }
        }
      },
      Math.random() * 2000 + 1000,
    ); // Entre 1-3 segundos
  }

  private stopPriceSimulation(): void {
    if (this.priceUpdateInterval) {
      clearInterval(this.priceUpdateInterval);
      this.priceUpdateInterval = null;
    }
  }

  private generateMockCandlesticks(
    basePrice: number,
    timeFrame: TimeFrame,
    startDate?: Date,
    endDate?: Date,
    limit?: number,
  ): CandlestickDataDto[] {
    const candlesticks: CandlestickDataDto[] = [];
    const maxCandles = Math.min(limit || 100, 1000);

    // Determinar intervalo en milisegundos
    const intervalMs = this.getTimeFrameMs(timeFrame);

    // Determinar fecha de inicio y fin
    const end = endDate || new Date();
    const start =
      startDate || new Date(end.getTime() - maxCandles * intervalMs);

    let currentTime = new Date(start);
    let currentPrice = basePrice;

    while (currentTime <= end && candlesticks.length < maxCandles) {
      // Generar variación para la vela
      const variation = (Math.random() - 0.5) * 0.002; // ±0.2%
      const open = currentPrice;
      const close = open + open * variation;

      // Generar high y low
      const range = Math.abs(close - open) * (1 + Math.random());
      const high = Math.max(open, close) + range;
      const low = Math.min(open, close) - range;

      candlesticks.push({
        timestamp: new Date(currentTime),
        open,
        high,
        low,
        close,
        volume: Math.floor(Math.random() * 5000000) + 1000000,
        tickCount: Math.floor(Math.random() * 500) + 100,
      });

      currentPrice = close;
      currentTime = new Date(currentTime.getTime() + intervalMs);
    }

    return candlesticks;
  }

  private getTimeFrameMs(timeFrame: TimeFrame): number {
    const timeFrameMap: Record<TimeFrame, number> = {
      [TimeFrame.M1]: 60 * 1000,
      [TimeFrame.M5]: 5 * 60 * 1000,
      [TimeFrame.M15]: 15 * 60 * 1000,
      [TimeFrame.M30]: 30 * 60 * 1000,
      [TimeFrame.H1]: 60 * 60 * 1000,
      [TimeFrame.H4]: 4 * 60 * 60 * 1000,
      [TimeFrame.D1]: 24 * 60 * 60 * 1000,
      [TimeFrame.W1]: 7 * 24 * 60 * 60 * 1000,
      [TimeFrame.MN1]: 30 * 24 * 60 * 60 * 1000,
    };

    return timeFrameMap[timeFrame] || timeFrameMap[TimeFrame.M1];
  }

  private getMarketStatus(): MarketStatus {
    const now = new Date();
    const hour = now.getUTCHours();
    const dayOfWeek = now.getUTCDay();

    // Simulación simple de horarios de mercado
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      return MarketStatus.CLOSED; // Fin de semana
    }

    if (hour >= 22 || hour < 6) {
      return MarketStatus.CLOSED; // Fuera de horario
    }

    if (hour >= 6 && hour < 8) {
      return MarketStatus.PRE_MARKET;
    }

    if (hour >= 20 && hour < 22) {
      return MarketStatus.POST_MARKET;
    }

    return MarketStatus.OPEN;
  }
}
