import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { PriceDataDto } from '../dto/price-data.dto';

interface WebSocketSubscription {
  socketId: string;
  symbols: string[];
  subscriptionId: string;
  connectedAt: Date;
  lastActivity: Date;
  messageCount: number;
  rateLimitReset: Date;
}

interface ClientInfo {
  socketId: string;
  connectedAt: Date;
  lastPing: Date;
  lastActivity: Date;
  messageCount: number;
  rateLimitReset: Date;
  subscriptionsCount: number;
  isAlive: boolean;
}

@Injectable()
@WebSocketGateway({
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
    credentials: true,
  },
  namespace: '/market-data',
  pingTimeout: 10000,
  pingInterval: 5000,
  maxHttpBufferSize: 1e6, // 1MB max message size
  transports: ['websocket'], // Solo WebSocket, no polling
})
export class WebsocketClientService
  implements OnModuleDestroy, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(WebsocketClientService.name);
  private subscriptions: Map<string, WebSocketSubscription> = new Map();
  private socketSubscriptions: Map<string, Set<string>> = new Map(); // socketId -> symbols
  private clientsInfo: Map<string, ClientInfo> = new Map(); // socketId -> ClientInfo
  private isInitialized = false;

  // 🔒 CONFIGURACIÓN DE SEGURIDAD
  private readonly MAX_CONNECTIONS = parseInt(
    process.env.WS_MAX_CONNECTIONS || '100',
  );
  private readonly MAX_SUBSCRIPTIONS_PER_CLIENT = parseInt(
    process.env.WS_MAX_SUBSCRIPTIONS || '10',
  );
  private readonly MAX_SYMBOLS_PER_CLIENT = parseInt(
    process.env.WS_MAX_SYMBOLS || '20',
  );
  private readonly RATE_LIMIT_WINDOW = 60000; // 1 minuto
  private readonly RATE_LIMIT_MAX_MESSAGES = parseInt(
    process.env.WS_RATE_LIMIT || '30',
  );
  private readonly HEARTBEAT_INTERVAL = 30000; // 30 segundos
  private readonly CLIENT_TIMEOUT = 120000; // 2 minutos sin actividad
  private readonly CLEANUP_INTERVAL = 60000; // Limpieza cada minuto

  // Timers
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private cleanupTimer: NodeJS.Timeout | null = null;

  async initialize(): Promise<void> {
    this.logger.log('🚀 Inicializando WebSocket Market Data Service...');

    // Iniciar timers de monitoreo
    this.startHeartbeat();
    this.startCleanupTimer();

    this.isInitialized = true;
    this.logger.log('✅ WebSocket Market Data Service inicializado');
    this.logger.log(
      `🔒 Límites configurados: ${this.MAX_CONNECTIONS} conexiones, ${this.MAX_SUBSCRIPTIONS_PER_CLIENT} suscripciones/cliente`,
    );
  }

  async onModuleDestroy(): Promise<void> {
    this.logger.log('🔄 Cerrando WebSocket Service...');

    // Detener timers
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }

    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }

    // Desconectar todos los clientes
    this.server?.disconnectSockets(true);

    // Limpiar datos
    this.subscriptions.clear();
    this.socketSubscriptions.clear();
    this.clientsInfo.clear();

    this.logger.log('✅ WebSocket Service cerrado');
  }

  /**
   * 🔒 Maneja nueva conexión de cliente con validaciones de seguridad
   */
  handleConnection(client: Socket): void {
    try {
      // 🔒 Verificar límite de conexiones
      if (this.clientsInfo.size >= this.MAX_CONNECTIONS) {
        this.logger.warn(
          `🚫 Conexión rechazada: límite de ${this.MAX_CONNECTIONS} conexiones alcanzado`,
        );
        client.emit('connection_rejected', {
          reason: 'MAX_CONNECTIONS_REACHED',
          message: 'Límite de conexiones alcanzado',
          timestamp: new Date(),
        });
        client.disconnect(true);
        return;
      }

      const now = new Date();

      // Registrar información del cliente
      const clientInfo: ClientInfo = {
        socketId: client.id,
        connectedAt: now,
        lastPing: now,
        lastActivity: now,
        messageCount: 0,
        rateLimitReset: new Date(now.getTime() + this.RATE_LIMIT_WINDOW),
        subscriptionsCount: 0,
        isAlive: true,
      };

      this.clientsInfo.set(client.id, clientInfo);
      this.socketSubscriptions.set(client.id, new Set());

      this.logger.log(
        `👤 Cliente conectado: ${client.id} (${this.clientsInfo.size}/${this.MAX_CONNECTIONS})`,
      );

      // Configurar ping/pong automático
      client.on('pong', () => {
        const info = this.clientsInfo.get(client.id);
        if (info) {
          info.lastPing = new Date();
          info.isAlive = true;
        }
      });

      // Enviar mensaje de bienvenida
      client.emit('connection_status', {
        status: 'connected',
        clientId: client.id,
        timestamp: now,
        limits: {
          maxSubscriptions: this.MAX_SUBSCRIPTIONS_PER_CLIENT,
          maxSymbols: this.MAX_SYMBOLS_PER_CLIENT,
          rateLimitMessages: this.RATE_LIMIT_MAX_MESSAGES,
          rateLimitWindow: this.RATE_LIMIT_WINDOW,
        },
        availableEvents: [
          'subscribe_symbols',
          'unsubscribe_symbols',
          'get_subscription_status',
          'ping',
          'price_update',
          'market_status',
          'error',
        ],
      });
    } catch (error) {
      this.logger.error(`❌ Error manejando nueva conexión:`, error);
      client.disconnect(true);
    }
  }

  /**
   * 🧹 Maneja desconexión de cliente con limpieza completa
   */
  handleDisconnect(client: Socket): void {
    try {
      this.logger.log(`👋 Cliente desconectado: ${client.id}`);

      // Limpiar suscripciones del cliente
      const removedSubscriptions: string[] = [];
      for (const [subscriptionId, subscription] of this.subscriptions) {
        if (subscription.socketId === client.id) {
          this.subscriptions.delete(subscriptionId);
          removedSubscriptions.push(subscriptionId);
        }
      }

      if (removedSubscriptions.length > 0) {
        this.logger.log(
          `🗑️ ${removedSubscriptions.length} suscripciones eliminadas por desconexión`,
        );
      }

      // Limpiar datos del cliente
      this.socketSubscriptions.delete(client.id);
      this.clientsInfo.delete(client.id);

      this.logger.log(
        `📊 Conexiones activas: ${this.clientsInfo.size}/${this.MAX_CONNECTIONS}`,
      );
    } catch (error) {
      this.logger.error(`❌ Error manejando desconexión:`, error);
    }
  }

  /**
   * 🔒 Suscribirse a símbolos específicos con validaciones de seguridad
   */
  @SubscribeMessage('subscribe_symbols')
  async handleSubscribeSymbols(
    @MessageBody() data: { symbols: string[]; subscriptionType?: string },
    @ConnectedSocket() client: Socket,
  ): Promise<void> {
    try {
      // 🔒 Verificar rate limiting
      if (!this.checkRateLimit(client)) {
        return;
      }

      const { symbols, subscriptionType = 'price_stream' } = data;

      // Validaciones básicas
      if (!symbols || !Array.isArray(symbols) || symbols.length === 0) {
        client.emit('error', {
          message: 'Símbolos requeridos',
          code: 'INVALID_SYMBOLS',
          timestamp: new Date(),
        });
        return;
      }

      // 🔒 Verificar límites por cliente
      const clientInfo = this.clientsInfo.get(client.id);
      if (!clientInfo) {
        client.emit('error', {
          message: 'Cliente no registrado',
          code: 'CLIENT_NOT_REGISTERED',
          timestamp: new Date(),
        });
        return;
      }

      // Verificar límite de suscripciones
      if (clientInfo.subscriptionsCount >= this.MAX_SUBSCRIPTIONS_PER_CLIENT) {
        client.emit('error', {
          message: `Límite de ${this.MAX_SUBSCRIPTIONS_PER_CLIENT} suscripciones por cliente alcanzado`,
          code: 'MAX_SUBSCRIPTIONS_REACHED',
          timestamp: new Date(),
        });
        return;
      }

      // Verificar límite de símbolos
      const currentSymbols =
        this.socketSubscriptions.get(client.id) || new Set();
      if (currentSymbols.size + symbols.length > this.MAX_SYMBOLS_PER_CLIENT) {
        client.emit('error', {
          message: `Límite de ${this.MAX_SYMBOLS_PER_CLIENT} símbolos por cliente alcanzado`,
          code: 'MAX_SYMBOLS_REACHED',
          timestamp: new Date(),
        });
        return;
      }

      // Validar formato de símbolos
      const invalidSymbols = symbols.filter(
        (symbol) => !this.isValidSymbol(symbol),
      );
      if (invalidSymbols.length > 0) {
        client.emit('error', {
          message: `Símbolos inválidos: ${invalidSymbols.join(', ')}`,
          code: 'INVALID_SYMBOL_FORMAT',
          timestamp: new Date(),
        });
        return;
      }

      const now = new Date();

      // Crear suscripción
      const subscriptionId = this.generateSubscriptionId();
      const subscription: WebSocketSubscription = {
        socketId: client.id,
        symbols,
        subscriptionId,
        connectedAt: now,
        lastActivity: now,
        messageCount: 0,
        rateLimitReset: new Date(now.getTime() + this.RATE_LIMIT_WINDOW),
      };

      this.subscriptions.set(subscriptionId, subscription);

      // Actualizar símbolos del socket
      symbols.forEach((symbol) => currentSymbols.add(symbol));
      this.socketSubscriptions.set(client.id, currentSymbols);

      // Actualizar contador de suscripciones del cliente
      clientInfo.subscriptionsCount++;
      clientInfo.lastActivity = now;

      // Confirmar suscripción
      client.emit('subscription_confirmed', {
        subscriptionId,
        symbols,
        subscriptionType,
        timestamp: now,
        limits: {
          subscriptionsUsed: clientInfo.subscriptionsCount,
          maxSubscriptions: this.MAX_SUBSCRIPTIONS_PER_CLIENT,
          symbolsUsed: currentSymbols.size,
          maxSymbols: this.MAX_SYMBOLS_PER_CLIENT,
        },
      });

      this.logger.log(
        `✅ Cliente ${client.id} suscrito a: ${symbols.join(', ')} (${clientInfo.subscriptionsCount}/${this.MAX_SUBSCRIPTIONS_PER_CLIENT})`,
      );
    } catch (error) {
      this.logger.error(`Error en suscripción WebSocket:`, error);
      client.emit('error', {
        message: 'Error en suscripción',
        code: 'SUBSCRIPTION_ERROR',
        details: error.message,
        timestamp: new Date(),
      });
    }
  }

  /**
   * Desuscribirse de símbolos
   */
  @SubscribeMessage('unsubscribe_symbols')
  async handleUnsubscribeSymbols(
    @MessageBody() data: { symbols: string[] },
    @ConnectedSocket() client: Socket,
  ): Promise<void> {
    try {
      const { symbols } = data;

      if (!symbols || !Array.isArray(symbols)) {
        client.emit('error', {
          message: 'Símbolos requeridos para desuscripción',
          code: 'INVALID_SYMBOLS',
          timestamp: new Date(),
        });
        return;
      }

      // Remover símbolos de las suscripciones del cliente
      const clientSymbols = this.socketSubscriptions.get(client.id);
      if (clientSymbols) {
        symbols.forEach((symbol) => clientSymbols.delete(symbol));

        // Remover suscripciones que ya no tienen símbolos
        for (const [subscriptionId, subscription] of this.subscriptions) {
          if (subscription.socketId === client.id) {
            const remainingSymbols = subscription.symbols.filter((symbol) =>
              clientSymbols.has(symbol),
            );

            if (remainingSymbols.length === 0) {
              this.subscriptions.delete(subscriptionId);
            } else {
              subscription.symbols = remainingSymbols;
            }
          }
        }
      }

      client.emit('unsubscription_confirmed', {
        symbols,
        timestamp: new Date(),
      });

      this.logger.log(
        `✅ Cliente ${client.id} desuscrito de: ${symbols.join(', ')}`,
      );
    } catch (error) {
      this.logger.error(`Error en desuscripción WebSocket:`, error);
      client.emit('error', {
        message: 'Error en desuscripción',
        code: 'UNSUBSCRIPTION_ERROR',
        details: error.message,
        timestamp: new Date(),
      });
    }
  }

  /**
   * Obtener estado de suscripciones
   */
  @SubscribeMessage('get_subscription_status')
  handleGetSubscriptionStatus(@ConnectedSocket() client: Socket): void {
    const clientSubscriptions = Array.from(this.subscriptions.values()).filter(
      (sub) => sub.socketId === client.id,
    );

    const clientSymbols = this.socketSubscriptions.get(client.id) || new Set();

    client.emit('subscription_status', {
      clientId: client.id,
      activeSubscriptions: clientSubscriptions.length,
      totalSymbols: clientSymbols.size,
      symbols: Array.from(clientSymbols),
      subscriptions: clientSubscriptions.map((sub) => ({
        subscriptionId: sub.subscriptionId,
        symbols: sub.symbols,
        connectedAt: sub.connectedAt,
      })),
      timestamp: new Date(),
    });
  }

  /**
   * Registra una suscripción desde el servicio principal
   */
  async registerSubscription(
    socketId: string,
    symbols: string[],
    subscriptionId: string,
  ): Promise<void> {
    try {
      const now = new Date();
      const subscription: WebSocketSubscription = {
        socketId,
        symbols,
        subscriptionId,
        connectedAt: now,
        lastActivity: now,
        messageCount: 0,
        rateLimitReset: new Date(now.getTime() + this.RATE_LIMIT_WINDOW),
      };

      this.subscriptions.set(subscriptionId, subscription);

      // Actualizar símbolos del socket
      const clientSymbols = this.socketSubscriptions.get(socketId) || new Set();
      symbols.forEach((symbol) => clientSymbols.add(symbol));
      this.socketSubscriptions.set(socketId, clientSymbols);

      this.logger.log(
        `✅ Suscripción ${subscriptionId} registrada para socket ${socketId}`,
      );
    } catch (error) {
      this.logger.error(`Error registrando suscripción:`, error);
      throw error;
    }
  }

  /**
   * Elimina una suscripción
   */
  async removeSubscription(subscriptionId: string): Promise<void> {
    try {
      const subscription = this.subscriptions.get(subscriptionId);
      if (subscription) {
        // Remover símbolos del socket
        const clientSymbols = this.socketSubscriptions.get(
          subscription.socketId,
        );
        if (clientSymbols) {
          subscription.symbols.forEach((symbol) =>
            clientSymbols.delete(symbol),
          );
        }

        this.subscriptions.delete(subscriptionId);
        this.logger.log(`✅ Suscripción ${subscriptionId} eliminada`);
      }
    } catch (error) {
      this.logger.error(`Error eliminando suscripción:`, error);
      throw error;
    }
  }

  /**
   * Difunde actualización de precio a clientes suscritos
   */
  async broadcastPriceUpdate(
    symbol: string,
    priceData: PriceDataDto,
  ): Promise<void> {
    try {
      // Encontrar todos los sockets suscritos a este símbolo
      const subscribedSockets = new Set<string>();

      for (const [socketId, symbols] of this.socketSubscriptions) {
        if (symbols.has(symbol)) {
          subscribedSockets.add(socketId);
        }
      }

      if (subscribedSockets.size === 0) {
        return; // No hay suscriptores
      }

      // Enviar actualización a todos los sockets suscritos
      const updateMessage = {
        event: 'price_update',
        symbol,
        data: priceData,
        timestamp: new Date(),
      };

      for (const socketId of subscribedSockets) {
        this.server.to(socketId).emit('price_update', updateMessage);
      }

      this.logger.debug(
        `📡 Precio de ${symbol} enviado a ${subscribedSockets.size} clientes`,
      );
    } catch (error) {
      this.logger.error(
        `Error difundiendo actualización de precio para ${symbol}:`,
        error,
      );
    }
  }

  /**
   * Difunde estado del mercado
   */
  async broadcastMarketStatus(
    status: 'open' | 'closed' | 'pre_market' | 'post_market',
  ): Promise<void> {
    try {
      const statusMessage = {
        event: 'market_status',
        status,
        timestamp: new Date(),
      };

      this.server.emit('market_status', statusMessage);
      this.logger.log(
        `📡 Estado de mercado "${status}" difundido a todos los clientes`,
      );
    } catch (error) {
      this.logger.error(`Error difundiendo estado de mercado:`, error);
    }
  }

  /**
   * Obtiene estadísticas del servicio WebSocket
   */
  getStats() {
    return {
      isInitialized: this.isInitialized,
      totalSubscriptions: this.subscriptions.size,
      connectedClients: this.socketSubscriptions.size,
      totalUniqueSymbols: new Set(
        Array.from(this.socketSubscriptions.values()).flatMap((symbols) =>
          Array.from(symbols),
        ),
      ).size,
    };
  }

  // Métodos privados

  private generateSubscriptionId(): string {
    return `ws_sub_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // 🔒 MÉTODOS DE SEGURIDAD Y MONITOREO

  /**
   * Verifica el rate limiting de un cliente
   */
  private checkRateLimit(client: Socket): boolean {
    const clientInfo = this.clientsInfo.get(client.id);
    if (!clientInfo) {
      client.emit('error', {
        message: 'Cliente no registrado',
        code: 'CLIENT_NOT_REGISTERED',
        timestamp: new Date(),
      });
      return false;
    }

    const now = new Date();

    // Resetear contador si ha pasado la ventana
    if (now > clientInfo.rateLimitReset) {
      clientInfo.messageCount = 0;
      clientInfo.rateLimitReset = new Date(
        now.getTime() + this.RATE_LIMIT_WINDOW,
      );
    }

    // Verificar límite
    if (clientInfo.messageCount >= this.RATE_LIMIT_MAX_MESSAGES) {
      const resetIn = Math.ceil(
        (clientInfo.rateLimitReset.getTime() - now.getTime()) / 1000,
      );

      client.emit('rate_limit_exceeded', {
        message: `Límite de ${this.RATE_LIMIT_MAX_MESSAGES} mensajes por minuto excedido`,
        code: 'RATE_LIMIT_EXCEEDED',
        resetIn,
        timestamp: now,
      });

      this.logger.warn(`🚫 Rate limit excedido para cliente ${client.id}`);
      return false;
    }

    // Incrementar contador
    clientInfo.messageCount++;
    clientInfo.lastActivity = now;

    return true;
  }

  /**
   * Valida formato de símbolo forex
   */
  private isValidSymbol(symbol: string): boolean {
    if (!symbol || typeof symbol !== 'string') return false;

    // Formato forex: 6 caracteres (EURUSD, GBPJPY, etc.)
    const forexPattern = /^[A-Z]{6}$/;
    return forexPattern.test(symbol);
  }

  /**
   * Inicia el sistema de heartbeat para detectar conexiones muertas
   */
  private startHeartbeat(): void {
    this.heartbeatTimer = setInterval(() => {
      this.performHeartbeat();
    }, this.HEARTBEAT_INTERVAL);

    this.logger.log(
      `💓 Heartbeat iniciado (intervalo: ${this.HEARTBEAT_INTERVAL / 1000}s)`,
    );
  }

  /**
   * Ejecuta heartbeat: envía ping y marca clientes como muertos si no responden
   */
  private performHeartbeat(): void {
    const now = new Date();
    const deadClients: string[] = [];

    for (const [socketId, clientInfo] of this.clientsInfo) {
      const timeSinceLastPing = now.getTime() - clientInfo.lastPing.getTime();

      if (timeSinceLastPing > this.CLIENT_TIMEOUT) {
        // Cliente probablemente muerto
        deadClients.push(socketId);
        clientInfo.isAlive = false;
      } else {
        // Enviar ping
        const socket = this.server.sockets.sockets.get(socketId);
        if (socket) {
          socket.emit('heartbeat', { timestamp: now });
        }
      }
    }

    // Desconectar clientes muertos
    for (const socketId of deadClients) {
      this.logger.warn(`💀 Desconectando cliente inactivo: ${socketId}`);
      const socket = this.server.sockets.sockets.get(socketId);
      if (socket) {
        socket.disconnect(true);
      } else {
        // Limpiar manualmente si el socket ya no existe
        this.cleanupClient(socketId);
      }
    }

    if (deadClients.length > 0) {
      this.logger.log(
        `🧹 ${deadClients.length} clientes inactivos desconectados`,
      );
    }
  }

  /**
   * Inicia el timer de limpieza automática
   */
  private startCleanupTimer(): void {
    this.cleanupTimer = setInterval(() => {
      this.performCleanup();
    }, this.CLEANUP_INTERVAL);

    this.logger.log(
      `🧹 Timer de limpieza iniciado (intervalo: ${this.CLEANUP_INTERVAL / 1000}s)`,
    );
  }

  /**
   * Ejecuta limpieza automática de datos huérfanos
   */
  private performCleanup(): void {
    let cleanedItems = 0;

    // Limpiar suscripciones huérfanas (sin cliente activo)
    const orphanedSubscriptions: string[] = [];
    for (const [subscriptionId, subscription] of this.subscriptions) {
      if (!this.clientsInfo.has(subscription.socketId)) {
        orphanedSubscriptions.push(subscriptionId);
      }
    }

    for (const subscriptionId of orphanedSubscriptions) {
      this.subscriptions.delete(subscriptionId);
      cleanedItems++;
    }

    // Limpiar datos de sockets huérfanos
    const orphanedSockets: string[] = [];
    for (const [socketId] of this.socketSubscriptions) {
      if (!this.clientsInfo.has(socketId)) {
        orphanedSockets.push(socketId);
      }
    }

    for (const socketId of orphanedSockets) {
      this.socketSubscriptions.delete(socketId);
      cleanedItems++;
    }

    if (cleanedItems > 0) {
      this.logger.log(
        `🧹 Limpieza automática: ${cleanedItems} elementos huérfanos eliminados`,
      );
    }

    // Log de estadísticas cada 5 minutos
    const now = new Date();
    if (now.getMinutes() % 5 === 0 && now.getSeconds() < 10) {
      this.logConnectionStats();
    }
  }

  /**
   * Limpia datos de un cliente específico
   */
  private cleanupClient(socketId: string): void {
    // Eliminar suscripciones
    const removedSubscriptions: string[] = [];
    for (const [subscriptionId, subscription] of this.subscriptions) {
      if (subscription.socketId === socketId) {
        this.subscriptions.delete(subscriptionId);
        removedSubscriptions.push(subscriptionId);
      }
    }

    // Eliminar datos del cliente
    this.socketSubscriptions.delete(socketId);
    this.clientsInfo.delete(socketId);

    this.logger.debug(
      `🧹 Cliente ${socketId} limpiado: ${removedSubscriptions.length} suscripciones eliminadas`,
    );
  }

  /**
   * Maneja evento ping del cliente
   */
  @SubscribeMessage('ping')
  handlePing(@ConnectedSocket() client: Socket): void {
    const clientInfo = this.clientsInfo.get(client.id);
    if (clientInfo) {
      clientInfo.lastPing = new Date();
      clientInfo.lastActivity = new Date();
      clientInfo.isAlive = true;
    }

    client.emit('pong', { timestamp: new Date() });
  }

  /**
   * Log de estadísticas de conexiones
   */
  private logConnectionStats(): void {
    const stats = this.getDetailedStats();

    this.logger.log('\n📊 ===== WEBSOCKET STATS =====');
    this.logger.log(
      `🔌 Conexiones: ${stats.connectedClients}/${this.MAX_CONNECTIONS}`,
    );
    this.logger.log(`📡 Suscripciones activas: ${stats.totalSubscriptions}`);
    this.logger.log(`📈 Símbolos únicos: ${stats.totalUniqueSymbols}`);
    this.logger.log(
      `💓 Clientes vivos: ${stats.aliveClients}/${stats.connectedClients}`,
    );
    this.logger.log(`🚫 Rate limits activos: ${stats.rateLimitedClients}`);
    this.logger.log('============================\n');
  }

  /**
   * Obtiene estadísticas detalladas
   */
  private getDetailedStats() {
    const now = new Date();
    let aliveClients = 0;
    let rateLimitedClients = 0;

    for (const clientInfo of this.clientsInfo.values()) {
      if (clientInfo.isAlive) aliveClients++;
      if (
        clientInfo.messageCount >= this.RATE_LIMIT_MAX_MESSAGES &&
        now < clientInfo.rateLimitReset
      ) {
        rateLimitedClients++;
      }
    }

    return {
      ...this.getStats(),
      aliveClients,
      rateLimitedClients,
      maxConnections: this.MAX_CONNECTIONS,
      maxSubscriptionsPerClient: this.MAX_SUBSCRIPTIONS_PER_CLIENT,
      maxSymbolsPerClient: this.MAX_SYMBOLS_PER_CLIENT,
      rateLimitMaxMessages: this.RATE_LIMIT_MAX_MESSAGES,
      rateLimitWindow: this.RATE_LIMIT_WINDOW,
    };
  }

  /**
   * Fuerza la desconexión de un cliente (para administración)
   */
  async forceDisconnectClient(
    socketId: string,
    reason = 'Administrative action',
  ): Promise<boolean> {
    const socket = this.server.sockets.sockets.get(socketId);
    if (!socket) {
      return false;
    }

    socket.emit('force_disconnect', {
      reason,
      timestamp: new Date(),
    });

    socket.disconnect(true);
    this.logger.log(
      `🔨 Cliente ${socketId} desconectado forzosamente: ${reason}`,
    );

    return true;
  }

  async destroy(): Promise<void> {
    await this.onModuleDestroy();
  }
}
