export function parseCheckoutDomains(value: unknown, shop: string): string[] {
  const values = typeof value === 'string' ? value.split(/[\n,]+/).map(v=>v.trim()).filter(Boolean) : [];
  values.unshift(new URL(shop).origin);
  const origins = [...new Set(values.map(value=>{
    const url = new URL(value);
    if (url.protocol!=='https:' || url.username || url.password || url.hostname.includes('*') ||
      url.search || url.hash || (url.pathname!=='/' && url.pathname!=='')) throw Error('Domaine HTTPS invalide.');
    return url.origin;
  }))];
  if (origins.length>10) throw Error('Dix domaines maximum.');
  return origins;
}
