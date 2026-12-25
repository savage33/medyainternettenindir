import dns from 'node:dns/promises';
import net from 'node:net';

export const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata.goog',
]);

const BLOCKED_SUFFIXES = ['.local', '.internal', '.localhost', '.home.arpa'];

export interface UrlValidationResult {
  ok: boolean;
  url?: URL;
  error?: string;
}

export function isPrivateOrBlockedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');

  // Handle IPv4-mapped IPv6 addresses such as ::ffff:127.0.0.1
  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice(7);
    if (net.isIPv4(mapped)) {
      return isPrivateOrBlockedIpv4(mapped);
    }
    const hexParts = mapped.split(':');
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
        const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isPrivateOrBlockedIpv4(ipv4);
      }
    }
    return true;
  }

  if (net.isIPv4(ip)) {
    return isPrivateOrBlockedIpv4(ip);
  }

  if (net.isIPv6(ip)) {
    return isPrivateOrBlockedIpv6(ip);
  }

  // Reject unrecognized formats defensively
  return true;
}

function isPrivateOrBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) {
    return true;
  }
  const [a, b] = parts;

  // 0.0.0.0/8 (unspecified / this network)
  if (a === 0) return true;
  // 10.0.0.0/8 (private)
  if (a === 10) return true;
  // 100.64.0.0/10 (CGNAT)
  if (a === 100 && b >= 64 && b <= 127) return true;
  // 127.0.0.0/8 (loopback)
  if (a === 127) return true;
  // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 169 && b === 254) return true;
  // 172.16.0.0/12 (private)
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.0.0.0/24 (IETF protocol)
  if (a === 192 && b === 0 && parts[2] === 0) return true;
  // 192.168.0.0/16 (private)
  if (a === 192 && b === 168) return true;
  // 198.18.0.0/15 (benchmark)
  if (a === 198 && (b === 18 || b === 19)) return true;
  // 224.0.0.0/4 (multicast) & 240.0.0.0/4 (reserved)
  if (a >= 224) return true;

  return false;
}

function isPrivateOrBlockedIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::' || normalized === '::1') return true;
  // Link-local fe80::/10
  if (/^fe[89ab]/.test(normalized)) return true;
  // Unique local fc00::/7
  if (/^f[cd]/.test(normalized)) return true;
  // Multicast ff00::/8
  if (normalized.startsWith('ff')) return true;
  // Documentation 2001:db8::/32
  if (normalized.startsWith('2001:db8:')) return true;
  return false;
}

export function validateExternalUrlSyntax(rawInput: string): UrlValidationResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Lütfen geçerli bir internet adresi girin.' };
  }
  if (trimmed.length > 2048) {
    return { ok: false, error: 'Girilen adres çok uzun (en fazla 2048 karakter).' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Geçersiz adres formatı. Adres https:// veya http:// ile başlamalıdır.' };
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    return { ok: false, error: 'Yalnızca http:// ve https:// protokolleri desteklenir.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Kullanıcı adı veya parola içeren adreslere izin verilmez.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) {
    return { ok: false, error: 'Adres içinde geçerli bir alan adı bulunamadı.' };
  }

  if (BLOCKED_HOSTNAMES.has(host) || BLOCKED_SUFFIXES.some((s) => host.endsWith(s))) {
    return { ok: false, error: 'Yerel ağ veya sistem adreslerine erişim güvenlik nedeniyle engellenir.' };
  }

  if (net.isIP(host) && isPrivateOrBlockedIp(host)) {
    return { ok: false, error: 'Özel veya yerel IP adreslerine erişim güvenlik nedeniyle engellenir.' };
  }

  return { ok: true, url: parsed };
}

export async function validateExternalUrlWithDns(rawInput: string): Promise<UrlValidationResult> {
  const syntax = validateExternalUrlSyntax(rawInput);
  if (!syntax.ok || !syntax.url) {
    return syntax;
  }

  const host = syntax.url.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) {
    if (isPrivateOrBlockedIp(host)) {
      return { ok: false, error: 'Özel veya yerel IP adreslerine erişim güvenlik nedeniyle engellenir.' };
    }
    return syntax;
  }

  try {
    const records = await dns.lookup(host, { all: true, verbatim: true });
    if (!records.length) {
      return { ok: false, error: 'Alan adı çözümlenemedi. Lütfen adresi kontrol edin.' };
    }
    for (const record of records) {
      if (isPrivateOrBlockedIp(record.address)) {
        return { ok: false, error: 'Bu adres özel bir ağa yönlendiği için güvenlik nedeniyle engellendi.' };
      }
    }
    return syntax;
  } catch {
    return { ok: false, error: 'Sunucu adresine ulaşılamadı veya alan adı bulunamadı.' };
  }
}

export function sanitizeFilename(rawName: string, fallback = 'medya-dosyasi'): string {
  const cleaned = rawName
    .replace(/[\r\n\t\0-\x1f\x7f]+/g, ' ')
    .replace(/\.{2,}[\\/]+/g, '')
    .replace(/[<>:"/\\|?*]+/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/\.{2,}/g, '.')
    .replace(/-{2,}/g, '-')
    .trim()
    .replace(/^[.\-\s]+|[.\-\s]+$/g, '');

  if (!cleaned) return fallback;
  return cleaned.length > 120 ? cleaned.slice(0, 120).trim() : cleaned;
}

export function buildContentDisposition(filename: string): string {
  const safe = sanitizeFilename(filename);
  const asciiFallback = safe
    .normalize('NFKD')
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/["\\]/g, '');
  const encoded = encodeURIComponent(safe);
  return `attachment; filename="${asciiFallback || 'medya-dosyasi'}"; filename*=UTF-8''${encoded}`;
}
