import { Injectable, Logger } from '@nestjs/common';
import { SignalGeneratorAdvancedService } from './signal-generator-advanced.service';
import { TradingNotificationsService } from './trading-notifications.service';
import { ClaudeAIService } from './claude-ai.service';

export enum BotInterval {
  ONE_MINUTE = 60000, // 1 minuto
  FIVE_MINUTES = 300000, // 5 minutos
  FIFTEEN_MINUTES = 900000, // 15 minutos
  THIRTY_MINUTES = 1800000, // 30 minutos
  ONE_HOUR = 3600000, // 1 hora
}

export interface BotConfig {
  symbols: string[];
  interval: BotInterval;
  minConfidence: number;
  timeFrame: string;
  strategy: string;
}

export interface BotStatus {
  isRunning: boolean;
  config: BotConfig;
  stats: {
    totalScans: number;
    signalsGenerated: number;
    lastScanTime: Date | null;
    nextScanTime: Date | null;
    uptime: number;
  };
}

@Injectable()
export class TradingBotAutoService {
  private readonly logger = new Logger(TradingBotAutoService.name);

  // Estado del bot
  private isRunning = false;
  private intervalId: NodeJS.Timeout | null = null;
  private startTime: Date | null = null;

  // Configuración del bot
  private config: BotConfig = {
    symbols: ['XAUUSD', 'EURUSD', 'USDJPY', 'GBPUSD'],
    interval: BotInterval.FIFTEEN_MINUTES,
    minConfidence: 70,
    timeFrame: '1h',
    strategy: 'ai-scalping-v1',
  };

  // Estadísticas
  private stats = {
    totalScans: 0,
    signalsGenerated: 0,
    lastScanTime: null as Date | null,
    nextScanTime: null as Date | null,
  };

  constructor(
    private readonly signalGeneratorAdvanced: SignalGeneratorAdvancedService,
    private readonly tradingNotifications: TradingNotificationsService,
    private readonly claudeAI: ClaudeAIService,
  ) {
    this.logger.log('🤖 Trading Bot Auto Service inicializado');
  }

  /**
   * Iniciar el bot con la configuración actual
   */
  async startBot(): Promise<{ success: boolean; message: string }> {
    if (this.isRunning) {
      return {
        success: false,
        message: 'El bot ya está en ejecución',
      };
    }

    this.isRunning = true;
    this.startTime = new Date();

    this.logger.log('🚀 Iniciando Trading Bot...');
    this.logger.log(`📊 Símbolos: ${this.config.symbols.join(', ')}`);
    this.logger.log(
      `⏱️  Intervalo: ${this.config.interval / 60000} minutos`,
    );
    this.logger.log(`🎯 Confianza mínima: ${this.config.minConfidence}%`);

    // Ejecutar escaneo inmediato
    await this.scanMarkets();

    // Programar escaneos periódicos
    this.scheduleScans();

    return {
      success: true,
      message: `Bot iniciado correctamente. Escaneando cada ${this.config.interval / 60000} minutos`,
    };
  }

  /**
   * Detener el bot
   */
  stopBot(): { success: boolean; message: string } {
    if (!this.isRunning) {
      return {
        success: false,
        message: 'El bot no está en ejecución',
      };
    }

    this.isRunning = false;

    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }

    this.logger.log('🛑 Trading Bot detenido');

    const uptime = this.startTime
      ? Date.now() - this.startTime.getTime()
      : 0;
    const uptimeMinutes = Math.floor(uptime / 60000);

    return {
      success: true,
      message: `Bot detenido. Tiempo de ejecución: ${uptimeMinutes} minutos. Señales generadas: ${this.stats.signalsGenerated}`,
    };
  }

  /**
   * Actualizar configuración del bot
   */
  updateConfig(newConfig: Partial<BotConfig>): {
    success: boolean;
    message: string;
  } {
    const wasRunning = this.isRunning;

    // Si está corriendo, detenerlo primero
    if (wasRunning) {
      this.stopBot();
    }

    // Actualizar configuración
    this.config = {
      ...this.config,
      ...newConfig,
    };

    this.logger.log('⚙️ Configuración actualizada:');
    this.logger.log(`  Símbolos: ${this.config.symbols.join(', ')}`);
    this.logger.log(`  Intervalo: ${this.config.interval / 60000} min`);
    this.logger.log(`  Confianza: ${this.config.minConfidence}%`);

    // Si estaba corriendo, reiniciar con nueva configuración
    if (wasRunning) {
      this.startBot();
      return {
        success: true,
        message: 'Configuración actualizada y bot reiniciado',
      };
    }

    return {
      success: true,
      message: 'Configuración actualizada correctamente',
    };
  }

  /**
   * Obtener estado actual del bot
   */
  getStatus(): BotStatus {
    const uptime =
      this.startTime && this.isRunning
        ? Date.now() - this.startTime.getTime()
        : 0;

    return {
      isRunning: this.isRunning,
      config: this.config,
      stats: {
        ...this.stats,
        uptime,
      },
    };
  }

  /**
   * Programar escaneos periódicos
   */
  private scheduleScans(): void {
    this.intervalId = setInterval(async () => {
      if (this.isRunning) {
        await this.scanMarkets();
      }
    }, this.config.interval);

    // Calcular próximo escaneo
    this.stats.nextScanTime = new Date(Date.now() + this.config.interval);
  }

  /**
   * Escanear mercados y generar señales
   */
  private async scanMarkets(): Promise<void> {
    if (!this.isRunning) return;

    this.logger.log(
      '🔍 ============================================',
    );
    this.logger.log('🔍 Iniciando escaneo de mercados...');
    this.stats.totalScans++;
    this.stats.lastScanTime = new Date();

    try {
      // Mapeo de símbolos para TwelveData
      const symbolMap: Record<string, string> = {
        EURUSD: 'EUR/USD',
        USDJPY: 'USD/JPY',
        GBPUSD: 'GBP/USD',
        AUDUSD: 'AUD/USD',
        USDCAD: 'USD/CAD',
        USDCHF: 'USD/CHF',
        NZDUSD: 'NZD/USD',
        EURGBP: 'EUR/GBP',
        EURJPY: 'EUR/JPY',
        XAUUSD: 'XAU/USD',
        XAGUSD: 'XAG/USD',
      };

      const signalsPromises = this.config.symbols.map(async (symbol) => {
        try {
          const twelveDataSymbol = symbolMap[symbol] || symbol;

          // 1. Obtener precio actual de TwelveData
          const marketDataResponse = await fetch(
            `https://api.twelvedata.com/price?symbol=${twelveDataSymbol}&apikey=${process.env.TWELVE_DATA_API_KEY}`,
          );

          if (!marketDataResponse.ok) {
            this.logger.warn(
              `⚠️ Error obteniendo datos de ${symbol}: ${marketDataResponse.status}`,
            );
            return null;
          }

          const marketData = await marketDataResponse.json();

          if (!marketData.price || parseFloat(marketData.price) === 0) {
            this.logger.warn(`⚠️ Precio inválido para ${symbol}`);
            return null;
          }

          const currentPrice = parseFloat(marketData.price);

          // 2. Preparar datos para análisis Claude
          const analyzeInput = {
            templateId: this.config.strategy,
            symbol: symbol,
            timeFrame: this.config.timeFrame,
            marketData: {
              currentPrice,
              volume: 1000000,
              spread: 0.002,
              session: this.getMarketSession(),
            },
            technicalIndicators: {
              rsi: Math.random() * 100, // Simular RSI
              macd: 'neutral',
              ema20: currentPrice * 0.999,
              ema50: currentPrice * 0.998,
              bollingerBands: 'middle',
              volume: 1000000,
              atr: currentPrice * 0.01,
            },
            customParameters: {
              maxStopLossPips: 30,
              minRiskReward: 1.5,
            },
          };

          // 3. Ejecutar análisis con Claude AI
          const claudeResult =
            await this.claudeAI.analyzeWithTemplate(analyzeInput);

          return {
            ...claudeResult.signal,
            symbol,
            timestamp: new Date(),
          };
        } catch (error) {
          this.logger.error(
            `❌ Error analizando ${symbol}: ${error.message}`,
          );
          return null;
        }
      });

      const allSignals = await Promise.all(signalsPromises);

      // Filtrar señales válidas (solo BUY/SELL con confianza >= minConfidence)
      const validSignals = allSignals.filter(
        (signal) =>
          signal &&
          signal.confidence >= this.config.minConfidence &&
          signal.signal !== 'HOLD',
      );

      this.logger.log(
        `📊 Escaneo completado: ${allSignals.length} símbolos analizados`,
      );
      this.logger.log(
        `✅ Señales válidas encontradas: ${validSignals.length}`,
      );

      // Enviar señales válidas a Telegram
      for (const signal of validSignals) {
        if (!signal) continue; // Skip null signals

        try {
          const tradeId = await this.tradingNotifications.createTrade(signal as any);

          this.stats.signalsGenerated++;

          this.logger.log(
            `📱 Señal enviada a Telegram: ${signal.symbol} ${signal.signal} (${signal.confidence}%) - TradeID: ${tradeId}`,
          );
        } catch (error) {
          this.logger.error(
            `❌ Error enviando señal de ${signal.symbol}: ${error.message}`,
          );
        }
      }

      // Calcular próximo escaneo
      this.stats.nextScanTime = new Date(Date.now() + this.config.interval);

      this.logger.log(
        `⏱️  Próximo escaneo: ${this.stats.nextScanTime.toLocaleTimeString()}`,
      );
      this.logger.log(
        '🔍 ============================================',
      );
    } catch (error) {
      this.logger.error(`❌ Error en escaneo de mercados: ${error.message}`);
    }
  }

  /**
   * Determinar sesión del mercado actual
   */
  private getMarketSession(): string {
    const hour = new Date().getUTCHours();

    if (hour >= 0 && hour < 8) return 'tokyo';
    if (hour >= 8 && hour < 16) return 'london';
    if (hour >= 16 && hour < 24) return 'newyork';

    return 'tokyo';
  }

  /**
   * Resetear estadísticas
   */
  resetStats(): void {
    this.stats = {
      totalScans: 0,
      signalsGenerated: 0,
      lastScanTime: null,
      nextScanTime: null,
    };
    this.logger.log('📊 Estadísticas reseteadas');
  }
}