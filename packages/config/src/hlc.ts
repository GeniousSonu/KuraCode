/**
 * Hybrid Logical Clock (HLC) Implementation (SYNC-3)
 * Provides monotonic, causally consistent timestamps across distributed devices
 * without requiring synchronized wall clocks.
 */

export interface HLCTimestamp {
  millis: number;
  counter: number;
  nodeId: string;
}

export class HybridLogicalClock {
  private latestMillis: number = 0;
  private counter: number = 0;
  readonly nodeId: string;

  constructor(nodeId: string) {
    this.nodeId = nodeId;
  }

  /**
   * Generates a new local HLC timestamp.
   */
  now(physicalNow: number = Date.now()): HLCTimestamp {
    if (physicalNow > this.latestMillis) {
      this.latestMillis = physicalNow;
      this.counter = 0;
    } else {
      this.counter++;
    }

    return {
      millis: this.latestMillis,
      counter: this.counter,
      nodeId: this.nodeId,
    };
  }

  /**
   * Updates local HLC upon receiving a remote message timestamp.
   */
  update(remote: HLCTimestamp, physicalNow: number = Date.now()): HLCTimestamp {
    this.latestMillis = Math.max(this.latestMillis, physicalNow, remote.millis);

    if (this.latestMillis === remote.millis && this.latestMillis === physicalNow) {
      this.counter = Math.max(this.counter, remote.counter) + 1;
    } else if (this.latestMillis === remote.millis) {
      this.counter = remote.counter + 1;
    } else if (this.latestMillis === physicalNow) {
      this.counter = 0;
    } else {
      this.counter++;
    }

    return {
      millis: this.latestMillis,
      counter: this.counter,
      nodeId: this.nodeId,
    };
  }

  /**
   * Compares two HLC timestamps.
   * Returns:
   *  - negative if a < b
   *  - 0 if a === b
   *  - positive if a > b
   */
  static compare(a: HLCTimestamp, b: HLCTimestamp): number {
    if (a.millis !== b.millis) {
      return a.millis - b.millis;
    }
    if (a.counter !== b.counter) {
      return a.counter - b.counter;
    }
    return a.nodeId.localeCompare(b.nodeId);
  }

  /**
   * Serializes an HLC timestamp into a sortable string representation.
   */
  static pack(ts: HLCTimestamp): string {
    const timeStr = ts.millis.toString(36).padStart(8, "0");
    const countStr = ts.counter.toString(36).padStart(4, "0");
    return `${timeStr}:${countStr}:${ts.nodeId}`;
  }

  /**
   * Deserializes a string representation into an HLC timestamp.
   */
  static unpack(str: string): HLCTimestamp {
    const [timeStr, countStr, nodeId] = str.split(":");
    return {
      millis: parseInt(timeStr, 36),
      counter: parseInt(countStr, 36),
      nodeId: nodeId || "unknown",
    };
  }
}
