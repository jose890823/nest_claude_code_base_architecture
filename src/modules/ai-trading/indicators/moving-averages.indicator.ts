import { Injectable } from '@nestjs/common';

export interface MovingAverageResult {
  sma: number;
  ema: number;
  wma: number;
  signal: 'buy' | 'sell' | 'neutral';
  trend: 'bullish' | 'bearish' | 'sideways';
  confidence: number;
}

export interface CrossoverResult {
  type: 'golden_cross' | 'death_cross' | 'none';
  strength: number;
  period: string;
}

export interface PriceData {
  close: number;
  timestamp: Date;
}

@Injectable()
export class MovingAveragesIndicator {
  /**
   * Calcula diferentes tipos de medias móviles
   */
  calculate(prices: PriceData[], period: number = 20): MovingAverageResult {
    if (prices.length < period) {
      throw new Error(
        `Se requieren al menos ${period} precios para calcular medias móviles`,
      );
    }

    const closePrices = prices.map((p) => p.close);
    const currentPrice = closePrices[closePrices.length - 1];

    const sma = this.calculateSMA(closePrices, period);
    const ema = this.calculateEMA(closePrices, period);
    const wma = this.calculateWMA(closePrices, period);

    const currentSMA = sma[sma.length - 1];
    const currentEMA = ema[ema.length - 1];
    const currentWMA = wma[wma.length - 1];

    // Determinar señal basada en posición del precio vs medias
    const signal = this.determineSignal(
      currentPrice,
      currentSMA,
      currentEMA,
      currentWMA,
    );

    // Determinar tendencia
    const trend = this.determineTrend(sma.slice(-5), ema.slice(-5));

    // Calcular confianza
    const confidence = this.calculateConfidence(
      currentPrice,
      currentSMA,
      currentEMA,
      currentWMA,
      sma.slice(-10),
    );

    return {
      sma: Number(currentSMA.toFixed(5)),
      ema: Number(currentEMA.toFixed(5)),
      wma: Number(currentWMA.toFixed(5)),
      signal,
      trend,
      confidence,
    };
  }

  /**
   * Calcula sistema de múltiples medias móviles
   */
  calculateMultiMA(prices: PriceData[]): {
    ma20: MovingAverageResult;
    ma50: MovingAverageResult;
    ma100: MovingAverageResult;
    ma200: MovingAverageResult;
  } {
    return {
      ma20: this.calculate(prices, 20),
      ma50: this.calculate(prices, 50),
      ma100: this.calculate(prices, 100),
      ma200: this.calculate(prices, 200),
    };
  }

  /**
   * Detecta crossovers entre medias móviles
   */
  detectCrossovers(prices: PriceData[]): {
    ma20_50: CrossoverResult;
    ma50_100: CrossoverResult;
    ma50_200: CrossoverResult;
  } {
    const closePrices = prices.map((p) => p.close);

    return {
      ma20_50: this.detectCrossover(
        this.calculateEMA(closePrices, 20),
        this.calculateEMA(closePrices, 50),
        '20/50',
      ),
      ma50_100: this.detectCrossover(
        this.calculateEMA(closePrices, 50),
        this.calculateEMA(closePrices, 100),
        '50/100',
      ),
      ma50_200: this.detectCrossover(
        this.calculateEMA(closePrices, 50),
        this.calculateEMA(closePrices, 200),
        '50/200',
      ),
    };
  }

  /**
   * Analiza el ribbon de medias móviles
   */
  analyzeMAribbon(prices: PriceData[]): {
    alignment: 'bullish' | 'bearish' | 'mixed';
    strength: number;
    spacing: number;
    trend: 'strong' | 'moderate' | 'weak';
  } {
    const closePrices = prices.map((p) => p.close);
    const currentPrice = closePrices[closePrices.length - 1];

    // Calcular múltiples EMAs
    const ma8 = this.calculateEMA(closePrices, 8);
    const ma13 = this.calculateEMA(closePrices, 13);
    const ma21 = this.calculateEMA(closePrices, 21);
    const ma34 = this.calculateEMA(closePrices, 34);
    const ma55 = this.calculateEMA(closePrices, 55);

    const currentMAs = [
      ma8[ma8.length - 1],
      ma13[ma13.length - 1],
      ma21[ma21.length - 1],
      ma34[ma34.length - 1],
      ma55[ma55.length - 1],
    ];

    // Verificar alineación
    const isBullishAlignment =
      currentPrice > currentMAs[0] &&
      currentMAs[0] > currentMAs[1] &&
      currentMAs[1] > currentMAs[2] &&
      currentMAs[2] > currentMAs[3] &&
      currentMAs[3] > currentMAs[4];

    const isBearishAlignment =
      currentPrice < currentMAs[0] &&
      currentMAs[0] < currentMAs[1] &&
      currentMAs[1] < currentMAs[2] &&
      currentMAs[2] < currentMAs[3] &&
      currentMAs[3] < currentMAs[4];

    const alignment = isBullishAlignment
      ? 'bullish'
      : isBearishAlignment
        ? 'bearish'
        : 'mixed';

    // Calcular spacing (separación entre medias)
    const spacing = this.calculateSpacing(currentMAs);

    // Determinar fuerza de la tendencia
    const strength = this.calculateRibbonStrength(currentMAs, alignment);

    const trend =
      strength > 70 ? 'strong' : strength > 40 ? 'moderate' : 'weak';

    return {
      alignment,
      strength,
      spacing,
      trend,
    };
  }

  /**
   * Detecta soporte y resistencia dinámicos usando MAs
   */
  findDynamicSupportResistance(prices: PriceData[]): {
    support: number[];
    resistance: number[];
    currentLevel: 'above' | 'below' | 'at';
  } {
    const closePrices = prices.map((p) => p.close);
    const currentPrice = closePrices[closePrices.length - 1];

    // Usar EMAs como niveles dinámicos
    const ma20 = this.calculateEMA(closePrices, 20);
    const ma50 = this.calculateEMA(closePrices, 50);
    const ma100 = this.calculateEMA(closePrices, 100);
    const ma200 = this.calculateEMA(closePrices, 200);

    const currentMAs = [
      ma20[ma20.length - 1],
      ma50[ma50.length - 1],
      ma100[ma100.length - 1],
      ma200[ma200.length - 1],
    ].sort((a, b) => a - b);

    const support = currentMAs.filter((ma) => ma < currentPrice);
    const resistance = currentMAs.filter((ma) => ma > currentPrice);

    const tolerance = currentPrice * 0.001; // 0.1% tolerance
    const closestMA = currentMAs.find(
      (ma) => Math.abs(ma - currentPrice) <= tolerance,
    );
    const currentLevel =
      closestMA && Math.abs(currentPrice - closestMA) <= tolerance
        ? 'at'
        : currentPrice > Math.max(...currentMAs)
          ? 'above'
          : 'below';

    return {
      support,
      resistance,
      currentLevel,
    };
  }

  private calculateSMA(prices: number[], period: number): number[] {
    const sma: number[] = [];

    for (let i = period - 1; i < prices.length; i++) {
      const sum = prices
        .slice(i - period + 1, i + 1)
        .reduce((acc, price) => acc + price, 0);
      sma.push(sum / period);
    }

    return sma;
  }

  private calculateEMA(prices: number[], period: number): number[] {
    const ema: number[] = [];
    const multiplier = 2 / (period + 1);

    // Primer valor es SMA
    const firstSMA =
      prices.slice(0, period).reduce((sum, price) => sum + price, 0) / period;
    ema.push(firstSMA);

    // Calcular EMA para el resto
    for (let i = period; i < prices.length; i++) {
      const emaValue =
        prices[i] * multiplier + ema[ema.length - 1] * (1 - multiplier);
      ema.push(emaValue);
    }

    return ema;
  }

  private calculateWMA(prices: number[], period: number): number[] {
    const wma: number[] = [];

    for (let i = period - 1; i < prices.length; i++) {
      let weightedSum = 0;
      let weightTotal = 0;

      for (let j = 0; j < period; j++) {
        const weight = j + 1;
        weightedSum += prices[i - period + 1 + j] * weight;
        weightTotal += weight;
      }

      wma.push(weightedSum / weightTotal);
    }

    return wma;
  }

  private determineSignal(
    price: number,
    sma: number,
    ema: number,
    wma: number,
  ): 'buy' | 'sell' | 'neutral' {
    const aboveCount = [price > sma, price > ema, price > wma].filter(
      Boolean,
    ).length;

    if (aboveCount >= 2) return 'buy';
    if (aboveCount <= 1) return 'sell';
    return 'neutral';
  }

  private determineTrend(
    smaHistory: number[],
    emaHistory: number[],
  ): 'bullish' | 'bearish' | 'sideways' {
    if (smaHistory.length < 3 || emaHistory.length < 3) return 'sideways';

    const smaSlope = this.calculateSlope(smaHistory);
    const emaSlope = this.calculateSlope(emaHistory);

    const threshold = 0.0001;

    if (smaSlope > threshold && emaSlope > threshold) return 'bullish';
    if (smaSlope < -threshold && emaSlope < -threshold) return 'bearish';
    return 'sideways';
  }

  private calculateSlope(values: number[]): number {
    if (values.length < 2) return 0;

    const firstValue = values[0];
    const lastValue = values[values.length - 1];

    return (lastValue - firstValue) / firstValue;
  }

  private calculateConfidence(
    price: number,
    sma: number,
    ema: number,
    wma: number,
    smaHistory: number[],
  ): number {
    let confidence = 0;

    // Confianza basada en la separación del precio de las medias
    const avgMA = (sma + ema + wma) / 3;
    const separation = Math.abs(price - avgMA) / avgMA;
    confidence += Math.min(separation * 100, 40);

    // Confianza basada en la consistencia de la tendencia
    const trendConsistency = this.calculateTrendConsistency(smaHistory);
    confidence += trendConsistency * 30;

    // Confianza basada en la convergencia de las medias
    const convergence = this.calculateConvergence(sma, ema, wma);
    confidence += convergence * 30;

    return Math.min(confidence, 100);
  }

  private calculateTrendConsistency(history: number[]): number {
    if (history.length < 5) return 0;

    let consistent = 0;
    const isUptrend = history[history.length - 1] > history[0];

    for (let i = 1; i < history.length; i++) {
      const currentDirection = history[i] > history[i - 1];
      if (currentDirection === isUptrend) {
        consistent++;
      }
    }

    return consistent / (history.length - 1);
  }

  private calculateConvergence(sma: number, ema: number, wma: number): number {
    const max = Math.max(sma, ema, wma);
    const min = Math.min(sma, ema, wma);
    const range = max - min;
    const avgPrice = (sma + ema + wma) / 3;

    // Menor rango relativo = mayor convergencia
    return Math.max(0, 1 - range / avgPrice);
  }

  private detectCrossover(
    fastMA: number[],
    slowMA: number[],
    period: string,
  ): CrossoverResult {
    if (fastMA.length < 2 || slowMA.length < 2) {
      return { type: 'none', strength: 0, period };
    }

    const currentFast = fastMA[fastMA.length - 1];
    const previousFast = fastMA[fastMA.length - 2];
    const currentSlow = slowMA[slowMA.length - 1];
    const previousSlow = slowMA[slowMA.length - 2];

    // Golden Cross: MA rápida cruza por encima de MA lenta
    if (previousFast <= previousSlow && currentFast > currentSlow) {
      const strength = Math.min(
        ((currentFast - currentSlow) / currentSlow) * 100,
        100,
      );
      return { type: 'golden_cross', strength, period };
    }

    // Death Cross: MA rápida cruza por debajo de MA lenta
    if (previousFast >= previousSlow && currentFast < currentSlow) {
      const strength = Math.min(
        ((currentSlow - currentFast) / currentSlow) * 100,
        100,
      );
      return { type: 'death_cross', strength, period };
    }

    return { type: 'none', strength: 0, period };
  }

  private calculateSpacing(mas: number[]): number {
    const max = Math.max(...mas);
    const min = Math.min(...mas);
    const avgPrice = mas.reduce((sum, ma) => sum + ma, 0) / mas.length;

    return ((max - min) / avgPrice) * 100;
  }

  private calculateRibbonStrength(mas: number[], alignment: string): number {
    if (alignment === 'mixed') return 0;

    const spacing = this.calculateSpacing(mas);
    const baseStrength =
      alignment === 'bullish' || alignment === 'bearish' ? 50 : 0;

    // Mayor spacing = mayor fuerza de tendencia
    const spacingBonus = Math.min(spacing * 10, 50);

    return Math.min(baseStrength + spacingBonus, 100);
  }
}
