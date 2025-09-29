import { Injectable, Logger } from '@nestjs/common';
import { AIAnalysisAdvancedService } from './ai-analysis-advanced.service';
import { ClaudeAIService } from './claude-ai.service';
import {
  TradingSignalDto,
  SignalType,
  SignalStrength,
  TimeFrame,
  CreateSignalDto,
  SignalFilterDto,
} from '../dto/trading-signal.dto';
import {
  AdvancedStrategyDto,
  TradingStyle,
} from '../dto/advanced-strategy.dto';

interface AdvancedStrategy {
  name: string;
  description: string;
  minConfidence: number;
  riskRewardRatio: number;
  stopLossPercentage: number;
  takeProfitPercentage: number;
  timeHorizon: string;
  maxRiskPerTrade: number;
  requiresMultiTimeframe: boolean;
  tradingStyle:
    | 'scalping'
    | 'day_trading'
    | 'swing_trading'
    | 'position_trading';
}

@Injectable()
export class SignalGeneratorAdvancedService {
  private readonly logger = new Logger(SignalGeneratorAdvancedService.name);
  private signalHistory: Map<string, TradingSignalDto[]> = new Map();

  private readonly advancedStrategies: Record<string, AdvancedStrategy> = {
    ai_scalping: {
      name: 'AI Scalping',
      description:
        'Scalping inteligente con Claude AI - operaciones de 5-30 minutos',
      minConfidence: 75,
      riskRewardRatio: 1.5,
      stopLossPercentage: 0.3,
      takeProfitPercentage: 0.45,
      timeHorizon: '5m-30m',
      maxRiskPerTrade: 1,
      requiresMultiTimeframe: true,
      tradingStyle: 'scalping',
    },
    ai_day_trading: {
      name: 'AI Day Trading',
      description:
        'Trading intradía con análisis de confluencias - operaciones de 1-8 horas',
      minConfidence: 70,
      riskRewardRatio: 2.0,
      stopLossPercentage: 0.8,
      takeProfitPercentage: 1.6,
      timeHorizon: '1h-8h',
      maxRiskPerTrade: 1.5,
      requiresMultiTimeframe: true,
      tradingStyle: 'day_trading',
    },
    ai_swing_trading: {
      name: 'AI Swing Trading',
      description:
        'Swing trading con análisis fundamental y técnico - operaciones de 2-10 días',
      minConfidence: 65,
      riskRewardRatio: 3.0,
      stopLossPercentage: 1.5,
      takeProfitPercentage: 4.5,
      timeHorizon: '2d-10d',
      maxRiskPerTrade: 2,
      requiresMultiTimeframe: true,
      tradingStyle: 'swing_trading',
    },
    ai_trend_following: {
      name: 'AI Trend Following',
      description:
        'Seguimiento de tendencias a largo plazo - operaciones de 1-4 semanas',
      minConfidence: 60,
      riskRewardRatio: 4.0,
      stopLossPercentage: 2.5,
      takeProfitPercentage: 10.0,
      timeHorizon: '1w-4w',
      maxRiskPerTrade: 3,
      requiresMultiTimeframe: true,
      tradingStyle: 'position_trading',
    },
    ai_breakout: {
      name: 'AI Breakout',
      description:
        'Detección de rupturas con confirmación IA - operaciones de 4-24 horas',
      minConfidence: 72,
      riskRewardRatio: 2.5,
      stopLossPercentage: 1.0,
      takeProfitPercentage: 2.5,
      timeHorizon: '4h-24h',
      maxRiskPerTrade: 1.8,
      requiresMultiTimeframe: true,
      tradingStyle: 'day_trading',
    },
    ai_mean_reversion: {
      name: 'AI Mean Reversion',
      description:
        'Reversión a la media con análisis de sobrecompra/sobreventa',
      minConfidence: 68,
      riskRewardRatio: 1.8,
      stopLossPercentage: 0.8,
      takeProfitPercentage: 1.44,
      timeHorizon: '2h-12h',
      maxRiskPerTrade: 1.2,
      requiresMultiTimeframe: false,
      tradingStyle: 'day_trading',
    },
  };

  constructor(
    private readonly aiAnalysisService: AIAnalysisAdvancedService,
    private readonly claudeAIService: ClaudeAIService,
  ) {
    this.logger.log('🧠 Signal Generator Advanced Service inicializado');
  }

  async generateAdvancedSignal(
    createSignalDto: CreateSignalDto,
  ): Promise<TradingSignalDto | null> {
    const { symbol, timeFrame, strategy = 'ai_day_trading' } = createSignalDto;

    this.logger.log(
      `🧠 Generando señal avanzada para ${symbol} (estrategia: ${strategy})`,
    );

    try {
      const selectedStrategy = this.advancedStrategies[strategy];
      if (!selectedStrategy) {
        throw new Error(`Estrategia avanzada ${strategy} no encontrada`);
      }

      // 1. Análisis multi-timeframe si es requerido
      let analysis;
      let multiTimeframeConsensus;

      if (selectedStrategy.requiresMultiTimeframe) {
        const multiTimeframeResult =
          await this.aiAnalysisService.analyzeMultiTimeframe(symbol);
        analysis =
          multiTimeframeResult.timeframes[timeFrame] ||
          multiTimeframeResult.timeframes['1h'];
        multiTimeframeConsensus = multiTimeframeResult.consensus;
      } else {
        analysis = await this.aiAnalysisService.analyzeSymbol(
          symbol,
          timeFrame,
        );
      }

      if (!analysis) {
        this.logger.warn(`❌ No se pudo obtener análisis para ${symbol}`);
        return null;
      }

      // 2. Aplicar filtros de calidad
      const qualityCheck = await this.performQualityChecks(
        analysis,
        selectedStrategy,
        multiTimeframeConsensus,
      );
      if (!qualityCheck.passed) {
        this.logger.debug(
          `❌ Señal rechazada para ${symbol}: ${qualityCheck.reasons.join(', ')}`,
        );
        return null;
      }

      // 3. Verificar condiciones de mercado
      const marketCheck = this.checkMarketConditions(analysis);
      if (!marketCheck.isOptimal) {
        this.logger.debug(
          `⚠️ Condiciones de mercado no óptimas para ${symbol}: ${marketCheck.reason}`,
        );
        // Continuar pero ajustar confidence
        analysis.overallScore *= 0.8;
      }

      // 4. Generar señal con gestión de riesgo avanzada
      const signal = await this.createAdvancedTradingSignal(
        analysis,
        selectedStrategy,
        timeFrame,
        multiTimeframeConsensus,
      );

      // 5. Validación final y optimización
      const optimizedSignal = await this.optimizeSignal(
        signal,
        selectedStrategy,
      );

      // 6. Guardar en historial
      this.saveSignalToHistory(optimizedSignal);

      this.logger.log(
        `✅ Señal avanzada generada para ${symbol}: ${signal.type} (confidence: ${signal.confidence}%)`,
      );
      return optimizedSignal;
    } catch (error) {
      this.logger.error(
        `❌ Error generando señal avanzada para ${symbol}:`,
        error,
      );
      throw error;
    }
  }

  async generatePortfolioSignals(
    symbols: string[],
    strategy: string = 'ai_day_trading',
    maxSignals: number = 3,
  ): Promise<TradingSignalDto[]> {
    this.logger.log(
      `📊 Generando señales de portafolio para ${symbols.length} símbolos (max: ${maxSignals})`,
    );

    const signals: TradingSignalDto[] = [];
    const symbolAnalyses: Array<{
      symbol: string;
      analysis: any;
      score: number;
    }> = [];

    // 1. Analizar todos los símbolos
    const analysisPromises = symbols.map(async (symbol) => {
      try {
        const analysis = await this.aiAnalysisService.analyzeSymbol(symbol);
        return { symbol, analysis, score: analysis.overallScore };
      } catch (error) {
        this.logger.warn(`Error analizando ${symbol}:`, error);
        return null;
      }
    });

    const results = await Promise.allSettled(analysisPromises);
    results.forEach((result) => {
      if (result.status === 'fulfilled' && result.value) {
        symbolAnalyses.push(result.value);
      }
    });

    // 2. Ordenar por score y seleccionar los mejores
    symbolAnalyses.sort((a, b) => b.score - a.score);
    const bestSymbols = symbolAnalyses.slice(0, maxSignals * 2); // Obtener el doble para filtrar

    // 3. Generar señales para los mejores candidatos
    for (const { symbol } of bestSymbols) {
      if (signals.length >= maxSignals) break;

      try {
        const signal = await this.generateAdvancedSignal({
          symbol,
          timeFrame: TimeFrame.H1,
          strategy,
        });

        if (signal) {
          signals.push(signal);
        }
      } catch (error) {
        this.logger.warn(`Error generando señal para ${symbol}:`, error);
      }
    }

    // 4. Balancear el portafolio
    const balancedSignals = this.balancePortfolio(signals, maxSignals);

    this.logger.log(
      `✅ Generadas ${balancedSignals.length} señales de portafolio`,
    );
    return balancedSignals;
  }

  private async performQualityChecks(
    analysis: any,
    strategy: AdvancedStrategy,
    multiTimeframeConsensus?: any,
  ): Promise<{ passed: boolean; reasons: string[] }> {
    const reasons: string[] = [];

    // 1. Check confidence mínimo
    if (analysis.overallScore < strategy.minConfidence) {
      reasons.push(
        `Confidence ${analysis.overallScore}% < ${strategy.minConfidence}% requerido`,
      );
    }

    // 2. Check consenso multi-timeframe
    if (
      multiTimeframeConsensus &&
      multiTimeframeConsensus.confidenceScore < 60
    ) {
      reasons.push(
        `Consenso multi-timeframe débil: ${multiTimeframeConsensus.confidenceScore}%`,
      );
    }

    // 3. Check indicadores técnicos
    const strongIndicators = analysis.technicalIndicators.filter(
      (ind: any) => ind.confidence > 65,
    );
    if (strongIndicators.length < 2) {
      reasons.push('Menos de 2 indicadores técnicos fuertes');
    }

    // 4. Check volatilidad
    if (analysis.volatility > 0.03 && strategy.tradingStyle === 'scalping') {
      reasons.push('Volatilidad muy alta para scalping');
    }

    return {
      passed: reasons.length === 0,
      reasons,
    };
  }

  private checkMarketConditions(analysis: any): {
    isOptimal: boolean;
    reason: string;
  } {
    const hour = new Date().getUTCHours();

    // Evitar periodos de baja liquidez
    if (hour >= 22 || hour <= 2) {
      return { isOptimal: false, reason: 'Baja liquidez (sesión asiática)' };
    }

    // Verificar volatilidad extrema
    if (analysis.volatility > 0.025) {
      return { isOptimal: false, reason: 'Volatilidad extrema' };
    }

    // Verificar volumen
    if (analysis.relativeVolume < 0.7) {
      return { isOptimal: false, reason: 'Volumen bajo' };
    }

    return { isOptimal: true, reason: 'Condiciones óptimas' };
  }

  private async createAdvancedTradingSignal(
    analysis: any,
    strategy: AdvancedStrategy,
    timeFrame: string,
    multiTimeframeConsensus?: any,
  ): Promise<TradingSignalDto> {
    // Determinar tipo de señal
    const signalType = this.determineSignalType(
      analysis,
      multiTimeframeConsensus,
    );

    // Calcular fortaleza basada en múltiples factores
    const strength = this.calculateAdvancedSignalStrength(
      analysis,
      strategy,
      multiTimeframeConsensus,
    );

    // Gestión de riesgo dinámica
    const riskManagement = this.calculateDynamicRiskManagement(
      analysis.currentPrice,
      signalType,
      strategy,
      analysis.volatility,
    );

    // Ajustar confidence con múltiples factores
    let adjustedConfidence = analysis.overallScore;

    if (multiTimeframeConsensus) {
      adjustedConfidence = Math.round(
        analysis.overallScore * 0.6 +
          multiTimeframeConsensus.confidenceScore * 0.4,
      );
    }

    // Generar análisis explicativo
    const analysisText = this.generateAdvancedAnalysis(
      analysis,
      strategy,
      multiTimeframeConsensus,
    );

    const signal: TradingSignalDto = {
      symbol: analysis.symbol,
      type: signalType,
      strength,
      confidence: adjustedConfidence,
      timeFrame: timeFrame as TimeFrame,
      entryPrice: analysis.currentPrice,
      stopLoss: riskManagement.stopLoss,
      takeProfit: riskManagement.takeProfit,
      riskRewardRatio: riskManagement.riskRewardRatio,
      analysis: analysisText,
      indicators: analysis.technicalIndicators.map((ind: any) => ind.name),
      timestamp: new Date().toISOString(),
      signalId: this.generateSignalId(),
      strategy: strategy.name,
    };

    return signal;
  }

  private determineSignalType(
    analysis: any,
    multiTimeframeConsensus?: any,
  ): SignalType {
    if (multiTimeframeConsensus) {
      // Usar consenso multi-timeframe
      switch (multiTimeframeConsensus.recommendation) {
        case 'buy':
        case 'strong_buy':
          return SignalType.BUY;
        case 'sell':
        case 'strong_sell':
          return SignalType.SELL;
        default:
          return SignalType.HOLD;
      }
    }

    // Usar análisis individual
    switch (analysis.recommendation) {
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

  private calculateAdvancedSignalStrength(
    analysis: any,
    strategy: AdvancedStrategy,
    multiTimeframeConsensus?: any,
  ): SignalStrength {
    let score = analysis.overallScore;

    // Ajustar por consenso multi-timeframe
    if (multiTimeframeConsensus) {
      score = (score + multiTimeframeConsensus.confidenceScore) / 2;
    }

    // Ajustar por tipo de estrategia
    if (strategy.tradingStyle === 'scalping' && analysis.volatility > 0.01) {
      score += 10; // Bonus para volatilidad en scalping
    }

    if (
      strategy.tradingStyle === 'swing_trading' &&
      analysis.volatility < 0.005
    ) {
      score -= 10; // Penalizar baja volatilidad en swing
    }

    if (score >= 85) return SignalStrength.VERY_STRONG;
    if (score >= 70) return SignalStrength.STRONG;
    if (score >= 55) return SignalStrength.MODERATE;
    return SignalStrength.WEAK;
  }

  private calculateDynamicRiskManagement(
    entryPrice: number,
    signalType: SignalType,
    strategy: AdvancedStrategy,
    volatility: number,
  ) {
    // Ajustar stop loss basado en volatilidad (ATR-based)
    const atrMultiplier = Math.max(1, volatility * 100); // Convertir volatilidad a multiplier
    const dynamicStopLossPercent = strategy.stopLossPercentage * atrMultiplier;
    const dynamicTakeProfitPercent =
      strategy.takeProfitPercentage * atrMultiplier;

    let stopLoss: number;
    let takeProfit: number;

    if (signalType === SignalType.BUY) {
      stopLoss = entryPrice * (1 - dynamicStopLossPercent / 100);
      takeProfit = entryPrice * (1 + dynamicTakeProfitPercent / 100);
    } else {
      stopLoss = entryPrice * (1 + dynamicStopLossPercent / 100);
      takeProfit = entryPrice * (1 - dynamicTakeProfitPercent / 100);
    }

    const riskRewardRatio =
      Math.abs(takeProfit - entryPrice) / Math.abs(entryPrice - stopLoss);

    return {
      stopLoss: Number(stopLoss.toFixed(5)),
      takeProfit: Number(takeProfit.toFixed(5)),
      riskRewardRatio: Number(riskRewardRatio.toFixed(2)),
    };
  }

  private generateAdvancedAnalysis(
    analysis: any,
    strategy: AdvancedStrategy,
    multiTimeframeConsensus?: any,
  ): string {
    let analysisText = `${strategy.name}: ${analysis.analysisExplanation}`;

    if (multiTimeframeConsensus) {
      analysisText += ` Consenso multi-timeframe: ${multiTimeframeConsensus.reasoning}`;
    }

    const strongIndicators = analysis.technicalIndicators
      .filter((ind: any) => ind.confidence > 70)
      .map((ind: any) => `${ind.name}(${ind.confidence}%)`)
      .slice(0, 3);

    if (strongIndicators.length > 0) {
      analysisText += ` Indicadores clave: ${strongIndicators.join(', ')}.`;
    }

    if (analysis.riskFactors?.length > 0) {
      analysisText += ` Riesgos: ${analysis.riskFactors.slice(0, 2).join(', ')}.`;
    }

    return analysisText;
  }

  private async optimizeSignal(
    signal: TradingSignalDto,
    strategy: AdvancedStrategy,
  ): Promise<TradingSignalDto> {
    // Aplicar filtros finales de optimización

    // 1. Ajustar por horario de trading
    const hour = new Date().getUTCHours();
    if (strategy.tradingStyle === 'scalping' && (hour < 8 || hour > 16)) {
      signal.confidence = Math.round(signal.confidence * 0.85); // Reducir confidence fuera de horas principales
    }

    // 2. Aplicar Kelly Criterion para position sizing (simulado)
    const kellyPercentage = this.calculateKellyPercentage(signal);

    // 3. Ajustar take profit escalonado
    if (strategy.tradingStyle === 'swing_trading') {
      // Para swing trading, usar take profits escalonados
      if (signal.takeProfit) {
        const tp1 =
          signal.entryPrice + (signal.takeProfit - signal.entryPrice) * 0.4;
        const tp2 =
          signal.entryPrice + (signal.takeProfit - signal.entryPrice) * 0.7;
        const tp3 = signal.takeProfit;

        signal.analysis += ` TP escalonado: TP1=${tp1.toFixed(5)}, TP2=${tp2.toFixed(5)}, TP3=${tp3.toFixed(5)}`;
      }
    }

    return signal;
  }

  private calculateKellyPercentage(signal: TradingSignalDto): number {
    // Simulación básica de Kelly Criterion
    const winProbability = signal.confidence / 100;
    const lossProbability = 1 - winProbability;
    const winLossRatio = signal.riskRewardRatio;

    const kelly =
      (winProbability * winLossRatio - lossProbability) / winLossRatio;
    return Math.max(0, Math.min(kelly * 100, 5)); // Máximo 5% por operación
  }

  private balancePortfolio(
    signals: TradingSignalDto[],
    maxSignals: number,
  ): TradingSignalDto[] {
    // Balancear por diversificación de pares de divisas
    const balancedSignals: TradingSignalDto[] = [];
    const usedCurrencies = new Set<string>();

    // Ordenar por confidence
    signals.sort((a, b) => b.confidence - a.confidence);

    for (const signal of signals) {
      if (balancedSignals.length >= maxSignals) break;

      // Extraer las divisas del símbolo (ej: EURUSD -> EUR, USD)
      const currencies = [
        signal.symbol.substring(0, 3),
        signal.symbol.substring(3, 6),
      ];

      // Verificar diversificación
      const hasOverlap = currencies.some((currency) =>
        usedCurrencies.has(currency),
      );

      if (!hasOverlap || balancedSignals.length === 0) {
        balancedSignals.push(signal);
        currencies.forEach((currency) => usedCurrencies.add(currency));
      }
    }

    // Si no tenemos suficientes señales diversificadas, agregar las mejores restantes
    if (balancedSignals.length < maxSignals) {
      for (const signal of signals) {
        if (balancedSignals.length >= maxSignals) break;

        if (!balancedSignals.find((s) => s.symbol === signal.symbol)) {
          balancedSignals.push(signal);
        }
      }
    }

    return balancedSignals;
  }

  getAdvancedStrategies(): AdvancedStrategyDto[] {
    return Object.values(this.advancedStrategies).map((strategy) => ({
      name: strategy.name,
      description: strategy.description,
      minConfidence: strategy.minConfidence,
      riskRewardRatio: strategy.riskRewardRatio,
      stopLossPercentage: strategy.stopLossPercentage,
      takeProfitPercentage: strategy.takeProfitPercentage,
      timeHorizon: strategy.timeHorizon,
      maxRiskPerTrade: strategy.maxRiskPerTrade,
      requiresMultiTimeframe: strategy.requiresMultiTimeframe,
      tradingStyle: strategy.tradingStyle as TradingStyle,
    }));
  }

  private saveSignalToHistory(signal: TradingSignalDto): void {
    const symbolSignals = this.signalHistory.get(signal.symbol) || [];
    symbolSignals.push(signal);

    // Mantener solo las últimas 50 señales por símbolo
    if (symbolSignals.length > 50) {
      symbolSignals.splice(0, symbolSignals.length - 50);
    }

    this.signalHistory.set(signal.symbol, symbolSignals);
  }

  private generateSignalId(): string {
    return `advanced_signal_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  getSignalHistory(symbol?: string): TradingSignalDto[] {
    if (symbol) {
      return this.signalHistory.get(symbol) || [];
    }

    const allSignals: TradingSignalDto[] = [];
    for (const signals of this.signalHistory.values()) {
      allSignals.push(...signals);
    }

    return allSignals.sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );
  }
}
