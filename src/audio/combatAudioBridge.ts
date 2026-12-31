import type { SeaAudioEngine } from '../game/audio';
import type { CombatEvent } from '../game/monsterCombat';

/**
 * Shared combat-event -> procedural Web Audio dispatcher used by both WebGL and 2D fallback renderers.
 */
export function playCombatEventsAudio(audio: SeaAudioEngine, events: readonly CombatEvent[]): void {
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    switch (ev.type) {
      case 'monster_spawn':
        audio.playMonsterSpawn();
        break;
      case 'monster_despawn':
        audio.playMonsterDespawn();
        break;
      case 'monster_windup':
        audio.playMonsterWindup();
        break;
      case 'monster_throw':
        audio.playFishThrow();
        break;
      case 'fish_near':
        audio.playFishNear();
        break;
      case 'fish_splash':
      case 'shot_miss_splash':
        audio.playMeteorSplash();
        break;
      case 'fish_dodged':
        audio.playDodgeChime();
        break;
      case 'fish_hit_boat':
        audio.playBoatHit();
        break;
      case 'cannon_fire':
        audio.playCannonFire();
        break;
      case 'reload_complete':
        audio.playReloadReady();
        break;
      case 'monster_hit':
        audio.playMonsterHit();
        break;
      case 'monster_killed':
        audio.playMonsterDeath();
        break;
      case 'boat_sunk':
        audio.playBoatSunk();
        break;
    }
  }
}
