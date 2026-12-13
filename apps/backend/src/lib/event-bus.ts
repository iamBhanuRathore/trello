import { EventEmitter } from 'events';
import { publishToRedis } from '../redis';

// Create a global singleton event bus
class EventBus extends EventEmitter {
  public async broadcast(topic: string, event: string, payload: unknown): Promise<void> {
    // Always deliver locally to this instance's WebSocket subscribers immediately;
    // `onRedisBroadcast` drops `isOwnBroadcast(instanceId)` so Redis pub/sub
    // fans out to *other* cluster instances without double-delivering locally.
    this.emit('broadcast', { topic, event, payload });

    try {
      await Promise.race([
        publishToRedis(topic, event, payload),
        new Promise<false>((resolve) => setTimeout(() => resolve(false), 3000)),
      ]);
    } catch {
      // Local delivery already succeeded; remote fan-out is best-effort.
    }
  }
}

export const eventBus = new EventBus();
