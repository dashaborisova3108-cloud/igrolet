// The transport is a stable team-owned HTTPS domain, never a Vite LAN address.
export function releaseUrl(value: string | undefined): string | null {
  try {
    const url = new URL(value?.trim() ?? '');
    const host = url.hostname;
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
        url.pathname !== '/' || url.search || url.hash ||
        !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/u.test(host) ||
        /\.(?:local|lan|localhost|test|invalid|example|internal|onion)$/u.test(host) ||
        /^(?:\d{1,3}[-.]){3}\d{1,3}\.(?:sslip\.io|nip\.io)$/u.test(host) &&
          /^(?:127|10|192[-.]168|172[-.](?:1[6-9]|2\d|3[01]))[-.]/u.test(host)) {
      return null;
    }
    return url.href;
  } catch {
    return null;
  }
}

export function shouldLoad(candidate: string, appUrl: string): boolean {
  try {
    const target = new URL(candidate);
    return target.protocol === 'https:' && !target.username && !target.password &&
      target.origin === new URL(appUrl).origin;
  } catch {
    return false;
  }
}
