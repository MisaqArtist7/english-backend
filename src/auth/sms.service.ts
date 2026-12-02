import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Abstraction for SMS delivery.
 * In development, OTP codes are logged to the console; in production,
 * plug in the chosen SMS provider (e.g. Kavenegar) inside sendOtp().
 */
@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);

  constructor(private readonly configService: ConfigService) {}

  async sendOtp(phone: string, code: string): Promise<void> {
    const provider = this.configService.get<string>('SMS_PROVIDER', 'console');

    if (provider === 'console') {
      this.logger.log(`[SMS DEV] OTP code for ${phone}: ${code}`);
      return;
    }

    // Production SMS provider integration point (e.g. Kavenegar / MeliPayamak)
    this.logger.warn(
      `SMS provider "${provider}" is not yet configured; falling back to console log for ${phone}`,
    );
  }
}
