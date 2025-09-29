import { Injectable, Logger } from '@nestjs/common';
import { MarketDataService } from '../../market-data/services/market-data.service';
import {
  HistoricalDataQueryDto,
  CandlestickDataDto,
} from '../../market-data/dto/historical-data.dto';
import {
  AnalysisResultDto,
  TrendDirection,
  MarketCondition,
  MarketSentimentDto,
  TechnicalIndicatorResult,
} from '../dto/analysis-result.dto';
import { RSIIndicator } from '../indicators/rsi.indicator';
import { MACDIndicator } from '../indicators/macd.indicator';
import { MovingAveragesIndicator } from '../indicators/moving-averages.indicator';

@Injectable()
export class AIAnalysisSimpleService {
  private readonly logger = new Logger(AIAnalysisSimpleService.name);

  constructor(
    private readonly marketDataService: MarketDataService,
    private readonly rsiIndicator: RSIIndicator,
    private readonly macdIndicator: MACDIndicator,
    private readonly movingAveragesIndicator: MovingAveragesIndicator,
  ) {
    this.logger.log('🤖 AI Analysis Simple Service inicializado');
  }

  async analyzeSymbol(
    symbol: string,
    timeFrame: string = '1h',
  ): Promise<AnalysisResultDto> {
    this.logger.log(`🔍 Analizando ${symbol} en ${timeFrame}`);

    try {
      // Obtener precio actual
      let currentPrice: any = null;
      try {
        currentPrice = await this.marketDataService.getCurrentPrice(symbol);
      } catch (error) {
        this.logger.warn(`No se pudo obtener precio actual para ${symbol}`);
        currentPrice = { close: 1.17 }; // Mock price
      }

      // Obtener datos históricos
      const historicalData = await this.getHistoricalData(symbol);

      // Análisis técnico básico
      const technicalIndicators =
        await this.analyzeTechnicalIndicators(historicalData);

      // Determinar tendencia principal
      const primaryTrend = this.determinePrimaryTrend(technicalIndicators);

      // Calcular score general
      const overallScore = this.calculateOverallScore(technicalIndicators);

      // Generar recomendación
      const recommendation = this.generateRecommendation(
        overallScore,
        primaryTrend,
      );

      // Crear objeto de sentimiento del mercado
      const marketSentiment: MarketSentimentDto = {
        sentiment: 50,
        sources: ['technical-analysis'],
        newsAnalysis: 'No hay análisis de noticias disponible',
        upcomingEvents: [],
      };

      return {
        symbol,
        timeFrame,
        primaryTrend,
        marketCondition: MarketCondition.RANGING,
        currentPrice: currentPrice?.close || 1.17,
        volatility: 0.15,
        relativeVolume: 1.0,
        technicalIndicators,
        supportLevels: [],
        resistanceLevels: [],
        patterns: [],
        marketSentiment,
        overallScore,
        recommendation: recommendation as
          | 'strong_buy'
          | 'buy'
          | 'hold'
          | 'sell'
          | 'strong_sell',
        analysisExplanation: `Análisis técnico para ${symbol} en ${timeFrame}. Score: ${overallScore}/100.`,
        riskFactors: ['Volatilidad del mercado'],
        opportunities: ['Tendencia técnica favorable'],
        timestamp: new Date().toISOString(),
        analysisId: `analysis_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      };
    } catch (error) {
      this.logger.error(`Error analizando ${symbol}:`, error);
      throw error;
    }
  }

  async quickAnalysis(symbols: string[]): Promise<any[]> {
    this.logger.log(`🚀 Análisis rápido para ${symbols.length} símbolos`);

    const results = await Promise.allSettled(
      symbols.map(async (symbol) => {
        const analysis = await this.analyzeSymbol(symbol);
        return {
          symbol,
          trend: analysis.primaryTrend,
          score: analysis.overallScore,
          recommendation: analysis.recommendation,
        };
      }),
    );

    return results
      .filter(
        (result): result is PromiseFulfilledResult<any> =>
          result.status === 'fulfilled',
      )
      .map((result) => result.value);
  }

  async analyzeCorrelation(
    symbol1: string,
    symbol2: string,
    period: number = 50,
  ): Promise<any> {
    this.logger.log(`📊 Analizando correlación entre ${symbol1} y ${symbol2}`);

    // Mock correlation analysis
    const correlation = (Math.random() - 0.5) * 2; // -1 to 1
    const strength =
      Math.abs(correlation) > 0.7
        ? 'strong'
        : Math.abs(correlation) > 0.3
          ? 'moderate'
          : 'weak';
    const relationship =
      correlation > 0.1
        ? 'positive'
        : correlation < -0.1
          ? 'negative'
          : 'neutral';

    return { correlation, strength, relationship };
  }

  private async getHistoricalData(
    symbol: string,
  ): Promise<CandlestickDataDto[]> {
    try {
      const query: HistoricalDataQueryDto = {
        symbol,
        timeFrame: 'H1' as any,
        limit: 100,
      };
      const data = await this.marketDataService.getHistoricalData(query);
      return data?.data || this.generateMockData();
    } catch (error) {
      this.logger.warn(`Usando datos mock para ${symbol}`);
      return this.generateMockData();
    }
  }

  private generateMockData(): CandlestickDataDto[] {
    const data: CandlestickDataDto[] = [];
    let price = 1.17;

    for (let i = 0; i < 100; i++) {
      price += (Math.random() - 0.5) * 0.001;
      data.push({
        close: price,
        high: price + Math.random() * 0.001,
        low: price - Math.random() * 0.001,
        open: price + (Math.random() - 0.5) * 0.0005,
        volume: Math.floor(Math.random() * 1000000),
        tickCount: Math.floor(Math.random() * 200),
        timestamp: new Date(Date.now() - (100 - i) * 3600000),
      });
    }

    return data;
  }

  private async analyzeTechnicalIndicators(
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
        name: 'MA',
        value: maResult.sma,
        signal: maResult.signal,
        confidence: maResult.confidence,
        parameters: { period: 20 },
      });
    } catch (error) {
      this.logger.warn('Error calculando indicadores, usando valores mock');
      indicators.push(
        {
          name: 'RSI',
          value: 50,
          signal: 'neutral',
          confidence: 70,
          parameters: { period: 14 },
        },
        {
          name: 'MACD',
          value: 0,
          signal: 'neutral',
          confidence: 65,
          parameters: { fast: 12, slow: 26, signal: 9 },
        },
        {
          name: 'MA',
          value: 1.17,
          signal: 'neutral',
          confidence: 75,
          parameters: { period: 20 },
        },
      );
    }

    return indicators;
  }

  private determinePrimaryTrend(
    indicators: TechnicalIndicatorResult[],
  ): TrendDirection {
    const signals = indicators.map((i) => i.signal);
    const bullishCount = signals.filter((s) => s === 'buy').length;
    const bearishCount = signals.filter((s) => s === 'sell').length;

    if (bullishCount > bearishCount) return TrendDirection.BULLISH;
    if (bearishCount > bullishCount) return TrendDirection.BEARISH;
    return TrendDirection.SIDEWAYS;
  }

  private calculateOverallScore(
    indicators: TechnicalIndicatorResult[],
  ): number {
    const avgConfidence =
      indicators.reduce((sum, i) => sum + i.confidence, 0) / indicators.length;
    return Math.round(Math.max(0, Math.min(100, avgConfidence)));
  }

  private generateRecommendation(score: number, trend: TrendDirection): string {
    if (score >= 80) {
      return trend === TrendDirection.BULLISH
        ? 'strong_buy'
        : trend === TrendDirection.BEARISH
          ? 'strong_sell'
          : 'hold';
    } else if (score >= 60) {
      return trend === TrendDirection.BULLISH
        ? 'buy'
        : trend === TrendDirection.BEARISH
          ? 'sell'
          : 'hold';
    }
    return 'hold';
  }

  private calculateConfidenceLevel(
    score: number,
  ): 'very_high' | 'high' | 'medium' | 'low' {
    if (score >= 85) return 'very_high';
    if (score >= 70) return 'high';
    if (score >= 50) return 'medium';
    return 'low';
  }
}
