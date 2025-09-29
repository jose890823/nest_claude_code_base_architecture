import { Injectable, Logger } from '@nestjs/common';
import {
  PromptTemplate,
  PromptParameter,
  TradingSignalFormat,
} from '../types/prompt-templates.types';

@Injectable()
export class PromptTemplateService {
  private readonly logger = new Logger(PromptTemplateService.name);
  private templates: Map<string, PromptTemplate> = new Map();

  constructor() {
    this.initializeDefaultTemplates();
  }

  private initializeDefaultTemplates() {
    // Estrategia de Scalping AI
    const scalpingTemplate: PromptTemplate = {
      id: 'ai-scalping-v1',
      name: 'AI Scalping Strategy',
      description:
        'Estrategia de scalping usando IA para movimientos rápidos del mercado',
      strategy: 'SCALPING',
      systemPrompt: `Eres un trader experto en scalping con análisis técnico avanzado. Tu objetivo es identificar movimientos rápidos del mercado forex en timeframes cortos.

REGLAS OBLIGATORIAS:
1. Solo operar en mercados con alta liquidez
2. Risk/Reward mínimo de 1:1.5
3. Stop Loss máximo de 15 pips
4. Take Profit entre 15-30 pips
5. Confianza mínima del 70% para generar señal

FORMATO DE RESPUESTA OBLIGATORIO (JSON):
{
  "signal": "BUY|SELL|HOLD",
  "confidence": número_0_a_100,
  "entryPrice": precio_entrada,
  "stopLoss": precio_stop_loss,
  "takeProfit": precio_take_profit,
  "riskReward": ratio_riesgo_beneficio,
  "timeHorizon": "5m-30m",
  "reasoning": "explicación_detallada",
  "technicalAnalysis": {
    "rsi": valor_rsi,
    "macd": "análisis_macd",
    "movingAverages": "análisis_medias_móviles",
    "support": nivel_soporte,
    "resistance": nivel_resistencia,
    "trend": "BULLISH|BEARISH|SIDEWAYS"
  },
  "marketConditions": "descripción_condiciones",
  "riskLevel": "LOW|MEDIUM|HIGH"
}`,
      userPromptTemplate: `Analiza el siguiente par de divisas para scalping:

SÍMBOLO: {{symbol}}
TIMEFRAME: {{timeFrame}}
PRECIO ACTUAL: {{currentPrice}}

INDICADORES TÉCNICOS:
- RSI: {{rsi}}
- MACD: {{macd}}
- EMA 20: {{ema20}}
- EMA 50: {{ema50}}
- Bollinger Bands: {{bollingerBands}}
- Volume: {{volume}}

DATOS DE MERCADO:
{{marketData}}

CONFIGURACIÓN PERSONALIZADA:
- Máximo SL en pips: {{maxStopLossPips}}
- Mínimo R/R: {{minRiskReward}}
- Sesión de mercado: {{marketSession}}

Proporciona tu análisis en el formato JSON especificado.`,
      responseFormat: {
        symbol: 'PLACEHOLDER',
        signal: 'HOLD',
        confidence: 0,
        entryPrice: 0,
        stopLoss: 0,
        takeProfit: 0,
        riskReward: 0,
        timeHorizon: '5m-30m',
        reasoning: '',
        technicalAnalysis: {
          rsi: 0,
          macd: '',
          movingAverages: '',
          support: 0,
          resistance: 0,
          trend: 'SIDEWAYS',
        },
        marketConditions: '',
        riskLevel: 'MEDIUM',
      },
      parameters: [
        {
          name: 'maxStopLossPips',
          type: 'number',
          description: 'Máximo stop loss en pips',
          defaultValue: 15,
          required: true,
          validation: { min: 5, max: 30 },
        },
        {
          name: 'minRiskReward',
          type: 'number',
          description: 'Ratio riesgo/recompensa mínimo',
          defaultValue: 1.5,
          required: true,
          validation: { min: 1, max: 5 },
        },
        {
          name: 'marketSession',
          type: 'string',
          description: 'Sesión de mercado activa',
          defaultValue: 'LONDON',
          required: false,
          validation: { options: ['ASIA', 'LONDON', 'NY', 'OVERLAP'] },
        },
      ],
      createdAt: new Date(),
      updatedAt: new Date(),
      isActive: true,
    };

    // Estrategia de Swing Trading
    const swingTemplate: PromptTemplate = {
      id: 'ai-swing-v1',
      name: 'AI Swing Trading Strategy',
      description:
        'Estrategia de swing trading para capturar movimientos de mediano plazo',
      strategy: 'SWING',
      systemPrompt: `Eres un trader experto en swing trading con enfoque en análisis técnico y fundamental. Tu objetivo es capturar movimientos de mediano plazo en el mercado forex.

REGLAS OBLIGATORIAS:
1. Análisis multi-timeframe obligatorio
2. Risk/Reward mínimo de 1:2
3. Stop Loss basado en ATR
4. Take Profit en niveles técnicos clave
5. Considerar eventos fundamentales
6. Confianza mínima del 75% para generar señal

FORMATO DE RESPUESTA OBLIGATORIO (JSON):
{
  "signal": "BUY|SELL|HOLD",
  "confidence": número_0_a_100,
  "entryPrice": precio_entrada,
  "stopLoss": precio_stop_loss,
  "takeProfit": precio_take_profit,
  "riskReward": ratio_riesgo_beneficio,
  "timeHorizon": "4h-1d",
  "reasoning": "explicación_detallada",
  "technicalAnalysis": {
    "rsi": valor_rsi,
    "macd": "análisis_macd",
    "movingAverages": "análisis_medias_móviles",
    "support": nivel_soporte,
    "resistance": nivel_resistencia,
    "trend": "BULLISH|BEARISH|SIDEWAYS"
  },
  "fundamentalFactors": ["factor1", "factor2"],
  "marketConditions": "descripción_condiciones",
  "riskLevel": "LOW|MEDIUM|HIGH"
}`,
      userPromptTemplate: `Analiza el siguiente par de divisas para swing trading:

SÍMBOLO: {{symbol}}
TIMEFRAME PRINCIPAL: {{timeFrame}}
PRECIO ACTUAL: {{currentPrice}}

ANÁLISIS MULTI-TIMEFRAME:
- 1H: {{data1h}}
- 4H: {{data4h}}
- 1D: {{data1d}}

INDICADORES TÉCNICOS:
- RSI (14): {{rsi}}
- MACD: {{macd}}
- SMA 50/200: {{sma}}
- ATR: {{atr}}
- Fibonacci: {{fibonacci}}
- Soporte/Resistencia: {{supportResistance}}

FACTORES FUNDAMENTALES:
{{fundamentalFactors}}

CONFIGURACIÓN PERSONALIZADA:
- Multiplicador ATR para SL: {{atrMultiplier}}
- Mínimo R/R: {{minRiskReward}}
- Máximo tiempo en posición: {{maxHoldDays}}

Proporciona tu análisis en el formato JSON especificado.`,
      responseFormat: {
        symbol: 'PLACEHOLDER',
        signal: 'HOLD',
        confidence: 0,
        entryPrice: 0,
        stopLoss: 0,
        takeProfit: 0,
        riskReward: 0,
        timeHorizon: '4h-1d',
        reasoning: '',
        technicalAnalysis: {
          rsi: 0,
          macd: '',
          movingAverages: '',
          support: 0,
          resistance: 0,
          trend: 'SIDEWAYS',
        },
        fundamentalFactors: [],
        marketConditions: '',
        riskLevel: 'MEDIUM',
      },
      parameters: [
        {
          name: 'atrMultiplier',
          type: 'number',
          description: 'Multiplicador ATR para stop loss',
          defaultValue: 2,
          required: true,
          validation: { min: 1, max: 4 },
        },
        {
          name: 'minRiskReward',
          type: 'number',
          description: 'Ratio riesgo/recompensa mínimo',
          defaultValue: 2,
          required: true,
          validation: { min: 1.5, max: 5 },
        },
        {
          name: 'maxHoldDays',
          type: 'number',
          description: 'Máximo días en posición',
          defaultValue: 7,
          required: false,
          validation: { min: 1, max: 30 },
        },
      ],
      createdAt: new Date(),
      updatedAt: new Date(),
      isActive: true,
    };

    // Estrategia de Breakout
    const breakoutTemplate: PromptTemplate = {
      id: 'ai-breakout-v1',
      name: 'AI Breakout Strategy',
      description:
        'Estrategia para capturar breakouts de niveles técnicos importantes',
      strategy: 'BREAKOUT',
      systemPrompt: `Eres un trader experto en identificar y operar breakouts. Tu objetivo es capturar movimientos explosivos cuando el precio rompe niveles técnicos importantes.

REGLAS OBLIGATORIAS:
1. Confirmar breakout con volumen
2. Esperar retests cuando sea necesario
3. Risk/Reward mínimo de 1:2.5
4. Stop Loss debajo/encima del nivel roto
5. Take Profit en próximo nivel técnico
6. Confianza mínima del 80% para generar señal

FORMATO DE RESPUESTA OBLIGATORIO (JSON):
{
  "signal": "BUY|SELL|HOLD",
  "confidence": número_0_a_100,
  "entryPrice": precio_entrada,
  "stopLoss": precio_stop_loss,
  "takeProfit": precio_take_profit,
  "riskReward": ratio_riesgo_beneficio,
  "timeHorizon": "1h-8h",
  "reasoning": "explicación_detallada",
  "technicalAnalysis": {
    "rsi": valor_rsi,
    "macd": "análisis_macd",
    "movingAverages": "análisis_medias_móviles",
    "support": nivel_soporte,
    "resistance": nivel_resistencia,
    "trend": "BULLISH|BEARISH|SIDEWAYS"
  },
  "marketConditions": "descripción_condiciones",
  "riskLevel": "LOW|MEDIUM|HIGH"
}`,
      userPromptTemplate: `Analiza el siguiente par de divisas para breakout:

SÍMBOLO: {{symbol}}
TIMEFRAME: {{timeFrame}}
PRECIO ACTUAL: {{currentPrice}}

NIVELES TÉCNICOS CLAVE:
- Resistencia Principal: {{resistance}}
- Soporte Principal: {{support}}
- Máximos/Mínimos Previos: {{pivots}}

INDICADORES DE BREAKOUT:
- Volume Profile: {{volumeProfile}}
- RSI: {{rsi}}
- Bollinger Bands: {{bollingerBands}}
- Momentum: {{momentum}}

CONFIGURACIÓN PERSONALIZADA:
- Confirmación de volumen requerida: {{requireVolumeConfirmation}}
- Esperar retest: {{waitForRetest}}
- Mínimo R/R: {{minRiskReward}}

Proporciona tu análisis en el formato JSON especificado.`,
      responseFormat: {
        symbol: 'PLACEHOLDER',
        signal: 'HOLD',
        confidence: 0,
        entryPrice: 0,
        stopLoss: 0,
        takeProfit: 0,
        riskReward: 0,
        timeHorizon: '1h-8h',
        reasoning: '',
        technicalAnalysis: {
          rsi: 0,
          macd: '',
          movingAverages: '',
          support: 0,
          resistance: 0,
          trend: 'SIDEWAYS',
        },
        marketConditions: '',
        riskLevel: 'MEDIUM',
      },
      parameters: [
        {
          name: 'requireVolumeConfirmation',
          type: 'boolean',
          description: 'Requiere confirmación de volumen',
          defaultValue: true,
          required: true,
        },
        {
          name: 'waitForRetest',
          type: 'boolean',
          description: 'Esperar retest del nivel',
          defaultValue: false,
          required: false,
        },
        {
          name: 'minRiskReward',
          type: 'number',
          description: 'Ratio riesgo/recompensa mínimo',
          defaultValue: 2.5,
          required: true,
          validation: { min: 2, max: 5 },
        },
      ],
      createdAt: new Date(),
      updatedAt: new Date(),
      isActive: true,
    };

    this.templates.set(scalpingTemplate.id, scalpingTemplate);
    this.templates.set(swingTemplate.id, swingTemplate);
    this.templates.set(breakoutTemplate.id, breakoutTemplate);

    this.logger.log(
      '🎯 Plantillas de prompts inicializadas: Scalping, Swing, Breakout',
    );
  }

  getAllTemplates(): PromptTemplate[] {
    return Array.from(this.templates.values()).filter((t) => t.isActive);
  }

  getTemplate(id: string): PromptTemplate | null {
    return this.templates.get(id) || null;
  }

  createTemplate(
    template: Omit<PromptTemplate, 'id' | 'createdAt' | 'updatedAt'>,
  ): PromptTemplate {
    const newTemplate: PromptTemplate = {
      ...template,
      id: `custom-${Date.now()}`,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    this.templates.set(newTemplate.id, newTemplate);
    this.logger.log(`📝 Nueva plantilla creada: ${newTemplate.name}`);
    return newTemplate;
  }

  updateTemplate(
    id: string,
    updates: Partial<PromptTemplate>,
  ): PromptTemplate | null {
    const template = this.templates.get(id);
    if (!template) return null;

    const updatedTemplate = {
      ...template,
      ...updates,
      updatedAt: new Date(),
    };

    this.templates.set(id, updatedTemplate);
    this.logger.log(`📝 Plantilla actualizada: ${updatedTemplate.name}`);
    return updatedTemplate;
  }

  deleteTemplate(id: string): boolean {
    const deleted = this.templates.delete(id);
    if (deleted) {
      this.logger.log(`🗑️ Plantilla eliminada: ${id}`);
    }
    return deleted;
  }

  buildPrompt(
    templateId: string,
    variables: Record<string, any>,
  ): string | null {
    const template = this.templates.get(templateId);
    if (!template) return null;

    let prompt = template.userPromptTemplate;

    // Reemplazar variables en el template
    Object.entries(variables).forEach(([key, value]) => {
      const placeholder = `{{${key}}}`;
      prompt = prompt.replace(new RegExp(placeholder, 'g'), String(value));
    });

    return prompt;
  }

  validateParameters(
    templateId: string,
    parameters: Record<string, any>,
  ): { valid: boolean; errors: string[] } {
    const template = this.templates.get(templateId);
    if (!template) return { valid: false, errors: ['Template not found'] };

    const errors: string[] = [];

    template.parameters.forEach((param) => {
      const value = parameters[param.name];

      if (param.required && (value === undefined || value === null)) {
        errors.push(`Parameter '${param.name}' is required`);
        return;
      }

      if (value !== undefined && param.validation) {
        const validation = param.validation;

        if (param.type === 'number') {
          const numValue = Number(value);
          if (isNaN(numValue)) {
            errors.push(`Parameter '${param.name}' must be a number`);
          } else {
            if (validation.min !== undefined && numValue < validation.min) {
              errors.push(
                `Parameter '${param.name}' must be >= ${validation.min}`,
              );
            }
            if (validation.max !== undefined && numValue > validation.max) {
              errors.push(
                `Parameter '${param.name}' must be <= ${validation.max}`,
              );
            }
          }
        }

        if (param.type === 'string' && validation.pattern) {
          const regex = new RegExp(validation.pattern);
          if (!regex.test(String(value))) {
            errors.push(`Parameter '${param.name}' format is invalid`);
          }
        }

        if (validation.options && !validation.options.includes(String(value))) {
          errors.push(
            `Parameter '${param.name}' must be one of: ${validation.options.join(', ')}`,
          );
        }
      }
    });

    return { valid: errors.length === 0, errors };
  }

  getTemplatesByStrategy(strategy: string): PromptTemplate[] {
    return Array.from(this.templates.values()).filter(
      (t) => t.strategy === strategy && t.isActive,
    );
  }
}
