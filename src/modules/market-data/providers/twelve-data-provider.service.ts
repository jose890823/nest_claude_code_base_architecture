import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { IMarketDataProvider } from '../services/market-data.service';
import { PriceDataDto, MarketStatus } from '../dto/price-data.dto';
import {
  HistoricalDataQueryDto,
  HistoricalDataResponseDto,
  CandlestickDataDto,
  MarketSymbolDto,
} from '../dto/historical-data.dto';
import { TimeFrame } from '../dto/market-subscription.dto';

interface TwelveDataConfig {
  apiKey: string;
  baseUrl: string;
  timeout: number;
  maxRetries: number;
  retryDelay: number;
  rateLimit: {
    requestsPerMinute: number;
    burstLimit: number;
  };
}

interface RequestQueue {
  url: string;
  options: RequestInit;
  resolve: (value: any) => void;
  reject: (reason: any) => void;
  timestamp: number;
  retryCount: number;
}

@Injectable()
export class TwelveDataProviderService
  implements IMarketDataProvider, OnModuleDestroy
{
  readonly name = 'TwelveDataProvider';
  private readonly logger = new Logger(TwelveDataProviderService.name);
  private connected = false;

  // Configuration with safe defaults
  private readonly config: TwelveDataConfig = {
    apiKey: process.env.TWELVE_DATA_API_KEY || '',
    baseUrl: 'https://api.twelvedata.com',
    timeout: parseInt(process.env.TWELVE_DATA_TIMEOUT || '10000'),
    maxRetries: parseInt(process.env.TWELVE_DATA_MAX_RETRIES || '3'),
    retryDelay: parseInt(process.env.TWELVE_DATA_RETRY_DELAY || '1000'),
    rateLimit: {
      requestsPerMinute: parseInt(process.env.TWELVE_DATA_RPM || '8'), // Safe default for free tier
      burstLimit: parseInt(process.env.TWELVE_DATA_BURST || '3'),
    },
  };

  // Memory-safe rate limiting
  private requestQueue: RequestQueue[] = [];
  private requestHistory: number[] = [];
  private isProcessingQueue = false;
  private queueProcessor: NodeJS.Timeout | null = null;
  private cleanupInterval: NodeJS.Timeout | null = null;

  // AbortController for cleanup
  private abortController: AbortController | null = null;

  // Forex symbols mapping for validation
  private readonly SUPPORTED_SYMBOLS = new Set([
    'EURUSD',
    'GBPUSD',
    'USDJPY',
    'USDCHF',
    'AUDUSD',
    'USDCAD',
    'NZDUSD',
    'EURGBP',
    'EURJPY',
    'EURCHF',
    'EURAUD',
    'EURCAD',
    'EURNZD',
    'GBPJPY',
    'GBPCHF',
    'GBPAUD',
    'GBPCAD',
    'GBPNZD',
    'AUDJPY',
    'AUDCHF',
    'AUDCAD',
    'AUDNZD',
    'NZDJPY',
    'NZDCHF',
    'NZDCAD',
    'CADJPY',
    'CADCHF',
    'CHFJPY',
  ]);

  isConnected(): boolean {
    return this.connected;
  }

  async connect(): Promise<void> {
    if (this.connected) {
      this.logger.warn('⚠️ TwelveDataProvider ya está conectado');
      return;
    }

    if (!this.config.apiKey) {
      throw new Error('TWELVE_DATA_API_KEY no está configurada');
    }

    this.logger.log('🔌 Conectando TwelveDataProvider...');

    try {
      // Test connection with minimal request
      await this.testConnection();

      this.connected = true;
      this.startQueueProcessor();
      this.startCleanupInterval();

      this.logger.log('✅ TwelveDataProvider conectado exitosamente');
      this.logger.log(
        `📊 Rate limit: ${this.config.rateLimit.requestsPerMinute} req/min`,
      );
    } catch (error) {
      this.logger.error('❌ Error conectando TwelveDataProvider:', error);
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    if (!this.connected) {
      this.logger.warn('⚠️ TwelveDataProvider ya está desconectado');
      return;
    }

    this.logger.log('🔌 Desconectando TwelveDataProvider...');

    this.connected = false;
    this.cleanup();

    this.logger.log('✅ TwelveDataProvider desconectado');
  }

  async onModuleDestroy(): Promise<void> {
    await this.disconnect();
  }

  async getCurrentPrice(symbol: string): Promise<PriceDataDto> {
    if (!this.connected) {
      throw new Error('TwelveDataProvider no está conectado');
    }

    this.validateSymbol(symbol);

    try {
      const data = await this.makeRequest(`/price`, {
        symbol: this.formatSymbolForTwelveData(symbol),
      });

      this.logger.debug(
        `🔍 Respuesta de TwelveData para ${symbol}:`,
        JSON.stringify(data),
      );

      if (!data || (!data.price && !data.value)) {
        throw new Error(
          `Datos de precio inválidos para ${symbol}: ${JSON.stringify(data)}`,
        );
      }

      // Twelve Data can return price as 'price' or 'value', and as string or number
      const priceValue = data.price || data.value;
      const price =
        typeof priceValue === 'string' ? parseFloat(priceValue) : priceValue;

      if (isNaN(price) || price <= 0) {
        throw new Error(`Precio inválido para ${symbol}: ${priceValue}`);
      }
      const spread = this.getTypicalSpread(symbol);
      const bid = price - spread / 2;
      const ask = price + spread / 2;

      return {
        symbol,
        bid,
        ask,
        spread,
        volume: this.estimateVolume(), // Twelve Data doesn't provide real-time volume for forex
        timestamp: new Date(),
        marketStatus: this.getMarketStatus(),
        provider: this.name,
      };
    } catch (error) {
      this.logger.error(`Error obteniendo precio para ${symbol}:`, error);
      throw error;
    }
  }

  async getAvailableSymbols(): Promise<MarketSymbolDto[]> {
    if (!this.connected) {
      throw new Error('TwelveDataProvider no está conectado');
    }

    // Return our curated list of supported forex symbols
    return Array.from(this.SUPPORTED_SYMBOLS).map((symbol) => ({
      symbol,
      description: this.getSymbolDescription(symbol),
      digits: symbol.includes('JPY') ? 3 : 5,
      pipSize: symbol.includes('JPY') ? 0.01 : 0.00001,
      typicalSpread: this.getTypicalSpread(symbol),
      tradingEnabled: true,
    }));
  }

  async getHistoricalData(
    query: HistoricalDataQueryDto,
  ): Promise<HistoricalDataResponseDto> {
    if (!this.connected) {
      throw new Error('TwelveDataProvider no está conectado');
    }

    this.validateSymbol(query.symbol);

    try {
      const interval = this.mapTimeFrameToTwelveData(query.timeFrame);
      const params: any = {
        symbol: this.formatSymbolForTwelveData(query.symbol),
        interval,
        outputsize: Math.min(query.limit || 100, 5000), // Twelve Data limit
      };

      // Add date range if provided
      if (query.startDate) {
        params.start_date = query.startDate.toISOString().split('T')[0];
      }
      if (query.endDate) {
        params.end_date = query.endDate.toISOString().split('T')[0];
      }

      const data = await this.makeRequest('/time_series', params);

      if (!data || !data.values || !Array.isArray(data.values)) {
        throw new Error(`Datos históricos inválidos para ${query.symbol}`);
      }

      const candlesticks: CandlestickDataDto[] = data.values
        .map((item: any) => {
          try {
            return {
              timestamp: new Date(item.datetime),
              open: parseFloat(item.open),
              high: parseFloat(item.high),
              low: parseFloat(item.low),
              close: parseFloat(item.close),
              volume: parseInt(item.volume) || 0,
              tickCount: 0, // Not provided by Twelve Data
            };
          } catch (error) {
            this.logger.warn(
              `Datos inválidos ignorados para ${query.symbol}:`,
              item,
            );
            return null;
          }
        })
        .filter(Boolean)
        .reverse(); // Twelve Data returns newest first, we want oldest first

      return {
        symbol: query.symbol,
        timeFrame: query.timeFrame,
        count: candlesticks.length,
        startDate: candlesticks[0]?.timestamp,
        endDate: candlesticks[candlesticks.length - 1]?.timestamp,
        data: candlesticks,
        provider: this.name,
        retrievedAt: new Date(),
      };
    } catch (error) {
      this.logger.error(
        `Error obteniendo datos históricos para ${query.symbol}:`,
        error,
      );
      throw error;
    }
  }

  // Private methods with memory optimization

  private async testConnection(): Promise<void> {
    try {
      await this.makeRequest('/price', { symbol: 'EUR/USD' });
      this.logger.log(`✅ TwelveDataProvider conectado exitosamente`);
    } catch (error) {
      throw new Error(`Test de conexión falló: ${error.message}`);
    }
  }

  private async makeRequest(
    endpoint: string,
    params: Record<string, any> = {},
  ): Promise<any> {
    return new Promise((resolve, reject) => {
      const url = this.buildUrl(endpoint, params);
      const options: RequestInit = {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'ForexBot/1.0',
        },
        signal: this.abortController?.signal,
      };

      const request: RequestQueue = {
        url,
        options,
        resolve,
        reject,
        timestamp: Date.now(),
        retryCount: 0,
      };

      this.requestQueue.push(request);
      this.processQueue();
    });
  }

  private buildUrl(endpoint: string, params: Record<string, any>): string {
    const url = new URL(endpoint, this.config.baseUrl);
    url.searchParams.append('apikey', this.config.apiKey);

    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        url.searchParams.append(key, String(value));
      }
    });

    return url.toString();
  }

  private async processQueue(): Promise<void> {
    if (this.isProcessingQueue || this.requestQueue.length === 0) {
      return;
    }

    this.isProcessingQueue = true;

    while (this.requestQueue.length > 0 && this.canMakeRequest()) {
      const request = this.requestQueue.shift();
      if (!request) break;

      try {
        await this.executeRequest(request);
      } catch (error) {
        if (request.retryCount < this.config.maxRetries) {
          request.retryCount++;
          this.requestQueue.unshift(request); // Retry at front of queue
          await this.delay(this.config.retryDelay * request.retryCount); // Exponential backoff
        } else {
          request.reject(error);
        }
      }
    }

    this.isProcessingQueue = false;

    // Schedule next processing if queue is not empty
    if (this.requestQueue.length > 0) {
      this.scheduleNextProcessing();
    }
  }

  private async executeRequest(request: RequestQueue): Promise<void> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.config.timeout);

    try {
      const response = await fetch(request.url, {
        ...request.options,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        if (response.status === 429) {
          throw new Error('Rate limit exceeded');
        }
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();

      if (data.code && data.code !== 200) {
        throw new Error(data.message || 'API Error');
      }

      this.recordRequest();
      request.resolve(data);
    } catch (error) {
      clearTimeout(timeoutId);

      if (error.name === 'AbortError') {
        throw new Error('Request timeout');
      }

      throw error;
    }
  }

  private canMakeRequest(): boolean {
    const now = Date.now();
    const oneMinuteAgo = now - 60000;

    // Clean old requests from history
    this.requestHistory = this.requestHistory.filter(
      (timestamp) => timestamp > oneMinuteAgo,
    );

    return this.requestHistory.length < this.config.rateLimit.requestsPerMinute;
  }

  private recordRequest(): void {
    this.requestHistory.push(Date.now());
  }

  private scheduleNextProcessing(): void {
    if (this.queueProcessor) {
      clearTimeout(this.queueProcessor);
    }

    const delay = this.calculateNextRequestDelay();
    this.queueProcessor = setTimeout(() => {
      this.queueProcessor = null;
      this.processQueue();
    }, delay);
  }

  private calculateNextRequestDelay(): number {
    if (this.requestHistory.length === 0) {
      return 0;
    }

    const oneMinuteAgo = Date.now() - 60000;
    const recentRequests = this.requestHistory.filter(
      (timestamp) => timestamp > oneMinuteAgo,
    );

    if (recentRequests.length < this.config.rateLimit.requestsPerMinute) {
      return 100; // Small delay for burst
    }

    // Calculate delay to respect rate limit
    const oldestRequest = Math.min(...recentRequests);
    const nextAllowedTime = oldestRequest + 60000;
    return Math.max(0, nextAllowedTime - Date.now());
  }

  private startQueueProcessor(): void {
    this.abortController = new AbortController();
    this.processQueue();
  }

  private startCleanupInterval(): void {
    this.cleanupInterval = setInterval(() => {
      this.cleanupOldRequests();
      this.cleanupStaleQueueItems();
    }, 30000); // Cleanup every 30 seconds
  }

  private cleanupOldRequests(): void {
    const oneHourAgo = Date.now() - 3600000;
    this.requestHistory = this.requestHistory.filter(
      (timestamp) => timestamp > oneHourAgo,
    );
  }

  private cleanupStaleQueueItems(): void {
    const fiveMinutesAgo = Date.now() - 300000;
    const originalLength = this.requestQueue.length;

    this.requestQueue = this.requestQueue.filter((request) => {
      if (request.timestamp < fiveMinutesAgo) {
        request.reject(new Error('Request expired'));
        return false;
      }
      return true;
    });

    if (originalLength !== this.requestQueue.length) {
      this.logger.debug(
        `🧹 Limpieza: ${originalLength - this.requestQueue.length} requests expirados eliminados`,
      );
    }
  }

  private cleanup(): void {
    // Cancel all pending requests
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }

    // Clear timers
    if (this.queueProcessor) {
      clearTimeout(this.queueProcessor);
      this.queueProcessor = null;
    }

    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }

    // Reject all pending requests
    this.requestQueue.forEach((request) => {
      request.reject(new Error('Provider disconnected'));
    });

    // Clear arrays
    this.requestQueue.length = 0;
    this.requestHistory.length = 0;

    this.isProcessingQueue = false;
  }

  private validateSymbol(symbol: string): void {
    if (!symbol || typeof symbol !== 'string') {
      throw new Error('Símbolo inválido');
    }

    if (!this.SUPPORTED_SYMBOLS.has(symbol.toUpperCase())) {
      throw new Error(`Símbolo ${symbol} no soportado por TwelveData`);
    }
  }

  private formatSymbolForTwelveData(symbol: string): string {
    // Twelve Data expects EUR/USD format for forex
    const normalized = symbol.toUpperCase();
    if (normalized.length === 6) {
      return `${normalized.substring(0, 3)}/${normalized.substring(3)}`;
    }
    return normalized;
  }

  private mapTimeFrameToTwelveData(timeFrame: TimeFrame): string {
    const mapping: Record<TimeFrame, string> = {
      [TimeFrame.M1]: '1min',
      [TimeFrame.M5]: '5min',
      [TimeFrame.M15]: '15min',
      [TimeFrame.M30]: '30min',
      [TimeFrame.H1]: '1h',
      [TimeFrame.H4]: '4h',
      [TimeFrame.D1]: '1day',
      [TimeFrame.W1]: '1week',
      [TimeFrame.MN1]: '1month',
    };

    return mapping[timeFrame] || '1h';
  }

  private getSymbolDescription(symbol: string): string {
    const descriptions: Record<string, string> = {
      EURUSD: 'Euro vs US Dollar',
      GBPUSD: 'British Pound vs US Dollar',
      USDJPY: 'US Dollar vs Japanese Yen',
      USDCHF: 'US Dollar vs Swiss Franc',
      AUDUSD: 'Australian Dollar vs US Dollar',
      USDCAD: 'US Dollar vs Canadian Dollar',
      NZDUSD: 'New Zealand Dollar vs US Dollar',
      EURGBP: 'Euro vs British Pound',
      EURJPY: 'Euro vs Japanese Yen',
      EURCHF: 'Euro vs Swiss Franc',
      EURAUD: 'Euro vs Australian Dollar',
      EURCAD: 'Euro vs Canadian Dollar',
      EURNZD: 'Euro vs New Zealand Dollar',
      GBPJPY: 'British Pound vs Japanese Yen',
      GBPCHF: 'British Pound vs Swiss Franc',
      GBPAUD: 'British Pound vs Australian Dollar',
      GBPCAD: 'British Pound vs Canadian Dollar',
      GBPNZD: 'British Pound vs New Zealand Dollar',
      AUDJPY: 'Australian Dollar vs Japanese Yen',
      AUDCHF: 'Australian Dollar vs Swiss Franc',
      AUDCAD: 'Australian Dollar vs Canadian Dollar',
      AUDNZD: 'Australian Dollar vs New Zealand Dollar',
      NZDJPY: 'New Zealand Dollar vs Japanese Yen',
      NZDCHF: 'New Zealand Dollar vs Swiss Franc',
      NZDCAD: 'New Zealand Dollar vs Canadian Dollar',
      CADJPY: 'Canadian Dollar vs Japanese Yen',
      CADCHF: 'Canadian Dollar vs Swiss Franc',
      CHFJPY: 'Swiss Franc vs Japanese Yen',
    };

    return descriptions[symbol] || `${symbol} Currency Pair`;
  }

  private getTypicalSpread(symbol: string): number {
    const spreads: Record<string, number> = {
      EURUSD: 0.00015, // 1.5 pips
      GBPUSD: 0.0002, // 2.0 pips
      USDJPY: 0.015, // 1.5 pips
      USDCHF: 0.0002, // 2.0 pips
      AUDUSD: 0.00018, // 1.8 pips
      USDCAD: 0.0002, // 2.0 pips
      NZDUSD: 0.00025, // 2.5 pips
      EURGBP: 0.0002, // 2.0 pips
      EURJPY: 0.02, // 2.0 pips
      EURCHF: 0.00025, // 2.5 pips
      EURAUD: 0.0003, // 3.0 pips
      EURCAD: 0.00035, // 3.5 pips
      EURNZD: 0.0004, // 4.0 pips
      GBPJPY: 0.025, // 2.5 pips
      GBPCHF: 0.00035, // 3.5 pips
      GBPAUD: 0.0004, // 4.0 pips
      GBPCAD: 0.00045, // 4.5 pips
      GBPNZD: 0.0005, // 5.0 pips
      AUDJPY: 0.02, // 2.0 pips
      AUDCHF: 0.0003, // 3.0 pips
      AUDCAD: 0.00035, // 3.5 pips
      AUDNZD: 0.0004, // 4.0 pips
      NZDJPY: 0.025, // 2.5 pips
      NZDCHF: 0.0004, // 4.0 pips
      NZDCAD: 0.00045, // 4.5 pips
      CADJPY: 0.025, // 2.5 pips
      CADCHF: 0.00035, // 3.5 pips
      CHFJPY: 0.025, // 2.5 pips
    };

    return spreads[symbol] || 0.0003; // Default 3.0 pips
  }

  private estimateVolume(): number {
    // Generate realistic volume estimate (Twelve Data doesn't provide real-time forex volume)
    return Math.floor(Math.random() * 5000000) + 1000000; // 1M to 6M
  }

  private getMarketStatus(): MarketStatus {
    const now = new Date();
    const hour = now.getUTCHours();
    const day = now.getUTCDay();

    // Forex market hours (approximate)
    if (day === 0 || (day === 6 && hour >= 22) || (day === 1 && hour < 22)) {
      return MarketStatus.CLOSED; // Weekend
    }

    if ((day === 5 && hour >= 22) || (day === 6 && hour < 22)) {
      return MarketStatus.CLOSED; // Friday evening to Sunday evening
    }

    return MarketStatus.OPEN;
  }

  /**
   * Subscribe to symbol updates (no-op for Twelve Data as it doesn't support real-time subscriptions)
   */
  async subscribeToSymbol(symbol: string): Promise<void> {
    this.validateSymbol(symbol);
    this.logger.debug(
      `📡 Suscripción a ${symbol} registrada (TwelveData usa polling)`,
    );
  }

  /**
   * Unsubscribe from symbol updates (no-op for Twelve Data)
   */
  async unsubscribeFromSymbol(symbol: string): Promise<void> {
    this.validateSymbol(symbol);
    this.logger.debug(`📡 Desuscripción de ${symbol} registrada`);
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
