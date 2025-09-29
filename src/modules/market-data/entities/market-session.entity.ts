import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';

@Entity('market_sessions')
@Index(['symbol', 'sessionDate'])
@Index(['status', 'sessionDate'])
export class MarketSessionEntity {
  @ApiProperty({
    description: 'ID único de la sesión de mercado',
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
    description: 'Fecha de la sesión',
    example: '2024-01-15',
  })
  @Column('date')
  @Index()
  sessionDate: Date;

  @ApiProperty({
    description: 'Hora de apertura de la sesión',
    example: '08:00:00',
  })
  @Column('time')
  openTime: string;

  @ApiProperty({
    description: 'Hora de cierre de la sesión',
    example: '17:00:00',
  })
  @Column('time')
  closeTime: string;

  @ApiProperty({
    description: 'Precio de apertura',
    example: 1.0845,
  })
  @Column('decimal', { precision: 10, scale: 5, nullable: true })
  openPrice?: number;

  @ApiProperty({
    description: 'Precio de cierre',
    example: 1.0858,
  })
  @Column('decimal', { precision: 10, scale: 5, nullable: true })
  closePrice?: number;

  @ApiProperty({
    description: 'Precio máximo de la sesión',
    example: 1.0862,
  })
  @Column('decimal', { precision: 10, scale: 5, nullable: true })
  highPrice?: number;

  @ApiProperty({
    description: 'Precio mínimo de la sesión',
    example: 1.0838,
  })
  @Column('decimal', { precision: 10, scale: 5, nullable: true })
  lowPrice?: number;

  @ApiProperty({
    description: 'Volumen total de la sesión',
    example: 125000000,
  })
  @Column('bigint', { default: 0 })
  totalVolume: number;

  @ApiProperty({
    description: 'Número total de ticks en la sesión',
    example: 45678,
  })
  @Column('integer', { default: 0 })
  tickCount: number;

  @ApiProperty({
    description: 'Spread promedio de la sesión',
    example: 0.00018,
  })
  @Column('decimal', { precision: 8, scale: 5, nullable: true })
  averageSpread?: number;

  @ApiProperty({
    description: 'Estado de la sesión',
    example: 'closed',
  })
  @Column({
    type: 'enum',
    enum: ['scheduled', 'open', 'closed', 'cancelled'],
    default: 'scheduled',
  })
  @Index()
  status: 'scheduled' | 'open' | 'closed' | 'cancelled';

  @ApiProperty({
    description: 'Zona horaria de la sesión',
    example: 'UTC',
  })
  @Column({ length: 50, default: 'UTC' })
  timezone: string;

  @ApiProperty({
    description: 'Centro de trading principal',
    example: 'London',
  })
  @Column({ length: 50, nullable: true })
  tradingCenter?: string;

  @ApiProperty({
    description: 'Si es una sesión de fin de semana o festivo',
    example: false,
  })
  @Column('boolean', { default: false })
  isHoliday: boolean;

  @ApiProperty({
    description: 'Notas adicionales sobre la sesión',
    example: 'Sesión con volatilidad alta debido a noticias económicas',
  })
  @Column('text', { nullable: true })
  notes?: string;

  @ApiProperty({
    description: 'Fecha de creación del registro',
    example: '2024-01-15T08:00:00.000Z',
  })
  @CreateDateColumn()
  createdAt: Date;

  @ApiProperty({
    description: 'Fecha de última actualización',
    example: '2024-01-15T17:00:00.000Z',
  })
  @UpdateDateColumn()
  updatedAt: Date;

  @ApiProperty({
    description: 'Metadatos adicionales de la sesión',
    example:
      '{"volatility": "high", "news_events": ["ECB_Meeting", "NFP_Release"]}',
  })
  @Column('jsonb', { nullable: true })
  metadata?: Record<string, any>;
}
