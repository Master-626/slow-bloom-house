import type { Flower, PotStyle } from '../types';

export interface GardenOptions {
  flowers: Flower[];
  seed: number;
  ageDays: number;
  pot: PotStyle;
  hour?: number;
  reducedMotion?: boolean;
}

export interface GardenHandle {
  canvas: HTMLCanvasElement;
  readonly isFallback: boolean;
  update(options: Partial<GardenOptions>): void;
  render(): void;
  capture(width: number, height: number): HTMLCanvasElement;
  dispose(): void;
}
