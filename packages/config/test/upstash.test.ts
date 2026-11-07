import { describe, expect, it } from "vitest";
import {
  createRedisClient,
  createRatelimiter,
  createQStashClient,
  createVectorIndex,
  Redis,
} from "../src/upstash";

describe("Upstash SDK Initializers & Factory Methods", () => {
  it("returns null when redis credentials are missing", () => {
    const client = createRedisClient({ url: "", token: "" });
    expect(client).toBeNull();
  });

  it("creates a Redis client instance when url and token are supplied", () => {
    const client = createRedisClient({
      url: "https://test-redis.upstash.io",
      token: "test_token_xyz",
    });
    expect(client).toBeInstanceOf(Redis);
  });

  it("creates a Ratelimiter instance given a Redis instance", () => {
    const redis = new Redis({
      url: "https://test-redis.upstash.io",
      token: "test_token_xyz",
    });
    const limiter = createRatelimiter(redis, 5, "10 s");
    expect(limiter).toBeDefined();
    expect(typeof limiter.limit).toBe("function");
  });

  it("returns null when QStash token is missing", () => {
    const qstash = createQStashClient({ token: "" });
    expect(qstash).toBeNull();
  });

  it("initializes QStash client with token", () => {
    const qstash = createQStashClient({ token: "test_qstash_token" });
    expect(qstash).toBeDefined();
  });

  it("returns null when Vector credentials are missing", () => {
    const vector = createVectorIndex({ url: "", token: "" });
    expect(vector).toBeNull();
  });

  it("creates a Vector index client with url and token", () => {
    const vector = createVectorIndex({
      url: "https://test-vector.upstash.io",
      token: "test_vector_token",
    });
    expect(vector).toBeDefined();
  });
});

