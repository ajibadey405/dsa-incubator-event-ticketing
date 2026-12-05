export function createClock({ now = () => Date.now() } = {}) {
  return {
    now,
    nowMilliseconds() {
      return typeof now === 'function' ? now() : new Date(now).getTime();
    },
    nowDate() {
      return new Date(this.nowMilliseconds());
    }
  };
}

export const systemClock = createClock();
