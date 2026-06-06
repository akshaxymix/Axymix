module.exports = {
  apps: [
    {
      name: 'gateway',
      script: 'src/app.js',
      cwd: './services/gateway',
      instances: 2,
      exec_mode: 'cluster',
      wait_ready: true,
      listen_timeout: 10000,
      kill_timeout: 5000,
      env: { NODE_ENV: 'production' },
      env_development: { NODE_ENV: 'development' },
    },
    {
      name: 'logistics-service',
      script: 'src/app.js',
      cwd: './services/logistics-service',
      instances: 1,
      exec_mode: 'cluster',
      wait_ready: true,
      listen_timeout: 10000,
      kill_timeout: 5000,
      env: { NODE_ENV: 'production' },
      env_development: { NODE_ENV: 'development' },
    },
  ],
};
