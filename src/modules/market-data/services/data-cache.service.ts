import { Injectable, Logger } from '@nestjs/common';
import { PriceDataDto } from '../dto/price-data.dto';

interface CacheEntry<T> {
  data: T;
  timestamp: Date;
  ttl: number; // Time to live in milliseconds
}

export interface CacheStats {
  totalEntries: number;
  hitCount: number;
  missCount: number;
  hitRate: number;
  memoryUsageKB: number;
  oldestEntry: Date | null;
  newestEntry: Date | null;
}

@Injectable()
export class DataCacheService {
  private readonly logger = new Logger(DataCacheService.name);
  private priceCache = new Map<string, CacheEntry<PriceDataDto>>();
  private historicalCache = new Map<string, CacheEntry<any>>();
  private symbolsCache = new Map<string, CacheEntry<any>>();

  // Estadísticas
  private hitCount = 0;
  private missCount = 0;

  // Configuración
  private readonly DEFAULT_TTL = 5000; // 5 segundos para precios
  private readonly HISTORICAL_TTL = 300000; // 5 minutos para datos históricos
  private readonly SYMBOLS_TTL = 3600000; // 1 hora para lista de símbolos
  private readonly MAX_CACHE_SIZE = 10000; // Máximo número de entradas
  private readonly CLEANUP_INTERVAL = 60000; // Limpiar cada minuto

  private cleanupTimer: NodeJS.Timeout | null = null;

  async initialize(): Promise<void> {
    this.logger.log('🚀 Inicializando Data Cache Service...');

    // Iniciar limpieza automática
    this.startCleanupTimer();

    this.logger.log('✅ Data Cache Service inicializado');
    this.logger.log(
      `📊 Configuración: TTL=${this.DEFAULT_TTL}ms, Tamaño máximo=${this.MAX_CACHE_SIZE}`,
    );
  }

  async destroy(): Promise<void> {
    this.logger.log('🔄 Cerrando Data Cache Service...');

    // Detener timer de limpieza
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }

    // Limpiar todas las caches
    this.clearAll();

    this.logger.log('✅ Data Cache Service cerrado');
  }

  /**
   * Obtiene el precio de un símbolo desde cache
   */
  async getPrice(symbol: string): Promise<PriceDataDto | null> {
    try {
      const entry = this.priceCache.get(symbol);

      if (!entry) {
        this.missCount++;
        return null;
      }

      // Verificar si ha expirado
      if (this.isExpired(entry)) {
        this.priceCache.delete(symbol);
        this.missCount++;
        return null;
      }

      this.hitCount++;
      return entry.data;
    } catch (error) {
      this.logger.error(
        `Error obteniendo precio de cache para ${symbol}:`,
        error,
      );
      this.missCount++;
      return null;
    }
  }

  /**
   * Guarda el precio de un símbolo en cache
   */
  async setPrice(
    symbol: string,
    price: PriceDataDto,
    ttl?: number,
  ): Promise<void> {
    try {
      // Verificar límite de cache
      if (this.priceCache.size >= this.MAX_CACHE_SIZE) {
        this.evictOldestEntries(
          this.priceCache,
          Math.floor(this.MAX_CACHE_SIZE * 0.1),
        );
      }

      const entry: CacheEntry<PriceDataDto> = {
        data: price,
        timestamp: new Date(),
        ttl: ttl || this.DEFAULT_TTL,
      };

      this.priceCache.set(symbol, entry);
    } catch (error) {
      this.logger.error(
        `Error guardando precio en cache para ${symbol}:`,
        error,
      );
    }
  }

  /**
   * Obtiene datos históricos desde cache
   */
  async getHistoricalData(cacheKey: string): Promise<any | null> {
    try {
      const entry = this.historicalCache.get(cacheKey);

      if (!entry) {
        this.missCount++;
        return null;
      }

      if (this.isExpired(entry)) {
        this.historicalCache.delete(cacheKey);
        this.missCount++;
        return null;
      }

      this.hitCount++;
      return entry.data;
    } catch (error) {
      this.logger.error(`Error obteniendo datos históricos de cache:`, error);
      this.missCount++;
      return null;
    }
  }

  /**
   * Guarda datos históricos en cache
   */
  async setHistoricalData(
    cacheKey: string,
    data: any,
    ttl?: number,
  ): Promise<void> {
    try {
      if (this.historicalCache.size >= this.MAX_CACHE_SIZE) {
        this.evictOldestEntries(
          this.historicalCache,
          Math.floor(this.MAX_CACHE_SIZE * 0.1),
        );
      }

      const entry: CacheEntry<any> = {
        data,
        timestamp: new Date(),
        ttl: ttl || this.HISTORICAL_TTL,
      };

      this.historicalCache.set(cacheKey, entry);
    } catch (error) {
      this.logger.error(`Error guardando datos históricos en cache:`, error);
    }
  }

  /**
   * Obtiene lista de símbolos desde cache
   */
  async getSymbols(provider: string): Promise<any[] | null> {
    try {
      const entry = this.symbolsCache.get(provider);

      if (!entry) {
        this.missCount++;
        return null;
      }

      if (this.isExpired(entry)) {
        this.symbolsCache.delete(provider);
        this.missCount++;
        return null;
      }

      this.hitCount++;
      return entry.data;
    } catch (error) {
      this.logger.error(
        `Error obteniendo símbolos de cache para ${provider}:`,
        error,
      );
      this.missCount++;
      return null;
    }
  }

  /**
   * Guarda lista de símbolos en cache
   */
  async setSymbols(
    provider: string,
    symbols: any[],
    ttl?: number,
  ): Promise<void> {
    try {
      const entry: CacheEntry<any[]> = {
        data: symbols,
        timestamp: new Date(),
        ttl: ttl || this.SYMBOLS_TTL,
      };

      this.symbolsCache.set(provider, entry);
    } catch (error) {
      this.logger.error(
        `Error guardando símbolos en cache para ${provider}:`,
        error,
      );
    }
  }

  /**
   * Elimina un precio específico del cache
   */
  async invalidatePrice(symbol: string): Promise<void> {
    this.priceCache.delete(symbol);
    this.logger.debug(`🗑️ Precio de ${symbol} invalidado en cache`);
  }

  /**
   * Elimina datos históricos específicos del cache
   */
  async invalidateHistoricalData(cacheKey: string): Promise<void> {
    this.historicalCache.delete(cacheKey);
    this.logger.debug(`🗑️ Datos históricos ${cacheKey} invalidados en cache`);
  }

  /**
   * Elimina todos los datos de un proveedor del cache
   */
  async invalidateProvider(provider: string): Promise<void> {
    // Invalidar símbolos del proveedor
    this.symbolsCache.delete(provider);

    // Invalidar datos históricos del proveedor
    for (const [key] of this.historicalCache) {
      if (key.includes(provider)) {
        this.historicalCache.delete(key);
      }
    }

    this.logger.log(`🗑️ Cache del proveedor ${provider} invalidado`);
  }

  /**
   * Limpia todos los caches
   */
  clearAll(): void {
    const totalEntries =
      this.priceCache.size + this.historicalCache.size + this.symbolsCache.size;

    this.priceCache.clear();
    this.historicalCache.clear();
    this.symbolsCache.clear();

    this.logger.log(
      `🗑️ Cache limpiado completamente (${totalEntries} entradas eliminadas)`,
    );
  }

  /**
   * Obtiene estadísticas del cache
   */
  getStats(): CacheStats {
    const totalEntries =
      this.priceCache.size + this.historicalCache.size + this.symbolsCache.size;
    const totalRequests = this.hitCount + this.missCount;
    const hitRate =
      totalRequests > 0 ? (this.hitCount / totalRequests) * 100 : 0;

    // Calcular uso aproximado de memoria
    const memoryUsageKB = this.estimateMemoryUsage();

    // Encontrar entradas más antigua y nueva
    const allTimestamps = [
      ...Array.from(this.priceCache.values()).map((e) => e.timestamp),
      ...Array.from(this.historicalCache.values()).map((e) => e.timestamp),
      ...Array.from(this.symbolsCache.values()).map((e) => e.timestamp),
    ];

    const oldestEntry =
      allTimestamps.length > 0
        ? new Date(Math.min(...allTimestamps.map((d) => d.getTime())))
        : null;
    const newestEntry =
      allTimestamps.length > 0
        ? new Date(Math.max(...allTimestamps.map((d) => d.getTime())))
        : null;

    return {
      totalEntries,
      hitCount: this.hitCount,
      missCount: this.missCount,
      hitRate: Math.round(hitRate * 100) / 100,
      memoryUsageKB: Math.round(memoryUsageKB),
      oldestEntry,
      newestEntry,
    };
  }

  /**
   * Genera una clave para cache de datos históricos
   */
  generateHistoricalCacheKey(
    symbol: string,
    timeFrame: string,
    startDate?: Date,
    endDate?: Date,
  ): string {
    const start = startDate ? startDate.toISOString() : 'none';
    const end = endDate ? endDate.toISOString() : 'none';
    return `historical_${symbol}_${timeFrame}_${start}_${end}`;
  }

  // Métodos privados

  private isExpired(entry: CacheEntry<any>): boolean {
    const now = new Date();
    const age = now.getTime() - entry.timestamp.getTime();
    return age > entry.ttl;
  }

  private evictOldestEntries<T>(
    cache: Map<string, CacheEntry<T>>,
    count: number,
  ): void {
    if (cache.size === 0) return;

    // Convertir a array y ordenar por timestamp
    const entries = Array.from(cache.entries()).sort(
      ([, a], [, b]) => a.timestamp.getTime() - b.timestamp.getTime(),
    );

    // Eliminar las más antiguas
    for (let i = 0; i < Math.min(count, entries.length); i++) {
      cache.delete(entries[i][0]);
    }

    this.logger.debug(`🗑️ ${count} entradas antiguas eliminadas del cache`);
  }

  private startCleanupTimer(): void {
    this.cleanupTimer = setInterval(() => {
      this.cleanupExpiredEntries();
    }, this.CLEANUP_INTERVAL);
  }

  private cleanupExpiredEntries(): void {
    let removedCount = 0;

    // Limpiar precios expirados
    for (const [key, entry] of this.priceCache) {
      if (this.isExpired(entry)) {
        this.priceCache.delete(key);
        removedCount++;
      }
    }

    // Limpiar datos históricos expirados
    for (const [key, entry] of this.historicalCache) {
      if (this.isExpired(entry)) {
        this.historicalCache.delete(key);
        removedCount++;
      }
    }

    // Limpiar símbolos expirados
    for (const [key, entry] of this.symbolsCache) {
      if (this.isExpired(entry)) {
        this.symbolsCache.delete(key);
        removedCount++;
      }
    }

    if (removedCount > 0) {
      this.logger.debug(
        `🧹 Limpieza automática: ${removedCount} entradas expiradas eliminadas`,
      );
    }
  }

  private estimateMemoryUsage(): number {
    // Estimación muy básica del uso de memoria en KB
    let totalSize = 0;

    // Estimar tamaño de precios (aprox 200 bytes por entrada)
    totalSize += this.priceCache.size * 200;

    // Estimar tamaño de datos históricos (aprox 1KB por entrada)
    totalSize += this.historicalCache.size * 1024;

    // Estimar tamaño de símbolos (aprox 500 bytes por entrada)
    totalSize += this.symbolsCache.size * 500;

    return totalSize / 1024; // Convertir a KB
  }
}
