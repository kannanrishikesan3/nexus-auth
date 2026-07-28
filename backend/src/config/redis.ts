import Redis from 'ioredis';
import { env } from './env';

export const redis = new Redis(env.redisUrl, { maxRetriesPerRequest: null });

// Separate connection for BullMQ workers/queues (BullMQ requires its own IORedis instance
// with maxRetriesPerRequest: null and cannot safely share a connection used for blocking commands).
export function createQueueConnection() {
  return new Redis(env.redisUrl, { maxRetriesPerRequest: null });
}
