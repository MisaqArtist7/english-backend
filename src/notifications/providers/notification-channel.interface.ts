import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface ChannelDispatchPayload {
  recipient: string;
  title: string;
  body: string;
}

export interface NotificationChannelProvider {
  readonly channel: 'sms' | 'email';
  send(payload: ChannelDispatchPayload): Promise<void>;
}

/**
 * Iranian SMS notification channel (Kavenegar / MeliPayamak pluggable adapter).
 */
@Injectable()
export class IranianSmsChannelProvider implements NotificationChannelProvider {
  readonly channel = 'sms' as const;
  private readonly logger = new Logger(IranianSmsChannelProvider.name);

  constructor(private readonly configService: ConfigService) {}

  async send(payload: ChannelDispatchPayload): Promise<void> {
    const provider = this.configService.get<string>('SMS_PROVIDER', 'console');
    if (provider === 'console') {
      this.logger.log(
        `[SMS DEV] To ${payload.recipient}: ${payload.title} — ${payload.body}`,
      );
      return;
    }

    this.logger.warn(
      `SMS provider "${provider}" is not yet configured for notifications; skipped remote dispatch to ${payload.recipient}`,
    );
  }
}

@Injectable()
export class EmailChannelProvider implements NotificationChannelProvider {
  readonly channel = 'email' as const;
  private readonly logger = new Logger(EmailChannelProvider.name);

  constructor(private readonly configService: ConfigService) {}

  async send(payload: ChannelDispatchPayload): Promise<void> {
    const provider = this.configService.get<string>(
      'EMAIL_PROVIDER',
      'console',
    );
    if (provider === 'console') {
      this.logger.log(
        `[EMAIL DEV] To ${payload.recipient}: ${payload.title} — ${payload.body}`,
      );
      return;
    }

    this.logger.warn(
      `Email provider "${provider}" is not yet configured; skipped remote dispatch to ${payload.recipient}`,
    );
  }
}
