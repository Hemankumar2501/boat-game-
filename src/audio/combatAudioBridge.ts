import type { SeaAudioEngine } from '../game/audio';
import type { CombatEvent } from '../game/combat/combatEngine';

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
      case 'broadside_fire':
        audio.playBroadside();
        break;
      case 'perfect_reload':
        audio.playPerfectReload();
        break;
      case 'reload_jammed':
        audio.playReloadJammed();
        break;
      case 'reload_complete':
        audio.playReloadReady();
        break;
      case 'monster_hit':
        audio.playMonsterHit();
        break;
      case 'ram_hit':
        audio.playRamImpact();
        break;
      case 'drift_boost':
        audio.playDriftBoost();
        break;
      case 'repair_complete':
        audio.playRepairChime();
        break;
      case 'resolve_bell_small':
        audio.playBellToll(false);
        break;
      case 'resolve_bell_full':
        audio.playBellToll(true);
        break;
      case 'resolve_bell_impact':
        audio.playMonsterDeath();
        break;
      case 'boss_phase_change':
      case 'boss_surface':
        audio.playMonsterSpawn();
        break;
      case 'boss_dive_start':
        audio.playMonsterDespawn();
        break;
      case 'harpoon_shatter':
        audio.playPerfectReload();
        audio.playMeteorSplash();
        break;
      case 'boss_freed':
        audio.playBellToll(true);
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
