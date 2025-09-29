/**
 * 🌐 EJEMPLO DE CLIENTE WEBSOCKET PARA MARKET DATA
 *
 * Este archivo contiene ejemplos de cómo conectarse al WebSocket del módulo Market Data
 * con manejo robusto de conexiones, reconexión automática y rate limiting.
 */

import { io, Socket } from 'socket.io-client';

interface ConnectionConfig {
  url: string;
  maxReconnectAttempts: number;
  reconnectDelay: number;
  heartbeatInterval: number;
  messageQueueSize: number;
}

interface PriceUpdate {
  symbol: string;
  bid: number;
  ask: number;
  spread: number;
  volume: number;
  timestamp: string;
  marketStatus: string;
  provider: string;
}

class MarketDataWebSocketClient {
  private socket: Socket | null = null;
  private isConnected = false;
  private reconnectAttempts = 0;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private messageQueue: any[] = [];

  private readonly config: ConnectionConfig = {
    url: process.env.MARKET_DATA_WS_URL || 'ws://localhost:3000/market-data',
    maxReconnectAttempts: parseInt(
      process.env.WS_MAX_RECONNECT_ATTEMPTS || '5',
    ),
    reconnectDelay: parseInt(process.env.WS_RECONNECT_DELAY || '5000'), // 5 segundos
    heartbeatInterval: parseInt(process.env.WS_HEARTBEAT_INTERVAL || '30000'), // 30 segundos
    messageQueueSize: parseInt(process.env.WS_MESSAGE_QUEUE_SIZE || '100'),
  };

  constructor() {
    this.setupEventHandlers();
  }

  /**
   * 🔌 Conectar al WebSocket con manejo de errores
   */
  async connect(): Promise<void> {
    try {
      console.log(`🔌 Conectando a: ${this.config.url}`);

      this.socket = io(this.config.url, {
        transports: ['websocket'], // Solo WebSocket, no polling
        timeout: 10000,
        forceNew: true,
        reconnection: false, // Manejaremos la reconexión manualmente
      });

      this.setupSocketEvents();

      return new Promise((resolve, reject) => {
        if (!this.socket) {
          reject(new Error('Socket no inicializado'));
          return;
        }

        this.socket.on('connect', () => {
          console.log('✅ Conectado al WebSocket Market Data');
          this.isConnected = true;
          this.reconnectAttempts = 0;
          this.startHeartbeat();
          this.processMessageQueue();
          resolve();
        });

        this.socket.on('connection_rejected', (data) => {
          console.error('🚫 Conexión rechazada:', data);
          reject(new Error(`Conexión rechazada: ${data.message}`));
        });

        this.socket.on('connect_error', (error) => {
          console.error('❌ Error de conexión:', error);
          reject(error);
        });

        // Timeout manual
        setTimeout(() => {
          if (!this.isConnected) {
            reject(new Error('Timeout de conexión'));
          }
        }, 10000);
      });
    } catch (error) {
      console.error('❌ Error conectando:', error);
      throw error;
    }
  }

  /**
   * 🔄 Reconexión automática con backoff exponencial
   */
  private async attemptReconnect(): Promise<void> {
    if (this.reconnectAttempts >= this.config.maxReconnectAttempts) {
      console.error(
        `❌ Máximo de ${this.config.maxReconnectAttempts} intentos de reconexión alcanzado`,
      );
      return;
    }

    this.reconnectAttempts++;
    const delay =
      this.config.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);

    console.log(
      `🔄 Intento de reconexión ${this.reconnectAttempts}/${this.config.maxReconnectAttempts} en ${delay}ms`,
    );

    await new Promise((resolve) => setTimeout(resolve, delay));

    try {
      await this.connect();
    } catch (error) {
      console.error(
        `❌ Fallo intento de reconexión ${this.reconnectAttempts}:`,
        error,
      );
      this.attemptReconnect(); // Intentar de nuevo
    }
  }

  /**
   * 📡 Suscribirse a símbolos específicos
   */
  subscribeToSymbols(
    symbols: string[],
    subscriptionType = 'price_stream',
  ): void {
    if (!this.isConnected || !this.socket) {
      console.warn('⚠️ No conectado, agregando a cola de mensajes');
      this.queueMessage('subscribe_symbols', { symbols, subscriptionType });
      return;
    }

    console.log(`📡 Suscribiéndose a: ${symbols.join(', ')}`);
    this.socket.emit('subscribe_symbols', { symbols, subscriptionType });
  }

  /**
   * 📡 Desuscribirse de símbolos
   */
  unsubscribeFromSymbols(symbols: string[]): void {
    if (!this.isConnected || !this.socket) {
      console.warn('⚠️ No conectado, agregando a cola de mensajes');
      this.queueMessage('unsubscribe_symbols', { symbols });
      return;
    }

    console.log(`📡 Desuscribiéndose de: ${symbols.join(', ')}`);
    this.socket.emit('unsubscribe_symbols', { symbols });
  }

  /**
   * 📊 Obtener estado de suscripciones
   */
  getSubscriptionStatus(): void {
    if (!this.isConnected || !this.socket) {
      console.warn('⚠️ No conectado');
      return;
    }

    this.socket.emit('get_subscription_status');
  }

  /**
   * 🔌 Desconectar
   */
  disconnect(): void {
    console.log('🔌 Desconectando...');

    this.isConnected = false;

    // Detener heartbeat
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }

    // Desconectar socket
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }

    console.log('✅ Desconectado');
  }

  // 🔒 MÉTODOS PRIVADOS DE MANEJO

  private setupSocketEvents(): void {
    if (!this.socket) return;

    // Eventos de conexión
    this.socket.on('disconnect', (reason) => {
      console.warn(`👋 Desconectado: ${reason}`);
      this.isConnected = false;

      if (this.heartbeatTimer) {
        clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = null;
      }

      // Reconectar si no fue manual
      if (reason !== 'io client disconnect') {
        this.attemptReconnect();
      }
    });

    // Eventos de datos
    this.socket.on('price_update', (data) => {
      this.handlePriceUpdate(data);
    });

    this.socket.on('subscription_confirmed', (data) => {
      console.log('✅ Suscripción confirmada:', data);
    });

    this.socket.on('unsubscription_confirmed', (data) => {
      console.log('✅ Desuscripción confirmada:', data);
    });

    this.socket.on('subscription_status', (data) => {
      console.log('📊 Estado de suscripciones:', data);
    });

    // Eventos de error y rate limiting
    this.socket.on('error', (error) => {
      console.error('❌ Error del servidor:', error);
    });

    this.socket.on('rate_limit_exceeded', (data) => {
      console.warn('🚫 Rate limit excedido:', data);
    });

    // Heartbeat
    this.socket.on('heartbeat', (data) => {
      // Responder al heartbeat del servidor
      this.socket?.emit('ping');
    });

    this.socket.on('pong', (data) => {
      // Servidor respondió a nuestro ping
      console.debug('💓 Pong recibido');
    });

    // Eventos administrativos
    this.socket.on('force_disconnect', (data) => {
      console.warn('🔨 Desconexión forzada:', data);
      this.disconnect();
    });
  }

  private setupEventHandlers(): void {
    // Manejo de cierre de aplicación
    process.on('SIGINT', () => {
      console.log('📱 Cerrando aplicación...');
      this.disconnect();
      process.exit(0);
    });

    process.on('SIGTERM', () => {
      console.log('📱 Terminando aplicación...');
      this.disconnect();
      process.exit(0);
    });
  }

  private handlePriceUpdate(data: { symbol: string; data: PriceUpdate }): void {
    const { symbol, data: priceData } = data;

    console.log(
      `📈 ${symbol}: ${priceData.bid}/${priceData.ask} (spread: ${priceData.spread})`,
    );

    // Aquí puedes agregar tu lógica de manejo de precios
    // Por ejemplo: guardar en base de datos, enviar a algoritmos de trading, etc.
  }

  private startHeartbeat(): void {
    this.heartbeatTimer = setInterval(() => {
      if (this.isConnected && this.socket) {
        this.socket.emit('ping');
      }
    }, this.config.heartbeatInterval);
  }

  private queueMessage(event: string, data: any): void {
    if (this.messageQueue.length >= this.config.messageQueueSize) {
      console.warn('⚠️ Cola de mensajes llena, eliminando mensaje más antiguo');
      this.messageQueue.shift();
    }

    this.messageQueue.push({ event, data, timestamp: new Date() });
  }

  private processMessageQueue(): void {
    if (!this.isConnected || !this.socket) return;

    console.log(`📤 Procesando ${this.messageQueue.length} mensajes en cola`);

    while (this.messageQueue.length > 0) {
      const message = this.messageQueue.shift();
      if (message) {
        this.socket.emit(message.event, message.data);
      }
    }
  }

  // 📊 MÉTODOS PÚBLICOS DE INFORMACIÓN

  getConnectionStatus() {
    return {
      isConnected: this.isConnected,
      reconnectAttempts: this.reconnectAttempts,
      maxReconnectAttempts: this.config.maxReconnectAttempts,
      queuedMessages: this.messageQueue.length,
      socketId: this.socket?.id,
    };
  }
}

// 🚀 EJEMPLO DE USO

async function main() {
  const client = new MarketDataWebSocketClient();

  try {
    // Conectar
    await client.connect();

    // Suscribirse a algunos pares de divisas
    client.subscribeToSymbols(['EURUSD', 'GBPUSD', 'USDJPY']);

    // Obtener estado cada 30 segundos
    setInterval(() => {
      client.getSubscriptionStatus();
    }, 30000);

    // Mantener la conexión activa
    console.log('✅ Cliente WebSocket Market Data iniciado');
    console.log('💡 Usa Ctrl+C para cerrar');
  } catch (error) {
    console.error('❌ Error iniciando cliente:', error);
    process.exit(1);
  }
}

// Ejecutar solo si es el archivo principal
if (require.main === module) {
  main().catch(console.error);
}

export { MarketDataWebSocketClient };
export type { ConnectionConfig, PriceUpdate };
