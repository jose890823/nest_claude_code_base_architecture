import { ApiProperty } from '@nestjs/swagger';
import {
  IsEnum,
  IsNumber,
  IsString,
  IsArray,
  IsObject,
  IsDateString,
  Min,
  Max,
} from 'class-validator';

export enum TrendDirection {
  BULLISH = 'bullish',
  BEARISH = 'bearish',
  SIDEWAYS = 'sideways',
}

export enum MarketCondition {
  TRENDING = 'trending',
  RANGING = 'ranging',
  VOLATILE = 'volatile',
  CONSOLIDATING = 'consolidating',
}

export enum SupportResistanceLevel {
  MAJOR = 'major',
  MINOR = 'minor',
  DYNAMIC = 'dynamic',
}

export class TechnicalIndicatorResult {
  @ApiProperty({ description: 'Nombre del indicador', example: 'RSI' })
  @IsString()
  name: string;

  @ApiProperty({ description: 'Valor actual del indicador' })
  @IsNumber()
  value: number;

  @ApiProperty({
    description: 'Señal del indicador',
    enum: ['buy', 'sell', 'neutral'],
  })
  @IsEnum(['buy', 'sell', 'neutral'])
  signal: 'buy' | 'sell' | 'neutral';

  @ApiProperty({ description: 'Nivel de confianza del indicador (0-100)' })
  @IsNumber()
  @Min(0)
  @Max(100)
  confidence: number;

  @ApiProperty({ description: 'Parámetros utilizados para el cálculo' })
  @IsObject()
  parameters: Record<string, any>;
}

export class SupportResistanceDto {
  @ApiProperty({ description: 'Precio del nivel' })
  @IsNumber()
  price: number;

  @ApiProperty({ enum: SupportResistanceLevel, description: 'Tipo de nivel' })
  @IsEnum(SupportResistanceLevel)
  type: SupportResistanceLevel;

  @ApiProperty({ description: 'Fortaleza del nivel (0-100)' })
  @IsNumber()
  @Min(0)
  @Max(100)
  strength: number;

  @ApiProperty({ description: 'Número de toques históricos' })
  @IsNumber()
  touches: number;

  @ApiProperty({ description: 'Distancia al precio actual en pips' })
  @IsNumber()
  distanceInPips: number;
}

export class PatternRecognitionDto {
  @ApiProperty({ description: 'Nombre del patrón identificado' })
  @IsString()
  pattern: string;

  @ApiProperty({
    description: 'Tipo de patrón',
    enum: ['reversal', 'continuation', 'neutral'],
  })
  @IsEnum(['reversal', 'continuation', 'neutral'])
  type: 'reversal' | 'continuation' | 'neutral';

  @ApiProperty({ description: 'Confiabilidad del patrón (0-100)' })
  @IsNumber()
  @Min(0)
  @Max(100)
  reliability: number;

  @ApiProperty({ description: 'Marco temporal donde se detectó' })
  @IsString()
  timeFrame: string;

  @ApiProperty({ description: 'Descripción del patrón' })
  @IsString()
  description: string;
}

export class MarketSentimentDto {
  @ApiProperty({
    description: 'Sentimiento general del mercado (0-100, donde 50 es neutral)',
  })
  @IsNumber()
  @Min(0)
  @Max(100)
  sentiment: number;

  @ApiProperty({ description: 'Fuentes de datos utilizadas', type: [String] })
  @IsArray()
  sources: string[];

  @ApiProperty({ description: 'Análisis de noticias relevantes' })
  @IsString()
  newsAnalysis: string;

  @ApiProperty({ description: 'Eventos económicos próximos' })
  @IsArray()
  upcomingEvents: Array<{
    date: string;
    event: string;
    impact: 'low' | 'medium' | 'high';
    forecast?: string;
  }>;
}

export class AnalysisResultDto {
  @ApiProperty({ description: 'Símbolo analizado' })
  @IsString()
  symbol: string;

  @ApiProperty({
    enum: TrendDirection,
    description: 'Dirección principal de la tendencia',
  })
  @IsEnum(TrendDirection)
  primaryTrend: TrendDirection;

  @ApiProperty({
    enum: MarketCondition,
    description: 'Condición actual del mercado',
  })
  @IsEnum(MarketCondition)
  marketCondition: MarketCondition;

  @ApiProperty({ description: 'Precio actual en el momento del análisis' })
  @IsNumber()
  currentPrice: number;

  @ApiProperty({ description: 'Volatilidad actual (ATR normalizado)' })
  @IsNumber()
  volatility: number;

  @ApiProperty({ description: 'Volumen relativo comparado con promedio' })
  @IsNumber()
  relativeVolume: number;

  @ApiProperty({
    description: 'Resultados de indicadores técnicos',
    type: [TechnicalIndicatorResult],
  })
  @IsArray()
  technicalIndicators: TechnicalIndicatorResult[];

  @ApiProperty({
    description: 'Niveles de soporte identificados',
    type: [SupportResistanceDto],
  })
  @IsArray()
  supportLevels: SupportResistanceDto[];

  @ApiProperty({
    description: 'Niveles de resistencia identificados',
    type: [SupportResistanceDto],
  })
  @IsArray()
  resistanceLevels: SupportResistanceDto[];

  @ApiProperty({
    description: 'Patrones chartistas detectados',
    type: [PatternRecognitionDto],
  })
  @IsArray()
  patterns: PatternRecognitionDto[];

  @ApiProperty({
    description: 'Análisis de sentimiento del mercado',
    type: MarketSentimentDto,
  })
  @IsObject()
  marketSentiment: MarketSentimentDto;

  @ApiProperty({ description: 'Puntuación general del análisis (0-100)' })
  @IsNumber()
  @Min(0)
  @Max(100)
  overallScore: number;

  @ApiProperty({
    description: 'Recomendación principal',
    enum: ['strong_buy', 'buy', 'hold', 'sell', 'strong_sell'],
  })
  @IsEnum(['strong_buy', 'buy', 'hold', 'sell', 'strong_sell'])
  recommendation: 'strong_buy' | 'buy' | 'hold' | 'sell' | 'strong_sell';

  @ApiProperty({ description: 'Explicación detallada del análisis' })
  @IsString()
  analysisExplanation: string;

  @ApiProperty({
    description: 'Factores de riesgo identificados',
    type: [String],
  })
  @IsArray()
  riskFactors: string[];

  @ApiProperty({ description: 'Oportunidades identificadas', type: [String] })
  @IsArray()
  opportunities: string[];

  @ApiProperty({ description: 'Timestamp del análisis' })
  @IsDateString()
  timestamp: string;

  @ApiProperty({ description: 'Marco temporal analizado' })
  @IsString()
  timeFrame: string;

  @ApiProperty({ description: 'ID único del análisis' })
  @IsString()
  analysisId: string;
}
