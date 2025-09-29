import { Injectable, Logger } from '@nestjs/common';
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
export class TelegramBotService {
  private readonly logger = new Logger(TelegramBotService.name);
  private readonly botToken: string;
  private readonly chatId: string;
  private readonly isEnabled: boolean;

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

  async sendTradingSignal(signal: TradingSignalMessage): Promise<boolean> {
    if (!this.isEnabled) {
      this.logger.warn('📱 Telegram no configurado - señal no enviada');
      return false;
    }

    try {
      const message = this.formatTradingMessage(signal);

      const url = `https://api.telegram.org/bot${this.botToken}/sendMessage`;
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
      });

      if (response.ok) {
        this.logger.log(
          `📱✅ Señal enviada a Telegram: ${signal.symbol} ${signal.signal}`,
        );
        return true;
      } else {
        const error = await response.text();
        this.logger.error('📱❌ Error enviando mensaje a Telegram:', error);
        return false;
      }
    } catch (error) {
      this.logger.error('📱❌ Error en Telegram service:', error);
      return false;
    }
  }

  private formatTradingMessage(signal: TradingSignalMessage): string {
    const emoji = this.getSignalEmoji(signal.signal);
    const confidenceStars = this.getConfidenceStars(signal.confidence);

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
_${signal.reasoning}_

🕐 *${new Date(signal.timestamp).toLocaleString('es-ES', {
      timeZone: 'Europe/Madrid',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })}_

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
      hasToken: !!this.botToken,
      hasChatId: !!this.chatId,
      status: this.isEnabled ? 'active' : 'not_configured',
    };
  }
}
