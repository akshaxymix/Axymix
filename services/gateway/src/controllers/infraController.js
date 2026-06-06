const os = require('os');
const Docker = require('dockerode');
const { audit } = require('../utils/audit');
const logger = require('../utils/logger');
const { client: redis } = require('../utils/redis');

let docker;
try { docker = new Docker({ socketPath: '/var/run/docker.sock' }); } catch { docker = null; }

// ── Redis metrics (unchanged) ─────────────────────────────────────────────────
async function readServiceMetrics(serviceName) {
  if (!redis.isOpen) return null;
  const now = Date.now();
  const cur = Math.floor(now / 60000);
  const prev = cur - 1;
  const secsIntoCurrent = Math.floor((now % 60000) / 1000);
  const p = `metrics:${serviceName}`;
  const keys = [
    `${p}:req:${cur}`, `${p}:req:${prev}`,
    `${p}:lat_sum:${cur}`, `${p}:lat_sum:${prev}`,
    `${p}:lat_cnt:${cur}`, `${p}:lat_cnt:${prev}`,
    `${p}:err:${cur}`, `${p}:err:${prev}`,
    `${p}:active`,
  ];
  try {
    const vals = (await redis.mGet(keys)).map(v => parseInt(v) || 0);
    const [reqCur, reqPrev, latSumCur, latSumPrev, latCntCur, latCntPrev, errCur, errPrev, active] = vals;
    const totalReq = reqCur + reqPrev;
    const totalLatSum = latSumCur + latSumPrev;
    const totalLatCnt = latCntCur + latCntPrev;
    const totalErr = errCur + errPrev;
    const reqPerMin = secsIntoCurrent > 5 ? Math.round((reqCur / secsIntoCurrent) * 60) : reqPrev;
    return {
      reqPerMin,
      avgLatencyMs: totalLatCnt > 0 ? Math.round(totalLatSum / totalLatCnt) : 0,
      errorRate: totalReq > 0 ? +((totalErr / totalReq) * 100).toFixed(1) : 0,
      activeConns: Math.max(0, active),
      totalReqSample: totalReq,
    };
  } catch { return null; }
}

// ── Docker helpers ─────────────────────────────────────────────────────────────
function mapStatus(state) {
  if (state.Restarting) return 'launching';
  if (state.Running && !state.Paused) return 'online';
  if (state.Dead) return 'errored';
  return 'stopped';
}

function calcCpuPercent(stats) {
  const cpuDelta = stats.cpu_stats.cpu_usage.total_usage - stats.precpu_stats.cpu_usage.total_usage;
  const sysDelta = stats.cpu_stats.system_cpu_usage - stats.precpu_stats.system_cpu_usage;
  const numCpus = stats.cpu_stats.online_cpus || 1;
  if (sysDelta > 0 && cpuDelta > 0) return +((cpuDelta / sysDelta) * numCpus * 100).toFixed(1);
  return 0;
}

function getContainerStats(container) {
  return Promise.race([
    new Promise((resolve, reject) => {
      container.stats({ stream: false }, (err, data) => err ? reject(err) : resolve(data));
    }),
    new Promise((_, reject) => setTimeout(() => reject(new Error('stats timeout')), 3000)),
  ]);
}

function findContainer(name) {
  return docker.listContainers({ all: true }).then(all =>
    all.filter(c => c.Names.some(n => n === `/${name}` || n.startsWith(`/${name}`)))
  );
}

// Which compose services can be scaled via the API
const SCALABLE_SERVICES = {
  'gateway':           /^axymix-gateway(?:-\d+)?$/,
  'logistics-service': /^axymix-logistics(?:-service)?(?:-\d+)?$/,
};

// Map container base name → metrics namespace key
const METRICS_NAMES = {
  'axymix-gateway':           'gateway',
  'axymix-logistics-service': 'logistics-service',
  'axymix-logistics':         'logistics-service', // legacy container_name
};

function getMetricsKey(containerName) {
  return METRICS_NAMES[containerName.replace(/-\d+$/, '')] || null;
}

// ── Controllers ───────────────────────────────────────────────────────────────
const listServices = async (_req, res) => {
  if (!docker) return res.json({ services: [], dockerAvailable: false, dockerError: 'Docker socket not mounted' });

  try {
    const all = await docker.listContainers({ all: true });
    const axymixContainers = all.filter(c => c.Names.some(n => n.startsWith('/axymix-')));

    const services = await Promise.all(axymixContainers.map(async (info) => {
      const container = docker.getContainer(info.Id);
      const details = await container.inspect();
      const state = details.State;
      const status = mapStatus(state);

      let cpu = 0, memory = 0;
      if (status === 'online') {
        try {
          const stats = await getContainerStats(container);
          cpu = calcCpuPercent(stats);
          memory = stats.memory_stats.usage - (stats.memory_stats.stats?.cache || 0);
        } catch {}
      }

      const name = info.Names[0]?.replace(/^\//, '') || info.Id.slice(0, 12);
      const uptime = state.Running && state.StartedAt
        ? Date.now() - new Date(state.StartedAt).getTime()
        : null;

      return {
        id: info.Id.slice(0, 12),
        name,
        image: info.Image,
        status,
        instances: 1,
        cpu,
        memory,
        restarts: details.RestartCount || 0,
        uptime,
        health: state.Health?.Status || null,
        metrics: null,
      };
    }));

    services.sort((a, b) => {
      if (a.status === 'online' && b.status !== 'online') return -1;
      if (a.status !== 'online' && b.status === 'online') return 1;
      return a.name.localeCompare(b.name);
    });

    await Promise.all(services.map(async svc => {
      const key = getMetricsKey(svc.name);
      if (key) svc.metrics = await readServiceMetrics(key);
    }));

    res.json({ services, dockerAvailable: true });
  } catch (err) {
    const noAccess = err.code === 'ENOENT' || err.code === 'EACCES';
    if (noAccess) return res.json({ services: [], dockerAvailable: false, dockerError: err.message });
    logger.error({ err }, 'infraController: listServices failed');
    res.status(500).json({ error: 'Failed to list containers', detail: err.message });
  }
};

const getSystemStats = async (_req, res) => {
  try {
    const cpus = os.cpus();
    const loadAvg = os.loadavg();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    res.json({
      cpu: {
        cores: cpus.length,
        model: cpus[0]?.model ?? 'Unknown',
        loadAvg: { '1m': +loadAvg[0].toFixed(2), '5m': +loadAvg[1].toFixed(2), '15m': +loadAvg[2].toFixed(2) },
        usedPercent: Math.min(100, +((loadAvg[0] / cpus.length) * 100).toFixed(1)),
      },
      memory: {
        total: totalMem,
        used: totalMem - freeMem,
        free: freeMem,
        usedPercent: Math.round(((totalMem - freeMem) / totalMem) * 100),
      },
      uptime: Math.floor(os.uptime()),
      platform: os.platform(),
      hostname: os.hostname(),
      nodeVersion: process.version,
    });
  } catch (err) {
    logger.error({ err }, 'infraController: getSystemStats failed');
    res.status(500).json({ error: 'Failed to get system stats' });
  }
};

const restartService = async (req, res) => {
  if (!docker) return res.status(503).json({ error: 'Docker not available' });
  const { name } = req.params;
  try {
    const matches = await findContainer(name);
    if (!matches.length) return res.status(404).json({ error: `Container ${name} not found` });
    await docker.getContainer(matches[0].Id).restart({ t: 10 });
    audit(req, 'restart_container', 'infrastructure', name, { action: 'restart' });
    res.json({ success: true, message: `${name} restarted` });
  } catch (err) {
    logger.error({ err }, `infraController: restart failed for ${name}`);
    res.status(500).json({ error: 'Restart failed', detail: err.message });
  }
};

const stopService = async (req, res) => {
  if (!docker) return res.status(503).json({ error: 'Docker not available' });
  const { name } = req.params;
  try {
    const matches = await findContainer(name);
    if (!matches.length) return res.status(404).json({ error: `Container ${name} not found` });
    await docker.getContainer(matches[0].Id).stop({ t: 10 });
    audit(req, 'stop_container', 'infrastructure', name, { action: 'stop' });
    res.json({ success: true, message: `${name} stopped` });
  } catch (err) {
    logger.error({ err }, `infraController: stop failed for ${name}`);
    res.status(500).json({ error: 'Stop failed', detail: err.message });
  }
};

const startService = async (req, res) => {
  if (!docker) return res.status(503).json({ error: 'Docker not available' });
  const { name } = req.params;
  try {
    const matches = await findContainer(name);
    if (!matches.length) return res.status(404).json({ error: `Container ${name} not found` });
    await docker.getContainer(matches[0].Id).start();
    audit(req, 'start_container', 'infrastructure', name, { action: 'start' });
    res.json({ success: true, message: `${name} started` });
  } catch (err) {
    logger.error({ err }, `infraController: start failed for ${name}`);
    res.status(500).json({ error: 'Start failed', detail: err.message });
  }
};

const scaleService = async (req, res) => {
  if (!docker) return res.status(503).json({ error: 'Docker not available' });

  const { name } = req.params; // compose service name: 'gateway' or 'logistics-service'
  const replicas = parseInt(req.body?.replicas);
  const pattern = SCALABLE_SERVICES[name];

  if (!pattern) {
    return res.status(400).json({ error: `'${name}' is not scalable`, scalable: Object.keys(SCALABLE_SERVICES) });
  }
  if (!Number.isInteger(replicas) || replicas < 1 || replicas > 10) {
    return res.status(400).json({ error: 'replicas must be between 1 and 10' });
  }

  try {
    const all = await docker.listContainers({ all: true });
    const existing = all.filter(c => c.Names.some(n => pattern.test(n.replace(/^\//, ''))));
    const current = existing.length;

    if (replicas === current) {
      return res.json({ success: true, service: name, replicas, changed: false });
    }

    if (replicas > current) {
      if (current === 0) {
        return res.status(400).json({ error: 'No running containers to clone — start the service first' });
      }
      const template = await docker.getContainer(existing[0].Id).inspect();

      for (let i = current + 1; i <= replicas; i++) {
        const newName = `axymix-${name}-${i}`;
        const created = await docker.createContainer({
          name: newName,
          Image: template.Config.Image,
          Env: template.Config.Env,
          Labels: { ...template.Config.Labels, 'com.docker.compose.container-number': String(i) },
          HostConfig: {
            Binds: template.HostConfig.Binds,
            NetworkMode: template.HostConfig.NetworkMode,
            GroupAdd: template.HostConfig.GroupAdd,
            RestartPolicy: template.HostConfig.RestartPolicy,
          },
        });
        await created.start();
        // Connect to any additional overlay networks
        for (const [, netCfg] of Object.entries(template.NetworkSettings.Networks || {})) {
          if (netCfg.NetworkID) {
            try { await docker.getNetwork(netCfg.NetworkID).connect({ Container: created.id }); } catch {}
          }
        }
      }
    } else {
      // Scale down: remove newest containers first
      const sorted = [...existing].sort((a, b) => {
        const numA = parseInt(a.Names[0]?.match(/-(\d+)$/)?.[1] ?? '0');
        const numB = parseInt(b.Names[0]?.match(/-(\d+)$/)?.[1] ?? '0');
        return numB - numA;
      });
      for (const info of sorted.slice(0, current - replicas)) {
        const c = docker.getContainer(info.Id);
        if (info.State === 'running') try { await c.stop({ t: 10 }); } catch {}
        await c.remove({ force: true });
      }
    }

    audit(req, 'scale_service', 'infrastructure', name, { from: current, to: replicas });
    logger.info(`infraController: scaled ${name} from ${current} to ${replicas}`);
    res.json({ success: true, service: name, from: current, to: replicas });
  } catch (err) {
    logger.error({ err }, `infraController: scale ${name} to ${replicas} failed`);
    res.status(500).json({ error: 'Scale failed', detail: err.message });
  }
};

const streamLogs = async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const send = (type, line) => {
    if (!res.writableEnded) try { res.write(`data: ${JSON.stringify({ type, line })}\n\n`); } catch {}
  };

  if (!docker) { send('err', 'Docker socket not mounted'); return res.end(); }

  const { name } = req.params;
  const tail = Math.min(parseInt(req.query.tail) || 200, 500);

  try {
    const matches = await findContainer(name);
    if (!matches.length) { send('err', `Container ${name} not found`); return res.end(); }

    const container = docker.getContainer(matches[0].Id);
    const logStream = await new Promise((resolve, reject) => {
      container.logs({ follow: true, stdout: true, stderr: true, tail, timestamps: false }, (err, stream) => {
        if (err) return reject(err);
        resolve(stream);
      });
    });

    // Demultiplex Docker's 8-byte framed log stream
    let buf = Buffer.alloc(0);
    logStream.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      while (buf.length >= 8) {
        const size = buf.readUInt32BE(4);
        if (buf.length < 8 + size) break;
        const streamType = buf[0];
        const line = buf.subarray(8, 8 + size).toString('utf8').trim();
        if (line) send(streamType === 2 ? 'err' : 'out', line);
        buf = buf.subarray(8 + size);
      }
    });
    logStream.on('error', () => {});

    const heartbeat = setInterval(() => {
      if (!res.writableEnded) try { res.write(': ping\n\n'); } catch {}
    }, 15000);

    req.on('close', () => {
      clearInterval(heartbeat);
      try { logStream.destroy(); } catch {}
    });
  } catch (err) {
    send('err', `Failed to stream logs: ${err.message}`);
    res.end();
  }
};

module.exports = { listServices, getSystemStats, restartService, stopService, startService, scaleService, streamLogs };
