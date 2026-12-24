/** How long this process really computed for `work`, in milliseconds. On the clock, a busy machine would count too. */
export function computed(work: () => unknown): number {
  const start = process.cpuUsage();
  work();
  return process.cpuUsage(start).user / 1000;
}
