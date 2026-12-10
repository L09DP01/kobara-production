export function publicSeoOrigin(host: string | null) {
  const hostname = host?.toLowerCase().split(':')[0];
  if (hostname === 'docs.kobara.app' || hostname === 'docs.localhost') return 'https://docs.kobara.app';
  if (hostname === 'help.kobara.app' || hostname === 'help.localhost') return 'https://help.kobara.app';
  if (!hostname || ['kobara.app', 'www.kobara.app', 'localhost', '127.0.0.1'].includes(hostname)) return 'https://kobara.app';
  return null;
}
