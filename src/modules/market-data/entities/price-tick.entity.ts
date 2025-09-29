import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';

@Entity('price_ticks')
@Index(['symbol', 'timestamp'])
@Index(['symbol', 'type', 'timestamp'])
export class PriceTickEntity {
  @ApiProperty({
    description: 'ID único del tick de precio',
    example: 1,
  })
  @PrimaryGeneratedColumn()
  id: number;

  @ApiProperty({
    description: 'Símbolo del par de divisas',
    example: 'EURUSD',
  })
  @Column({ length: 20 })
  @Index()
  symbol: string;

  @ApiProperty({
    description: 'Precio del tick',
    example: 1.0846,
  })
  @Column('decimal', { precision: 10, scale: 5 })
  price: number;

  @ApiProperty({
    description: 'Tipo de precio (bid/ask)',
    example: 'bid',
  })
  @Column({ type: 'enum', enum: ['bid', 'ask'] })
  type: 'bid' | 'ask';

  @ApiProperty({
    description: 'Volumen del tick',
    example: 50000,
  })
  @Column('bigint', { default: 0 })
  volume: number;

  @ApiProperty({
    description: 'Spread en el momento del tick',
    example: 0.0002,
  })
  @Column('decimal', { precision: 8, scale: 5, nullable: true })
  spread?: number;

  @ApiProperty({
    description: 'Timestamp exacto del tick',
    example: '2024-01-15T14:30:15.123Z',
  })
  @Column('timestamp with time zone')
  @Index()
  timestamp: Date;

  @ApiProperty({
    description: 'Proveedor de datos',
    example: 'MetaTrader5',
  })
  @Column({ length: 50, nullable: true })
  provider?: string;

  @ApiProperty({
    description: 'Estado del mercado cuando se recibió el tick',
    example: 'open',
  })
  @Column({
    type: 'enum',
    enum: ['open', 'closed', 'pre_market', 'post_market'],
    default: 'open',
  })
  marketStatus: 'open' | 'closed' | 'pre_market' | 'post_market';

  @ApiProperty({
    description: 'Fecha de creación del registro',
    example: '2024-01-15T14:30:15.123Z',
  })
  @CreateDateColumn()
  createdAt: Date;

  @ApiProperty({
    description: 'Metadatos adicionales en formato JSON',
    example: '{"session_id": "session_123", "latency_ms": 15}',
  })
  @Column('jsonb', { nullable: true })
  metadata?: Record<string, any>;
}
