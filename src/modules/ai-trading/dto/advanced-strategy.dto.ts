import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNumber, IsBoolean, IsEnum } from 'class-validator';

export enum TradingStyle {
  SCALPING = 'scalping',
  DAY_TRADING = 'day_trading',
  SWING_TRADING = 'swing_trading',
  POSITION_TRADING = 'position_trading',
}

export class AdvancedStrategyDto {
  @ApiProperty({
    description: 'Nombre de la estrategia',
    example: 'AI Scalping',
  })
  @IsString()
  name: string;

  @ApiProperty({ description: 'Descripción de la estrategia' })
  @IsString()
  description: string;

  @ApiProperty({
    description: 'Confianza mínima requerida (0-100)',
    example: 75,
  })
  @IsNumber()
  minConfidence: number;

  @ApiProperty({ description: 'Ratio riesgo/recompensa', example: 1.5 })
  @IsNumber()
  riskRewardRatio: number;

  @ApiProperty({ description: 'Porcentaje de stop loss', example: 0.3 })
  @IsNumber()
  stopLossPercentage: number;

  @ApiProperty({ description: 'Porcentaje de take profit', example: 0.45 })
  @IsNumber()
  takeProfitPercentage: number;

  @ApiProperty({ description: 'Horizonte temporal', example: '5m-30m' })
  @IsString()
  timeHorizon: string;

  @ApiProperty({ description: 'Riesgo máximo por operación (%)', example: 1 })
  @IsNumber()
  maxRiskPerTrade: number;

  @ApiProperty({
    description: 'Requiere análisis multi-timeframe',
    example: true,
  })
  @IsBoolean()
  requiresMultiTimeframe: boolean;

  @ApiProperty({ enum: TradingStyle, description: 'Estilo de trading' })
  @IsEnum(TradingStyle)
  tradingStyle: TradingStyle;
}
