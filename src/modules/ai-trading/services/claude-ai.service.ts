import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Anthropic from '@anthropic-ai/sdk';
import {
  AnalysisResultDto,
  TechnicalIndicatorResult,
} from '../dto/analysis-result.dto';
import { CandlestickDataDto } from '../../market-data/dto/historical-data.dto';
import { PromptTemplateService } from './prompt-template.service';
import {
  TradingSignalFormat,
  ClaudePromptInput,
  ClaudeResponse,
} from '../types/prompt-templates.types';

export interface ClaudeAnalysisInput {
  symbol: string;
  timeFrame: string;
  currentPrice: number;
  historicalData: CandlestickDataDto[];
  technicalIndicators: TechnicalIndicatorResult[];
  marketConditions: {
    volatility: number;
    volume: number;
    spread: number;
    marketSession: string;
  };
}

export interface ClaudeMarketAnalysis {
  overallSentiment: 'bullish' | 'bearish' | 'neutral';
  confidenceScore: number;
  recommendation: 'strong_buy' | 'buy' | 'hold' | 'sell' | 'strong_sell';
  riskLevel: 'low' | 'medium' | 'high';
  targetPrice: number;
  stopLoss: number;
  timeHorizon: '1h' | '4h' | '1d' | '1w';
  reasoning: string;
  keyFactors: string[];
  risks: string[];
  opportunities: string[];
}

@Injectable()
export class ClaudeAIService {
  private readonly logger = new Logger(ClaudeAIService.name);
  private readonly anthropic: Anthropic;
  private readonly isEnabled: boolean;
  // Force recompilation

  constructor(
    private readonly configService: ConfigService,
    private readonly promptTemplateService: PromptTemplateService,
  ) {
    this.isEnabled = this.configService.get<boolean>('CLAUDE_ENABLED', false);

    if (this.isEnabled) {
      const apiKey = this.configService.get<string>('CLAUDE_API_KEY');
      if (!apiKey) {
        this.logger.warn(
          '🤖 Claude API key no encontrada - usando análisis básico',
        );
        this.isEnabled = false;
      } else {
        this.anthropic = new Anthropic({
          apiKey: apiKey,
        });
        this.logger.log('🤖 Claude AI Service inicializado correctamente');
      }
    } else {
      this.logger.log('🤖 Claude AI deshabilitado - usando análisis básico');
    }
  }

  async analyzeMarket(
    input: ClaudeAnalysisInput,
  ): Promise<ClaudeMarketAnalysis> {
    if (!this.isEnabled) {
      return this.getFallbackAnalysis(input);
    }

    try {
      const prompt = this.buildMarketAnalysisPrompt(input);

      const response = await this.anthropic.messages.create({
        model: this.configService.get<string>(
          'CLAUDE_MODEL',
          'claude-3-5-sonnet-20241022',
        ),
        max_tokens: parseInt(
          this.configService.get<string>('CLAUDE_MAX_TOKENS', '8192'),
        ),
        temperature: parseFloat(
          this.configService.get<string>('CLAUDE_TEMPERATURE', '0.1'),
        ),
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
      });

      const analysisText =
        response.content[0].type === 'text' ? response.content[0].text : '';
      return this.parseClaudeResponse(analysisText, input);
    } catch (error) {
      this.logger.error('❌ Error en análisis Claude AI:', error);
      return this.getFallbackAnalysis(input);
    }
  }

  async analyzeWithTemplate(input: ClaudePromptInput): Promise<ClaudeResponse> {
    const startTime = Date.now();

    if (!this.isEnabled) {
      throw new Error('Claude AI no está habilitado');
    }

    try {
      const template = this.promptTemplateService.getTemplate(input.templateId);
      if (!template) {
        throw new Error(`Template ${input.templateId} no encontrado`);
      }

      // Validar parámetros personalizados
      const validation = this.promptTemplateService.validateParameters(
        input.templateId,
        input.customParameters || {},
      );

      if (!validation.valid) {
        throw new Error(
          `Parámetros inválidos: ${validation.errors.join(', ')}`,
        );
      }

      // Construir variables para el template
      const templateVariables = {
        symbol: input.symbol,
        timeFrame: input.timeFrame,
        currentPrice: input.marketData?.currentPrice || 0,
        marketData: JSON.stringify(input.marketData, null, 2),
        rsi: input.technicalIndicators?.rsi || 50,
        macd: input.technicalIndicators?.macd || 'N/A',
        ema20: input.technicalIndicators?.ema20 || 0,
        ema50: input.technicalIndicators?.ema50 || 0,
        bollingerBands: input.technicalIndicators?.bollingerBands || 'N/A',
        volume: input.technicalIndicators?.volume || 0,
        ...input.customParameters,
      };

      // Construir el prompt usando el template
      const userPrompt = this.promptTemplateService.buildPrompt(
        input.templateId,
        templateVariables,
      );
      if (!userPrompt) {
        throw new Error('Error construyendo el prompt');
      }

      const fullPrompt = `${template.systemPrompt}\n\n${userPrompt}`;

      // Llamar a Claude
      const response = await this.anthropic.messages.create({
        model: this.configService.get<string>(
          'CLAUDE_MODEL',
          'claude-3-5-sonnet-20241022',
        ),
        max_tokens: parseInt(
          this.configService.get<string>('CLAUDE_MAX_TOKENS', '8192'),
        ),
        temperature: parseFloat(
          this.configService.get<string>('CLAUDE_TEMPERATURE', '0.1'),
        ),
        messages: [
          {
            role: 'user',
            content: fullPrompt,
          },
        ],
      });

      const analysisText =
        response.content[0].type === 'text' ? response.content[0].text : '';
      const signal = this.parseStructuredResponse(
        analysisText,
        template.responseFormat,
        input,
      );

      const executionTime = Date.now() - startTime;

      return {
        success: true,
        signal,
        rawResponse: analysisText,
        promptUsed: fullPrompt,
        timestamp: new Date().toISOString(),
        executionTime,
      };
    } catch (error) {
      this.logger.error('❌ Error en análisis con template:', error);

      const executionTime = Date.now() - startTime;

      return {
        success: false,
        signal: this.getFallbackSignal(input),
        rawResponse: `Error: ${error.message}`,
        promptUsed: '',
        timestamp: new Date().toISOString(),
        executionTime,
      };
    }
  }

  private parseStructuredResponse(
    response: string,
    format: TradingSignalFormat,
    input: ClaudePromptInput,
  ): TradingSignalFormat {
    try {
      // Intentar extraer JSON de la respuesta con mejor parsing
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No se encontró JSON válido en la respuesta');
      }

      let jsonStr = jsonMatch[0];

      // Limpiar posibles errores de formato comunes
      jsonStr = jsonStr
        .replace(/,(\s*[}\]])/g, '$1')  // Remover comas finales
        .replace(/([{,]\s*)([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g, '$1"$2":'); // Agregar comillas a keys

      this.logger.debug(`🔍 JSON limpiado: ${jsonStr.substring(0, 200)}...`);

      const parsed = JSON.parse(jsonStr);

      // Validar y estructurar la respuesta según el formato esperado
      return {
        symbol: input.symbol,
        signal: this.validateSignal(parsed.signal) || 'HOLD',
        confidence: Math.min(Math.max(Number(parsed.confidence) || 50, 0), 100),
        entryPrice: Number(parsed.entryPrice) || 0,
        stopLoss: Number(parsed.stopLoss) || 0,
        takeProfit: Number(parsed.takeProfit) || 0,
        riskReward: Number(parsed.riskReward) || 0,
        timeHorizon: parsed.timeHorizon || format.timeHorizon,
        reasoning: parsed.reasoning || 'Análisis generado automáticamente',
        technicalAnalysis: {
          rsi: Number(parsed.technicalAnalysis?.rsi) || 50,
          macd: parsed.technicalAnalysis?.macd || 'N/A',
          movingAverages: parsed.technicalAnalysis?.movingAverages || 'N/A',
          support: Number(parsed.technicalAnalysis?.support) || 0,
          resistance: Number(parsed.technicalAnalysis?.resistance) || 0,
          trend:
            this.validateTrend(parsed.technicalAnalysis?.trend) || 'SIDEWAYS',
        },
        fundamentalFactors: Array.isArray(parsed.fundamentalFactors)
          ? parsed.fundamentalFactors
          : [],
        marketConditions: parsed.marketConditions || 'Condiciones normales',
        riskLevel: this.validateRiskLevel(parsed.riskLevel) || 'MEDIUM',
        positionSize: Number(parsed.positionSize) || undefined,
        maxLoss: Number(parsed.maxLoss) || undefined,
        expectedGain: Number(parsed.expectedGain) || undefined,
      };
    } catch (error) {
      this.logger.error('❌ Error parseando respuesta estructurada:', error);
      this.logger.debug(`🔍 Respuesta original Claude: ${response?.substring(0, 500)}...`);

      // Retornar formato por defecto mejorado
      return {
        ...format,
        reasoning: 'Análisis de respaldo - Error parsing JSON de Claude AI',
        confidence: 25
      };
    }
  }

  private validateSignal(signal: any): 'BUY' | 'SELL' | 'HOLD' | null {
    const validSignals = ['BUY', 'SELL', 'HOLD'];
    return validSignals.includes(signal) ? signal : null;
  }

  private validateTrend(trend: any): 'BULLISH' | 'BEARISH' | 'SIDEWAYS' | null {
    const validTrends = ['BULLISH', 'BEARISH', 'SIDEWAYS'];
    return validTrends.includes(trend) ? trend : null;
  }

  private validateRiskLevel(risk: any): 'LOW' | 'MEDIUM' | 'HIGH' | null {
    const validRisks = ['LOW', 'MEDIUM', 'HIGH'];
    return validRisks.includes(risk) ? risk : null;
  }

  private getFallbackSignal(input: ClaudePromptInput): TradingSignalFormat {
    return {
      symbol: input.symbol,
      signal: 'HOLD',
      confidence: 30,
      entryPrice: input.marketData?.currentPrice || 0,
      stopLoss: 0,
      takeProfit: 0,
      riskReward: 0,
      timeHorizon: input.timeFrame || '1h',
      reasoning: 'Análisis de respaldo - Claude AI no disponible',
      technicalAnalysis: {
        rsi: 50,
        macd: 'N/A',
        movingAverages: 'N/A',
        support: 0,
        resistance: 0,
        trend: 'SIDEWAYS',
      },
      marketConditions: 'Análisis limitado',
      riskLevel: 'HIGH',
    };
  }

  private buildMarketAnalysisPrompt(input: ClaudeAnalysisInput): string {
    const recentCandles = input.historicalData.slice(-20);
    const priceChange = this.calculatePriceChange(recentCandles);
    const volatility = this.calculateVolatility(recentCandles);

    return `Eres un trader profesional experto en análisis de mercados forex con más de 15 años de experiencia. Tu especialidad es identificar oportunidades de alta probabilidad con excelente gestión de riesgo.

DATOS DEL MERCADO:
=================
Símbolo: ${input.symbol}
Precio Actual: ${input.currentPrice}
Timeframe: ${input.timeFrame}
Sesión de Mercado: ${input.marketConditions.marketSession}

ANÁLISIS TÉCNICO ACTUAL:
========================
${input.technicalIndicators.map((ind) => `${ind.name}: ${ind.value} (${ind.signal}, confianza: ${ind.confidence}%)`).join('\n')}

DATOS DE PRECIOS RECIENTES (últimas 20 velas):
=============================================
${recentCandles
  .map(
    (candle, i) =>
      `${i + 1}. Open: ${candle.open}, High: ${candle.high}, Low: ${candle.low}, Close: ${candle.close}, Vol: ${candle.volume}`,
  )
  .join('\n')}

CONDICIONES DE MERCADO:
======================
- Volatilidad actual: ${input.marketConditions.volatility.toFixed(4)}
- Volumen relativo: ${input.marketConditions.volume}
- Spread: ${input.marketConditions.spread}
- Cambio de precio reciente: ${priceChange.toFixed(2)}%
- Volatilidad calculada: ${volatility.toFixed(4)}

ANÁLISIS REQUERIDO:
==================
Como trader experto, proporciona un análisis completo considerando:

1. **CONFLUENCIAS TÉCNICAS**: ¿Qué indicadores se alinean? ¿Hay confluencia de señales?

2. **ESTRUCTURA DE MERCADO**: ¿El precio está en tendencia, rango o transición? ¿Dónde están los niveles clave?

3. **MOMENTUM Y VOLUMEN**: ¿El momentum respalda la dirección? ¿El volumen confirma el movimiento?

4. **CONTEXTO DE MERCADO**: ¿Es buen momento para operar considerando la sesión y volatilidad?

5. **GESTIÓN DE RIESGO**: ¿Cuál es el mejor punto de entrada, stop loss y take profit?

RESPONDE EN EL SIGUIENTE FORMATO JSON:
{
  "overallSentiment": "bullish|bearish|neutral",
  "confidenceScore": [número del 0-100],
  "recommendation": "strong_buy|buy|hold|sell|strong_sell",
  "riskLevel": "low|medium|high",
  "targetPrice": [precio objetivo numérico],
  "stopLoss": [precio stop loss numérico],
  "timeHorizon": "1h|4h|1d|1w",
  "reasoning": "[explicación detallada del análisis en 2-3 párrafos]",
  "keyFactors": ["factor1", "factor2", "factor3"],
  "risks": ["riesgo1", "riesgo2"],
  "opportunities": ["oportunidad1", "oportunidad2"]
}

CRITERIOS DE CALIDAD:
====================
- Solo recomienda operaciones con confluencia de al menos 2-3 indicadores
- Confidence score >70 solo si hay alta probabilidad
- Risk/Reward mínimo de 1:2
- Considera el contexto de mercado (horario, volatilidad, liquidez)
- Prioriza la preservación de capital sobre ganancias rápidas

Responde ÚNICAMENTE con el JSON, sin texto adicional.`;
  }

  private calculatePriceChange(candles: CandlestickDataDto[]): number {
    if (candles.length < 2) return 0;
    const first = candles[0].close;
    const last = candles[candles.length - 1].close;
    return ((last - first) / first) * 100;
  }

  private calculateVolatility(candles: CandlestickDataDto[]): number {
    if (candles.length < 2) return 0;

    const returns: number[] = [];
    for (let i = 1; i < candles.length; i++) {
      const prevClose = candles[i - 1].close;
      const currentClose = candles[i].close;
      returns.push(Math.log(currentClose / prevClose));
    }

    const mean = returns.reduce((sum, r) => sum + r, 0) / returns.length;
    const variance =
      returns.reduce((sum, r) => sum + Math.pow(r - mean, 2), 0) /
      returns.length;
    return Math.sqrt(variance * 252); // Anualizada
  }

  private parseClaudeResponse(
    response: string,
    input: ClaudeAnalysisInput,
  ): ClaudeMarketAnalysis {
    try {
      // Limpiar la respuesta para extraer solo el JSON
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No se encontró JSON válido en la respuesta');
      }

      const analysis = JSON.parse(jsonMatch[0]);

      // Validar y limpiar la respuesta
      return {
        overallSentiment: analysis.overallSentiment || 'neutral',
        confidenceScore: Math.min(
          Math.max(analysis.confidenceScore || 50, 0),
          100,
        ),
        recommendation: analysis.recommendation || 'hold',
        riskLevel: analysis.riskLevel || 'medium',
        targetPrice: analysis.targetPrice || input.currentPrice,
        stopLoss: analysis.stopLoss || input.currentPrice * 0.99,
        timeHorizon: analysis.timeHorizon || '1h',
        reasoning: analysis.reasoning || 'Análisis automático generado',
        keyFactors: Array.isArray(analysis.keyFactors)
          ? analysis.keyFactors
          : [],
        risks: Array.isArray(analysis.risks) ? analysis.risks : [],
        opportunities: Array.isArray(analysis.opportunities)
          ? analysis.opportunities
          : [],
      };
    } catch (error) {
      this.logger.error('❌ Error parseando respuesta de Claude:', error);
      return this.getFallbackAnalysis(input);
    }
  }

  private getFallbackAnalysis(
    input: ClaudeAnalysisInput,
  ): ClaudeMarketAnalysis {
    // Análisis básico usando indicadores técnicos existentes
    const avgConfidence =
      input.technicalIndicators.reduce((sum, ind) => sum + ind.confidence, 0) /
      input.technicalIndicators.length;
    const bullishSignals = input.technicalIndicators.filter(
      (ind) => ind.signal === 'buy',
    ).length;
    const bearishSignals = input.technicalIndicators.filter(
      (ind) => ind.signal === 'sell',
    ).length;

    let sentiment: 'bullish' | 'bearish' | 'neutral' = 'neutral';
    let recommendation: 'strong_buy' | 'buy' | 'hold' | 'sell' | 'strong_sell' =
      'hold';

    if (bullishSignals > bearishSignals && avgConfidence > 60) {
      sentiment = 'bullish';
      recommendation = avgConfidence > 80 ? 'strong_buy' : 'buy';
    } else if (bearishSignals > bullishSignals && avgConfidence > 60) {
      sentiment = 'bearish';
      recommendation = avgConfidence > 80 ? 'strong_sell' : 'sell';
    }

    return {
      overallSentiment: sentiment,
      confidenceScore: Math.round(avgConfidence),
      recommendation,
      riskLevel:
        avgConfidence > 70 ? 'low' : avgConfidence > 50 ? 'medium' : 'high',
      targetPrice:
        input.currentPrice *
        (sentiment === 'bullish' ? 1.02 : sentiment === 'bearish' ? 0.98 : 1.0),
      stopLoss:
        input.currentPrice *
        (sentiment === 'bullish'
          ? 0.99
          : sentiment === 'bearish'
            ? 1.01
            : 0.995),
      timeHorizon: '1h',
      reasoning: `Análisis técnico básico basado en ${input.technicalIndicators.length} indicadores con confianza promedio del ${avgConfidence.toFixed(1)}%`,
      keyFactors: input.technicalIndicators
        .filter((ind) => ind.confidence > 60)
        .map((ind) => `${ind.name}: ${ind.signal}`),
      risks: ['Análisis limitado sin Claude AI', 'Volatilidad del mercado'],
      opportunities:
        sentiment !== 'neutral'
          ? [`Señal ${sentiment} detectada`]
          : ['Mercado en consolidación'],
    };
  }

  async testConnection(): Promise<boolean> {
    if (!this.isEnabled) {
      return false;
    }

    try {
      const response = await this.anthropic.messages.create({
        model: this.configService.get<string>(
          'CLAUDE_MODEL',
          'claude-3-5-sonnet-20241022',
        ),
        max_tokens: 100,
        messages: [
          {
            role: 'user',
            content: 'Test connection. Respond with "OK".',
          },
        ],
      });

      const text =
        response.content[0].type === 'text' ? response.content[0].text : '';
      return text.includes('OK');
    } catch (error) {
      this.logger.error('❌ Error testando conexión Claude:', error);
      return false;
    }
  }
}
