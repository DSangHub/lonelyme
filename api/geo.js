// GET /api/geo -> { "country": "FR" }
// Vercel adds the visitor's country (from their IP address) to every request.
// No browser location permission is needed, and nothing is stored.

export const config = { runtime: 'edge' };

export default function handler(req) {
  const raw = req.headers.get('x-vercel-ip-country') || '';
  const country = /^[A-Z]{2}$/.test(raw) ? raw : null;
  return new Response(JSON.stringify({ country }), {
    headers: {
      'content-type': 'application/json',
      'cache-control': 'private, no-store',
    },
  });
}
