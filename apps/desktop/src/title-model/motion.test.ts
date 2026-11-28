import { describe, expect, it } from 'vitest';
import { TitleMotion } from './motion';

describe('title model motion', () => {
  it('holds the reference yaw for four seconds and completes one turn in 22 seconds', () => {
    const motion = new TitleMotion();
    motion.resume(0);
    motion.setBobbing(0, true);
    expect(motion.pose(4_000).yaw).toBeCloseTo(-.29);
    expect(motion.pose(13_000).yaw).toBeCloseTo(Math.PI - .29);
    expect(motion.pose(22_000).yaw).toBeCloseTo(-.29);
    expect(motion.pose(1_750).bob).toBeCloseTo(-1.4);
    expect(motion.pose(3_500).bob).toBeCloseTo(1.4);
  });

  it('excludes time spent suspended, preserves manual rotation, and resets to the rest pose', () => {
    const motion = new TitleMotion();
    motion.resume(0);
    motion.suspend(13_000);
    expect(motion.pose(90_000).yaw).toBeCloseTo(Math.PI - .29);
    motion.rotate(Math.PI / 8, -.2);
    expect(motion.pose(90_000).yaw).toBeCloseTo(9 * Math.PI / 8 - .29);
    expect(motion.pose(90_000).pitch).toBeCloseTo(-.08);
    motion.resume(90_000);
    expect(motion.pose(99_000).yaw).toBeCloseTo(Math.PI / 8 - .29);
    motion.reset(99_000);
    expect(motion.pose(99_000)).toEqual({ yaw: -.29, pitch: .12, bob: 1.4 });
  });

  it('keeps bob phase through orbit holds and reset, but excludes globally paused time', () => {
    const motion = new TitleMotion();
    motion.resume(0);
    motion.setBobbing(0, true);
    motion.suspend(1_000);
    expect(motion.pose(1_750)).toEqual({ yaw: -.29, pitch: .12, bob: -1.4 });
    motion.rotate(.5, -.2);
    motion.reset(1_750);
    expect(motion.pose(1_750)).toEqual({ yaw: -.29, pitch: .12, bob: -1.4 });
    expect(motion.pose(3_500).bob).toBeCloseTo(1.4);
    motion.setBobbing(3_500, false);
    expect(motion.pose(5_000).bob).toBeCloseTo(1.4);
    motion.setBobbing(8_000, true);
    expect(motion.pose(9_750).bob).toBeCloseTo(-1.4);
  });
});
