import { ObstacleInstance } from '../environment/ObstacleManager';
import { PlayerCollider } from '../player/PlayerController';

export interface CollisionCheckResult {
  hit: boolean;
  reason: string;
  hitObstacle: ObstacleInstance | null;
  nearMiss: boolean;
}

export class CollisionSystem {
  private readonly nearMissedSet = new WeakSet<ObstacleInstance>();

  checkObstacles(player: PlayerCollider, obstacles: readonly ObstacleInstance[]): CollisionCheckResult {
    const pMinX = player.x - player.halfWidth;
    const pMaxX = player.x + player.halfWidth;
    const pMinY = player.y + 0.06;
    const pMaxY = player.y + player.height;
    const pMinZ = player.z - player.halfDepth;
    const pMaxZ = player.z + player.halfDepth;

    let nearMiss = false;

    for (const obs of obstacles) {
      const oMinZ = obs.z - obs.halfDepth;
      const oMaxZ = obs.z + obs.halfDepth;
      const oMinX = obs.baseX - obs.halfWidth;
      const oMaxX = obs.baseX + obs.halfWidth;

      const zOverlap = pMaxZ >= oMinZ && pMinZ <= oMaxZ;
      const xOverlap = pMaxX >= oMinX && pMinX <= oMaxX;
      const yOverlap = pMaxY >= obs.minY && pMinY <= obs.maxY;

      if (zOverlap && xOverlap && yOverlap) {
        return {
          hit: true,
          reason: obs.label,
          hitObstacle: obs,
          nearMiss: false,
        };
      }

      // Near miss detection (close lateral squeeze without hitting)
      if (zOverlap && yOverlap && !xOverlap && !this.nearMissedSet.has(obs)) {
        const gapX = Math.min(Math.abs(pMinX - oMaxX), Math.abs(oMinX - pMaxX));
        if (gapX < 0.36) {
          this.nearMissedSet.add(obs);
          nearMiss = true;
        }
      }
    }

    return {
      hit: false,
      reason: '',
      hitObstacle: null,
      nearMiss,
    };
  }
}
