const path = require('path');
const { defineConfig } = require('vite');
const backend = process.env.API_PROXY_TARGET || `http://localhost:${process.env.PORT || 3012}`;

module.exports = defineConfig({
  root: path.resolve(__dirname, 'client'),
  publicDir: false,
  server: {
    proxy: {
      '/api': backend,
      '/images': backend,
      '/css': backend
    }
  },
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: true
  }
});
