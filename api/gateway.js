/*
 * Vercel serverless entry point for the production (正式版) app.
 *
 * vercel.json rewrites /api/* requests to /api/gateway?__path=<original path>.
 * This file restores the original URL and delegates to the handler exported by
 * server.js, which syncs the JSON data files with a private Vercel Blob store
 * when running on Vercel.
 */
const os = require('os');
const path = require('path');

process.env.LUCKY_DRAW_DATA_DIR = path.join(os.tmpdir(), 'lucky-draw-data');

const handler = require('../server');

module.exports = async function gateway(req, res) {
  try {
    const urlObj = new URL(req.url, 'http://localhost');
    if (urlObj.pathname === '/api/gateway') {
      const rest = urlObj.searchParams.get('__path') || '';
      urlObj.searchParams.delete('__path');
      const qs = urlObj.searchParams.toString();
      req.url = `/api/${rest}${qs ? `?${qs}` : ''}`;
    }
  } catch (_) {
    // Keep original req.url
  }
  return handler(req, res);
};
