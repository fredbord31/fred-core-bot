const webBase = () => process.env.BOT_WEB_URL || process.env.VIBEKIT_APP_URL || 'https://fred-core-bot.vibekit.page';

export function webUrl(pathname) {
  return new URL(pathname, webBase()).toString();
}
