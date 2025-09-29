import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsNumber,
  IsBoolean,
  IsOptional,
  IsEnum,
  IsArray,
  ValidateNested,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateTemplateDto {
  @ApiProperty({ description: 'Nombre de la plantilla' })
  @IsString()
  name: string;

  @ApiProperty({ description: 'Descripción de la plantilla' })
  @IsString()
  description: string;

  @ApiProperty({
    description: 'Estrategia de trading',
    enum: [
      'SCALPING',
      'SWING',
      'BREAKOUT',
      'TREND_FOLLOWING',
      'MEAN_REVERSION',
    ],
  })
  @IsEnum([
    'SCALPING',
    'SWING',
    'BREAKOUT',
    'TREND_FOLLOWING',
    'MEAN_REVERSION',
  ])
  strategy: string;

  @ApiProperty({ description: 'Prompt del sistema para Claude AI' })
  @IsString()
  systemPrompt: string;

  @ApiProperty({
    description: 'Template del prompt del usuario con variables {{variable}}',
  })
  @IsString()
  userPromptTemplate: string;

  @ApiProperty({ description: 'Formato de respuesta esperado' })
  responseFormat: any;

  @ApiPropertyOptional({
    description: 'Si la plantilla está activa',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Parámetros personalizables' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PromptParameterDto)
  parameters?: PromptParameterDto[];
}

export class PromptParameterDto {
  @ApiProperty({ description: 'Nombre del parámetro' })
  @IsString()
  name: string;

  @ApiProperty({
    description: 'Tipo del parámetro',
    enum: ['string', 'number', 'boolean', 'array'],
  })
  @IsEnum(['string', 'number', 'boolean', 'array'])
  type: 'string' | 'number' | 'boolean' | 'array';

  @ApiProperty({ description: 'Descripción del parámetro' })
  @IsString()
  description: string;

  @ApiProperty({ description: 'Valor por defecto' })
  defaultValue: any;

  @ApiProperty({ description: 'Si el parámetro es requerido' })
  @IsBoolean()
  required: boolean;

  @ApiPropertyOptional({ description: 'Validaciones adicionales' })
  @IsOptional()
  validation?: {
    min?: number;
    max?: number;
    pattern?: string;
    options?: string[];
  };
}

export class AnalyzeWithTemplateDto {
  @ApiProperty({ description: 'ID de la plantilla a usar' })
  @IsString()
  templateId: string;

  @ApiProperty({ description: 'Símbolo del par de divisas', example: 'EURUSD' })
  @IsString()
  symbol: string;

  @ApiProperty({ description: 'Timeframe del análisis', example: '1h' })
  @IsString()
  timeFrame: string;

  @ApiProperty({ description: 'Datos de mercado' })
  marketData: {
    currentPrice: number;
    volume?: number;
    spread?: number;
    session?: string;
  };

  @ApiProperty({ description: 'Indicadores técnicos' })
  technicalIndicators: {
    rsi?: number;
    macd?: string;
    ema20?: number;
    ema50?: number;
    bollingerBands?: string;
    volume?: number;
    atr?: number;
    [key: string]: any;
  };

  @ApiPropertyOptional({
    description: 'Parámetros personalizados según la plantilla',
  })
  @IsOptional()
  customParameters?: Record<string, any>;
}

export class TradingUpdateDto {
  @ApiProperty({ description: 'ID de la operación' })
  @IsString()
  tradeId: string;

  @ApiProperty({
    description: 'Tipo de actualización',
    enum: [
      'SL_HIT',
      'TP_HIT',
      'SL_MODIFIED',
      'TP_MODIFIED',
      'TRAILING_STOP',
      'BREAKEVEN',
      'POSITION_OPENED',
      'POSITION_CLOSED',
    ],
  })
  @IsEnum([
    'SL_HIT',
    'TP_HIT',
    'SL_MODIFIED',
    'TP_MODIFIED',
    'TRAILING_STOP',
    'BREAKEVEN',
    'POSITION_OPENED',
    'POSITION_CLOSED',
  ])
  updateType: string;

  @ApiProperty({ description: 'Precio actual' })
  @IsNumber()
  currentPrice: number;

  @ApiProperty({ description: 'Detalles de la actualización' })
  details: {
    oldValue?: number;
    newValue?: number;
    reason?: string;
    pnl?: number;
    percentage?: number;
  };
}

export class MT5SignalDto {
  @ApiProperty({ description: 'Símbolo del par de divisas' })
  @IsString()
  symbol: string;

  @ApiProperty({ description: 'Tipo de orden', enum: ['BUY', 'SELL'] })
  @IsEnum(['BUY', 'SELL'])
  orderType: 'BUY' | 'SELL';

  @ApiProperty({ description: 'Tamaño del lote' })
  @IsNumber()
  @Min(0.01)
  lotSize: number;

  @ApiProperty({ description: 'Precio de entrada' })
  @IsNumber()
  entryPrice: number;

  @ApiProperty({ description: 'Stop Loss' })
  @IsNumber()
  stopLoss: number;

  @ApiProperty({ description: 'Take Profit' })
  @IsNumber()
  takeProfit: number;

  @ApiPropertyOptional({ description: 'Comentario para la orden' })
  @IsOptional()
  @IsString()
  comment?: string;

  @ApiPropertyOptional({ description: 'Magic number para identificar órdenes' })
  @IsOptional()
  @IsNumber()
  magicNumber?: number;

  @ApiPropertyOptional({ description: 'Deslizamiento máximo en puntos' })
  @IsOptional()
  @IsNumber()
  slippage?: number;
}
