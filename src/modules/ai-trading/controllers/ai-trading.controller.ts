import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  Param,
  HttpCode,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiQuery,
  ApiParam,
} from '@nestjs/swagger';
import { AIAnalysisSimpleService } from '../services/ai-analysis-simple.service';
import { AIAnalysisAdvancedService } from '../services/ai-analysis-advanced.service';
import { SignalGeneratorService } from '../services/signal-generator.service';
import { SignalGeneratorAdvancedService } from '../services/signal-generator-advanced.service';
import { ClaudeAIService } from '../services/claude-ai.service';
import { TelegramBotService } from '../services/telegram-bot.service';
import { PromptTemplateService } from '../services/prompt-template.service';
import { TradingNotificationsService } from '../services/trading-notifications.service';
import {
  TradingBotAutoService,
  BotInterval,
} from '../services/trading-bot-auto.service';
import {
  TradingSignalDto,
  CreateSignalDto,
  SignalFilterDto,
  TimeFrame,
} from '../dto/trading-signal.dto';
import { AnalysisResultDto } from '../dto/analysis-result.dto';
import { AdvancedStrategyDto } from '../dto/advanced-strategy.dto';
import {
  CreateTemplateDto,
  AnalyzeWithTemplateDto,
  TradingUpdateDto,
  MT5SignalDto,
} from '../dto/template-prompt.dto';

@Controller('ai-trading')
@ApiTags('AI Trading')
export class AITradingController {
  private readonly logger = new Logger(AITradingController.name);

  constructor(
    private readonly aiAnalysisService: AIAnalysisSimpleService,
    private readonly aiAnalysisAdvancedService: AIAnalysisAdvancedService,
    private readonly signalGeneratorService: SignalGeneratorService,
    private readonly signalGeneratorAdvancedService: SignalGeneratorAdvancedService,
    private readonly claudeAIService: ClaudeAIService,
    private readonly telegramBotService: TelegramBotService,
    private readonly promptTemplateService: PromptTemplateService,
    private readonly tradingNotificationsService: TradingNotificationsService,
    private readonly tradingBotAutoService: TradingBotAutoService,
  ) {}

  @Get('health')
  @ApiOperation({
    summary: 'Verificar estado del servicio AI Trading',
    description:
      'Endpoint para verificar que el servicio de AI Trading está funcionando correctamente',
  })
  @ApiResponse({
    status: 200,
    description: 'Servicio funcionando correctamente',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean', example: true },
        data: {
          type: 'object',
          properties: {
            status: { type: 'string', example: 'healthy' },
            uptime: { type: 'number', example: 12345 },
            signalStats: { type: 'object' },
            timestamp: { type: 'string', format: 'date-time' },
          },
        },
      },
    },
  })
  async getHealth() {
    const signalStats = this.signalGeneratorService.getServiceStats();

    return {
      status: 'healthy',
      uptime: process.uptime(),
      signalStats,
      timestamp: new Date().toISOString(),
    };
  }

  @Post('analyze')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Realizar análisis AI de un símbolo',
    description:
      'Ejecuta un análisis completo usando inteligencia artificial para un par de divisas específico',
  })
  @ApiResponse({
    status: 200,
    description: 'Análisis AI completado exitosamente',
    type: AnalysisResultDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Parámetros de entrada inválidos',
  })
  @ApiResponse({
    status: 500,
    description: 'Error interno del servidor',
  })
  async analyzeSymbol(
    @Body() body: { symbol: string; timeFrame?: string },
  ): Promise<AnalysisResultDto> {
    const { symbol, timeFrame = '1h' } = body;
    return await this.aiAnalysisService.analyzeSymbol(symbol, timeFrame);
  }

  @Get('analyze/:symbol')
  @ApiOperation({
    summary: 'Análisis AI rápido por símbolo',
    description: 'Versión GET para análisis rápido de un símbolo específico',
  })
  @ApiParam({
    name: 'symbol',
    description: 'Símbolo del par de divisas (ej: EURUSD)',
    example: 'EURUSD',
  })
  @ApiQuery({
    name: 'timeFrame',
    description: 'Marco temporal para el análisis',
    example: '1h',
    required: false,
  })
  @ApiResponse({
    status: 200,
    description: 'Análisis completado',
    type: AnalysisResultDto,
  })
  async analyzeSymbolGet(
    @Param('symbol') symbol: string,
    @Query('timeFrame') timeFrame: string = '1h',
  ): Promise<AnalysisResultDto> {
    return await this.aiAnalysisService.analyzeSymbol(symbol, timeFrame);
  }

  @Post('analyze/batch')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Análisis AI rápido para múltiples símbolos',
    description:
      'Ejecuta análisis rápido en paralelo para una lista de símbolos',
  })
  @ApiResponse({
    status: 200,
    description: 'Análisis batch completado',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          symbol: { type: 'string' },
          trend: { type: 'string', enum: ['bullish', 'bearish', 'sideways'] },
          score: { type: 'number' },
          recommendation: { type: 'string' },
        },
      },
    },
  })
  async analyzeBatch(@Body() body: { symbols: string[] }) {
    const { symbols } = body;
    return await this.aiAnalysisService.quickAnalysis(symbols);
  }

  @Get('correlation/:symbol1/:symbol2')
  @ApiOperation({
    summary: 'Analizar correlación entre dos símbolos',
    description:
      'Calcula la correlación estadística entre dos pares de divisas',
  })
  @ApiParam({
    name: 'symbol1',
    description: 'Primer símbolo',
    example: 'EURUSD',
  })
  @ApiParam({
    name: 'symbol2',
    description: 'Segundo símbolo',
    example: 'GBPUSD',
  })
  @ApiQuery({
    name: 'period',
    description: 'Periodo de análisis',
    example: 50,
    required: false,
  })
  @ApiResponse({
    status: 200,
    description: 'Análisis de correlación completado',
    schema: {
      type: 'object',
      properties: {
        correlation: { type: 'number' },
        strength: { type: 'string', enum: ['strong', 'moderate', 'weak'] },
        relationship: {
          type: 'string',
          enum: ['positive', 'negative', 'neutral'],
        },
      },
    },
  })
  async analyzeCorrelation(
    @Param('symbol1') symbol1: string,
    @Param('symbol2') symbol2: string,
    @Query('period') period: number = 50,
  ) {
    return await this.aiAnalysisService.analyzeCorrelation(
      symbol1,
      symbol2,
      period,
    );
  }

  @Post('signals/generate')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Generar señal de trading',
    description:
      'Genera una señal de trading basada en análisis AI para un símbolo específico',
  })
  @ApiResponse({
    status: 201,
    description: 'Señal de trading generada exitosamente',
    type: TradingSignalDto,
  })
  @ApiResponse({
    status: 204,
    description: 'No se pudo generar señal (criterios no cumplidos)',
  })
  async generateSignal(
    @Body() createSignalDto: CreateSignalDto,
  ): Promise<TradingSignalDto | null> {
    return await this.signalGeneratorService.generateSignal(createSignalDto);
  }

  @Post('signals/batch')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Generar señales para múltiples símbolos',
    description:
      'Genera señales de trading en batch para una lista de símbolos',
  })
  @ApiResponse({
    status: 200,
    description: 'Señales generadas exitosamente',
    type: [TradingSignalDto],
  })
  async generateBatchSignals(
    @Body()
    body: {
      symbols: string[];
      timeFrame?: TimeFrame;
      strategy?: string;
    },
  ): Promise<TradingSignalDto[]> {
    const { symbols, timeFrame = TimeFrame.H1, strategy = 'moderate' } = body;
    return await this.signalGeneratorService.generateBatchSignals(
      symbols,
      timeFrame,
      strategy,
    );
  }

  @Get('signals')
  @ApiOperation({
    summary: 'Obtener señales de trading',
    description: 'Recupera señales de trading basadas en filtros especificados',
  })
  @ApiQuery({
    name: 'symbol',
    description: 'Filtrar por símbolo',
    required: false,
  })
  @ApiQuery({
    name: 'type',
    description: 'Tipo de señal',
    enum: ['buy', 'sell', 'hold'],
    required: false,
  })
  @ApiQuery({
    name: 'timeFrame',
    description: 'Marco temporal',
    required: false,
  })
  @ApiQuery({
    name: 'minConfidence',
    description: 'Confianza mínima (0-100)',
    required: false,
  })
  @ApiQuery({
    name: 'limit',
    description: 'Número máximo de señales',
    required: false,
  })
  @ApiResponse({
    status: 200,
    description: 'Señales recuperadas exitosamente',
    type: [TradingSignalDto],
  })
  async getSignals(
    @Query() filterDto: SignalFilterDto,
  ): Promise<TradingSignalDto[]> {
    return this.signalGeneratorService.getSignals(filterDto);
  }

  @Get('signals/active')
  @ApiOperation({
    summary: 'Obtener señales activas',
    description: 'Recupera todas las señales generadas en las últimas 24 horas',
  })
  @ApiResponse({
    status: 200,
    description: 'Señales activas recuperadas',
    type: [TradingSignalDto],
  })
  async getActiveSignals(): Promise<TradingSignalDto[]> {
    return this.signalGeneratorService.getActiveSignals();
  }

  @Get('signals/performance')
  @ApiOperation({
    summary: 'Analizar rendimiento de señales',
    description: 'Obtiene estadísticas de rendimiento de las señales generadas',
  })
  @ApiQuery({
    name: 'symbol',
    description: 'Analizar rendimiento para símbolo específico',
    required: false,
  })
  @ApiResponse({
    status: 200,
    description: 'Análisis de rendimiento completado',
    schema: {
      type: 'object',
      properties: {
        totalSignals: { type: 'number' },
        winRate: { type: 'number' },
        avgRiskReward: { type: 'number' },
        profitFactor: { type: 'number' },
        bestStrategy: { type: 'string' },
      },
    },
  })
  async getSignalPerformance(@Query('symbol') symbol?: string) {
    return this.signalGeneratorService.analyzeSignalPerformance(symbol);
  }

  @Post('signals/validate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Validar señal de trading',
    description: 'Valida una señal de trading antes de su ejecución',
  })
  @ApiResponse({
    status: 200,
    description: 'Validación completada',
    schema: {
      type: 'object',
      properties: {
        isValid: { type: 'boolean' },
        reasons: { type: 'array', items: { type: 'string' } },
      },
    },
  })
  async validateSignal(@Body() signal: TradingSignalDto) {
    return await this.signalGeneratorService.validateSignal(signal);
  }

  @Get('strategies')
  @ApiOperation({
    summary: 'Obtener estrategias disponibles',
    description: 'Lista todas las estrategias de trading disponibles',
  })
  @ApiResponse({
    status: 200,
    description: 'Estrategias recuperadas exitosamente',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          description: { type: 'string' },
          minConfidence: { type: 'number' },
          riskRewardRatio: { type: 'number' },
          stopLossPercentage: { type: 'number' },
          takeProfitPercentage: { type: 'number' },
        },
      },
    },
  })
  async getStrategies() {
    return [
      {
        name: 'conservative',
        description: 'Estrategia conservadora con alta confianza y bajo riesgo',
        minConfidence: 80,
        riskRewardRatio: 2.0,
        stopLossPercentage: 1.0,
        takeProfitPercentage: 2.0,
      },
      {
        name: 'moderate',
        description: 'Estrategia balanceada con riesgo moderado',
        minConfidence: 65,
        riskRewardRatio: 1.5,
        stopLossPercentage: 1.5,
        takeProfitPercentage: 2.25,
      },
      {
        name: 'aggressive',
        description: 'Estrategia agresiva con mayor tolerancia al riesgo',
        minConfidence: 50,
        riskRewardRatio: 1.2,
        stopLossPercentage: 2.0,
        takeProfitPercentage: 2.4,
      },
      {
        name: 'scalping',
        description: 'Estrategia de scalping para operaciones rápidas',
        minConfidence: 70,
        riskRewardRatio: 1.0,
        stopLossPercentage: 0.5,
        takeProfitPercentage: 0.5,
      },
    ];
  }

  @Get('stats')
  @ApiOperation({
    summary: 'Estadísticas del servicio AI Trading',
    description: 'Obtiene estadísticas generales del servicio de AI Trading',
  })
  @ApiResponse({
    status: 200,
    description: 'Estadísticas recuperadas exitosamente',
    schema: {
      type: 'object',
      properties: {
        signalGenerator: { type: 'object' },
        uptime: { type: 'number' },
        timestamp: { type: 'string', format: 'date-time' },
      },
    },
  })
  async getStats() {
    const signalStats = this.signalGeneratorService.getServiceStats();

    return {
      signalGenerator: signalStats,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    };
  }

  // ===== ENDPOINTS AVANZADOS CON CLAUDE AI =====

  @Post('analyze/advanced')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Análisis avanzado con Claude AI',
    description:
      'Ejecuta análisis completo usando Claude AI con indicadores técnicos avanzados',
  })
  @ApiResponse({
    status: 200,
    description: 'Análisis avanzado completado exitosamente',
    type: AnalysisResultDto,
  })
  async analyzeSymbolAdvanced(
    @Body() body: { symbol: string; timeFrame?: string },
  ): Promise<AnalysisResultDto> {
    const { symbol, timeFrame = '1h' } = body;
    return await this.aiAnalysisAdvancedService.analyzeSymbol(
      symbol,
      timeFrame,
    );
  }

  @Post('analyze/multi-timeframe')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Análisis multi-timeframe con Claude AI',
    description: 'Analiza un símbolo en múltiples timeframes y genera consenso',
  })
  @ApiResponse({
    status: 200,
    description: 'Análisis multi-timeframe completado',
    schema: {
      type: 'object',
      properties: {
        timeframes: { type: 'object' },
        consensus: {
          type: 'object',
          properties: {
            overallTrend: { type: 'string' },
            confidenceScore: { type: 'number' },
            recommendation: { type: 'string' },
            reasoning: { type: 'string' },
          },
        },
      },
    },
  })
  async analyzeMultiTimeframe(@Body() body: { symbol: string }) {
    const { symbol } = body;
    return await this.aiAnalysisAdvancedService.analyzeMultiTimeframe(symbol);
  }

  @Post('signals/advanced')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Generar señal avanzada con Claude AI',
    description:
      'Genera señal de trading usando estrategias avanzadas y análisis de Claude AI',
  })
  @ApiResponse({
    status: 201,
    description: 'Señal avanzada generada exitosamente',
    type: TradingSignalDto,
  })
  @ApiResponse({
    status: 204,
    description: 'No se pudo generar señal (criterios no cumplidos)',
  })
  async generateAdvancedSignal(
    @Body() createSignalDto: CreateSignalDto,
  ): Promise<TradingSignalDto | null> {
    return await this.signalGeneratorAdvancedService.generateAdvancedSignal(
      createSignalDto,
    );
  }

  @Post('signals/portfolio')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Generar señales de portafolio balanceado',
    description:
      'Genera múltiples señales optimizadas para un portafolio diversificado',
  })
  @ApiResponse({
    status: 200,
    description: 'Señales de portafolio generadas exitosamente',
    type: [TradingSignalDto],
  })
  async generatePortfolioSignals(
    @Body() body: { symbols: string[]; strategy?: string; maxSignals?: number },
  ): Promise<TradingSignalDto[]> {
    const { symbols, strategy = 'ai_day_trading', maxSignals = 3 } = body;
    return await this.signalGeneratorAdvancedService.generatePortfolioSignals(
      symbols,
      strategy,
      maxSignals,
    );
  }

  @Get('strategies/advanced')
  @ApiOperation({
    summary: 'Obtener estrategias avanzadas con IA',
    description: 'Lista todas las estrategias avanzadas disponibles',
  })
  @ApiResponse({
    status: 200,
    description: 'Estrategias avanzadas recuperadas exitosamente',
    type: [AdvancedStrategyDto],
  })
  async getAdvancedStrategies(): Promise<AdvancedStrategyDto[]> {
    return this.signalGeneratorAdvancedService.getAdvancedStrategies();
  }

  @Get('claude/status')
  @ApiOperation({
    summary: 'Verificar estado de Claude AI',
    description: 'Verifica la conectividad y estado del servicio Claude AI',
  })
  @ApiResponse({
    status: 200,
    description: 'Estado de Claude AI verificado',
    schema: {
      type: 'object',
      properties: {
        connected: { type: 'boolean' },
        status: { type: 'string' },
        timestamp: { type: 'string', format: 'date-time' },
      },
    },
  })
  async getClaudeStatus() {
    const connected = await this.claudeAIService.testConnection();

    return {
      connected,
      status: connected ? 'active' : 'disconnected',
      timestamp: new Date().toISOString(),
    };
  }

  @Post('claude/test-analysis')
  @ApiOperation({
    summary: 'Probar análisis directo de Claude AI',
    description:
      'Ejecuta un análisis directo con Claude AI para verificar que está funcionando correctamente',
  })
  @ApiResponse({
    status: 200,
    description: 'Análisis de Claude AI completado',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        claudeAnalysis: { type: 'object' },
        inputData: { type: 'object' },
        timestamp: { type: 'string', format: 'date-time' },
        note: { type: 'string' },
      },
    },
  })
  async testClaudeAnalysis(
    @Body() body: { symbol: string; timeFrame: string },
  ) {
    try {
      // Obtener datos de mercado reales
      const currentPrice = 1.17; // Simular precio actual

      // Preparar datos para Claude
      const input = {
        symbol: body.symbol,
        timeFrame: body.timeFrame,
        currentPrice: currentPrice,
        historicalData: [], // Se simula para la prueba
        technicalIndicators: [
          {
            name: 'RSI',
            value: 55.5,
            signal: 'neutral',
            confidence: 70,
            parameters: { period: 14 },
          },
          {
            name: 'MACD',
            value: 0.001,
            signal: 'buy',
            confidence: 65,
            parameters: { fast: 12, slow: 26, signal: 9 },
          },
        ],
        marketConditions: {
          volatility: 0.15,
          volume: 1000000,
          spread: 0.0002,
          marketSession: 'european',
        },
      };

      // Llamar Claude AI directamente
      const claudeAnalysis = await this.claudeAIService.analyzeMarket(
        input as any,
      );

      return {
        success: true,
        claudeAnalysis,
        inputData: input,
        timestamp: new Date().toISOString(),
        note: '🤖 Este es un análisis directo de Claude AI - Verifica que el reasoning sea coherente y detallado',
      };
    } catch (error) {
      throw error;
    }
  }

  @Get('telegram/status')
  @ApiOperation({
    summary: 'Estado del servicio Telegram Bot',
    description: 'Verifica si el bot de Telegram está configurado y activo',
  })
  @ApiResponse({
    status: 200,
    description: 'Estado del bot de Telegram',
    schema: {
      type: 'object',
      properties: {
        enabled: { type: 'boolean' },
        hasToken: { type: 'boolean' },
        hasChatId: { type: 'boolean' },
        status: { type: 'string' },
      },
    },
  })
  async getTelegramStatus() {
    return this.telegramBotService.getStatus();
  }

  @Get('telegram/validate')
  @ApiOperation({
    summary: 'Validar conexión con Telegram',
    description: 'Verifica si el bot puede conectarse correctamente con la API de Telegram',
  })
  @ApiResponse({
    status: 200,
    description: 'Validación de conexión completada',
    schema: {
      type: 'object',
      properties: {
        connected: { type: 'boolean' },
        botInfo: { type: 'object' },
        timestamp: { type: 'string' },
        message: { type: 'string' },
      },
    },
  })
  async validateTelegramConnection() {
    const connected = await this.telegramBotService.validateConnection();
    const status = this.telegramBotService.getStatus();

    return {
      connected,
      botInfo: status,
      timestamp: new Date().toISOString(),
      message: connected
        ? '📱✅ Bot conectado y listo para enviar mensajes'
        : '📱❌ Error de conexión - verificar token y configuración',
    };
  }

  @Post('telegram/test')
  @ApiOperation({
    summary: 'Enviar mensaje de prueba a Telegram',
    description:
      'Envía una señal de trading de prueba al canal de Telegram configurado',
  })
  @ApiResponse({
    status: 200,
    description: 'Mensaje enviado correctamente',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        sent: { type: 'boolean' },
        message: { type: 'string' },
      },
    },
  })
  async sendTestMessage() {
    const sent = await this.telegramBotService.sendTestMessage();
    return {
      success: true,
      sent,
      message: sent
        ? '📱✅ Mensaje de prueba enviado a Telegram'
        : '📱❌ Error enviando mensaje - verifica configuración',
    };
  }

  @Post('telegram/test-reconnect')
  @ApiOperation({
    summary: 'Probar reconexión automática de Telegram',
    description: 'Fuerza una reconexión y verifica que el sistema se recupere automáticamente',
  })
  @ApiResponse({
    status: 200,
    description: 'Prueba de reconexión completada',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        reconnected: { type: 'boolean' },
        attempts: { type: 'number' },
        finalStatus: { type: 'object' },
      },
    },
  })
  async testTelegramReconnect() {
    this.logger.log('🔄 Iniciando prueba de reconexión Telegram...');

    // 1. Verificar estado inicial
    let initialStatus = this.telegramBotService.getStatus();
    this.logger.log(`📊 Estado inicial: ${initialStatus.status}`);

    // 2. Forzar revalidación de conexión
    const reconnected = await this.telegramBotService.validateConnection();

    // 3. Intentar envío de mensaje tras reconexión
    let testSent = false;
    if (reconnected) {
      testSent = await this.telegramBotService.sendTestMessage();
    }

    // 4. Estado final
    const finalStatus = this.telegramBotService.getStatus();

    return {
      success: true,
      reconnected,
      testMessageSent: testSent,
      initialStatus,
      finalStatus,
      message: reconnected
        ? '🔄✅ Reconexión exitosa y mensaje de prueba enviado'
        : '🔄❌ Error en reconexión - verificar configuración',
      timestamp: new Date().toISOString(),
    };
  }

  @Post('telegram/send-claude-analysis')
  @ApiOperation({
    summary: 'Enviar análisis de Claude a Telegram',
    description:
      'Analiza un símbolo con Claude AI y envía el resultado a Telegram',
  })
  @ApiResponse({
    status: 200,
    description: 'Análisis enviado a Telegram',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        analysis: { type: 'object' },
        telegramSent: { type: 'boolean' },
      },
    },
  })
  async sendClaudeAnalysisToTelegram(
    @Body() body: { symbol: string; timeFrame: string },
  ) {
    try {
      // Obtener análisis de Claude AI
      const currentPrice = 1.17; // Simular precio actual
      const input = {
        symbol: body.symbol,
        timeFrame: body.timeFrame,
        currentPrice: currentPrice,
        historicalData: [],
        technicalIndicators: [
          {
            name: 'RSI',
            value: 55.5,
            signal: 'neutral',
            confidence: 70,
            parameters: { period: 14 },
          },
          {
            name: 'MACD',
            value: 0.001,
            signal: 'buy',
            confidence: 65,
            parameters: { fast: 12, slow: 26, signal: 9 },
          },
        ],
        marketConditions: {
          volatility: 0.15,
          volume: 1000000,
          spread: 0.0002,
          marketSession: 'european',
        },
      };

      const claudeAnalysis = await this.claudeAIService.analyzeMarket(
        input as any,
      );

      // Enviar a Telegram
      const telegramSent =
        await this.telegramBotService.sendClaudeAnalysisResult(
          body.symbol,
          claudeAnalysis,
          { currentPrice },
        );

      return {
        success: true,
        analysis: claudeAnalysis,
        telegramSent,
        message: telegramSent
          ? '🤖📱 Análisis Claude enviado a Telegram'
          : '🤖❌ Análisis realizado pero no enviado a Telegram',
      };
    } catch (error) {
      throw error;
    }
  }

  @Get('signals/history')
  @ApiOperation({
    summary: 'Obtener historial de señales avanzadas',
    description:
      'Recupera el historial de señales generadas por el sistema avanzado',
  })
  @ApiQuery({
    name: 'symbol',
    description: 'Símbolo específico (opcional)',
    required: false,
  })
  @ApiResponse({
    status: 200,
    description: 'Historial de señales recuperado',
    type: [TradingSignalDto],
  })
  async getSignalHistory(
    @Query('symbol') symbol?: string,
  ): Promise<TradingSignalDto[]> {
    return this.signalGeneratorAdvancedService.getSignalHistory(symbol);
  }

  // ===== ENDPOINTS PARA PLANTILLAS DE PROMPTS =====

  @Get('templates')
  @ApiOperation({
    summary: 'Obtener todas las plantillas de prompts',
    description:
      'Lista todas las plantillas de prompts disponibles para Claude AI',
  })
  @ApiResponse({
    status: 200,
    description: 'Plantillas recuperadas exitosamente',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          description: { type: 'string' },
          strategy: { type: 'string' },
          isActive: { type: 'boolean' },
        },
      },
    },
  })
  async getAllTemplates() {
    return this.promptTemplateService.getAllTemplates();
  }

  @Get('templates/:id')
  @ApiOperation({
    summary: 'Obtener plantilla específica',
    description: 'Recupera una plantilla de prompt específica por ID',
  })
  @ApiParam({ name: 'id', description: 'ID de la plantilla' })
  @ApiResponse({
    status: 200,
    description: 'Plantilla encontrada',
    schema: { type: 'object' },
  })
  @ApiResponse({
    status: 404,
    description: 'Plantilla no encontrada',
  })
  async getTemplate(@Param('id') id: string) {
    const template = this.promptTemplateService.getTemplate(id);
    if (!template) {
      throw new Error('Template not found');
    }
    return template;
  }

  @Post('templates')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Crear nueva plantilla de prompt',
    description:
      'Crea una nueva plantilla personalizada para análisis con Claude AI',
  })
  @ApiResponse({
    status: 201,
    description: 'Plantilla creada exitosamente',
    schema: { type: 'object' },
  })
  async createTemplate(@Body() createTemplateDto: CreateTemplateDto) {
    const templateData = {
      ...createTemplateDto,
      isActive: createTemplateDto.isActive ?? true,
      responseFormat: createTemplateDto.responseFormat || {},
      parameters: createTemplateDto.parameters || [],
    };
    return this.promptTemplateService.createTemplate(templateData);
  }

  @Post('templates/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Actualizar plantilla existente',
    description: 'Actualiza una plantilla de prompt existente',
  })
  @ApiParam({ name: 'id', description: 'ID de la plantilla' })
  @ApiResponse({
    status: 200,
    description: 'Plantilla actualizada exitosamente',
    schema: { type: 'object' },
  })
  async updateTemplate(
    @Param('id') id: string,
    @Body() updates: Partial<CreateTemplateDto>,
  ) {
    const updated = this.promptTemplateService.updateTemplate(id, updates);
    if (!updated) {
      throw new Error('Template not found');
    }
    return updated;
  }

  @Post('analyze/with-template')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Analizar con plantilla personalizada',
    description: 'Ejecuta análisis usando una plantilla de prompt específica',
  })
  @ApiResponse({
    status: 200,
    description: 'Análisis completado exitosamente',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        signal: { type: 'object' },
        executionTime: { type: 'number' },
        timestamp: { type: 'string' },
      },
    },
  })
  async analyzeWithTemplate(@Body() analyzeDto: AnalyzeWithTemplateDto) {
    return await this.claudeAIService.analyzeWithTemplate(analyzeDto);
  }

  // ===== ENDPOINTS PARA GESTIÓN DE OPERACIONES =====

  @Post('trades/create')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Crear nueva operación de trading',
    description: 'Crea una nueva operación y envía la señal a Telegram',
  })
  @ApiResponse({
    status: 201,
    description: 'Operación creada exitosamente',
    schema: {
      type: 'object',
      properties: {
        tradeId: { type: 'string' },
        signal: { type: 'object' },
        status: { type: 'string' },
      },
    },
  })
  async createTrade(@Body() signal: any) {
    const tradeId = await this.tradingNotificationsService.createTrade(signal);
    return {
      tradeId,
      signal,
      status: 'created',
      message: 'Operación creada y señal enviada a Telegram',
    };
  }

  @Post('trades/:tradeId/open')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Abrir operación',
    description:
      'Marca una operación como abierta con el precio real de ejecución',
  })
  @ApiParam({ name: 'tradeId', description: 'ID de la operación' })
  @ApiResponse({
    status: 200,
    description: 'Operación abierta exitosamente',
  })
  async openTrade(
    @Param('tradeId') tradeId: string,
    @Body() body: { actualPrice: number },
  ) {
    await this.tradingNotificationsService.openTrade(tradeId, body.actualPrice);
    return {
      success: true,
      message: 'Operación abierta y notificación enviada',
    };
  }

  @Post('trades/:tradeId/update')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Actualizar operación',
    description:
      'Envía una actualización de la operación (SL, TP, trailing stop, etc.)',
  })
  @ApiParam({ name: 'tradeId', description: 'ID de la operación' })
  @ApiResponse({
    status: 200,
    description: 'Operación actualizada exitosamente',
  })
  async updateTrade(
    @Param('tradeId') tradeId: string,
    @Body() updateDto: TradingUpdateDto,
  ) {
    await this.tradingNotificationsService.updateTrade(
      tradeId,
      updateDto.updateType as any,
      updateDto.details,
    );
    return {
      success: true,
      message: 'Actualización enviada a Telegram',
    };
  }

  @Post('trades/:tradeId/close')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cerrar operación',
    description: 'Cierra una operación y envía el resultado final',
  })
  @ApiParam({ name: 'tradeId', description: 'ID de la operación' })
  @ApiResponse({
    status: 200,
    description: 'Operación cerrada exitosamente',
  })
  async closeTrade(
    @Param('tradeId') tradeId: string,
    @Body() body: { closePrice: number; reason: string },
  ) {
    await this.tradingNotificationsService.closeTrade(
      tradeId,
      body.closePrice,
      body.reason,
    );
    return {
      success: true,
      message: 'Operación cerrada y resultado enviado',
    };
  }

  @Get('trades/active')
  @ApiOperation({
    summary: 'Obtener operaciones activas',
    description: 'Lista todas las operaciones actualmente abiertas',
  })
  @ApiResponse({
    status: 200,
    description: 'Operaciones activas recuperadas',
    schema: {
      type: 'array',
      items: { type: 'object' },
    },
  })
  async getActiveTrades() {
    return this.tradingNotificationsService.getActiveTrades();
  }

  @Get('trades/:tradeId')
  @ApiOperation({
    summary: 'Obtener detalles de operación',
    description: 'Recupera los detalles completos de una operación específica',
  })
  @ApiParam({ name: 'tradeId', description: 'ID de la operación' })
  @ApiResponse({
    status: 200,
    description: 'Detalles de la operación',
    schema: { type: 'object' },
  })
  async getTrade(@Param('tradeId') tradeId: string) {
    const trade = this.tradingNotificationsService.getTrade(tradeId);
    if (!trade) {
      throw new Error('Trade not found');
    }
    return trade;
  }

  @Get('trades')
  @ApiOperation({
    summary: 'Obtener todas las operaciones',
    description: 'Lista todas las operaciones (activas y cerradas)',
  })
  @ApiResponse({
    status: 200,
    description: 'Todas las operaciones',
    schema: {
      type: 'array',
      items: { type: 'object' },
    },
  })
  async getAllTrades() {
    return this.tradingNotificationsService.getAllTrades();
  }

  // ===== ENDPOINTS PARA INTEGRACIÓN MT5 =====

  @Post('mt5/signal')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Convertir señal a formato MT5',
    description:
      'Convierte una señal de IA al formato compatible con MetaTrader 5',
  })
  @ApiResponse({
    status: 200,
    description: 'Señal convertida a formato MT5',
    schema: {
      type: 'object',
      properties: {
        mt5Signal: { type: 'object' },
        originalSignal: { type: 'object' },
        executionInstructions: { type: 'string' },
      },
    },
  })
  async convertToMT5Signal(@Body() signal: any) {
    // Convertir señal de IA a formato MT5
    const mt5Signal: MT5SignalDto = {
      symbol: signal.symbol || 'EURUSD',
      orderType: signal.signal,
      lotSize: this.calculateLotSize(signal),
      entryPrice: signal.entryPrice,
      stopLoss: signal.stopLoss,
      takeProfit: signal.takeProfit,
      comment: `AI Signal - ${signal.strategy || 'Claude Analysis'}`,
      magicNumber: 12345,
      slippage: 3,
    };

    return {
      mt5Signal,
      originalSignal: signal,
      executionInstructions: this.generateMT5Instructions(mt5Signal),
      timestamp: new Date().toISOString(),
    };
  }

  @Post('mt5/execute')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Ejecutar señal en MT5',
    description: 'Envía una señal para ejecución directa en MetaTrader 5',
  })
  @ApiResponse({
    status: 200,
    description: 'Señal enviada a MT5',
    schema: {
      type: 'object',
      properties: {
        executed: { type: 'boolean' },
        orderId: { type: 'string' },
        message: { type: 'string' },
      },
    },
  })
  async executeInMT5(@Body() mt5Signal: MT5SignalDto) {
    // Aquí se integraría con el bridge de MT5
    // Por ahora simularemos la ejecución
    const orderId = `MT5_${Date.now()}`;

    return {
      executed: true,
      orderId,
      message: 'Señal enviada a MT5 para ejecución',
      signal: mt5Signal,
      timestamp: new Date().toISOString(),
      note: '🚀 Integración con MT5 - Implementar bridge específico',
    };
  }

  // ===== MÉTODOS AUXILIARES =====

  private calculateLotSize(signal: any): number {
    // Cálculo básico del tamaño del lote basado en el riesgo
    const riskPercent = 2; // 2% de riesgo por operación
    const accountBalance = 10000; // Balance simulado
    const stopLossDistance = Math.abs(signal.entryPrice - signal.stopLoss);
    const riskAmount = accountBalance * (riskPercent / 100);
    const pipValue = 10; // Valor por pip para EUR/USD

    const lotSize = riskAmount / (stopLossDistance * 10000 * pipValue);
    return Math.max(0.01, Math.min(1.0, Math.round(lotSize * 100) / 100));
  }

  // ===== ENDPOINT DE PRUEBA COMPLETA BOT TRADING =====

  @Get('test-production-flow/:symbol')
  @ApiOperation({
    summary: 'Prueba flujo completo de bot trading',
    description:
      'Simula el flujo completo: TwelveData → Claude AI → Telegram como sería en operación real',
  })
  @ApiParam({
    name: 'symbol',
    description: 'Símbolo a analizar (USDJPY, EURUSD, GBPUSD, etc.)',
    example: 'USDJPY',
  })
  @ApiResponse({
    status: 200,
    description: 'Resultado del flujo completo',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        data: {
          type: 'object',
          properties: {
            symbol: { type: 'string' },
            marketData: { type: 'object' },
            claudeAnalysis: { type: 'object' },
            telegramSent: { type: 'boolean' },
            tradeId: { type: 'string' },
          },
        },
      },
    },
  })
  async testProductionFlow(@Param('symbol') symbol: string) {
    this.logger.log(`🚀 Iniciando prueba de flujo completo para ${symbol}`);

    try {
      // Mapear símbolos al formato correcto de TwelveData
      const symbolMap: Record<string, string> = {
        'EURUSD': 'EUR/USD',
        'USDJPY': 'USD/JPY',
        'GBPUSD': 'GBP/USD',
        'AUDUSD': 'AUD/USD',
        'USDCAD': 'USD/CAD',
        'USDCHF': 'USD/CHF',
        'NZDUSD': 'NZD/USD',
        'EURGBP': 'EUR/GBP',
        'EURJPY': 'EUR/JPY',
        'XAUUSD': 'XAU/USD',
        'XAGUSD': 'XAG/USD',
      };

      const twelveDataSymbol = symbolMap[symbol] || symbol;
      this.logger.log(`📍 Mapeando símbolo: ${symbol} → ${twelveDataSymbol}`);

      // 1. Obtener datos reales de TwelveData
      this.logger.log('📊 Paso 1: Obteniendo datos de TwelveData...');
      const marketDataResponse = await fetch(
        `https://api.twelvedata.com/price?symbol=${twelveDataSymbol}&apikey=${process.env.TWELVE_DATA_API_KEY}`,
      );

      if (!marketDataResponse.ok) {
        throw new Error(`Error TwelveData: ${marketDataResponse.status}`);
      }

      const marketData = await marketDataResponse.json();
      this.logger.log(`✅ Datos obtenidos - Precio: ${marketData.price}`);

      // 2. Preparar datos para Claude AI usando el template de Scalping
      this.logger.log('🤖 Paso 2: Preparando análisis Claude AI...');
      const analyzeInput = {
        templateId: 'ai-scalping-v1',
        symbol: symbol,
        timeFrame: '1h',
        marketData: {
          currentPrice: parseFloat(marketData.price),
          volume: 1000000, // Volumen simulado
          spread: 0.002,
          session: 'tokyo',
        },
        technicalIndicators: {
          rsi: Math.random() * 100, // Simular RSI
          macd: 'neutral',
          ema20: parseFloat(marketData.price) * 0.999,
          ema50: parseFloat(marketData.price) * 0.998,
          bollingerBands: 'middle',
          volume: 1000000,
          atr: parseFloat(marketData.price) * 0.01,
        },
        // Parámetros requeridos por el template en customParameters
        customParameters: {
          maxStopLossPips: 30,
          minRiskReward: 1.5,
        },
      };

      // 3. Ejecutar análisis con Claude AI
      this.logger.log('🧠 Paso 3: Ejecutando análisis Claude AI...');
      const claudeResult =
        await this.claudeAIService.analyzeWithTemplate(analyzeInput);
      this.logger.log(
        `✅ Análisis completado - Señal: ${claudeResult.signal.signal}, Confianza: ${claudeResult.signal.confidence}%`,
      );

      // 4. Crear trade y enviar a Telegram
      this.logger.log('📱 Paso 4: Creando trade y enviando a Telegram...');
      const tradeId = await this.tradingNotificationsService.createTrade(
        claudeResult.signal,
      );
      this.logger.log(`✅ Trade creado: ${tradeId}`);

      // 5. Simular apertura de posición (opcional)
      this.logger.log('🎯 Paso 5: Simulando apertura de posición...');
      await this.tradingNotificationsService.openTrade(
        tradeId,
        claudeResult.signal.entryPrice,
      );
      this.logger.log('✅ Notificación de apertura enviada');

      return {
        success: true,
        data: {
          symbol: symbol,
          marketData: {
            price: marketData.price,
            source: 'TwelveData',
            timestamp: new Date().toISOString(),
          },
          claudeAnalysis: {
            signal: claudeResult.signal.signal,
            confidence: claudeResult.signal.confidence,
            entryPrice: claudeResult.signal.entryPrice,
            stopLoss: claudeResult.signal.stopLoss,
            takeProfit: claudeResult.signal.takeProfit,
            reasoning: claudeResult.signal.reasoning,
          },
          telegramSent: true,
          tradeId: tradeId,
          flowSteps: [
            '✅ TwelveData - Datos obtenidos',
            '✅ Claude AI - Análisis completado',
            '✅ Telegram - Señal enviada',
            '✅ Trade - Creado y abierto',
          ],
        },
        message: `Flujo completo ejecutado exitosamente para ${symbol}`,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error(`❌ Error en flujo completo: ${error.message}`);
      throw error;
    }
  }

  private generateMT5Instructions(signal: MT5SignalDto): string {
    return `
📋 INSTRUCCIONES MT5:

1. Abrir MetaTrader 5
2. Seleccionar símbolo: ${signal.symbol}
3. Tipo de orden: ${signal.orderType}
4. Volumen: ${signal.lotSize} lotes
5. Precio: ${signal.entryPrice}
6. Stop Loss: ${signal.stopLoss}
7. Take Profit: ${signal.takeProfit}
8. Comentario: ${signal.comment}

🤖 Señal generada por IA - Verificar condiciones de mercado antes de ejecutar
    `.trim();
  }

  // ===== ENDPOINTS DE CONTROL DEL BOT AUTOMÁTICO =====

  @Post('bot/start')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Iniciar bot de trading automático',
    description:
      'Inicia el bot para monitorear mercados automáticamente y generar señales',
  })
  @ApiResponse({
    status: 200,
    description: 'Bot iniciado correctamente',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        message: { type: 'string' },
      },
    },
  })
  async startTradingBot() {
    return await this.tradingBotAutoService.startBot();
  }

  @Post('bot/stop')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Detener bot de trading automático',
    description: 'Detiene el bot y finaliza el monitoreo automático',
  })
  @ApiResponse({
    status: 200,
    description: 'Bot detenido correctamente',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        message: { type: 'string' },
      },
    },
  })
  stopTradingBot() {
    return this.tradingBotAutoService.stopBot();
  }

  @Get('bot/status')
  @ApiOperation({
    summary: 'Obtener estado del bot',
    description:
      'Recupera el estado actual del bot incluyendo configuración y estadísticas',
  })
  @ApiResponse({
    status: 200,
    description: 'Estado del bot',
    schema: {
      type: 'object',
      properties: {
        isRunning: { type: 'boolean' },
        config: {
          type: 'object',
          properties: {
            symbols: { type: 'array', items: { type: 'string' } },
            interval: { type: 'number' },
            minConfidence: { type: 'number' },
            timeFrame: { type: 'string' },
            strategy: { type: 'string' },
          },
        },
        stats: {
          type: 'object',
          properties: {
            totalScans: { type: 'number' },
            signalsGenerated: { type: 'number' },
            lastScanTime: { type: 'string' },
            nextScanTime: { type: 'string' },
            uptime: { type: 'number' },
          },
        },
      },
    },
  })
  getBotStatus() {
    return this.tradingBotAutoService.getStatus();
  }

  @Post('bot/config')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Actualizar configuración del bot',
    description:
      'Actualiza la configuración del bot (símbolos, intervalo, confianza mínima, etc)',
  })
  @ApiResponse({
    status: 200,
    description: 'Configuración actualizada',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        message: { type: 'string' },
      },
    },
  })
  updateBotConfig(
    @Body()
    config: {
      symbols?: string[];
      interval?: number;
      minConfidence?: number;
      timeFrame?: string;
      strategy?: string;
    },
  ) {
    return this.tradingBotAutoService.updateConfig(config);
  }

  @Post('bot/reset-stats')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Resetear estadísticas del bot',
    description: 'Reinicia las estadísticas del bot a cero',
  })
  @ApiResponse({
    status: 200,
    description: 'Estadísticas reseteadas',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        message: { type: 'string' },
      },
    },
  })
  resetBotStats() {
    this.tradingBotAutoService.resetStats();
    return {
      success: true,
      message: 'Estadísticas reseteadas correctamente',
    };
  }

  @Get('bot/intervals')
  @ApiOperation({
    summary: 'Obtener intervalos disponibles',
    description: 'Lista todos los intervalos de escaneo disponibles para el bot',
  })
  @ApiResponse({
    status: 200,
    description: 'Intervalos disponibles',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          value: { type: 'number' },
          minutes: { type: 'number' },
        },
      },
    },
  })
  getAvailableIntervals() {
    return [
      {
        label: '1 minuto',
        value: BotInterval.ONE_MINUTE,
        minutes: 1,
      },
      {
        label: '5 minutos',
        value: BotInterval.FIVE_MINUTES,
        minutes: 5,
      },
      {
        label: '15 minutos',
        value: BotInterval.FIFTEEN_MINUTES,
        minutes: 15,
      },
      {
        label: '30 minutos',
        value: BotInterval.THIRTY_MINUTES,
        minutes: 30,
      },
      {
        label: '1 hora',
        value: BotInterval.ONE_HOUR,
        minutes: 60,
      },
    ];
  }
}
