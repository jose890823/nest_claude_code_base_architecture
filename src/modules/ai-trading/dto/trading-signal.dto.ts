import { ApiProperty } from '@nestjs/swagger';
import {
  IsEnum,
  IsNumber,
  IsString,
  IsOptional,
  IsDateString,
  Min,
  Max,
} from 'class-validator';

export enum SignalType {
  BUY = 'buy',
  SELL = 'sell',
  HOLD = 'hold',
}

export enum SignalStrength {
  WEAK = 1,
  MODERATE = 2,
  STRONG = 3,
  VERY_STRONG = 4,
}

export enum TimeFrame {
  M1 = '1m',
  M5 = '5m',
  M15 = '15m',
  M30 = '30m',
  H1 = '1h',
  H4 = '4h',
  D1 = '1d',
  W1 = '1w',
}

export class TradingSignalDto {
  @ApiProperty({ description: 'Símbolo del par de divisas', example: 'EURUSD' })
  @IsString()
  symbol: string;

  @ApiProperty({ enum: SignalType, description: 'Tipo de señal de trading' })
  @IsEnum(SignalType)
  type: SignalType;

  @ApiProperty({
    enum: SignalStrength,
    description: 'Fortaleza de la señal (1-4)',
  })
  @IsEnum(SignalStrength)
  strength: SignalStrength;

  @ApiProperty({
    description: 'Nivel de confianza (0-100)',
    minimum: 0,
    maximum: 100,
  })
  @IsNumber()
  @Min(0)
  @Max(100)
  confidence: number;

  @ApiProperty({ enum: TimeFrame, description: 'Marco temporal de la señal' })
  @IsEnum(TimeFrame)
  timeFrame: TimeFrame;

  @ApiProperty({ description: 'Precio de entrada sugerido' })
  @IsNumber()
  entryPrice: number;

  @ApiProperty({ description: 'Precio de stop loss', required: false })
  @IsOptional()
  @IsNumber()
  stopLoss?: number;

  @ApiProperty({ description: 'Precio de take profit', required: false })
  @IsOptional()
  @IsNumber()
  takeProfit?: number;

  @ApiProperty({ description: 'Razón riesgo/beneficio' })
  @IsNumber()
  riskRewardRatio: number;

  @ApiProperty({ description: 'Descripción del análisis que generó la señal' })
  @IsString()
  analysis: string;

  @ApiProperty({
    description: 'Indicadores técnicos utilizados',
    type: [String],
  })
  indicators: string[];

  @ApiProperty({ description: 'Timestamp de generación de la señal' })
  @IsDateString()
  timestamp: string;

  @ApiProperty({ description: 'ID único de la señal' })
  @IsString()
  signalId: string;

  @ApiProperty({ description: 'Estrategia que generó la señal' })
  @IsString()
  strategy: string;
}

export class CreateSignalDto {
  @ApiProperty({ description: 'Símbolo para analizar', example: 'EURUSD' })
  @IsString()
  symbol: string;

  @ApiProperty({
    enum: TimeFrame,
    description: 'Marco temporal para el análisis',
  })
  @IsEnum(TimeFrame)
  timeFrame: TimeFrame;

  @ApiProperty({ description: 'Estrategia a utilizar', required: false })
  @IsOptional()
  @IsString()
  strategy?: string;
}

export class SignalFilterDto {
  @ApiProperty({ description: 'Símbolo a filtrar', required: false })
  @IsOptional()
  @IsString()
  symbol?: string;

  @ApiProperty({
    enum: SignalType,
    description: 'Tipo de señal',
    required: false,
  })
  @IsOptional()
  @IsEnum(SignalType)
  type?: SignalType;

  @ApiProperty({
    enum: TimeFrame,
    description: 'Marco temporal',
    required: false,
  })
  @IsOptional()
  @IsEnum(TimeFrame)
  timeFrame?: TimeFrame;

  @ApiProperty({ description: 'Confianza mínima (0-100)', required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  minConfidence?: number;

  @ApiProperty({
    description: 'Número de señales a devolver',
    required: false,
    default: 10,
  })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 10;
}
