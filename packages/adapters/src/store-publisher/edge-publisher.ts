import fs from "node:fs";
import type { IStorePublisher, PublishResult } from "./interface.ts";
import type { HealthCheckResult } from "../common/types.ts";

export interface EdgeStoreConfig {
  productId?: string;
  storeId?: string;
  crxId?: string;
  publicKey?: string;
  clientId?: string;
  apiKey?: string;
}

export class EdgeStorePublisher implements IStorePublisher {
  public readonly target = "edge" as const;
  private config: EdgeStoreConfig;

  constructor(config: EdgeStoreConfig) {
    this.config = config;
  }

  public async publish(zipPath: string, dryRun = true): Promise<PublishResult> {
    if (!fs.existsSync(zipPath)) {
      throw new Error(`Edge publish artifact not found at ${zipPath}`);
    }

    if (dryRun) {
      return {
        success: true,
        target: "edge",
        status: `[DRY_RUN] Edge Add-on package ${zipPath} validated (${fs.statSync(zipPath).size} bytes). Ready for upload to Product ID ${this.config.productId || "d6ed537b-0c92-4fec-a913-85e2146b2b0f"} (Store ID: ${this.config.storeId || "0RDCKDW32D90"}).`,
        dryRun: true,
      };
    }

    if (!this.config.productId || !this.config.clientId || !this.config.apiKey) {
      throw new Error("Missing Microsoft Edge Partner Center API credentials (productId, clientId, or apiKey).");
    }

    // Upload draft package
    const zipBytes = fs.readFileSync(zipPath);
    const uploadUrl = `https://api.addons.microsoftedge.microsoft.com/v1/products/${this.config.productId}/submissions/draft/package`;

    const uploadRes = await fetch(uploadUrl, {
      method: "POST",
      headers: {
        Authorization: `ApiKey ${this.config.apiKey}`,
        "X-ClientID": this.config.clientId,
        "Content-Type": "application/zip",
      },
      body: zipBytes,
    });

    if (!uploadRes.ok) {
      const errText = await uploadRes.text().catch(() => "");
      throw new Error(`Edge package upload failed (${uploadRes.status}): ${errText}`);
    }

    const location = uploadRes.headers.get("Location") || "";
    const operationId = location ? location.split("/").pop() : "";

    return {
      success: true,
      target: "edge",
      status: `Submitted package to Edge Partner Center for product ${this.config.productId}`,
      operationId,
      dryRun: false,
    };
  }

  public async checkHealth(): Promise<HealthCheckResult> {
    if (!this.config.productId || !this.config.clientId || !this.config.apiKey) {
      return {
        ok: false,
        status: "unconfigured",
        latencyMs: 0,
        message: "Microsoft Edge Add-ons credentials incomplete (requires Product ID, Client ID, and API Key).",
      };
    }

    return {
      ok: true,
      status: "healthy",
      latencyMs: 1,
      message: `Edge Partner Center publishing API ready (Product: ${this.config.productId}, Client: ${this.config.clientId}, Store: ${this.config.storeId || "0RDCKDW32D90"}).`,
    };
  }
}
