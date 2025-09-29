import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  IsNumber,
  IsDate,
  IsEnum,
  IsOptional,
} from 'class-validator';

export enum MarketStatus {
  OPEN = 'open',
  CLOSED = 'closed',
  PRE_MARKET = 'pre_market',
  POST_MARKET = 'post_market',
}

export class PriceDataDto {
  @ApiProperty({
    description: 'Símbolo del par de divisas (ej: EURUSD, GBPJPY)',
    example: 'EURUSD',
  })
  @IsString()
  symbol: string;

  @ApiProperty({
    description: 'Precio de compra (bid)',
    example: 1.0845,
  })
  @IsNumber()
  bid: number;

  @ApiProperty({
    description: 'Precio de venta (ask)',
    example: 1.0847,
  })
  @IsNumber()
  ask: number;

  @ApiProperty({
    description: 'Spread entre bid y ask',
    example: 0.0002,
  })
  @IsNumber()
  spread: number;

  @ApiProperty({
    description: 'Volumen de operaciones',
    example: 1250000,
  })
  @IsNumber()
  volume: number;

  @ApiProperty({
    description: 'Timestamp del tick de precio',
    example: '2024-01-15T14:30:00.000Z',
  })
  @IsDate()
  timestamp: Date;

  @ApiProperty({
    description: 'Estado del mercado',
    enum: MarketStatus,
    example: MarketStatus.OPEN,
  })
  @IsEnum(MarketStatus)
  marketStatus: MarketStatus;

  @ApiProperty({
    description: 'Proveedor de datos',
    example: 'MetaTrader5',
    required: false,
  })
  @IsOptional()
  @IsString()
  provider?: string;
}

export class PriceTickDto {
  @ApiProperty({
    description: 'ID único del tick',
    example: 'tick_123456789',
  })
  @IsString()
  id: string;

  @ApiProperty({
    description: 'Símbolo del par de divisas',
    example: 'EURUSD',
  })
  @IsString()
  symbol: string;

  @ApiProperty({
    description: 'Precio del tick',
    example: 1.0846,
  })
  @IsNumber()
  price: number;

  @ApiProperty({
    description: 'Tipo de precio (bid/ask)',
    example: 'bid',
  })
  @IsEnum(['bid', 'ask'])
  type: 'bid' | 'ask';

  @ApiProperty({
    description: 'Volumen del tick',
    example: 50000,
  })
  @IsNumber()
  volume: number;

  @ApiProperty({
    description: 'Timestamp exacto del tick',
    example: '2024-01-15T14:30:15.123Z',
  })
  @IsDate()
  timestamp: Date;
}
