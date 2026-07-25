// pm2 process definition. pm2 keeps the server running and restarts it on
// crash or VM reboot (once `pm2 startup` + `pm2 save` are configured).
const path = require('path');

module.exports = {
  apps: [
    {
      name: 'perf-analyzer',
      script: 'server/index.js',
      cwd: path.resolve(__dirname, '..'),
      instances: 1,
      autorestart: true,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
