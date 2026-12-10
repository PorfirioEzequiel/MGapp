const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');

const API_PREFIX = '/api/local/defensa-voto';
const CASILLA_PATTERN = /^\d{4}-(?:B|C[1-9]\d*|E[1-9]\d*(?:C[1-9]\d*)?|S[1-9]\d*)$/;
const ACTA_PATTERN = /^AEC2024_CM082_(\d{4})_(B1?|C[1-9]\d*|E[1-9]\d*(?:C[1-9]\d*)?|S[1-9]\d*)\.pdf$/;
const LOOPBACK_ADDRESSES = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

function isLocalRequest(req) {
  if (!LOOPBACK_ADDRESSES.has(req.socket.remoteAddress)) return false;

  const host = req.headers.host;
  if (typeof host !== 'string' || !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::[1-9]\d{0,4})?$/i.test(host)) {
    return false;
  }

  try {
    const protocol = req.socket.encrypted ? 'https:' : 'http:';
    const expectedOrigin = new URL(`${protocol}//${host}`).origin;
    if (req.headers.origin !== undefined) {
      const origin = new URL(req.headers.origin);
      if (origin.origin !== expectedOrigin || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) {
        return false;
      }
    }
    if (req.headers.referer && new URL(req.headers.referer).origin !== expectedOrigin) {
      return false;
    }
  } catch {
    return false;
  }

  const fetchSite = req.headers['sec-fetch-site'];
  return !fetchSite || fetchSite === 'same-origin' || fetchSite === 'none';
}

function privateResponse(res) {
  // CRA may install CORS headers before this middleware. These records are same-origin only.
  res.removeHeader('Access-Control-Allow-Origin');
  res.removeHeader('Access-Control-Allow-Credentials');
  res.set({
    'Cache-Control': 'no-store',
    Pragma: 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'no-referrer',
  });
}

function failure(res, status, code, message) {
  return res.status(status).json({ code, error: message });
}

function invalidFile() {
  const error = new Error('Invalid local file');
  error.code = 'INVALID_LOCAL_FILE';
  return error;
}

async function readWithinDirectory(directory, filename) {
  const root = await fs.realpath(directory);
  const target = path.join(root, filename);
  const realTarget = await fs.realpath(target);
  const relative = path.relative(root, realTarget);
  if (!relative || relative.startsWith(`..${path.sep}`) || relative === '..' || path.isAbsolute(relative)) {
    throw invalidFile();
  }

  // A mapped filename can never introduce a directory. O_NOFOLLOW also rejects a
  // file changed to a symlink between realpath and open; reads use the same handle.
  const handle = await fs.open(target, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    if (!(await handle.stat()).isFile()) throw invalidFile();
    return await handle.readFile();
  } finally {
    await handle.close();
  }
}

async function readLocalJson(directory, filename) {
  return JSON.parse((await readWithinDirectory(directory, filename)).toString('utf8'));
}

function dataFailure(res, error) {
  if (error.code === 'ENOENT') {
    return failure(res, 404, 'LOCAL_DATA_UNAVAILABLE', 'El histórico local todavía no está disponible en esta computadora.');
  }
  if (error instanceof SyntaxError || error.code === 'INVALID_LOCAL_FILE' || error.code === 'ELOOP') {
    return failure(res, 422, 'LOCAL_DATA_INVALID', 'Los archivos del histórico local no tienen un formato válido.');
  }
  return failure(res, 500, 'LOCAL_DATA_ERROR', 'No se pudo leer el histórico local.');
}

function mount(app, { directory = path.resolve(__dirname, '../.local/defensa-voto') } = {}) {
  // This module is attached only by CRA's development setupProxy hook, never by
  // the production backend. Also fail closed when called from another context.
  if (process.env.NODE_ENV !== 'development') return false;

  app.use(API_PREFIX, async (req, res) => {
    privateResponse(res);
    if (!isLocalRequest(req)) {
      return failure(res, 403, 'LOCAL_ACCESS_ONLY', 'Este histórico solo se puede consultar desde esta computadora.');
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.set('Allow', 'GET, HEAD');
      return failure(res, 405, 'READ_ONLY', 'El histórico local solo permite consultas.');
    }

    try {
      if (req.path === '/historico' || req.path === '/historico/') {
        const history = await readLocalJson(directory, 'historico.json');
        return res.json(history);
      }

      if (req.path.startsWith('/actas/')) {
        const casillaId = req.path.slice('/actas/'.length);
        if (!CASILLA_PATTERN.test(casillaId)) {
          return failure(res, 400, 'INVALID_CASILLA', 'La clave de casilla no es válida.');
        }

        const manifest = await readLocalJson(directory, 'manifest.json');
        if (!manifest || typeof manifest.actasDirectory !== 'string' || !path.isAbsolute(manifest.actasDirectory)
          || !manifest.actas || typeof manifest.actas !== 'object' || Array.isArray(manifest.actas)) {
          throw invalidFile();
        }
        if (!Object.hasOwn(manifest.actas, casillaId)) {
          return failure(res, 404, 'ACTA_NOT_FOUND', 'No hay un acta local vinculada a esta casilla.');
        }

        const filename = manifest.actas[casillaId];
        const match = typeof filename === 'string' && filename.match(ACTA_PATTERN);
        if (!match || `${match[1]}-${match[2] === 'B1' ? 'B' : match[2]}` !== casillaId) {
          throw invalidFile();
        }

        let pdf;
        try {
          pdf = await readWithinDirectory(manifest.actasDirectory, filename);
        } catch {
          return failure(res, 404, 'ACTA_UNAVAILABLE', 'El acta vinculada no está disponible en esta computadora.');
        }
        res.set('Content-Disposition', `inline; filename="${filename}"`);
        res.type('application/pdf');
        return res.send(pdf);
      }

      return failure(res, 404, 'LOCAL_ROUTE_NOT_FOUND', 'La consulta local solicitada no existe.');
    } catch (error) {
      return dataFailure(res, error);
    }
  });
  return true;
}

module.exports = { mount };
