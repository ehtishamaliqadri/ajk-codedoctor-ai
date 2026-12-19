/**
 * AJK CodeDoctor AI — PM2 Ecosystem Configuration Example
 * Usage: pm2 start deploy/ecosystem.config.cjs --env production
 * Note: Keep web server at instances: 1 when using embedded SQLite + in-process monitor worker.
 * If running the monitor worker as a separate PM2 process, set MONITOR_WORKER_ENABLED="false" on web.
 */
module.exports = {
  apps: [
    {
      name: 'ajk-codedoctor-web',
      script: 'npx',
      args: 'tsx server.ts',
      cwd: '/var/www/ajk-codedoctor-ai',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_restarts: 10,
      max_memory_restart: '768M',
      env_production: {
        NODE_ENV: 'production',
        HOST: '127.0.0.1',
        PORT: 3000,
        MONITOR_WORKER_ENABLED: 'false',
      },
    },
    {
      name: 'ajk-codedoctor-monitor',
      script: 'npx',
      args: 'tsx scripts/run-monitor-worker.ts --poll-ms=60000',
      cwd: '/var/www/ajk-codedoctor-ai',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_restarts: 10,
      max_memory_restart: '512M',
      env_production: {
        NODE_ENV: 'production',
      },
    },
  ],
};
