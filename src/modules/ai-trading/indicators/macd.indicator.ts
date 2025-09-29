import { Injectable } from '@nestjs/common';

export interface MACDResult {
  macd: number;
  signal: number;
  histogram: number;
  crossover: 'bullish' | 'bearish' | 'none';
  trend: 'bullish' | 'bearish' | 'neutral';
  confidence: number;
}

export interface PriceData {
  close: number;
  timestamp: Date;
}

@Injectable()
export class MACDIndicator {
  /**
   * Calcula MACD (Moving Average Convergence Divergence)
   * @param prices Array de precios ordenados cronológicamente
   * @param fastPeriod Periodo de EMA rápida (default: 12)
   * @param slowPeriod Periodo de EMA lenta (default: 26)
   * @param signalPeriod Periodo de EMA de señal (default: 9)
   */
  calculate(
    prices: PriceData[],
    fastPeriod: number = 12,
    slowPeriod: number = 26,
    signalPeriod: number = 9,
  ): MACDResult {
    if (prices.length < slowPeriod + signalPeriod) {
      throw new Error(
        `Se requieren al menos ${slowPeriod + signalPeriod} precios para calcular MACD`,
      );
    }

    const closePrices = prices.map((p) => p.close);

    // Calcular EMAs
    const fastEMA = this.calculateEMA(closePrices, fastPeriod);
    const slowEMA = this.calculateEMA(closePrices, slowPeriod);

    // Calcular línea MACD
    const macdLine: number[] = [];
    for (let i = slowPeriod - 1; i < fastEMA.length; i++) {
      macdLine.push(fastEMA[i] - slowEMA[i - (slowPeriod - fastPeriod)]);
    }

    // Calcular línea de señal (EMA del MACD)
    const signalLine = this.calculateEMA(macdLine, signalPeriod);

    // Calcular histograma
    const histogram: number[] = [];
    for (let i = signalPeriod - 1; i < macdLine.length; i++) {
      histogram.push(macdLine[i] - signalLine[i - (signalPeriod - 1)]);
    }

    // Valores actuales
    const currentMACD = macdLine[macdLine.length - 1];
    const currentSignal = signalLine[signalLine.length - 1];
    const currentHistogram = histogram[histogram.length - 1];

    // Detectar crossovers
    const crossover = this.detectCrossover(macdLine, signalLine);

    // Determinar tendencia
    const trend = this.determineTrend(
      currentMACD,
      currentSignal,
      currentHistogram,
    );

    // Calcular confianza
    const confidence = this.calculateConfidence(
      currentMACD,
      currentSignal,
      currentHistogram,
      histogram.slice(-5), // últimos 5 valores del histograma
    );

    return {
      macd: Number(currentMACD.toFixed(6)),
      signal: Number(currentSignal.toFixed(6)),
      histogram: Number(currentHistogram.toFixed(6)),
      crossover,
      trend,
      confidence,
    };
  }

  /**
   * Calcula MACD con múltiples configuraciones
   */
  calculateMultiTimeframe(prices: PriceData[]): {
    standard: MACDResult; // 12,26,9
    fast: MACDResult; // 5,13,5
    slow: MACDResult; // 19,39,9
  } {
    return {
      standard: this.calculate(prices, 12, 26, 9),
      fast: this.calculate(prices, 5, 13, 5),
      slow: this.calculate(prices, 19, 39, 9),
    };
  }

  /**
   * Detecta divergencias en MACD
   */
  detectDivergence(
    prices: PriceData[],
    macdValues: number[],
    lookbackPeriod: number = 20,
  ): {
    bullishDivergence: boolean;
    bearishDivergence: boolean;
    strength: number;
  } {
    if (prices.length < lookbackPeriod || macdValues.length < lookbackPeriod) {
      return {
        bullishDivergence: false,
        bearishDivergence: false,
        strength: 0,
      };
    }

    const recentPrices = prices.slice(-lookbackPeriod);
    const recentMACD = macdValues.slice(-lookbackPeriod);

    // Encontrar máximos y mínimos locales
    const priceHigh = Math.max(...recentPrices.map((p) => p.close));
    const priceLow = Math.min(...recentPrices.map((p) => p.close));
    const macdHigh = Math.max(...recentMACD);
    const macdLow = Math.min(...recentMACD);

    const currentPrice = recentPrices[recentPrices.length - 1].close;
    const currentMACD = recentMACD[recentMACD.length - 1];

    // Detectar divergencia alcista
    const bullishDivergence =
      currentPrice <= priceLow * 1.001 && currentMACD > macdLow * 1.1;

    // Detectar divergencia bajista
    const bearishDivergence =
      currentPrice >= priceHigh * 0.999 && currentMACD < macdHigh * 0.9;

    const strength = Math.max(
      bullishDivergence ? Math.abs((currentMACD - macdLow) / macdLow) * 100 : 0,
      bearishDivergence
        ? Math.abs((macdHigh - currentMACD) / macdHigh) * 100
        : 0,
    );

    return {
      bullishDivergence,
      bearishDivergence,
      strength: Math.min(strength, 100),
    };
  }

  /**
   * Analiza la momentum del MACD
   */
  analyzeMomentum(
    macdHistory: number[],
    signalHistory: number[],
    histogramHistory: number[],
  ): {
    momentum: 'increasing' | 'decreasing' | 'stable';
    strength: number;
    histogramTrend: 'expanding' | 'contracting' | 'stable';
  } {
    if (macdHistory.length < 5) {
      return { momentum: 'stable', strength: 0, histogramTrend: 'stable' };
    }

    const recent = macdHistory.slice(-3);
    const recentHistogram = histogramHistory.slice(-3);

    // Analizar momentum del MACD
    const isIncreasing = recent[2] > recent[1] && recent[1] > recent[0];
    const isDecreasing = recent[2] < recent[1] && recent[1] < recent[0];

    const momentum = isIncreasing
      ? 'increasing'
      : isDecreasing
        ? 'decreasing'
        : 'stable';

    // Calcular fortaleza del momentum
    const strength =
      isIncreasing || isDecreasing
        ? Math.abs((recent[2] - recent[0]) / recent[0]) * 100
        : 0;

    // Analizar tendencia del histograma
    const histogramExpanding =
      Math.abs(recentHistogram[2]) > Math.abs(recentHistogram[0]);
    const histogramContracting =
      Math.abs(recentHistogram[2]) < Math.abs(recentHistogram[0]);

    const histogramTrend = histogramExpanding
      ? 'expanding'
      : histogramContracting
        ? 'contracting'
        : 'stable';

    return {
      momentum,
      strength: Math.min(strength, 100),
      histogramTrend,
    };
  }

  private calculateEMA(prices: number[], period: number): number[] {
    const ema: number[] = [];
    const multiplier = 2 / (period + 1);

    // Primer valor es SMA
    const sma =
      prices.slice(0, period).reduce((sum, price) => sum + price, 0) / period;
    ema.push(sma);

    // Calcular EMA para el resto
    for (let i = period; i < prices.length; i++) {
      const emaValue =
        prices[i] * multiplier + ema[ema.length - 1] * (1 - multiplier);
      ema.push(emaValue);
    }

    return ema;
  }

  private detectCrossover(
    macdLine: number[],
    signalLine: number[],
  ): 'bullish' | 'bearish' | 'none' {
    if (macdLine.length < 2 || signalLine.length < 2) {
      return 'none';
    }

    const currentMACD = macdLine[macdLine.length - 1];
    const previousMACD = macdLine[macdLine.length - 2];
    const currentSignal = signalLine[signalLine.length - 1];
    const previousSignal = signalLine[signalLine.length - 2];

    // Crossover alcista: MACD cruza por encima de la señal
    if (previousMACD <= previousSignal && currentMACD > currentSignal) {
      return 'bullish';
    }

    // Crossover bajista: MACD cruza por debajo de la señal
    if (previousMACD >= previousSignal && currentMACD < currentSignal) {
      return 'bearish';
    }

    return 'none';
  }

  private determineTrend(
    macd: number,
    signal: number,
    histogram: number,
  ): 'bullish' | 'bearish' | 'neutral' {
    // Tendencia alcista: MACD por encima de señal y histograma positivo
    if (macd > signal && histogram > 0) {
      return 'bullish';
    }

    // Tendencia bajista: MACD por debajo de señal y histograma negativo
    if (macd < signal && histogram < 0) {
      return 'bearish';
    }

    return 'neutral';
  }

  private calculateConfidence(
    macd: number,
    signal: number,
    histogram: number,
    recentHistogram: number[],
  ): number {
    let confidence = 0;

    // Confianza basada en la separación entre MACD y señal
    const separation = Math.abs(macd - signal);
    confidence += Math.min(separation * 1000, 30); // max 30 puntos

    // Confianza basada en la consistencia del histograma
    const histogramConsistency =
      this.calculateHistogramConsistency(recentHistogram);
    confidence += histogramConsistency * 40; // max 40 puntos

    // Confianza basada en la fortaleza del histograma actual
    confidence += Math.min(Math.abs(histogram) * 1000, 30); // max 30 puntos

    return Math.min(confidence, 100);
  }

  private calculateHistogramConsistency(histogram: number[]): number {
    if (histogram.length < 3) return 0;

    let consistent = 0;
    const isPositive = histogram[histogram.length - 1] > 0;

    for (const value of histogram) {
      if (value > 0 === isPositive) {
        consistent++;
      }
    }

    return consistent / histogram.length;
  }
}
