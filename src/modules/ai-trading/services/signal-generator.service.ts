import { Injectable, Logger } from '@nestjs/common';
import { AIAnalysisSimpleService } from './ai-analysis-simple.service';
import {
  TradingSignalDto,
  SignalType,
  SignalStrength,
  TimeFrame,
  CreateSignalDto,
  SignalFilterDto,
} from '../dto/trading-signal.dto';
import { AnalysisResultDto } from '../dto/analysis-result.dto';

interface SignalStrategy {
  name: string;
  minConfidence: number;
  riskRewardRatio: number;
  stopLossPercentage: number;
  takeProfitPercentage: number;
}

@Injectable()
export class SignalGeneratorService {
  private readonly logger = new Logger(SignalGeneratorService.name);
  private signalHistory: Map<string, TradingSignalDto[]> = new Map();

  private readonly strategies: Record<string, SignalStrategy> = {
    conservative: {
      name: 'Conservative',
      minConfidence: 80,
      riskRewardRatio: 2.0,
      stopLossPercentage: 1.0,
      takeProfitPercentage: 2.0,
    },
    moderate: {
      name: 'Moderate',
      minConfidence: 65,
      riskRewardRatio: 1.5,
      stopLossPercentage: 1.5,
      takeProfitPercentage: 2.25,
    },
    aggressive: {
      name: 'Aggressive',
      minConfidence: 50,
      riskRewardRatio: 1.2,
      stopLossPercentage: 2.0,
      takeProfitPercentage: 2.4,
    },
    scalping: {
      name: 'Scalping',
      minConfidence: 70,
      riskRewardRatio: 1.0,
      stopLossPercentage: 0.5,
      takeProfitPercentage: 0.5,
    },
  };

  constructor(private readonly aiAnalysisService: AIAnalysisSimpleService) {
    this.logger.log('🔧 Signal Generator Service inicializado');
  }

  /**
   * Generar señal de trading basada en análisis AI
   */
  async generateSignal(
    createSignalDto: CreateSignalDto,
  ): Promise<TradingSignalDto | null> {
    const { symbol, timeFrame, strategy = 'moderate' } = createSignalDto;

    this.logger.log(
      `📡 Generando señal para ${symbol} en ${timeFrame} (estrategia: ${strategy})`,
    );

    try {
      // Realizar análisis AI completo
      const analysis = await this.aiAnalysisService.analyzeSymbol(
        symbol,
        timeFrame,
      );

      // Verificar si cumple criterios mínimos
      const selectedStrategy = this.strategies[strategy];
      if (!selectedStrategy) {
        throw new Error(`Estrategia ${strategy} no encontrada`);
      }

      if (analysis.overallScore < selectedStrategy.minConfidence) {
        this.logger.debug(
          `❌ Señal rechazada para ${symbol}: score ${analysis.overallScore} < ${selectedStrategy.minConfidence}`,
        );
        return null;
      }

      // Generar señal
      const signal = await this.createTradingSignal(
        analysis,
        selectedStrategy,
        timeFrame,
      );

      // Guardar en historial
      this.saveSignalToHistory(signal);

      this.logger.log(
        `✅ Señal generada para ${symbol}: ${signal.type} (confidence: ${signal.confidence}%)`,
      );
      return signal;
    } catch (error) {
      this.logger.error(`❌ Error generando señal para ${symbol}:`, error);
      throw error;
    }
  }

  /**
   * Generar múltiples señales para una lista de símbolos
   */
  async generateBatchSignals(
    symbols: string[],
    timeFrame: TimeFrame = TimeFrame.H1,
    strategy: string = 'moderate',
  ): Promise<TradingSignalDto[]> {
    this.logger.log(
      `📊 Generando señales batch para ${symbols.length} símbolos`,
    );

    const signals: TradingSignalDto[] = [];

    const results = await Promise.allSettled(
      symbols.map((symbol) =>
        this.generateSignal({ symbol, timeFrame, strategy }),
      ),
    );

    results.forEach((result, index) => {
      if (result.status === 'fulfilled' && result.value) {
        signals.push(result.value);
      } else if (result.status === 'rejected') {
        this.logger.warn(
          `Fallo generando señal para ${symbols[index]}:`,
          result.reason,
        );
      }
    });

    this.logger.log(
      `✅ Generadas ${signals.length}/${symbols.length} señales exitosamente`,
    );
    return signals;
  }

  /**
   * Obtener señales filtradas del historial
   */
  getSignals(filter: SignalFilterDto): TradingSignalDto[] {
    let allSignals: TradingSignalDto[] = [];

    // Recopilar todas las señales del historial
    for (const signals of this.signalHistory.values()) {
      allSignals = [...allSignals, ...signals];
    }

    // Aplicar filtros
    let filteredSignals = allSignals;

    if (filter.symbol) {
      filteredSignals = filteredSignals.filter(
        (s) => s.symbol === filter.symbol,
      );
    }

    if (filter.type) {
      filteredSignals = filteredSignals.filter((s) => s.type === filter.type);
    }

    if (filter.timeFrame) {
      filteredSignals = filteredSignals.filter(
        (s) => s.timeFrame === filter.timeFrame,
      );
    }

    if (filter.minConfidence != null) {
      filteredSignals = filteredSignals.filter(
        (s) => s.confidence >= filter.minConfidence!,
      );
    }

    // Ordenar por timestamp descendente y limitar
    filteredSignals.sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );

    return filteredSignals.slice(0, filter.limit || 10);
  }

  /**
   * Analizar rendimiento de señales pasadas
   */
  analyzeSignalPerformance(symbol?: string): {
    totalSignals: number;
    winRate: number;
    avgRiskReward: number;
    profitFactor: number;
    bestStrategy: string;
  } {
    const signals = symbol
      ? this.signalHistory.get(symbol) || []
      : Array.from(this.signalHistory.values()).flat();

    if (signals.length === 0) {
      return {
        totalSignals: 0,
        winRate: 0,
        avgRiskReward: 0,
        profitFactor: 0,
        bestStrategy: 'moderate',
      };
    }

    // Simular resultados (en producción, usar datos reales de trading)
    const simulatedResults = signals.map((signal) => ({
      ...signal,
      result: Math.random() > 0.4 ? 'win' : 'loss', // 60% win rate simulado
      pnl:
        signal.type === SignalType.BUY
          ? (Math.random() - 0.3) * signal.riskRewardRatio
          : (Math.random() - 0.3) * signal.riskRewardRatio,
    }));

    const wins = simulatedResults.filter((s) => s.result === 'win').length;
    const winRate = wins / signals.length;

    const avgRiskReward =
      signals.reduce((sum, s) => sum + s.riskRewardRatio, 0) / signals.length;

    const totalProfit = simulatedResults
      .filter((s) => s.pnl > 0)
      .reduce((sum, s) => sum + s.pnl, 0);
    const totalLoss = Math.abs(
      simulatedResults
        .filter((s) => s.pnl < 0)
        .reduce((sum, s) => sum + s.pnl, 0),
    );
    const profitFactor =
      totalLoss === 0 ? totalProfit : totalProfit / totalLoss;

    // Analizar mejor estrategia
    const strategyPerformance = Object.keys(this.strategies).map(
      (strategy) => ({
        strategy,
        count: signals.filter((s) => s.strategy === strategy).length,
      }),
    );

    const bestStrategy = strategyPerformance.reduce(
      (best, current) => (current.count > best.count ? current : best),
      { strategy: 'moderate', count: 0 },
    ).strategy;

    return {
      totalSignals: signals.length,
      winRate: Number((winRate * 100).toFixed(2)),
      avgRiskReward: Number(avgRiskReward.toFixed(2)),
      profitFactor: Number(profitFactor.toFixed(2)),
      bestStrategy,
    };
  }

  /**
   * Obtener señales activas (últimas 24 horas)
   */
  getActiveSignals(): TradingSignalDto[] {
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    let allSignals: TradingSignalDto[] = [];

    for (const signals of this.signalHistory.values()) {
      allSignals = [...allSignals, ...signals];
    }

    return allSignals
      .filter((signal) => new Date(signal.timestamp) >= twentyFourHoursAgo)
      .sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
      );
  }

  /**
   * Validar señal antes de enviarla
   */
  async validateSignal(signal: TradingSignalDto): Promise<{
    isValid: boolean;
    reasons: string[];
  }> {
    const reasons: string[] = [];

    // Validar confianza mínima
    if (signal.confidence < 50) {
      reasons.push('Confianza muy baja');
    }

    // Validar risk/reward ratio
    if (signal.riskRewardRatio < 1) {
      reasons.push('Risk/Reward ratio desfavorable');
    }

    // Validar que no haya señales conflictivas recientes
    const recentSignals = this.getRecentSignals(signal.symbol, 1); // última hora
    const conflictingSignal = recentSignals.find(
      (s) => s.type !== signal.type && s.confidence > 60,
    );

    if (conflictingSignal) {
      reasons.push('Señal conflictiva reciente detectada');
    }

    // Validar niveles de precios
    if (signal.stopLoss && signal.takeProfit) {
      const isValidLevels =
        signal.type === SignalType.BUY
          ? signal.stopLoss < signal.entryPrice &&
            signal.takeProfit > signal.entryPrice
          : signal.stopLoss > signal.entryPrice &&
            signal.takeProfit < signal.entryPrice;

      if (!isValidLevels) {
        reasons.push('Niveles de Stop Loss o Take Profit inválidos');
      }
    }

    return {
      isValid: reasons.length === 0,
      reasons,
    };
  }

  private async createTradingSignal(
    analysis: AnalysisResultDto,
    strategy: SignalStrategy,
    timeFrame: string,
  ): Promise<TradingSignalDto> {
    // Determinar tipo de señal
    const signalType = this.determineSignalType(analysis);

    // Calcular fortaleza de la señal
    const strength = this.calculateSignalStrength(analysis.overallScore);

    // Calcular niveles de entrada, stop loss y take profit
    const entryPrice = analysis.currentPrice;
    const { stopLoss, takeProfit } = this.calculateTradingLevels(
      entryPrice,
      signalType,
      strategy,
    );

    // Generar explicación del análisis
    const analysisText = this.generateSignalAnalysis(analysis, strategy);

    // Extraer indicadores utilizados
    const indicators = analysis.technicalIndicators.map((i) => i.name);

    const signal: TradingSignalDto = {
      symbol: analysis.symbol,
      type: signalType,
      strength,
      confidence: analysis.overallScore,
      timeFrame: timeFrame as TimeFrame,
      entryPrice,
      stopLoss,
      takeProfit,
      riskRewardRatio: strategy.riskRewardRatio,
      analysis: analysisText,
      indicators,
      timestamp: new Date().toISOString(),
      signalId: this.generateSignalId(),
      strategy: strategy.name,
    };

    return signal;
  }

  private determineSignalType(analysis: AnalysisResultDto): SignalType {
    const recommendation = analysis.recommendation;

    switch (recommendation) {
      case 'strong_buy':
      case 'buy':
        return SignalType.BUY;
      case 'strong_sell':
      case 'sell':
        return SignalType.SELL;
      default:
        return SignalType.HOLD;
    }
  }

  private calculateSignalStrength(score: number): SignalStrength {
    if (score >= 85) return SignalStrength.VERY_STRONG;
    if (score >= 70) return SignalStrength.STRONG;
    if (score >= 55) return SignalStrength.MODERATE;
    return SignalStrength.WEAK;
  }

  private calculateTradingLevels(
    entryPrice: number,
    signalType: SignalType,
    strategy: SignalStrategy,
  ): { stopLoss: number; takeProfit: number } {
    const stopLossPercent = strategy.stopLossPercentage / 100;
    const takeProfitPercent = strategy.takeProfitPercentage / 100;

    let stopLoss: number;
    let takeProfit: number;

    if (signalType === SignalType.BUY) {
      stopLoss = entryPrice * (1 - stopLossPercent);
      takeProfit = entryPrice * (1 + takeProfitPercent);
    } else {
      stopLoss = entryPrice * (1 + stopLossPercent);
      takeProfit = entryPrice * (1 - takeProfitPercent);
    }

    return {
      stopLoss: Number(stopLoss.toFixed(5)),
      takeProfit: Number(takeProfit.toFixed(5)),
    };
  }

  private generateSignalAnalysis(
    analysis: AnalysisResultDto,
    strategy: SignalStrategy,
  ): string {
    const trendText =
      analysis.primaryTrend === 'bullish'
        ? 'alcista'
        : analysis.primaryTrend === 'bearish'
          ? 'bajista'
          : 'lateral';

    const strongIndicators = analysis.technicalIndicators
      .filter((i) => i.confidence > 70)
      .map((i) => i.name)
      .slice(0, 3);

    return (
      `Señal ${strategy.name} basada en tendencia ${trendText} con score ${analysis.overallScore}/100. ` +
      `Indicadores clave: ${strongIndicators.join(', ')}. ` +
      `Condición del mercado: ${analysis.marketCondition}. ` +
      `${analysis.opportunities.length > 0 ? `Oportunidades: ${analysis.opportunities[0]}` : ''}`
    );
  }

  private saveSignalToHistory(signal: TradingSignalDto): void {
    const symbolSignals = this.signalHistory.get(signal.symbol) || [];

    // Agregar nueva señal
    symbolSignals.push(signal);

    // Mantener solo las últimas 100 señales por símbolo
    if (symbolSignals.length > 100) {
      symbolSignals.splice(0, symbolSignals.length - 100);
    }

    this.signalHistory.set(signal.symbol, symbolSignals);
  }

  private getRecentSignals(
    symbol: string,
    hoursBack: number,
  ): TradingSignalDto[] {
    const cutoffTime = new Date(Date.now() - hoursBack * 60 * 60 * 1000);
    const symbolSignals = this.signalHistory.get(symbol) || [];

    return symbolSignals.filter(
      (signal) => new Date(signal.timestamp) >= cutoffTime,
    );
  }

  private generateSignalId(): string {
    return `signal_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Limpiar historial de señales antigas
   */
  cleanupOldSignals(): void {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    for (const [symbol, signals] of this.signalHistory.entries()) {
      const filteredSignals = signals.filter(
        (signal) => new Date(signal.timestamp) >= sevenDaysAgo,
      );

      if (filteredSignals.length === 0) {
        this.signalHistory.delete(symbol);
      } else {
        this.signalHistory.set(symbol, filteredSignals);
      }
    }

    this.logger.debug(`🧹 Limpieza de señales completada`);
  }

  /**
   * Estadísticas generales del servicio
   */
  getServiceStats(): {
    totalSymbols: number;
    totalSignals: number;
    signalsToday: number;
    activeStrategies: string[];
    memoryUsageKB: number;
  } {
    const totalSymbols = this.signalHistory.size;
    const totalSignals = Array.from(this.signalHistory.values()).reduce(
      (sum, signals) => sum + signals.length,
      0,
    );

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const signalsToday = Array.from(this.signalHistory.values())
      .flat()
      .filter((signal) => new Date(signal.timestamp) >= today).length;

    const activeStrategies = Object.keys(this.strategies);

    // Estimación aproximada del uso de memoria
    const memoryUsageKB = Math.round(
      JSON.stringify(Array.from(this.signalHistory.entries())).length / 1024,
    );

    return {
      totalSymbols,
      totalSignals,
      signalsToday,
      activeStrategies,
      memoryUsageKB,
    };
  }
}
