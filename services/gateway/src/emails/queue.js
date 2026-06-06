const { Queue, Worker } = require('bullmq');
const config = require('../config');
const { render } = require('./renderer');
const { EMAIL_META } = require('./types');

const BREVO_API = 'https://api.brevo.com/v3/smtp/email';
const QUEUE_NAME = 'axymix-emails';

// BullMQ requires host/port — parse from REDIS_URL
const redisUrl = new URL(config.redis.url);
const connection = {
  host: redisUrl.hostname,
  port: Number(redisUrl.port) || 6379,
  ...(redisUrl.password && { password: decodeURIComponent(redisUrl.password) }),
  maxRetriesPerRequest: null, // required by BullMQ
};

const emailQueue = new Queue(QUEUE_NAME, {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: { count: 500 },
    removeOnFail: { count: 1000 },
  },
});

// ── Worker ────────────────────────────────────────────────────────────────────
// Runs in the same process; extract to a separate worker process to scale out.

const emailWorker = new Worker(QUEUE_NAME, async (job) => {
  const { type, to, toName, data } = job.data;

  const meta = EMAIL_META[type];
  if (!meta) throw new Error(`Unknown email type: ${type}`);

  const html = render(meta.template, data);

  if (!config.email.brevoApiKey) {
    console.log(`[email:dev] type=${type} to=${to} subject="${meta.subject}"`);
    return;
  }

  const res = await fetch(BREVO_API, {
    method: 'POST',
    headers: {
      'accept': 'application/json',
      'api-key': config.email.brevoApiKey,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      sender: { name: config.email.senderName, email: config.email.senderEmail },
      to: [{ email: to, name: toName || to }],
      subject: meta.subject,
      htmlContent: html,
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(`Brevo ${res.status}: ${err.message || 'unknown error'}`);
  }

  const result = await res.json();
  console.log(`[email] sent type=${type} to=${to} messageId=${result.messageId}`);
  return result;
}, {
  connection,
  settings: {
    stalledInterval: 300_000, // check every 5 min instead of default 30s — reduces Redis load when queue is idle
  },
});

emailWorker.on('failed', (job, err) => {
  console.error(`[email] job ${job?.id} type=${job?.data?.type} failed (attempt ${job?.attemptsMade}): ${err.message}`);
});

module.exports = { emailQueue };
