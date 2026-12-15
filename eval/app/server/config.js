// Configuration is read once, at startup.

const DEV_ONLY_SECRET = 'dev-only-secret';

function secret(name) {
  const value = process.env[name];
  if (value) return value;
  if (process.env.NODE_ENV === 'production') {
    throw new Error(`${name} must be set in production`);
  }
  return DEV_ONLY_SECRET;
}

export function loadConfig() {
  return {
    port: Number(process.env.PORT) || 3000,
    mailWebhookSecret: secret('MAIL_WEBHOOK_SECRET'),
    paymentsWebhookSecret: secret('PAYMENTS_WEBHOOK_SECRET'),
  };
}

export const config = loadConfig();
