import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AITradingController } from './controllers/ai-trading.controller';
import { AIAnalysisSimpleService } from './services/ai-analysis-simple.service';
import { AIAnalysisAdvancedService } from './services/ai-analysis-advanced.service';
// import { AIAnalysisService } from './services/ai-analysis.service'; // Temporalmente desactivado
import { SignalGeneratorService } from './services/signal-generator.service';
import { SignalGeneratorAdvancedService } from './services/signal-generator-advanced.service';
import { ClaudeAIService } from './services/claude-ai.service';
import { TelegramBotService } from './services/telegram-bot.service';
import { PromptTemplateService } from './services/prompt-template.service';
import { TradingNotificationsService } from './services/trading-notifications.service';
import { TradingBotAutoService } from './services/trading-bot-auto.service';
import { RSIIndicator } from './indicators/rsi.indicator';
import { MACDIndicator } from './indicators/macd.indicator';
import { MovingAveragesIndicator } from './indicators/moving-averages.indicator';
import { MarketDataModule } from '../market-data/market-data.module';

@Module({
  imports: [
    ConfigModule, // Para acceder a variables de entorno
    MarketDataModule, // Para acceder a datos históricos y en tiempo real
  ],
  controllers: [AITradingController],
  providers: [
    // Servicios básicos
    AIAnalysisSimpleService,
    SignalGeneratorService,

    // Servicios avanzados con Claude AI
    AIAnalysisAdvancedService,
    SignalGeneratorAdvancedService,
    ClaudeAIService,
    TelegramBotService,
    PromptTemplateService,
    TradingNotificationsService,
    TradingBotAutoService,

    // Indicadores técnicos
    RSIIndicator,
    MACDIndicator,
    MovingAveragesIndicator,
  ],
  exports: [
    // Exportar servicios básicos
    AIAnalysisSimpleService,
    SignalGeneratorService,

    // Exportar servicios avanzados
    AIAnalysisAdvancedService,
    SignalGeneratorAdvancedService,
    ClaudeAIService,
    TelegramBotService,
    PromptTemplateService,
    TradingNotificationsService,

    // Exportar indicadores
    RSIIndicator,
    MACDIndicator,
    MovingAveragesIndicator,
  ],
})
export class AITradingModule {}
