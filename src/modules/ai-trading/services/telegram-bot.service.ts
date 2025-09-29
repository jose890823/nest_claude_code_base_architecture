import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface TradingSignalMessage {
  symbol: string;
  signal: 'BUY' | 'SELL' | 'HOLD';
  confidence: number;
  currentPrice: number;
  targetPrice?: number;
  stopLoss?: number;
  reasoning: string;
  timeFrame: string;
  strategy: string;
  timestamp: string;
}

@Injectable()
export class TelegramBotService implements OnModuleInit {
  private readonly logger = new Logger(TelegramBotService.name);
  private readonly botToken: string;
  private readonly chatId: string;
  private readonly isEnabled: boolean;
  private isConnected: boolean = false;
  private readonly maxRetries: number = 3;
  private readonly timeout: number = 10000;

  constructor(private readonly configService: ConfigService) {
    this.botToken = this.configService.get<string>('TELEGRAM_BOT_TOKEN') || '';
    this.chatId = this.configService.get<string>('TELEGRAM_CHAT_ID') || '';
    this.isEnabled = !!(this.botToken && this.chatId);

    if (this.isEnabled) {
      this.logger.log('📱 Telegram Bot Service inicializado correctamente');
    } else {
      this.logger.warn(
        '📱 Telegram Bot deshabilitado - configurar TELEGRAM_BOT_TOKEN y TELEGRAM_CHAT_ID',
      );
    }
  }

  async onModuleInit() {
    if (this.isEnabled) {
      await this.validateConnection();
    }
  }

  async sendTradingSignal(signal: TradingSignalMessage): Promise<boolean> {
    if (!this.isEnabled) {
      this.logger.warn('📱 Telegram no configurado - señal no enviada');
      return false;
    }

    if (!this.isConnected) {
      this.logger.warn('📱 Bot desconectado - intentando reconectar...');
      await this.validateConnection();
      if (!this.isConnected) {
        return false;
      }
    }

    const message = this.formatTradingMessage(signal);
    return this.sendMessageWithRetry(message, `Señal: ${signal.symbol} ${signal.signal}`);
  }

  private formatTradingMessage(signal: TradingSignalMessage): string {
    const emoji = this.getSignalEmoji(signal.signal);
    const confidenceStars = this.getConfidenceStars(signal.confidence);

    // Escapar texto para evitar errores de parsing Markdown
    const escapeMarkdown = (text: string): string => {
      return text.replace(/[_*[\]()~`>#+=|{}.!-]/g, '\\$&');
    };

    const reasoningText = escapeMarkdown(signal.reasoning || 'Análisis automático IA');
    const timeText = new Date(signal.timestamp).toLocaleString('es-ES', {
      timeZone: 'Europe/Madrid',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    return `
🤖 *SEÑAL DE TRADING IA* ${emoji}

📊 *${signal.symbol}*
🎯 *${signal.signal}* ${confidenceStars}
⚡ *Confianza:* ${signal.confidence}%
💰 *Precio Actual:* ${signal.currentPrice}
${signal.targetPrice ? `🎯 *Objetivo:* ${signal.targetPrice}` : ''}
${signal.stopLoss ? `🛡️ *Stop Loss:* ${signal.stopLoss}` : ''}

⏰ *Timeframe:* ${signal.timeFrame}
🧠 *Estrategia:* ${signal.strategy}

📝 *Análisis IA:*
${reasoningText}

🕐 ${escapeMarkdown(timeText)}

⚠️ *Riesgo bajo tu responsabilidad*
    `.trim();
  }

  private getSignalEmoji(signal: string): string {
    switch (signal) {
      case 'BUY':
        return '🟢📈';
      case 'SELL':
        return '🔴📉';
      case 'HOLD':
        return '🟡⏸️';
      default:
        return '⚪';
    }
  }

  private getConfidenceStars(confidence: number): string {
    if (confidence >= 85) return '⭐⭐⭐⭐⭐';
    if (confidence >= 75) return '⭐⭐⭐⭐';
    if (confidence >= 65) return '⭐⭐⭐';
    if (confidence >= 55) return '⭐⭐';
    if (confidence >= 45) return '⭐';
    return '';
  }

  async sendTestMessage(): Promise<boolean> {
    const testSignal: TradingSignalMessage = {
      symbol: 'EURUSD',
      signal: 'BUY',
      confidence: 78,
      currentPrice: 1.175,
      targetPrice: 1.182,
      stopLoss: 1.168,
      reasoning:
        'Análisis de prueba - Claude AI detecta momentum alcista con RSI en zona de sobrecompra pero MACD confirmando tendencia. Recomendación basada en confluencia técnica.',
      timeFrame: '1h',
      strategy: 'AI Scalping',
      timestamp: new Date().toISOString(),
    };

    return this.sendTradingSignal(testSignal);
  }

  async sendClaudeAnalysisResult(
    symbol: string,
    analysis: any,
    technicalData: any,
  ): Promise<boolean> {
    if (!this.isEnabled) return false;

    try {
      const signal: TradingSignalMessage = {
        symbol: symbol,
        signal: this.mapRecommendationToSignal(analysis.recommendation),
        confidence: Math.round(analysis.confidenceScore || 50),
        currentPrice: technicalData.currentPrice,
        targetPrice: analysis.targetPrice,
        stopLoss: analysis.stopLoss,
        reasoning: analysis.reasoning || 'Análisis avanzado de Claude AI',
        timeFrame: analysis.timeHorizon || '1h',
        strategy: 'Claude AI Analysis',
        timestamp: new Date().toISOString(),
      };

      return this.sendTradingSignal(signal);
    } catch (error) {
      this.logger.error('Error enviando análisis Claude:', error);
      return false;
    }
  }

  private mapRecommendationToSignal(
    recommendation: string,
  ): 'BUY' | 'SELL' | 'HOLD' {
    const rec = recommendation?.toLowerCase();
    if (rec?.includes('buy') || rec?.includes('compra')) return 'BUY';
    if (rec?.includes('sell') || rec?.includes('venta')) return 'SELL';
    return 'HOLD';
  }

  isConfigured(): boolean {
    return this.isEnabled;
  }

  getStatus() {
    return {
      enabled: this.isEnabled,
      connected: this.isConnected,
      hasToken: !!this.botToken,
      hasChatId: !!this.chatId,
      status: this.isEnabled
        ? (this.isConnected ? 'connected' : 'disconnected')
        : 'not_configured',
    };
  }

  async validateConnection(): Promise<boolean> {
    if (!this.isEnabled) {
      this.isConnected = false;
      return false;
    }

    try {
      const url = `https://api.telegram.org/bot${this.botToken}/getMe`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.timeout);

      const response = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.ok) {
        const data = await response.json();
        if (data.ok) {
          this.isConnected = true;
          this.logger.log(`📱✅ Bot conectado: @${data.result.username}`);
          return true;
        }
      }

      const errorData = await response.json().catch(() => ({ description: 'Unknown error' }));
      this.logger.error(`📱❌ Error de conexión con Telegram:`, {
        status: response.status,
        error: errorData.description
      });

      this.isConnected = false;
      return false;
    } catch (error) {
      if (error.name === 'AbortError') {
        this.logger.error('📱❌ Timeout conectando con Telegram');
      } else {
        this.logger.error('📱❌ Error validando conexión:', error);
      }
      this.isConnected = false;
      return false;
    }
  }

  async sendMessageWithRetry(message: string, description: string = 'Mensaje'): Promise<boolean> {
    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        const success = await this.sendMessage(message);
        if (success) {
          this.logger.log(`📱✅ ${description} enviado correctamente`);
          return true;
        }
      } catch (error) {
        this.logger.warn(`📱⚠️ Intento ${attempt}/${this.maxRetries} falló:`, error.message);

        if (attempt < this.maxRetries) {
          const delay = Math.pow(2, attempt) * 1000; // Exponential backoff
          await new Promise(resolve => setTimeout(resolve, delay));

          // Revalidar conexión antes del siguiente intento
          await this.validateConnection();
        }
      }
    }

    this.logger.error(`📱❌ ${description} falló después de ${this.maxRetries} intentos`);
    return false;
  }

  private async sendMessage(message: string): Promise<boolean> {
    const url = `https://api.telegram.org/bot${this.botToken}/sendMessage`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          chat_id: this.chatId,
          text: message,
          parse_mode: 'Markdown',
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.ok) {
        this.isConnected = true;
        return true;
      }

      // Manejar errores específicos
      const errorData = await response.json().catch(() => ({ description: 'Unknown error' }));

      if (response.status === 401) {
        this.logger.error('📱❌ Token de bot inválido');
        this.isConnected = false;
      } else if (response.status === 400 && errorData.description?.includes('chat not found')) {
        this.logger.error('📱❌ Chat ID inválido');
        this.isConnected = false;
      } else if (response.status === 429) {
        this.logger.warn('📱⚠️ Rate limit alcanzado');
        throw new Error('Rate limit');
      } else {
        this.logger.error(`📱❌ Error HTTP ${response.status}:`, errorData.description);
        throw new Error(`HTTP ${response.status}: ${errorData.description}`);
      }

      return false;
    } catch (error) {
      clearTimeout(timeoutId);

      if (error.name === 'AbortError') {
        throw new Error('Timeout');
      }
      throw error;
    }
  }

  getBotToken(): string {
    return this.botToken;
  }

  getChatId(): string {
    return this.chatId;
  }
}
