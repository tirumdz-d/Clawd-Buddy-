import { Personality } from "./types";

export interface EmotionStats {
  happiness: number;
  energy: number;
  curiosity: number;
  fear: number;
  annoyance: number;
  affection: number;
  sleepiness: number;
}

const PRESETS: Record<Personality, EmotionStats> = {
  Playful: { happiness: 78, energy: 85, curiosity: 80, fear: 10, annoyance: 10, affection: 65, sleepiness: 15 },
  Shy: { happiness: 55, energy: 65, curiosity: 50, fear: 45, annoyance: 15, affection: 50, sleepiness: 25 },
  Chaotic: { happiness: 85, energy: 95, curiosity: 95, fear: 5, annoyance: 25, affection: 55, sleepiness: 5 },
  Sleepy: { happiness: 60, energy: 35, curiosity: 40, fear: 10, annoyance: 15, affection: 60, sleepiness: 75 },
  Grumpy: { happiness: 35, energy: 60, curiosity: 45, fear: 10, annoyance: 65, affection: 30, sleepiness: 30 },
};

const clamp = (v: number) => Math.max(0, Math.min(100, v));

export class EmotionSystem {
  public stats: EmotionStats;
  public personality: Personality;

  constructor(personality: Personality = "Playful") {
    this.personality = personality;
    this.stats = { ...PRESETS[personality] };
  }

  public setPersonality(p: Personality): void {
    this.personality = p;
    this.stats = { ...PRESETS[p] };
  }

  public applyDelta(delta: Partial<EmotionStats>): void {
    for (const k of Object.keys(delta) as (keyof EmotionStats)[]) {
      const d = delta[k];
      if (typeof d === "number") {
        this.stats[k] = clamp(this.stats[k] + d);
      }
    }
  }

  public tick(dtSec: number): void {
    const base = PRESETS[this.personality];
    const rate = dtSec * 0.4;
    this.stats.fear = clamp(this.stats.fear - dtSec * 1.4);
    this.stats.annoyance = clamp(this.stats.annoyance - dtSec * 0.9);
    this.stats.energy = clamp(this.stats.energy - dtSec * 0.15);
    this.stats.sleepiness = clamp(this.stats.sleepiness + dtSec * 0.12);
    this.stats.happiness += (base.happiness - this.stats.happiness) * rate * 0.05;
    this.stats.curiosity += (base.curiosity - this.stats.curiosity) * rate * 0.05;
  }

  public getDominantMood(): string {
    if (this.stats.fear > 65) return "Scared";
    if (this.stats.annoyance > 65) return "Angry";
    if (this.stats.sleepiness > 75 || this.stats.energy < 20) return "Sleepy";
    if (this.stats.happiness > 72 && this.stats.affection > 60) return "Happy";
    return "Neutral";
  }
}
