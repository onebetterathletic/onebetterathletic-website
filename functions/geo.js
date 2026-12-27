// Tells the home page which country the visitor is browsing from (their VPN's
// country if they use one), so it can show prices in their currency.
export function onRequestGet({ request }) {
  const country = (request.cf && request.cf.country) || '';
  return new Response(JSON.stringify({ country }), {
    headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' },
  });
}
