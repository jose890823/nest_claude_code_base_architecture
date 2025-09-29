export interface PromptTemplate {
  id: string;
  name: string;
  description: string;
  strategy: string;
  systemPrompt: string;
  userPromptTemplate: string;
  responseFormat: TradingSignalFormat;
  parameters: PromptParameter[];
  createdAt: Date;
  updatedAt: Date;
  isActive: boolean;
}

export interface PromptParameter {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'array';
  description: string;
  defaultValue: any;
  required: boolean;
  validation?: {
    min?: number;
    max?: number;
    pattern?: string;
    options?: string[];
  };
}

export interface TradingSignalFormat {
  symbol: string;
  signal: 'BUY' | 'SELL' | 'HOLD';
  confidence: number; // 0-100
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  riskReward: number;
  timeHorizon: string;
  reasoning: string;
  technicalAnalysis: {
    rsi: number;
    macd: string;
    movingAverages: string;
    support: number;
    resistance: number;
    trend: string;
  };
  fundamentalFactors?: string[];
  marketConditions: string;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  positionSize?: number;
  maxLoss?: number;
  expectedGain?: number;
}

export interface ClaudePromptInput {
  templateId: string;
  symbol: string;
  timeFrame: string;
  marketData: any;
  technicalIndicators: any;
  customParameters?: Record<string, any>;
}

export interface ClaudeResponse {
  success: boolean;
  signal: TradingSignalFormat;
  rawResponse: string;
  promptUsed: string;
  timestamp: string;
  executionTime: number;
}

export interface TradingUpdate {
  type:
    | 'SL_HIT'
    | 'TP_HIT'
    | 'SL_MODIFIED'
    | 'TP_MODIFIED'
    | 'TRAILING_STOP'
    | 'BREAKEVEN'
    | 'POSITION_OPENED'
    | 'POSITION_CLOSED';
  symbol: string;
  originalSignal: TradingSignalFormat;
  currentPrice: number;
  timestamp: string;
  details: {
    oldValue?: number;
    newValue?: number;
    reason?: string;
    pnl?: number;
    percentage?: number;
  };
}
