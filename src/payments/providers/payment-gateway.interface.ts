export interface GatewayInitiateInput {
  orderId: number;
  amountToman: number;
  description: string;
  callbackUrl: string;
  mobile?: string;
}

export interface GatewayInitiateResult {
  authority: string;
  redirectUrl: string;
  gatewayCode?: string;
  rawResponse?: Record<string, unknown>;
}

export interface GatewayVerifyInput {
  authority: string;
  amountToman: number;
}

export interface GatewayVerifyResult {
  verified: boolean;
  refId?: string;
  cardPan?: string;
  gatewayCode?: string;
  failureReason?: string;
  rawResponse?: Record<string, unknown>;
}

export interface PaymentGatewayProvider {
  readonly name: string;
  initiatePayment(input: GatewayInitiateInput): Promise<GatewayInitiateResult>;
  verifyPayment(input: GatewayVerifyInput): Promise<GatewayVerifyResult>;
}
