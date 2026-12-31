import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  GatewayInitiateInput,
  GatewayInitiateResult,
  GatewayVerifyInput,
  GatewayVerifyResult,
  PaymentGatewayProvider,
} from './payment-gateway.interface.js';

interface ZarinpalRequestResponse {
  data?: {
    code?: number;
    authority?: string;
    message?: string;
  };
  errors?: {
    code?: number;
    message?: string;
  };
}

interface ZarinpalVerifyResponse {
  data?: {
    code?: number;
    ref_id?: number | string;
    card_pan?: string;
    message?: string;
  };
  errors?: {
    code?: number;
    message?: string;
  };
}

/**
 * Iranian Zarinpal v4 Payment Gateway Adapter.
 * Vocalin stores monetary amounts as integer Toman; Zarinpal v4 expects Rial
 * (amountToman * 10), so conversion is centralized here.
 */
@Injectable()
export class ZarinpalGatewayProvider implements PaymentGatewayProvider {
  readonly name = 'zarinpal';

  constructor(private readonly configService: ConfigService) {}

  private getConfig() {
    const merchantId = this.configService
      .get<string>('ZARINPAL_MERCHANT_ID')
      ?.trim();
    const isSandbox =
      this.configService.get<string>('ZARINPAL_SANDBOX') === 'true';

    if (!merchantId) {
      throw new ServiceUnavailableException(
        'درگاه پرداخت آنلاین زرین‌پال پیکربندی نشده است (ZARINPAL_MERCHANT_ID). لطفاً از روش کارت‌به‌کارت استفاده کنید یا تنظیمات درگاه را تکمیل نمایید.',
      );
    }

    const baseUrl = isSandbox
      ? 'https://sandbox.zarinpal.com/pg/v4/payment'
      : 'https://api.zarinpal.com/pg/v4/payment';
    const startPayBase = isSandbox
      ? 'https://sandbox.zarinpal.com/pg/StartPay'
      : 'https://www.zarinpal.com/pg/StartPay';

    return { merchantId, baseUrl, startPayBase };
  }

  async initiatePayment(
    input: GatewayInitiateInput,
  ): Promise<GatewayInitiateResult> {
    const { merchantId, baseUrl, startPayBase } = this.getConfig();
    const amountRial = input.amountToman * 10;

    const response = await fetch(`${baseUrl}/request.json`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        merchant_id: merchantId,
        amount: amountRial,
        description: input.description,
        callback_url: input.callbackUrl,
        ...(input.mobile ? { metadata: { mobile: input.mobile } } : {}),
      }),
    });

    const payload = (await response.json()) as ZarinpalRequestResponse;
    const code = payload.data?.code;
    const authority = payload.data?.authority;

    if (!response.ok || code !== 100 || !authority) {
      throw new ServiceUnavailableException(
        payload.errors?.message ||
          payload.data?.message ||
          'خطا در اتصال به درگاه پرداخت زرین‌پال',
      );
    }

    return {
      authority,
      redirectUrl: `${startPayBase}/${authority}`,
      gatewayCode: String(code),
      rawResponse: payload as unknown as Record<string, unknown>,
    };
  }

  async verifyPayment(input: GatewayVerifyInput): Promise<GatewayVerifyResult> {
    const { merchantId, baseUrl } = this.getConfig();
    const amountRial = input.amountToman * 10;

    const response = await fetch(`${baseUrl}/verify.json`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        merchant_id: merchantId,
        amount: amountRial,
        authority: input.authority,
      }),
    });

    const payload = (await response.json()) as ZarinpalVerifyResponse;
    const code = payload.data?.code;

    // Zarinpal returns 100 for newly verified, 101 for already verified
    if (response.ok && (code === 100 || code === 101)) {
      return {
        verified: true,
        refId:
          payload.data?.ref_id !== undefined
            ? String(payload.data.ref_id)
            : undefined,
        cardPan: payload.data?.card_pan,
        gatewayCode: String(code),
        rawResponse: payload as unknown as Record<string, unknown>,
      };
    }

    return {
      verified: false,
      gatewayCode:
        code !== undefined
          ? String(code)
          : payload.errors?.code !== undefined
            ? String(payload.errors.code)
            : undefined,
      failureReason:
        payload.errors?.message ||
        payload.data?.message ||
        'تراکنش توسط درگاه بانکی تایید نشد',
      rawResponse: payload as unknown as Record<string, unknown>,
    };
  }
}
