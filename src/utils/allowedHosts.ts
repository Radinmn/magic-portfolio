/**
 * Sites the link preview routes (/api/og/fetch and /api/og/proxy) may load from.
 *
 * Nothing on the site uses those routes yet, so the list is empty. Without a list, anyone could
 * send any web page or file through this domain. Add a host name here if you start using OgCard.
 */
const allowedHosts: string[] = [];

export function isAllowedHost(address: string) {
  try {
    const { protocol, hostname } = new URL(address);
    return protocol === "https:" && allowedHosts.includes(hostname);
  } catch {
    return false;
  }
}
