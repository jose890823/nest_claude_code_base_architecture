import { Injectable } from '@nestjs/common';

export interface RSIResult {
  value: number;
  signal: 'buy' | 'sell' | 'neutral';
  confidence: number;
  overbought: boolean;
  oversold: boolean;
}

export interface PriceData {
  close: number;
  timestamp: Date;
}

@Injectable()
export class RSIIndicator {
  /**
   * Calcula el RSI (Relative Strength Index)
   * @param prices Array de precios ordenados cronológicamente
   * @param period Periodo para el cálculo (default: 14)
   * @param overboughtLevel Nivel de sobrecompra (default: 70)
   * @param oversoldLevel Nivel de sobreventa (default: 30)
   */
  calculate(
    prices: PriceData[],
    period: number = 14,
    overboughtLevel: number = 70,
    oversoldLevel: number = 30,
  ): RSIResult {
    if (prices.length < period + 1) {
      throw new Error(
        `Se requieren al menos ${period + 1} precios para calcular RSI`,
      );
    }

    // Calcular cambios de precios
    const priceChanges = this.calculatePriceChanges(prices);

    // Separar ganancias y pérdidas
    const gains = priceChanges.map((change) => (change > 0 ? change : 0));
    const losses = priceChanges.map((change) =>
      change < 0 ? Math.abs(change) : 0,
    );

    // Calcular promedios iniciales
    let avgGain =
      gains.slice(0, period).reduce((sum, gain) => sum + gain, 0) / period;
    let avgLoss =
      losses.slice(0, period).reduce((sum, loss) => sum + loss, 0) / period;

    // Calcular RSI usando método de suavizado de Wilder
    for (let i = period; i < priceChanges.length; i++) {
      avgGain = (avgGain * (period - 1) + gains[i]) / period;
      avgLoss = (avgLoss * (period - 1) + losses[i]) / period;
    }

    // Calcular RSI final
    const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    const rsi = 100 - 100 / (1 + rs);

    // Determinar señal
    const signal = this.determineSignal(rsi, overboughtLevel, oversoldLevel);
    const confidence = this.calculateConfidence(
      rsi,
      overboughtLevel,
      oversoldLevel,
    );

    return {
      value: Number(rsi.toFixed(2)),
      signal,
      confidence,
      overbought: rsi >= overboughtLevel,
      oversold: rsi <= oversoldLevel,
    };
  }

  /**
   * Calcula RSI para múltiples periodos
   */
  calculateMultiPeriod(prices: PriceData[]): {
    rsi14: RSIResult;
    rsi21: RSIResult;
    rsi50: RSIResult;
  } {
    return {
      rsi14: this.calculate(prices, 14),
      rsi21: this.calculate(prices, 21),
      rsi50: this.calculate(prices, 50),
    };
  }

  /**
   * Detecta divergencias en RSI
   */
  detectDivergence(
    prices: PriceData[],
    rsiValues: number[],
    lookbackPeriod: number = 20,
  ): {
    bullishDivergence: boolean;
    bearishDivergence: boolean;
    strength: number;
  } {
    if (prices.length < lookbackPeriod || rsiValues.length < lookbackPeriod) {
      return {
        bullishDivergence: false,
        bearishDivergence: false,
        strength: 0,
      };
    }

    const recentPrices = prices.slice(-lookbackPeriod);
    const recentRSI = rsiValues.slice(-lookbackPeriod);

    // Encontrar máximos y mínimos locales
    const priceHigh = Math.max(...recentPrices.map((p) => p.close));
    const priceLow = Math.min(...recentPrices.map((p) => p.close));
    const rsiHigh = Math.max(...recentRSI);
    const rsiLow = Math.min(...recentRSI);

    const currentPrice = recentPrices[recentPrices.length - 1].close;
    const currentRSI = recentRSI[recentRSI.length - 1];

    // Detectar divergencia alcista (precio hace mínimos más bajos, RSI hace mínimos más altos)
    const bullishDivergence =
      currentPrice <= priceLow * 1.001 && currentRSI > rsiLow * 1.05;

    // Detectar divergencia bajista (precio hace máximos más altos, RSI hace máximos más bajos)
    const bearishDivergence =
      currentPrice >= priceHigh * 0.999 && currentRSI < rsiHigh * 0.95;

    const strength = Math.max(
      bullishDivergence ? Math.abs(currentRSI - rsiLow) / 10 : 0,
      bearishDivergence ? Math.abs(rsiHigh - currentRSI) / 10 : 0,
    );

    return {
      bullishDivergence,
      bearishDivergence,
      strength: (Math.min(strength, 10) / 10) * 100,
    };
  }

  private calculatePriceChanges(prices: PriceData[]): number[] {
    const changes: number[] = [];
    for (let i = 1; i < prices.length; i++) {
      changes.push(prices[i].close - prices[i - 1].close);
    }
    return changes;
  }

  private determineSignal(
    rsi: number,
    overboughtLevel: number,
    oversoldLevel: number,
  ): 'buy' | 'sell' | 'neutral' {
    if (rsi <= oversoldLevel) {
      return 'buy';
    } else if (rsi >= overboughtLevel) {
      return 'sell';
    } else {
      return 'neutral';
    }
  }

  private calculateConfidence(
    rsi: number,
    overboughtLevel: number,
    oversoldLevel: number,
  ): number {
    if (rsi <= oversoldLevel) {
      // Más confianza cuanto más oversold
      return Math.min(((oversoldLevel - rsi) / oversoldLevel) * 100, 100);
    } else if (rsi >= overboughtLevel) {
      // Más confianza cuanto más overbought
      return Math.min(
        ((rsi - overboughtLevel) / (100 - overboughtLevel)) * 100,
        100,
      );
    } else {
      // Baja confianza en zona neutral
      return Math.max(20 - Math.abs(rsi - 50) / 2, 0);
    }
  }
}
