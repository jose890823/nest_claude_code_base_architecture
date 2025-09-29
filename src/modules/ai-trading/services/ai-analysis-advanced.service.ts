import { Injectable, Logger } from '@nestjs/common';
import { MarketDataService } from '../../market-data/services/market-data.service';
import {
  ClaudeAIService,
  ClaudeAnalysisInput,
  ClaudeMarketAnalysis,
} from './claude-ai.service';
import {
  AnalysisResultDto,
  TrendDirection,
  MarketCondition,
  MarketSentimentDto,
  TechnicalIndicatorResult,
} from '../dto/analysis-result.dto';
import {
  HistoricalDataQueryDto,
  CandlestickDataDto,
} from '../../market-data/dto/historical-data.dto';
import { RSIIndicator } from '../indicators/rsi.indicator';
import { MACDIndicator } from '../indicators/macd.indicator';
import { MovingAveragesIndicator } from '../indicators/moving-averages.indicator';

@Injectable()
export class AIAnalysisAdvancedService {
  private readonly logger = new Logger(AIAnalysisAdvancedService.name);

  constructor(
    private readonly marketDataService: MarketDataService,
    private readonly claudeAIService: ClaudeAIService,
    private readonly rsiIndicator: RSIIndicator,
    private readonly macdIndicator: MACDIndicator,
    private readonly movingAveragesIndicator: MovingAveragesIndicator,
  ) {
    this.logger.log('🧠 AI Analysis Advanced Service inicializado');
  }

  async analyzeSymbol(
    symbol: string,
    timeFrame: string = '1h',
  ): Promise<AnalysisResultDto> {
    this.logger.log(
      `🧠 Análisis avanzado con IA para ${symbol} en ${timeFrame}`,
    );

    try {
      // 1. Obtener precio actual
      const currentPriceData = await this.getCurrentPrice(symbol);
      const currentPrice = (currentPriceData as any)?.close || 1.17;

      // 2. Obtener datos históricos
      const historicalData = await this.getHistoricalData(symbol, timeFrame);

      // 3. Calcular indicadores técnicos
      const technicalIndicators =
        await this.calculateTechnicalIndicators(historicalData);

      // 4. Obtener condiciones de mercado
      const marketConditions = this.getMarketConditions(
        historicalData,
        currentPrice,
      );

      // 5. Análisis con Claude AI
      const claudeInput: ClaudeAnalysisInput = {
        symbol,
        timeFrame,
        currentPrice,
        historicalData,
        technicalIndicators,
        marketConditions,
      };

      const claudeAnalysis =
        await this.claudeAIService.analyzeMarket(claudeInput);

      // 6. Combinar análisis técnico con IA
      return this.buildComprehensiveAnalysis(
        symbol,
        timeFrame,
        currentPrice,
        technicalIndicators,
        claudeAnalysis,
        marketConditions,
      );
    } catch (error) {
      this.logger.error(`❌ Error en análisis avanzado para ${symbol}:`, error);
      throw error;
    }
  }

  async analyzeMultiTimeframe(symbol: string): Promise<{
    timeframes: Record<string, AnalysisResultDto>;
    consensus: {
      overallTrend: TrendDirection;
      confidenceScore: number;
      recommendation: string;
      reasoning: string;
    };
  }> {
    this.logger.log(`📊 Análisis multi-timeframe para ${symbol}`);

    const timeframes = ['1h', '4h', '1d'];
    const analyses: Record<string, AnalysisResultDto> = {};

    // Analizar cada timeframe
    for (const tf of timeframes) {
      try {
        analyses[tf] = await this.analyzeSymbol(symbol, tf);
      } catch (error) {
        this.logger.warn(`⚠️ Error analizando ${symbol} en ${tf}:`, error);
      }
    }

    // Generar consenso
    const consensus = this.generateMultiTimeframeConsensus(analyses);

    return { timeframes: analyses, consensus };
  }

  private async getCurrentPrice(symbol: string) {
    try {
      return await this.marketDataService.getCurrentPrice(symbol);
    } catch (error) {
      this.logger.warn(`No se pudo obtener precio actual para ${symbol}`);
      return { close: 1.17 }; // Mock price
    }
  }

  private async getHistoricalData(
    symbol: string,
    timeFrame: string,
  ): Promise<CandlestickDataDto[]> {
    try {
      const query: HistoricalDataQueryDto = {
        symbol,
        timeFrame: timeFrame as any,
        limit: 200, // Más datos para mejor análisis
      };
      const data = await this.marketDataService.getHistoricalData(query);
      return data?.data || this.generateMockData();
    } catch (error) {
      this.logger.warn(`Usando datos mock para ${symbol} en ${timeFrame}`);
      return this.generateMockData();
    }
  }

  private generateMockData(): CandlestickDataDto[] {
    const data: CandlestickDataDto[] = [];
    let price = 1.17;

    for (let i = 0; i < 200; i++) {
      const change = (Math.random() - 0.5) * 0.002;
      price += change;

      const high = price + Math.random() * 0.001;
      const low = price - Math.random() * 0.001;
      const open = price + (Math.random() - 0.5) * 0.0005;

      data.push({
        close: price,
        high,
        low,
        open,
        volume: Math.floor(Math.random() * 1000000) + 500000,
        tickCount: Math.floor(Math.random() * 200) + 100,
        timestamp: new Date(Date.now() - (200 - i) * 3600000),
      });
    }

    return data;
  }

  private async calculateTechnicalIndicators(
    historicalData: CandlestickDataDto[],
  ): Promise<TechnicalIndicatorResult[]> {
    const indicators: TechnicalIndicatorResult[] = [];

    try {
      // RSI
      const rsiResult = this.rsiIndicator.calculate(historicalData);
      indicators.push({
        name: 'RSI',
        value: rsiResult.value,
        signal: rsiResult.signal,
        confidence: rsiResult.confidence,
        parameters: { period: 14 },
      });

      // MACD
      const macdResult = this.macdIndicator.calculate(historicalData);
      indicators.push({
        name: 'MACD',
        value: macdResult.macd,
        signal:
          macdResult.trend === 'bullish'
            ? 'buy'
            : macdResult.trend === 'bearish'
              ? 'sell'
              : 'neutral',
        confidence: macdResult.confidence,
        parameters: { fast: 12, slow: 26, signal: 9 },
      });

      // Moving Averages
      const maResult = this.movingAveragesIndicator.calculate(historicalData);
      indicators.push({
        name: 'SMA_20',
        value: maResult.sma,
        signal: maResult.signal,
        confidence: maResult.confidence,
        parameters: { period: 20 },
      });

      // Bollinger Bands
      const bbResult = this.calculateBollingerBands(historicalData);
      indicators.push({
        name: 'Bollinger_Bands',
        value: bbResult.position,
        signal: bbResult.signal,
        confidence: bbResult.confidence,
        parameters: { period: 20, deviation: 2 },
      });

      // Support & Resistance
      const srResult = this.calculateSupportResistance(historicalData);
      indicators.push({
        name: 'Support_Resistance',
        value: srResult.strength,
        signal: srResult.signal,
        confidence: srResult.confidence,
        parameters: { lookback: 50 },
      });
    } catch (error) {
      this.logger.warn(
        'Error calculando indicadores avanzados, usando básicos',
      );
      // Fallback a indicadores básicos
      indicators.push(
        {
          name: 'RSI',
          value: 50,
          signal: 'neutral',
          confidence: 60,
          parameters: { period: 14 },
        },
        {
          name: 'MACD',
          value: 0,
          signal: 'neutral',
          confidence: 55,
          parameters: { fast: 12, slow: 26, signal: 9 },
        },
        {
          name: 'SMA_20',
          value: 1.17,
          signal: 'neutral',
          confidence: 65,
          parameters: { period: 20 },
        },
      );
    }

    return indicators;
  }

  private calculateBollingerBands(
    data: CandlestickDataDto[],
    period: number = 20,
    stdDev: number = 2,
  ) {
    const prices = data.slice(-period).map((d) => d.close);
    const sma = prices.reduce((sum, price) => sum + price, 0) / prices.length;

    const variance =
      prices.reduce((sum, price) => sum + Math.pow(price - sma, 2), 0) /
      prices.length;
    const stdDeviation = Math.sqrt(variance);

    const upperBand = sma + stdDeviation * stdDev;
    const lowerBand = sma - stdDeviation * stdDev;
    const currentPrice = data[data.length - 1].close;

    const position = (currentPrice - lowerBand) / (upperBand - lowerBand);

    let signal: 'buy' | 'sell' | 'neutral' = 'neutral';
    let confidence = 50;

    if (position > 0.8) {
      signal = 'sell'; // Cerca del upper band
      confidence = 70;
    } else if (position < 0.2) {
      signal = 'buy'; // Cerca del lower band
      confidence = 70;
    }

    return { position, signal, confidence, upperBand, lowerBand, sma };
  }

  private calculateSupportResistance(data: CandlestickDataDto[]) {
    const highs = data.slice(-50).map((d) => d.high);
    const lows = data.slice(-50).map((d) => d.low);
    const currentPrice = data[data.length - 1].close;

    // Calcular niveles de soporte y resistencia
    const resistance = Math.max(...highs);
    const support = Math.min(...lows);

    const distanceToResistance = (resistance - currentPrice) / currentPrice;
    const distanceToSupport = (currentPrice - support) / currentPrice;

    let signal: 'buy' | 'sell' | 'neutral' = 'neutral';
    let confidence = 50;
    let strength = 50;

    if (distanceToSupport < 0.01) {
      // Cerca del soporte
      signal = 'buy';
      confidence = 75;
      strength = 80;
    } else if (distanceToResistance < 0.01) {
      // Cerca de la resistencia
      signal = 'sell';
      confidence = 75;
      strength = 80;
    }

    return { signal, confidence, strength, support, resistance };
  }

  private getMarketConditions(
    historicalData: CandlestickDataDto[],
    currentPrice: number,
  ) {
    const recentData = historicalData.slice(-10);

    // Calcular volatilidad
    const returns: number[] = [];
    for (let i = 1; i < recentData.length; i++) {
      const prevClose = recentData[i - 1].close;
      const currentClose = recentData[i].close;
      returns.push(Math.abs(Math.log(currentClose / prevClose)));
    }
    const volatility = returns.reduce((sum, r) => sum + r, 0) / returns.length;

    // Calcular volumen promedio
    const avgVolume =
      recentData.reduce((sum, d) => sum + d.volume, 0) / recentData.length;
    const currentVolume = recentData[recentData.length - 1].volume;
    const volumeRatio = currentVolume / avgVolume;

    // Determinar sesión de mercado
    const hour = new Date().getUTCHours();
    let marketSession = 'Asian';
    if (hour >= 8 && hour < 16) marketSession = 'European';
    else if (hour >= 13 && hour < 22) marketSession = 'American';

    return {
      volatility,
      volume: volumeRatio,
      spread: 0.0001, // Mock spread
      marketSession,
    };
  }

  private buildComprehensiveAnalysis(
    symbol: string,
    timeFrame: string,
    currentPrice: number,
    technicalIndicators: TechnicalIndicatorResult[],
    claudeAnalysis: ClaudeMarketAnalysis,
    marketConditions: any,
  ): AnalysisResultDto {
    // Combinar confidence scores
    const techScore =
      technicalIndicators.reduce((sum, ind) => sum + ind.confidence, 0) /
      technicalIndicators.length;
    const combinedScore = Math.round(
      techScore * 0.4 + claudeAnalysis.confidenceScore * 0.6,
    );

    // Determinar tendencia principal
    const primaryTrend = this.mapSentimentToTrend(
      claudeAnalysis.overallSentiment,
    );

    // Crear análisis de sentimiento del mercado
    const marketSentiment: MarketSentimentDto = {
      sentiment: claudeAnalysis.confidenceScore,
      sources: ['claude-ai', 'technical-analysis'],
      newsAnalysis: claudeAnalysis.reasoning,
      upcomingEvents: [],
    };

    return {
      symbol,
      timeFrame,
      primaryTrend,
      marketCondition: this.determineMarketCondition(
        marketConditions.volatility,
      ),
      currentPrice,
      volatility: marketConditions.volatility,
      relativeVolume: marketConditions.volume,
      technicalIndicators,
      supportLevels: [],
      resistanceLevels: [],
      patterns: [],
      marketSentiment,
      overallScore: combinedScore,
      recommendation: claudeAnalysis.recommendation,
      analysisExplanation: claudeAnalysis.reasoning,
      riskFactors: claudeAnalysis.risks,
      opportunities: claudeAnalysis.opportunities,
      timestamp: new Date().toISOString(),
      analysisId: `advanced_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    };
  }

  private mapSentimentToTrend(sentiment: string): TrendDirection {
    switch (sentiment) {
      case 'bullish':
        return TrendDirection.BULLISH;
      case 'bearish':
        return TrendDirection.BEARISH;
      default:
        return TrendDirection.SIDEWAYS;
    }
  }

  private determineMarketCondition(volatility: number): MarketCondition {
    if (volatility > 0.02) return MarketCondition.VOLATILE;
    if (volatility > 0.01) return MarketCondition.TRENDING;
    return MarketCondition.RANGING;
  }

  private generateMultiTimeframeConsensus(
    analyses: Record<string, AnalysisResultDto>,
  ) {
    const timeframes = Object.keys(analyses);
    const scores = timeframes.map((tf) => analyses[tf]?.overallScore || 0);
    const trends = timeframes.map(
      (tf) => analyses[tf]?.primaryTrend || TrendDirection.SIDEWAYS,
    );

    // Calcular consenso
    const avgScore =
      scores.reduce((sum, score) => sum + score, 0) / scores.length;

    const bullishCount = trends.filter(
      (trend) => trend === TrendDirection.BULLISH,
    ).length;
    const bearishCount = trends.filter(
      (trend) => trend === TrendDirection.BEARISH,
    ).length;

    let overallTrend = TrendDirection.SIDEWAYS;
    if (bullishCount > bearishCount) overallTrend = TrendDirection.BULLISH;
    else if (bearishCount > bullishCount) overallTrend = TrendDirection.BEARISH;

    let recommendation = 'hold';
    if (avgScore > 70 && overallTrend === TrendDirection.BULLISH)
      recommendation = 'buy';
    else if (avgScore > 70 && overallTrend === TrendDirection.BEARISH)
      recommendation = 'sell';

    return {
      overallTrend,
      confidenceScore: Math.round(avgScore),
      recommendation,
      reasoning: `Consenso multi-timeframe: ${bullishCount} alcista, ${bearishCount} bajista, score promedio ${avgScore.toFixed(1)}`,
    };
  }
}
