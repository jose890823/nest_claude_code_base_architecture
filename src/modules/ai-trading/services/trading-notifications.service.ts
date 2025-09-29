import { Injectable, Logger } from '@nestjs/common';
import { TelegramBotService } from './telegram-bot.service';
import {
  TradingUpdate,
  TradingSignalFormat,
} from '../types/prompt-templates.types';

export interface ActiveTrade {
  id: string;
  symbol: string;
  signal: TradingSignalFormat;
  status: 'PENDING' | 'ACTIVE' | 'CLOSED';
  openTime: Date;
  closeTime?: Date;
  currentPrice: number;
  pnl?: number;
  updates: TradingUpdate[];
}

@Injectable()
export class TradingNotificationsService {
  private readonly logger = new Logger(TradingNotificationsService.name);
  private activeTrades: Map<string, ActiveTrade> = new Map();

  constructor(private readonly telegramBot: TelegramBotService) {
    this.logger.log('📢 Trading notifications service inicializado');
  }

  async createTrade(signal: TradingSignalFormat): Promise<string> {
    const tradeId = `trade_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    const trade: ActiveTrade = {
      id: tradeId,
      symbol: (signal as any).symbol || 'UNKNOWN',
      signal,
      status: 'PENDING',
      openTime: new Date(),
      currentPrice: signal.entryPrice,
      updates: [],
    };

    this.activeTrades.set(tradeId, trade);

    // Enviar señal inicial a Telegram
    await this.sendTradingSignalToTelegram(signal, tradeId);

    this.logger.log(
      `📊 Nueva operación creada: ${tradeId} - ${trade.symbol} ${signal.signal}`,
    );

    return tradeId;
  }

  async openTrade(tradeId: string, actualPrice: number): Promise<void> {
    const trade = this.activeTrades.get(tradeId);
    if (!trade) return;

    trade.status = 'ACTIVE';
    trade.currentPrice = actualPrice;

    // Enviar notificación directamente
    await this.handleTradeOpened(trade);
  }

  async updateTrade(
    tradeId: string,
    updateType: TradingUpdate['type'],
    details: any,
  ): Promise<void> {
    const trade = this.activeTrades.get(tradeId);
    if (!trade) return;

    const update: TradingUpdate = {
      type: updateType,
      symbol: trade.symbol,
      originalSignal: trade.signal,
      currentPrice: details.currentPrice || trade.currentPrice,
      timestamp: new Date().toISOString(),
      details,
    };

    trade.updates.push(update);
    trade.currentPrice = update.currentPrice;

    // Manejar actualización directamente
    await this.handleTradingUpdate(update);
  }

  private async handleTradingUpdate(update: TradingUpdate): Promise<void> {
    switch (update.type) {
      case 'SL_HIT':
        await this.handleStopLossHit(update);
        break;
      case 'TP_HIT':
        await this.handleTakeProfitHit(update);
        break;
      case 'SL_MODIFIED':
        await this.handleStopLossModified(update);
        break;
      case 'TP_MODIFIED':
        await this.handleTakeProfitModified(update);
        break;
      case 'TRAILING_STOP':
        await this.handleTrailingStop(update);
        break;
      case 'BREAKEVEN':
        await this.handleBreakeven(update);
        break;
      case 'POSITION_CLOSED':
        await this.handleTradeClosed(update);
        break;
    }
  }

  async closeTrade(
    tradeId: string,
    closePrice: number,
    reason: string,
  ): Promise<void> {
    const trade = this.activeTrades.get(tradeId);
    if (!trade) return;

    trade.status = 'CLOSED';
    trade.closeTime = new Date();
    trade.currentPrice = closePrice;

    // Calcular PnL
    const entryPrice = trade.signal.entryPrice;
    const pips =
      trade.signal.signal === 'BUY'
        ? closePrice - entryPrice
        : entryPrice - closePrice;

    trade.pnl = pips;

    const update: TradingUpdate = {
      type: 'POSITION_CLOSED',
      symbol: trade.symbol,
      originalSignal: trade.signal,
      currentPrice: closePrice,
      timestamp: new Date().toISOString(),
      details: {
        reason,
        pnl: pips,
        percentage: (pips / entryPrice) * 100,
      },
    };

    trade.updates.push(update);

    await this.handleTradeClosed(update);
  }

  getActiveTrades(): ActiveTrade[] {
    return Array.from(this.activeTrades.values()).filter(
      (trade) => trade.status === 'ACTIVE',
    );
  }

  getTrade(tradeId: string): ActiveTrade | null {
    return this.activeTrades.get(tradeId) || null;
  }

  getAllTrades(): ActiveTrade[] {
    return Array.from(this.activeTrades.values());
  }

  private async handleTradeOpened(trade: ActiveTrade): Promise<void> {
    if (!this.telegramBot.isConfigured()) return;

    const message = `
🎯 *OPERACIÓN ABIERTA* ✅

📊 *${trade.symbol}*
🔹 *Señal:* ${trade.signal.signal}
💰 *Precio Entrada:* ${trade.currentPrice}
🛡️ *Stop Loss:* ${trade.signal.stopLoss}
🎯 *Take Profit:* ${trade.signal.takeProfit}
⚡ *Confianza:* ${trade.signal.confidence}%

🆔 *ID:* \`${trade.id}\`
🕐 *${trade.openTime.toLocaleString('es-ES', { timeZone: 'Europe/Madrid' })}_

🚀 *¡Operación en marcha!*
    `.trim();

    await this.sendTelegramMessage(message);
  }

  private async handleStopLossHit(update: TradingUpdate): Promise<void> {
    if (!this.telegramBot.isConfigured()) return;

    const pnlEmoji = (update.details.pnl || 0) >= 0 ? '💚' : '❌';
    const pnlText = update.details.pnl
      ? `${update.details.pnl > 0 ? '+' : ''}${update.details.pnl.toFixed(4)}`
      : 'N/A';

    const message = `
🛡️ *STOP LOSS ALCANZADO* ${pnlEmoji}

📊 *${update.symbol}*
💰 *Precio Cierre:* ${update.currentPrice}
📉 *P&L:* ${pnlText} pips
📊 *Porcentaje:* ${update.details.percentage?.toFixed(2) || 'N/A'}%

🕐 *${new Date(update.timestamp).toLocaleString('es-ES', { timeZone: 'Europe/Madrid' })}_

${(update.details.pnl || 0) >= 0 ? '✅ ¡Riesgo controlado!' : '⚠️ Pérdida limitada como se planificó'}
    `.trim();

    await this.sendTelegramMessage(message);
  }

  private async handleTakeProfitHit(update: TradingUpdate): Promise<void> {
    if (!this.telegramBot.isConfigured()) return;

    const message = `
🎯 *TAKE PROFIT ALCANZADO* 💚🎉

📊 *${update.symbol}*
💰 *Precio Cierre:* ${update.currentPrice}
📈 *P&L:* +${update.details.pnl?.toFixed(4) || 'N/A'} pips
📊 *Porcentaje:* +${update.details.percentage?.toFixed(2) || 'N/A'}%

🕐 *${new Date(update.timestamp).toLocaleString('es-ES', { timeZone: 'Europe/Madrid' })}_

🎊 *¡OBJETIVO ALCANZADO!* ✨
    `.trim();

    await this.sendTelegramMessage(message);
  }

  private async handleStopLossModified(update: TradingUpdate): Promise<void> {
    if (!this.telegramBot.isConfigured()) return;

    const message = `
🔧 *STOP LOSS MODIFICADO* 🛡️

📊 *${update.symbol}*
📉 *Precio Anterior:* ${update.details.oldValue}
📈 *Precio Nuevo:* ${update.details.newValue}
💰 *Precio Actual:* ${update.currentPrice}

💡 *Razón:* ${update.details.reason || 'Ajuste de gestión de riesgo'}

🕐 *${new Date(update.timestamp).toLocaleString('es-ES', { timeZone: 'Europe/Madrid' })}_
    `.trim();

    await this.sendTelegramMessage(message);
  }

  private async handleTakeProfitModified(update: TradingUpdate): Promise<void> {
    if (!this.telegramBot.isConfigured()) return;

    const message = `
🎯 *TAKE PROFIT MODIFICADO* 📈

📊 *${update.symbol}*
📉 *Precio Anterior:* ${update.details.oldValue}
📈 *Precio Nuevo:* ${update.details.newValue}
💰 *Precio Actual:* ${update.currentPrice}

💡 *Razón:* ${update.details.reason || 'Optimización de beneficios'}

🕐 *${new Date(update.timestamp).toLocaleString('es-ES', { timeZone: 'Europe/Madrid' })}_
    `.trim();

    await this.sendTelegramMessage(message);
  }

  private async handleTrailingStop(update: TradingUpdate): Promise<void> {
    if (!this.telegramBot.isConfigured()) return;

    const message = `
🔄 *TRAILING STOP ACTIVADO* 📈

📊 *${update.symbol}*
🛡️ *Nuevo Stop Loss:* ${update.details.newValue}
💰 *Precio Actual:* ${update.currentPrice}
📊 *Distancia:* ${update.details.reason || 'N/A'} pips

🚀 *¡Protegiendo beneficios automáticamente!*

🕐 *${new Date(update.timestamp).toLocaleString('es-ES', { timeZone: 'Europe/Madrid' })}_
    `.trim();

    await this.sendTelegramMessage(message);
  }

  private async handleBreakeven(update: TradingUpdate): Promise<void> {
    if (!this.telegramBot.isConfigured()) return;

    const message = `
⚖️ *BREAKEVEN ACTIVADO* 🛡️✨

📊 *${update.symbol}*
🎯 *Stop Loss movido a:* ${update.details.newValue}
💰 *Precio Actual:* ${update.currentPrice}

🔒 *¡Operación sin riesgo!*
✅ Ya no hay posibilidad de pérdida

🕐 *${new Date(update.timestamp).toLocaleString('es-ES', { timeZone: 'Europe/Madrid' })}_
    `.trim();

    await this.sendTelegramMessage(message);
  }

  private async handleTradeClosed(update: TradingUpdate): Promise<void> {
    if (!this.telegramBot.isConfigured()) return;

    const pnlEmoji = (update.details.pnl || 0) >= 0 ? '💚' : '❌';
    const resultEmoji = (update.details.pnl || 0) >= 0 ? '🎉' : '📉';

    const message = `
🔚 *OPERACIÓN CERRADA* ${resultEmoji}

📊 *${update.symbol}*
💰 *Precio Cierre:* ${update.currentPrice}
📊 *P&L Final:* ${update.details.pnl ? (update.details.pnl > 0 ? '+' : '') + update.details.pnl.toFixed(4) : 'N/A'} pips ${pnlEmoji}
📈 *Porcentaje:* ${update.details.percentage ? (update.details.percentage > 0 ? '+' : '') + update.details.percentage.toFixed(2) : 'N/A'}%

💡 *Razón:* ${update.details.reason || 'Cierre manual'}

🕐 *${new Date(update.timestamp).toLocaleString('es-ES', { timeZone: 'Europe/Madrid' })}_

${(update.details.pnl || 0) >= 0 ? '✅ ¡Operación exitosa!' : '📚 Experiencia de aprendizaje'}
    `.trim();

    await this.sendTelegramMessage(message);
  }

  private async sendTradingSignalToTelegram(
    signal: TradingSignalFormat,
    tradeId: string,
  ): Promise<void> {
    if (!this.telegramBot.isConfigured()) return;

    const emoji =
      signal.signal === 'BUY'
        ? '🟢📈'
        : signal.signal === 'SELL'
          ? '🔴📉'
          : '🟡⏸️';
    const confidenceStars = this.getConfidenceStars(signal.confidence);

    const reasoningText = this.escapeMarkdown(signal.reasoning || 'Análisis automático IA');
    const dateText = this.escapeMarkdown(new Date().toLocaleString('es-ES', { timeZone: 'Europe/Madrid' }));
    const tradeIdText = this.escapeMarkdown(tradeId);
    const symbolText = this.escapeMarkdown((signal as any).symbol || 'N/A');

    const message = `
🤖 *NUEVA SEÑAL DE IA* ${emoji}

📊 *${symbolText}*
🎯 *${signal.signal}* ${confidenceStars}
⚡ *Confianza:* ${signal.confidence}%
💰 *Entrada:* ${signal.entryPrice}
🛡️ *Stop Loss:* ${signal.stopLoss}
🎯 *Take Profit:* ${signal.takeProfit}
📊 *R/R:* 1:${signal.riskReward?.toFixed(1) || 'N/A'}

⏰ *Timeframe:* ${signal.timeHorizon}
🧠 *Nivel de Riesgo:* ${signal.riskLevel}

📝 *Análisis IA:*
${reasoningText}

🆔 *Trade ID:* \`${tradeIdText}\`
🕐 ${dateText}

⚠️ *Riesgo bajo tu responsabilidad*
    `.trim();

    await this.sendTelegramMessage(message);
  }

  private async sendTelegramMessage(message: string): Promise<void> {
    if (!this.telegramBot.isConfigured()) return;

    try {
      const url = `https://api.telegram.org/bot${this.telegramBot.getBotToken()}/sendMessage`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: this.telegramBot.getChatId(),
          text: message,
          parse_mode: 'Markdown',
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.ok) {
        this.logger.log('📱✅ Notificación enviada a Telegram');
      } else {
        const errorData = await response.json().catch(() => ({ description: 'Unknown error' }));
        this.logger.error(`📱❌ Error ${response.status}:`, errorData.description);
      }
    } catch (error) {
      if (error.name === 'AbortError') {
        this.logger.error('📱❌ Timeout enviando notificación a Telegram');
      } else {
        this.logger.error('📱❌ Error enviando notificación a Telegram:', error);
      }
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

  private escapeMarkdown(text: string): string {
    return text.replace(/[_*[\]()~`>#+=|{}.!-]/g, '\\$&');
  }
}
