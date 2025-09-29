import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  BadRequestException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiQuery,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { MarketDataService } from '../services/market-data.service';
import { PriceDataDto } from '../dto/price-data.dto';
import {
  HistoricalDataQueryDto,
  HistoricalDataQueryParamsDto,
  HistoricalDataResponseDto,
  MarketSymbolDto,
} from '../dto/historical-data.dto';
import {
  MarketSubscriptionDto,
  UnsubscribeDto,
  SubscriptionStatusDto,
} from '../dto/market-subscription.dto';
import { StandardResponseDto } from '../../../common/dto/standard-response.dto';

@Controller('market-data')
@ApiTags('Market Data')
@ApiBearerAuth()
export class MarketDataController {
  constructor(private readonly marketDataService: MarketDataService) {}

  @Get('health')
  @ApiOperation({
    summary: 'Estado de salud del servicio de datos de mercado',
    description:
      'Verificar el estado del servicio, proveedores conectados y estadísticas generales.',
  })
  @ApiResponse({
    status: 200,
    description: 'Estado del servicio obtenido exitosamente',
    type: StandardResponseDto,
    schema: {
      example: {
        success: true,
        data: {
          isInitialized: true,
          providersCount: 3,
          connectedProviders: ['MockProvider'],
          activeSubscriptions: 5,
          cacheStats: {
            totalEntries: 150,
            hitRate: 85.5,
            memoryUsageKB: 2048,
          },
        },
        message: 'Servicio de Market Data funcionando correctamente',
        timestamp: '2024-01-15T14:30:00.000Z',
        path: '/market-data/health',
      },
    },
  })
  @ApiResponse({ status: 500, description: 'Error interno del servidor' })
  getHealth() {
    try {
      const stats = this.marketDataService.getServiceStats();
      return {
        isHealthy: stats.isInitialized && stats.connectedProviders.length > 0,
        stats,
        timestamp: new Date(),
      };
    } catch (error) {
      throw new InternalServerErrorException(
        'Error obteniendo estado del servicio',
      );
    }
  }

  @Get('symbols')
  @ApiOperation({
    summary: 'Obtener símbolos disponibles',
    description:
      'Lista todos los pares de divisas disponibles para trading y sus características.',
  })
  @ApiQuery({
    name: 'provider',
    description: 'Proveedor específico de datos',
    required: false,
    example: 'MockProvider',
  })
  @ApiResponse({
    status: 200,
    description: 'Símbolos obtenidos exitosamente',
    type: StandardResponseDto,
    schema: {
      example: {
        success: true,
        data: [
          {
            symbol: 'EURUSD',
            description: 'Euro vs US Dollar',
            digits: 5,
            pipSize: 0.0001,
            typicalSpread: 1.5,
            tradingEnabled: true,
          },
        ],
        message: 'Símbolos disponibles obtenidos',
        timestamp: '2024-01-15T14:30:00.000Z',
        path: '/market-data/symbols',
      },
    },
  })
  @ApiResponse({ status: 500, description: 'Error obteniendo símbolos' })
  async getSymbols(
    @Query('provider') provider?: string,
  ): Promise<MarketSymbolDto[]> {
    try {
      return await this.marketDataService.getAvailableSymbols(provider);
    } catch (error) {
      throw new InternalServerErrorException(
        `Error obteniendo símbolos: ${error.message}`,
      );
    }
  }

  @Get('price/:symbol')
  @ApiOperation({
    summary: 'Obtener precio actual de un símbolo',
    description:
      'Obtiene el precio actual (bid/ask) de un par de divisas específico.',
  })
  @ApiParam({
    name: 'symbol',
    description: 'Símbolo del par de divisas',
    example: 'EURUSD',
  })
  @ApiQuery({
    name: 'provider',
    description: 'Proveedor específico de datos',
    required: false,
    example: 'MockProvider',
  })
  @ApiResponse({
    status: 200,
    description: 'Precio obtenido exitosamente',
    type: StandardResponseDto,
    schema: {
      example: {
        success: true,
        data: {
          symbol: 'EURUSD',
          bid: 1.0845,
          ask: 1.0847,
          spread: 0.0002,
          volume: 1250000,
          timestamp: '2024-01-15T14:30:00.000Z',
          marketStatus: 'open',
          provider: 'MockProvider',
        },
        message: 'Precio actual obtenido',
        timestamp: '2024-01-15T14:30:00.000Z',
        path: '/market-data/price/EURUSD',
      },
    },
  })
  @ApiResponse({ status: 404, description: 'Símbolo no encontrado' })
  @ApiResponse({ status: 500, description: 'Error obteniendo precio' })
  async getCurrentPrice(
    @Param('symbol') symbol: string,
    @Query('provider') provider?: string,
  ): Promise<PriceDataDto> {
    try {
      if (!symbol || symbol.length < 6) {
        throw new BadRequestException('Símbolo inválido');
      }

      const price = await this.marketDataService.getCurrentPrice(
        symbol.toUpperCase(),
        provider,
      );

      if (!price) {
        throw new NotFoundException(`Precio no disponible para ${symbol}`);
      }

      return price;
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof NotFoundException
      ) {
        throw error;
      }
      throw new InternalServerErrorException(
        `Error obteniendo precio: ${error.message}`,
      );
    }
  }

  @Get('history/:symbol')
  @ApiOperation({
    summary: 'Obtener datos históricos',
    description:
      'Obtiene datos históricos OHLCV de un símbolo en un rango de fechas específico.',
  })
  @ApiParam({
    name: 'symbol',
    description: 'Símbolo del par de divisas',
    example: 'EURUSD',
  })
  @ApiResponse({
    status: 200,
    description: 'Datos históricos obtenidos exitosamente',
    type: StandardResponseDto,
    schema: {
      example: {
        success: true,
        data: {
          symbol: 'EURUSD',
          timeFrame: '1h',
          count: 24,
          startDate: '2024-01-15T00:00:00.000Z',
          endDate: '2024-01-15T23:00:00.000Z',
          data: [
            {
              timestamp: '2024-01-15T14:00:00.000Z',
              open: 1.0845,
              high: 1.0852,
              low: 1.0842,
              close: 1.0848,
              volume: 2500000,
              tickCount: 156,
            },
          ],
          provider: 'MockProvider',
          retrievedAt: '2024-01-15T14:30:00.000Z',
        },
        message: 'Datos históricos obtenidos',
        timestamp: '2024-01-15T14:30:00.000Z',
        path: '/market-data/history/EURUSD',
      },
    },
  })
  @ApiResponse({ status: 400, description: 'Parámetros inválidos' })
  @ApiResponse({ status: 404, description: 'Símbolo no encontrado' })
  @ApiResponse({
    status: 500,
    description: 'Error obteniendo datos históricos',
  })
  async getHistoricalData(
    @Param('symbol') symbol: string,
    @Query() query: HistoricalDataQueryParamsDto,
  ): Promise<HistoricalDataResponseDto> {
    try {
      if (!symbol || symbol.length < 6) {
        throw new BadRequestException('Símbolo inválido');
      }

      // Validar fechas si se proporcionan
      if (
        query.startDate &&
        query.endDate &&
        query.startDate >= query.endDate
      ) {
        throw new BadRequestException(
          'Fecha de inicio debe ser anterior a fecha de fin',
        );
      }

      // Preparar query con símbolo
      const historicalQuery: HistoricalDataQueryDto = {
        ...query,
        symbol: symbol.toUpperCase(),
      };

      const historicalData =
        await this.marketDataService.getHistoricalData(historicalQuery);

      if (!historicalData || historicalData.count === 0) {
        throw new NotFoundException(
          `Datos históricos no disponibles para ${symbol}`,
        );
      }

      return historicalData;
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof NotFoundException
      ) {
        throw error;
      }
      throw new InternalServerErrorException(
        `Error obteniendo datos históricos: ${error.message}`,
      );
    }
  }

  @Post('subscribe')
  @ApiOperation({
    summary: 'Suscribirse a actualizaciones en tiempo real',
    description:
      'Crear una suscripción para recibir actualizaciones de precios en tiempo real via WebSocket.',
  })
  @ApiResponse({
    status: 201,
    description: 'Suscripción creada exitosamente',
    type: StandardResponseDto,
    schema: {
      example: {
        success: true,
        data: {
          subscriptionId: 'sub_1642266600000_abc123xyz',
          status: 'active',
          activeSymbols: ['EURUSD', 'GBPUSD'],
          messageCount: 0,
          lastMessage: '2024-01-15T14:30:00.000Z',
        },
        message: 'Suscripción creada exitosamente',
        timestamp: '2024-01-15T14:30:00.000Z',
        path: '/market-data/subscribe',
      },
    },
  })
  @ApiResponse({ status: 400, description: 'Datos de suscripción inválidos' })
  @ApiResponse({ status: 500, description: 'Error creando suscripción' })
  async subscribe(
    @Body() subscriptionDto: MarketSubscriptionDto,
  ): Promise<SubscriptionStatusDto> {
    try {
      if (!subscriptionDto.symbols || subscriptionDto.symbols.length === 0) {
        throw new BadRequestException('Debe especificar al menos un símbolo');
      }

      // Validar símbolos
      for (const symbol of subscriptionDto.symbols) {
        if (!symbol || symbol.length < 6) {
          throw new BadRequestException(`Símbolo inválido: ${symbol}`);
        }
      }

      // Normalizar símbolos a mayúsculas
      subscriptionDto.symbols = subscriptionDto.symbols.map((s) =>
        s.toUpperCase(),
      );

      return await this.marketDataService.subscribe(subscriptionDto);
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new InternalServerErrorException(
        `Error creando suscripción: ${error.message}`,
      );
    }
  }

  @Delete('subscribe/:subscriptionId')
  @ApiOperation({
    summary: 'Cancelar suscripción',
    description:
      'Cancela una suscripción activa y deja de enviar actualizaciones.',
  })
  @ApiParam({
    name: 'subscriptionId',
    description: 'ID de la suscripción a cancelar',
    example: 'sub_1642266600000_abc123xyz',
  })
  @ApiResponse({
    status: 200,
    description: 'Suscripción cancelada exitosamente',
    type: StandardResponseDto,
    schema: {
      example: {
        success: true,
        data: {
          subscriptionId: 'sub_1642266600000_abc123xyz',
          cancelled: true,
        },
        message: 'Suscripción cancelada exitosamente',
        timestamp: '2024-01-15T14:30:00.000Z',
        path: '/market-data/subscribe/sub_1642266600000_abc123xyz',
      },
    },
  })
  @ApiResponse({ status: 404, description: 'Suscripción no encontrada' })
  @ApiResponse({ status: 500, description: 'Error cancelando suscripción' })
  async unsubscribe(@Param('subscriptionId') subscriptionId: string) {
    try {
      if (!subscriptionId) {
        throw new BadRequestException('ID de suscripción requerido');
      }

      // Verificar que la suscripción existe
      const subscription =
        this.marketDataService.getSubscriptionStatus(subscriptionId);
      if (!subscription) {
        throw new NotFoundException(
          `Suscripción ${subscriptionId} no encontrada`,
        );
      }

      await this.marketDataService.unsubscribe(subscriptionId);

      return {
        subscriptionId,
        cancelled: true,
        timestamp: new Date(),
      };
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof NotFoundException
      ) {
        throw error;
      }
      throw new InternalServerErrorException(
        `Error cancelando suscripción: ${error.message}`,
      );
    }
  }

  @Get('subscriptions')
  @ApiOperation({
    summary: 'Listar suscripciones activas',
    description:
      'Obtiene una lista de todas las suscripciones activas y su estado.',
  })
  @ApiResponse({
    status: 200,
    description: 'Suscripciones obtenidas exitosamente',
    type: StandardResponseDto,
    schema: {
      example: {
        success: true,
        data: [
          {
            subscriptionId: 'sub_1642266600000_abc123xyz',
            status: 'active',
            activeSymbols: ['EURUSD', 'GBPUSD'],
            messageCount: 1250,
            lastMessage: '2024-01-15T14:30:00.000Z',
          },
        ],
        message: 'Suscripciones activas obtenidas',
        timestamp: '2024-01-15T14:30:00.000Z',
        path: '/market-data/subscriptions',
      },
    },
  })
  @ApiResponse({ status: 500, description: 'Error obteniendo suscripciones' })
  async getSubscriptions(): Promise<SubscriptionStatusDto[]> {
    try {
      return this.marketDataService.getAllSubscriptions();
    } catch (error) {
      throw new InternalServerErrorException(
        `Error obteniendo suscripciones: ${error.message}`,
      );
    }
  }

  @Get('subscriptions/:subscriptionId')
  @ApiOperation({
    summary: 'Obtener estado de suscripción específica',
    description: 'Obtiene el estado detallado de una suscripción específica.',
  })
  @ApiParam({
    name: 'subscriptionId',
    description: 'ID de la suscripción',
    example: 'sub_1642266600000_abc123xyz',
  })
  @ApiResponse({
    status: 200,
    description: 'Estado de suscripción obtenido exitosamente',
    type: StandardResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Suscripción no encontrada' })
  @ApiResponse({
    status: 500,
    description: 'Error obteniendo estado de suscripción',
  })
  async getSubscriptionStatus(
    @Param('subscriptionId') subscriptionId: string,
  ): Promise<SubscriptionStatusDto> {
    try {
      if (!subscriptionId) {
        throw new BadRequestException('ID de suscripción requerido');
      }

      const subscription =
        this.marketDataService.getSubscriptionStatus(subscriptionId);

      if (!subscription) {
        throw new NotFoundException(
          `Suscripción ${subscriptionId} no encontrada`,
        );
      }

      return subscription;
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof NotFoundException
      ) {
        throw error;
      }
      throw new InternalServerErrorException(
        `Error obteniendo estado de suscripción: ${error.message}`,
      );
    }
  }

  @Get('stats')
  @ApiOperation({
    summary: 'Estadísticas del servicio',
    description: 'Obtiene estadísticas detalladas del servicio de market data.',
  })
  @ApiResponse({
    status: 200,
    description: 'Estadísticas obtenidas exitosamente',
    type: StandardResponseDto,
    schema: {
      example: {
        success: true,
        data: {
          service: {
            isInitialized: true,
            providersCount: 3,
            connectedProviders: ['MockProvider'],
            activeSubscriptions: 5,
          },
          cache: {
            totalEntries: 150,
            hitCount: 850,
            missCount: 150,
            hitRate: 85.0,
            memoryUsageKB: 2048,
          },
          websocket: {
            isInitialized: true,
            totalSubscriptions: 5,
            connectedClients: 3,
            totalUniqueSymbols: 8,
          },
        },
        message: 'Estadísticas del servicio obtenidas',
        timestamp: '2024-01-15T14:30:00.000Z',
        path: '/market-data/stats',
      },
    },
  })
  @ApiResponse({ status: 500, description: 'Error obteniendo estadísticas' })
  getStats() {
    try {
      return this.marketDataService.getServiceStats();
    } catch (error) {
      throw new InternalServerErrorException(
        `Error obteniendo estadísticas: ${error.message}`,
      );
    }
  }
}
