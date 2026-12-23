import tls from 'node:tls';

let isReady = false;

/** Accepts certificates installed in the operating system, as content filters need. */
export function useSystemCertificates(): void {
  if (isReady) return;
  isReady = true;
  tls.setDefaultCACertificates([...new Set([...tls.getCACertificates('default'), ...tls.getCACertificates('system')])]);
}
