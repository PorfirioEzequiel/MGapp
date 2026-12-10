const path = require('path');

module.exports = function setupProxy(app) {
  if (process.env.NODE_ENV === 'development') {
    const { mount } = require('../scripts/defensa-voto-local-server.cjs');
    mount(app, { directory: path.resolve(__dirname, '../.local/defensa-voto') });
  }
};
