import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  IsNumber,
  IsDate,
  IsEnum,
  IsOptional,
  IsInt,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { TimeFrame } from './market-subscription.dto';

export class HistoricalDataQueryDto {
  @ApiProperty({
    description: 'Símbolo del par de divisas',
    example: 'EURUSD',
  })
  @IsString()
  symbol: string;

  @ApiProperty({
    description: 'Marco temporal',
    enum: TimeFrame,
    example: TimeFrame.H1,
  })
  @IsEnum(TimeFrame)
  timeFrame: TimeFrame;

  @ApiProperty({
    description: 'Fecha de inicio (ISO string)',
    example: '2024-01-01T00:00:00.000Z',
    required: false,
  })
  @IsOptional()
  @Transform(({ value }) => new Date(value))
  @IsDate()
  startDate?: Date;

  @ApiProperty({
    description: 'Fecha de fin (ISO string)',
    example: '2024-01-15T23:59:59.999Z',
    required: false,
  })
  @IsOptional()
  @Transform(({ value }) => new Date(value))
  @IsDate()
  endDate?: Date;

  @ApiProperty({
    description: 'Número máximo de barras a retornar',
    example: 1000,
    minimum: 1,
    maximum: 5000,
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Transform(({ value }) => parseInt(value))
  limit?: number;
}

export class HistoricalDataQueryParamsDto {
  @ApiProperty({
    description: 'Marco temporal',
    enum: TimeFrame,
    example: TimeFrame.H1,
  })
  @IsEnum(TimeFrame)
  timeFrame: TimeFrame;

  @ApiProperty({
    description: 'Fecha de inicio (ISO string)',
    example: '2024-01-01T00:00:00.000Z',
    required: false,
  })
  @IsOptional()
  @Transform(({ value }) => new Date(value))
  @IsDate()
  startDate?: Date;

  @ApiProperty({
    description: 'Fecha de fin (ISO string)',
    example: '2024-01-15T23:59:59.999Z',
    required: false,
  })
  @IsOptional()
  @Transform(({ value }) => new Date(value))
  @IsDate()
  endDate?: Date;

  @ApiProperty({
    description: 'Número máximo de barras a retornar',
    example: 1000,
    minimum: 1,
    maximum: 5000,
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Transform(({ value }) => parseInt(value))
  limit?: number;
}

export class CandlestickDataDto {
  @ApiProperty({
    description: 'Timestamp de apertura de la vela',
    example: '2024-01-15T14:00:00.000Z',
  })
  @IsDate()
  timestamp: Date;

  @ApiProperty({
    description: 'Precio de apertura',
    example: 1.0845,
  })
  @IsNumber()
  open: number;

  @ApiProperty({
    description: 'Precio máximo',
    example: 1.0852,
  })
  @IsNumber()
  high: number;

  @ApiProperty({
    description: 'Precio mínimo',
    example: 1.0842,
  })
  @IsNumber()
  low: number;

  @ApiProperty({
    description: 'Precio de cierre',
    example: 1.0848,
  })
  @IsNumber()
  close: number;

  @ApiProperty({
    description: 'Volumen de operaciones',
    example: 2500000,
  })
  @IsNumber()
  volume: number;

  @ApiProperty({
    description: 'Número de ticks en la vela',
    example: 156,
  })
  @IsNumber()
  tickCount: number;
}

export class HistoricalDataResponseDto {
  @ApiProperty({
    description: 'Símbolo del par de divisas',
    example: 'EURUSD',
  })
  @IsString()
  symbol: string;

  @ApiProperty({
    description: 'Marco temporal utilizado',
    enum: TimeFrame,
    example: TimeFrame.H1,
  })
  @IsEnum(TimeFrame)
  timeFrame: TimeFrame;

  @ApiProperty({
    description: 'Número total de barras retornadas',
    example: 24,
  })
  @IsNumber()
  count: number;

  @ApiProperty({
    description: 'Fecha de inicio de los datos',
    example: '2024-01-15T00:00:00.000Z',
  })
  @IsDate()
  startDate: Date;

  @ApiProperty({
    description: 'Fecha de fin de los datos',
    example: '2024-01-15T23:00:00.000Z',
  })
  @IsDate()
  endDate: Date;

  @ApiProperty({
    description: 'Array de velas OHLCV',
    type: [CandlestickDataDto],
  })
  data: CandlestickDataDto[];

  @ApiProperty({
    description: 'Proveedor de los datos',
    example: 'MetaTrader5',
  })
  @IsString()
  provider: string;

  @ApiProperty({
    description: 'Timestamp de cuando se obtuvieron los datos',
    example: '2024-01-15T14:30:00.000Z',
  })
  @IsDate()
  retrievedAt: Date;
}

export class MarketSymbolDto {
  @ApiProperty({
    description: 'Símbolo del par de divisas',
    example: 'EURUSD',
  })
  @IsString()
  symbol: string;

  @ApiProperty({
    description: 'Descripción del símbolo',
    example: 'Euro vs US Dollar',
  })
  @IsString()
  description: string;

  @ApiProperty({
    description: 'Número de decimales',
    example: 5,
  })
  @IsNumber()
  digits: number;

  @ApiProperty({
    description: 'Tamaño del pip',
    example: 0.0001,
  })
  @IsNumber()
  pipSize: number;

  @ApiProperty({
    description: 'Spread típico en pips',
    example: 1.5,
  })
  @IsNumber()
  typicalSpread: number;

  @ApiProperty({
    description: 'Si el símbolo está disponible para trading',
    example: true,
  })
  @IsOptional()
  tradingEnabled?: boolean;
}
