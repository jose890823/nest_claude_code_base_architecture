import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  IsArray,
  IsEnum,
  IsOptional,
  IsBoolean,
} from 'class-validator';

export enum SubscriptionType {
  PRICE_STREAM = 'price_stream',
  TICK_STREAM = 'tick_stream',
  VOLUME_STREAM = 'volume_stream',
  NEWS_STREAM = 'news_stream',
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
  MN1 = '1M',
}

export class MarketSubscriptionDto {
  @ApiProperty({
    description: 'Lista de símbolos a suscribir',
    example: ['EURUSD', 'GBPJPY', 'USDJPY'],
    type: [String],
  })
  @IsArray()
  @IsString({ each: true })
  symbols: string[];

  @ApiProperty({
    description: 'Tipo de suscripción',
    enum: SubscriptionType,
    example: SubscriptionType.PRICE_STREAM,
  })
  @IsEnum(SubscriptionType)
  subscriptionType: SubscriptionType;

  @ApiProperty({
    description: 'Marco temporal para datos históricos',
    enum: TimeFrame,
    example: TimeFrame.M1,
    required: false,
  })
  @IsOptional()
  @IsEnum(TimeFrame)
  timeFrame?: TimeFrame;

  @ApiProperty({
    description: 'Activar notificaciones en tiempo real',
    example: true,
    default: true,
  })
  @IsBoolean()
  realTime: boolean = true;

  @ApiProperty({
    description: 'ID de sesión del cliente WebSocket',
    example: 'ws_session_123456',
    required: false,
  })
  @IsOptional()
  @IsString()
  sessionId?: string;
}

export class UnsubscribeDto {
  @ApiProperty({
    description: 'Lista de símbolos a desuscribir',
    example: ['EURUSD', 'GBPJPY'],
    type: [String],
  })
  @IsArray()
  @IsString({ each: true })
  symbols: string[];

  @ApiProperty({
    description: 'ID de sesión del cliente WebSocket',
    example: 'ws_session_123456',
  })
  @IsString()
  sessionId: string;
}

export class SubscriptionStatusDto {
  @ApiProperty({
    description: 'ID de la suscripción',
    example: 'sub_123456789',
  })
  @IsString()
  subscriptionId: string;

  @ApiProperty({
    description: 'Estado de la suscripción',
    example: 'active',
  })
  @IsEnum(['active', 'inactive', 'error'])
  status: 'active' | 'inactive' | 'error';

  @ApiProperty({
    description: 'Símbolos activos en la suscripción',
    example: ['EURUSD', 'GBPJPY'],
    type: [String],
  })
  @IsArray()
  @IsString({ each: true })
  activeSymbols: string[];

  @ApiProperty({
    description: 'Número de mensajes enviados',
    example: 1250,
  })
  messageCount: number;

  @ApiProperty({
    description: 'Último mensaje enviado',
    example: '2024-01-15T14:30:00.000Z',
  })
  lastMessage: Date;
}
