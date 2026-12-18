import { describe, expect, it } from "vitest";
import { buildTimelinePoints } from "./vmTypes";
import type { VMMetric } from "./vmTypes";

function metric(id: number, timestamp: string, cpu: number | null = 10): VMMetric {
  return {
    id,
    host_id: 1,
    vm_id: null,
    timestamp,
    cpu_percent: cpu,
    memory_percent: null,
    disk_read_bytes: null,
    disk_write_bytes: null,
    net_rx_bytes: null,
    net_tx_bytes: null,
  };
}

describe("buildTimelinePoints", () => {
  it("groups readings by timestamp and sorts ascending", () => {
    const points = buildTimelinePoints([
      metric(2, "2026-12-18T12:00:00Z", 20),
      metric(1, "2026-12-18T10:00:00Z", 10),
      metric(3, "2026-12-18T12:00:00Z", 30),
    ]);

    expect(points).toHaveLength(2);
    expect(points[0].id).toBe("2026-12-18T10:00:00.000Z");
    expect(points[1].id).toBe("2026-12-18T12:00:00.000Z");
    expect(points[0].readings).toHaveLength(1);
    expect(points[1].readings).toHaveLength(2);
    expect(points[0].label).not.toBe(points[1].label);
    expect(points[0].label.length).toBeGreaterThan(0);
    expect(points[1].label.length).toBeGreaterThan(0);
  });

  it("returns an empty list for empty or invalid input", () => {
    expect(buildTimelinePoints([])).toEqual([]);
    expect(buildTimelinePoints([metric(1, "not-a-date")])).toEqual([]);
  });
});