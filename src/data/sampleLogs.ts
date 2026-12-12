import type { TimeWindowOption } from '../shared/types';

export interface SampleDataset {
  id: string;
  label: string;
  service: string;
  timeWindow: TimeWindowOption;
  fileName: string;
  description: string;
  content: string;
}

export const SAMPLE_DATASETS: SampleDataset[] = [
  {
    id: 'payments-db-pool',
    label: 'Payments DB Pool Exhaustion',
    service: 'payments-api',
    timeWindow: '1h',
    fileName: 'payments-api-incident.log',
    description:
      'Repeated database timeouts, retry warnings, checkout HTTP 500s, and Python connection pool traceback.',
    content: `2026-12-02 10:14:03 ERROR db timeout after 30s
2026-12-02 10:14:05 ERROR db timeout after 30s
2026-12-02 10:14:08 WARN retry 3 of 5 payments-api
2026-12-02 10:14:12 ERROR checkout 500 response
2026-12-02 10:14:15 ERROR db timeout after 30s
2026-12-02 10:14:19 WARN retry 4 of 5 payments-api
Traceback (most recent call last):
  File "api.py", line 88, in charge
DatabaseConnectionError: Connection pool exhausted`,
  },
  {
    id: 'high-volume-redis-cascade',
    label: 'High-Volume Redis & Gateway Storm (60+ lines)',
    service: 'api-gateway',
    timeWindow: '15m',
    fileName: 'api-gateway-storm.log',
    description:
      'Noisy multi-service production burst demonstrating duplicate log grouping and token compression.',
    content: `2026-12-02 14:20:01 INFO [api-gateway] Deployment rollout v2.18.4 completed on 4/4 pods
2026-12-02 14:21:10 INFO [api-gateway] Health check passed latency=14ms
2026-12-02 14:22:02 WARN [cache-proxy] Redis pool utilization at 88% (active=176/200)
2026-12-02 14:22:04 WARN [cache-proxy] Redis command GET session:8a9f12c0-1122-4a9b-8f12-001122334455 took 482.4ms
2026-12-02 14:22:05 ERROR [cache-proxy] Redis connection timeout after 5000ms host=10.24.18.42:6379 req_id=req-99101
2026-12-02 14:22:05 ERROR [cache-proxy] Redis connection timeout after 5000ms host=10.24.18.42:6379 req_id=req-99102
2026-12-02 14:22:06 ERROR [cache-proxy] Redis connection timeout after 5000ms host=10.24.18.42:6379 req_id=req-99103
2026-12-02 14:22:06 ERROR [cache-proxy] Redis connection timeout after 5000ms host=10.24.18.42:6379 req_id=req-99104
2026-12-02 14:22:07 ERROR [cache-proxy] Redis connection timeout after 5000ms host=10.24.18.42:6379 req_id=req-99105
2026-12-02 14:22:07 ERROR [cache-proxy] Redis connection timeout after 5000ms host=10.24.18.42:6379 req_id=req-99106
2026-12-02 14:22:08 ERROR [cache-proxy] Redis connection timeout after 5000ms host=10.24.18.42:6379 req_id=req-99107
2026-12-02 14:22:08 ERROR [cache-proxy] Redis connection timeout after 5000ms host=10.24.18.42:6379 req_id=req-99108
2026-12-02 14:22:09 WARN [auth-service] Cache miss fallback to primary Postgres for token validation req_id=req-99109
2026-12-02 14:22:09 WARN [auth-service] Cache miss fallback to primary Postgres for token validation req_id=req-99110
2026-12-02 14:22:10 WARN [auth-service] Cache miss fallback to primary Postgres for token validation req_id=req-99111
2026-12-02 14:22:10 WARN [auth-service] Cache miss fallback to primary Postgres for token validation req_id=req-99112
2026-12-02 14:22:11 WARN [auth-service] Cache miss fallback to primary Postgres for token validation req_id=req-99113
2026-12-02 14:22:12 ERROR [auth-service] Postgres query latency exceeded 10000ms: SELECT * FROM sessions WHERE token_hash=$1
2026-12-02 14:22:12 ERROR [auth-service] Postgres query latency exceeded 10000ms: SELECT * FROM sessions WHERE token_hash=$1
2026-12-02 14:22:13 ERROR [auth-service] Postgres query latency exceeded 10000ms: SELECT * FROM sessions WHERE token_hash=$1
2026-12-02 14:22:14 ERROR [api-gateway] Upstream auth-service returned HTTP 503 Service Unavailable req_id=req-99120
2026-12-02 14:22:14 ERROR [api-gateway] Upstream auth-service returned HTTP 503 Service Unavailable req_id=req-99121
2026-12-02 14:22:15 ERROR [api-gateway] Upstream auth-service returned HTTP 503 Service Unavailable req_id=req-99122
2026-12-02 14:22:15 ERROR [api-gateway] Upstream auth-service returned HTTP 503 Service Unavailable req_id=req-99123
2026-12-02 14:22:16 ERROR [api-gateway] Upstream auth-service returned HTTP 503 Service Unavailable req_id=req-99124
2026-12-02 14:22:16 ERROR [api-gateway] Upstream auth-service returned HTTP 503 Service Unavailable req_id=req-99125
2026-12-02 14:22:17 ERROR [api-gateway] Upstream auth-service returned HTTP 503 Service Unavailable req_id=req-99126
2026-12-02 14:22:18 CRITICAL [cache-proxy] Redis primary 10.24.18.42:6379 OOM command not allowed when used memory > maxmemory
Error: OOM command not allowed when used memory > 'maxmemory'
    at RedisClient.parseError (/app/node_modules/ioredis/built/redis/parser.js:142:21)
    at SessionStore.set (/app/src/cache/sessionStore.ts:64:18)
    at AuthMiddleware.verify (/app/src/middleware/auth.ts:31:12)
2026-12-02 14:22:19 ERROR [cache-proxy] Redis connection timeout after 5000ms host=10.24.18.42:6379 req_id=req-99130
2026-12-02 14:22:20 ERROR [cache-proxy] Redis connection timeout after 5000ms host=10.24.18.42:6379 req_id=req-99131
2026-12-02 14:22:21 ERROR [api-gateway] Upstream auth-service returned HTTP 503 Service Unavailable req_id=req-99132
2026-12-02 14:22:22 ERROR [api-gateway] Upstream auth-service returned HTTP 503 Service Unavailable req_id=req-99133
2026-12-02 14:22:25 WARN [api-gateway] Circuit breaker OPEN for auth-service (failure rate 78%)
2026-12-02 14:22:26 ERROR [api-gateway] Request rejected by open circuit breaker req_id=req-99140
2026-12-02 14:22:26 ERROR [api-gateway] Request rejected by open circuit breaker req_id=req-99141
2026-12-02 14:22:27 ERROR [api-gateway] Request rejected by open circuit breaker req_id=req-99142
2026-12-02 14:22:27 ERROR [api-gateway] Request rejected by open circuit breaker req_id=req-99143
2026-12-02 14:22:28 ERROR [api-gateway] Request rejected by open circuit breaker req_id=req-99144
2026-12-02 14:22:30 INFO [cache-proxy] Eviction policy changed to allkeys-lru; flushing expired keys
2026-12-02 14:22:48 INFO [api-gateway] Circuit breaker HALF-OPEN for auth-service; probe succeeded latency=41ms`,
  },
  {
    id: 'json-checkout-worker',
    label: 'Structured JSON Webhook Failure (.json)',
    service: 'order-worker',
    timeWindow: '1h',
    fileName: 'order-worker-events.json',
    description:
      'Structured JSON array logs showing downstream Stripe webhook TLS handshake failures and queue backlog.',
    content: JSON.stringify(
      [
        {
          timestamp: '2026-12-02T09:05:01Z',
          level: 'INFO',
          service: 'order-worker',
          message: 'Consuming billing-webhooks queue depth=18',
        },
        {
          timestamp: '2026-12-02T09:05:14Z',
          level: 'WARN',
          service: 'order-worker',
          message: 'Slow TLS handshake to billing-partner.internal:443 (2410ms)',
        },
        {
          timestamp: '2026-12-02T09:05:22Z',
          level: 'ERROR',
          service: 'order-worker',
          message:
            'TLS certificate verification failed: certificate has expired for host billing-partner.internal',
          stack:
            'SSLCertVerificationError: certificate has expired\n  File "/srv/worker/http_client.py", line 114, in post_webhook\n  File "/srv/worker/consumer.py", line 52, in process_message',
        },
        {
          timestamp: '2026-12-02T09:05:25Z',
          level: 'ERROR',
          service: 'order-worker',
          message:
            'TLS certificate verification failed: certificate has expired for host billing-partner.internal',
        },
        {
          timestamp: '2026-12-02T09:05:29Z',
          level: 'ERROR',
          service: 'order-worker',
          message:
            'TLS certificate verification failed: certificate has expired for host billing-partner.internal',
        },
        {
          timestamp: '2026-12-02T09:05:33Z',
          level: 'WARN',
          service: 'order-worker',
          message: 'Message moved to dead-letter queue billing-webhooks-dlq after 3 retries',
        },
        {
          timestamp: '2026-12-02T09:05:45Z',
          level: 'CRITICAL',
          service: 'order-worker',
          message: 'Dead-letter queue threshold breached: 142 failed invoice webhooks in 30s',
        },
      ],
      null,
      2,
    ),
  },
];

export const SERVICE_OPTIONS = [
  { value: 'auto', label: 'Auto-detect from logs' },
  { value: 'payments-api', label: 'payments-api' },
  { value: 'checkout-service', label: 'checkout-service' },
  { value: 'api-gateway', label: 'api-gateway' },
  { value: 'auth-service', label: 'auth-service' },
  { value: 'order-worker', label: 'order-worker' },
  { value: 'database-proxy', label: 'database-proxy' },
];

export const TIME_WINDOW_OPTIONS: Array<{ value: TimeWindowOption; label: string }> = [
  { value: '15m', label: '15 minutes' },
  { value: '1h', label: '1 hour' },
  { value: '6h', label: '6 hours' },
  { value: '24h', label: '24 hours' },
  { value: 'all', label: 'All timestamps' },
];
