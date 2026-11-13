import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { app } from "electron";
import { computeContentHash, type TrashRetentionDays } from "@kuracode/config";
import type { DesktopSnippet, DesktopWorkspace, DesktopGroup, SearchResult } from "./types.js";

export class DesktopDatabase {
  private db: DatabaseSync;
  readonly dbPath: string;

  constructor(customPath?: string) {
    if (customPath) {
      this.dbPath = customPath;
    } else {
      const userData = app?.getPath ? app.getPath("userData") : path.join(process.cwd(), ".cache", "kuracode-desktop");
      fs.mkdirSync(userData, { recursive: true });
      this.dbPath = path.join(userData, "kuracode.db");
    }

    this.db = new DatabaseSync(this.dbPath);
    this.initPragmas();
    this.initSchema();
  }

  private initPragmas() {
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec("PRAGMA synchronous = NORMAL;");
    this.db.exec("PRAGMA foreign_keys = ON;");
  }

  private initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS workspaces (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'owner',
        is_default INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS groups (
        id TEXT PRIMARY KEY,
        workspace_id TEXT,
        name TEXT NOT NULL,
        color TEXT,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS snippets (
        id TEXT PRIMARY KEY,
        workspace_id TEXT,
        title TEXT NOT NULL,
        code TEXT NOT NULL,
        language TEXT NOT NULL,
        origin TEXT NOT NULL,
        content_hash TEXT NOT NULL,
        tags TEXT NOT NULL DEFAULT '[]',
        group_id TEXT,
        pinned INTEGER NOT NULL DEFAULT 0,
        favorite INTEGER NOT NULL DEFAULT 0,
        local_only INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sync_outbox (
        id TEXT PRIMARY KEY,
        entity_type TEXT NOT NULL,
        action TEXT NOT NULL,
        payload TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        retries INTEGER NOT NULL DEFAULT 0
      );

      CREATE INDEX IF NOT EXISTS idx_snippets_workspace ON snippets(workspace_id);
      CREATE INDEX IF NOT EXISTS idx_snippets_deleted ON snippets(deleted_at);
      CREATE INDEX IF NOT EXISTS idx_snippets_hash ON snippets(workspace_id, content_hash);

      CREATE VIRTUAL TABLE IF NOT EXISTS snippets_fts USING fts5(
        title,
        code,
        tags,
        content='snippets',
        content_rowid='rowid'
      );

      -- FTS Synchronization Triggers
      CREATE TRIGGER IF NOT EXISTS snippets_ai AFTER INSERT ON snippets BEGIN
        INSERT INTO snippets_fts(rowid, title, code, tags) VALUES (new.rowid, new.title, new.code, new.tags);
      END;

      CREATE TRIGGER IF NOT EXISTS snippets_ad AFTER DELETE ON snippets BEGIN
        INSERT INTO snippets_fts(snippets_fts, rowid, title, code, tags) VALUES('delete', old.rowid, old.title, old.code, old.tags);
      END;

      CREATE TRIGGER IF NOT EXISTS snippets_au AFTER UPDATE ON snippets BEGIN
        INSERT INTO snippets_fts(snippets_fts, rowid, title, code, tags) VALUES('delete', old.rowid, old.title, old.code, old.tags);
        INSERT INTO snippets_fts(rowid, title, code, tags) VALUES (new.rowid, new.title, new.code, new.tags);
      END;
    `);

    // Ensure default workspace exists
    const defaultWs = this.db.prepare("SELECT id FROM workspaces WHERE is_default = 1").get();
    if (!defaultWs) {
      this.db.prepare("INSERT INTO workspaces (id, name, role, is_default, created_at) VALUES (?, ?, ?, ?, ?)").run(
        "ws_personal",
        "Personal Space",
        "owner",
        1,
        Date.now()
      );
    }
  }

  // --- Snippet Operations ---

  insertSnippet(snippet: DesktopSnippet): void {
    const stmt = this.db.prepare(`
      INSERT INTO snippets (
        id, workspace_id, title, code, language, origin, content_hash, tags, group_id, pinned, favorite, local_only, created_at, updated_at, deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      snippet.id,
      snippet.workspaceId,
      snippet.title,
      snippet.code,
      snippet.language,
      snippet.origin,
      snippet.contentHash || computeContentHash(snippet.code),
      JSON.stringify(snippet.tags || []),
      snippet.groupId || null,
      snippet.pinned ? 1 : 0,
      snippet.favorite ? 1 : 0,
      snippet.localOnly ? 1 : 0,
      snippet.createdAt,
      snippet.updatedAt,
      snippet.deletedAt
    );
  }

  getSnippet(id: string): DesktopSnippet | null {
    const row = this.db.prepare("SELECT * FROM snippets WHERE id = ?").get(id) as any;
    if (!row) return null;
    return this.mapSnippetRow(row);
  }

  findDuplicate(content: string, workspaceId: string | null): DesktopSnippet | null {
    const hash = computeContentHash(content);
    let row: any;
    if (workspaceId) {
      row = this.db.prepare(`
        SELECT * FROM snippets WHERE workspace_id = ? AND content_hash = ? AND deleted_at IS NULL LIMIT 1
      `).get(workspaceId, hash);
    } else {
      row = this.db.prepare(`
        SELECT * FROM snippets WHERE workspace_id IS NULL AND content_hash = ? AND deleted_at IS NULL LIMIT 1
      `).get(hash);
    }
    return row ? this.mapSnippetRow(row) : null;
  }

  listSnippets(options: {
    workspaceId?: string | null;
    filter?: "all" | "unsorted" | "trash" | "favorites";
    groupId?: string;
  }): DesktopSnippet[] {
    let query = "SELECT * FROM snippets WHERE 1=1";
    const params: any[] = [];

    if (options.filter === "trash") {
      query += " AND deleted_at IS NOT NULL";
    } else {
      query += " AND deleted_at IS NULL";
    }

    if (options.workspaceId !== undefined) {
      if (options.workspaceId === null) {
        query += " AND workspace_id IS NULL";
      } else {
        query += " AND workspace_id = ?";
        params.push(options.workspaceId);
      }
    }

    if (options.filter === "unsorted") {
      query += " AND (group_id IS NULL OR group_id = '')";
    } else if (options.filter === "favorites") {
      query += " AND favorite = 1";
    }

    if (options.groupId) {
      query += " AND group_id = ?";
      params.push(options.groupId);
    }

    query += " ORDER BY pinned DESC, updated_at DESC";
    const rows = this.db.prepare(query).all(...params) as any[];
    return rows.map((r) => this.mapSnippetRow(r));
  }

  searchSnippets(term: string, workspaceId: string | null, limit = 20): SearchResult[] {
    const trimmed = term.trim();
    if (!trimmed) {
      return this.listSnippets({ workspaceId, filter: "all" }).slice(0, limit).map((s) => ({
        id: s.id,
        workspaceId: s.workspaceId,
        title: s.title,
        code: s.code,
        language: s.language,
        origin: s.origin,
        tags: s.tags,
        groupId: s.groupId,
        pinned: s.pinned,
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
      }));
    }

    // FTS5 prefix match: escape special characters
    const safeTerm = trimmed.replace(/["*]/g, "");
    const ftsQuery = `"${safeTerm}"*`;

    let sql = `
      SELECT s.id, s.workspace_id, s.title, s.code, s.language, s.origin, s.tags, s.group_id, s.pinned, s.created_at, s.updated_at
      FROM snippets_fts f
      JOIN snippets s ON s.rowid = f.rowid
      WHERE snippets_fts MATCH ? AND s.deleted_at IS NULL
    `;
    const params: any[] = [ftsQuery];

    if (workspaceId !== undefined) {
      if (workspaceId === null) {
        sql += " AND s.workspace_id IS NULL";
      } else {
        sql += " AND s.workspace_id = ?";
        params.push(workspaceId);
      }
    }

    sql += " ORDER BY s.pinned DESC, rank LIMIT ?";
    params.push(limit);

    try {
      const rows = this.db.prepare(sql).all(...params) as any[];
      return rows.map((r) => ({
        id: r.id,
        workspaceId: r.workspace_id,
        title: r.title,
        code: r.code,
        language: r.language,
        origin: r.origin,
        tags: JSON.parse(r.tags || "[]"),
        groupId: r.group_id,
        pinned: Boolean(r.pinned),
        createdAt: Number(r.created_at),
        updatedAt: Number(r.updated_at),
      }));
    } catch {
      // Fallback to LIKE if FTS expression is invalid syntax
      let fallbackSql = `
        SELECT id, workspace_id, title, code, language, origin, tags, group_id, pinned, created_at, updated_at
        FROM snippets
        WHERE (title LIKE ? OR code LIKE ?) AND deleted_at IS NULL
      `;
      const fallbackParams: any[] = [`%${trimmed}%`, `%${trimmed}%`];
      if (workspaceId !== undefined) {
        if (workspaceId === null) {
          fallbackSql += " AND workspace_id IS NULL";
        } else {
          fallbackSql += " AND workspace_id = ?";
          fallbackParams.push(workspaceId);
        }
      }
      fallbackSql += " ORDER BY pinned DESC, updated_at DESC LIMIT ?";
      fallbackParams.push(limit);
      const rows = this.db.prepare(fallbackSql).all(...fallbackParams) as any[];
      return rows.map((r) => ({
        id: r.id,
        workspaceId: r.workspace_id,
        title: r.title,
        code: r.code,
        language: r.language,
        origin: r.origin,
        tags: JSON.parse(r.tags || "[]"),
        groupId: r.group_id,
        pinned: Boolean(r.pinned),
        createdAt: Number(r.created_at),
        updatedAt: Number(r.updated_at),
      }));
    }
  }

  moveToTrash(id: string): void {
    this.db.prepare("UPDATE snippets SET deleted_at = ?, updated_at = ? WHERE id = ?").run(
      Date.now(),
      Date.now(),
      id
    );
  }

  restoreFromTrash(id: string): void {
    this.db.prepare("UPDATE snippets SET deleted_at = NULL, updated_at = ? WHERE id = ?").run(
      Date.now(),
      id
    );
  }

  permanentDeleteSnippet(id: string): void {
    this.db.prepare("DELETE FROM snippets WHERE id = ?").run(id);
  }

  emptyTrash(workspaceId?: string | null): void {
    if (workspaceId === undefined) {
      this.db.prepare("DELETE FROM snippets WHERE deleted_at IS NOT NULL").run();
    } else if (workspaceId === null) {
      this.db.prepare("DELETE FROM snippets WHERE workspace_id IS NULL AND deleted_at IS NOT NULL").run();
    } else {
      this.db.prepare("DELETE FROM snippets WHERE workspace_id = ? AND deleted_at IS NOT NULL").run(workspaceId);
    }
  }

  purgeExpiredTrash(retentionDays: TrashRetentionDays): number {
    const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
    const info = this.db.prepare("DELETE FROM snippets WHERE deleted_at IS NOT NULL AND deleted_at < ?").run(cutoff) as any;
    return info?.changes || 0;
  }

  updateSnippetGroup(snippetId: string, groupId: string | null): void {
    this.db.prepare("UPDATE snippets SET group_id = ?, updated_at = ? WHERE id = ?").run(
      groupId,
      Date.now(),
      snippetId
    );
  }

  // --- Workspaces & Groups ---

  listWorkspaces(): DesktopWorkspace[] {
    const rows = this.db.prepare("SELECT * FROM workspaces ORDER BY is_default DESC, name ASC").all() as any[];
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      role: r.role,
      isDefault: Boolean(r.is_default),
      createdAt: Number(r.created_at),
    }));
  }

  createWorkspace(name: string): DesktopWorkspace {
    const id = `ws_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    this.db.prepare("INSERT INTO workspaces (id, name, role, is_default, created_at) VALUES (?, ?, ?, ?, ?)").run(
      id,
      name,
      "owner",
      0,
      Date.now()
    );
    return { id, name, role: "owner", isDefault: false, createdAt: Date.now() };
  }

  listGroups(workspaceId?: string | null): DesktopGroup[] {
    let query = "SELECT * FROM groups WHERE 1=1";
    const params: any[] = [];
    if (workspaceId !== undefined) {
      if (workspaceId === null) {
        query += " AND workspace_id IS NULL";
      } else {
        query += " AND workspace_id = ?";
        params.push(workspaceId);
      }
    }
    query += " ORDER BY name ASC";
    const rows = this.db.prepare(query).all(...params) as any[];
    return rows.map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      name: r.name,
      color: r.color,
      createdAt: Number(r.created_at),
    }));
  }

  createGroup(name: string, workspaceId: string | null, color?: string): DesktopGroup {
    const id = `grp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    this.db.prepare("INSERT INTO groups (id, workspace_id, name, color, created_at) VALUES (?, ?, ?, ?, ?)").run(
      id,
      workspaceId,
      name,
      color || null,
      Date.now()
    );
    return { id, workspaceId, name, color, createdAt: Date.now() };
  }

  // --- Settings ---

  getSetting<T>(key: string, defaultValue: T): T {
    const row = this.db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as any;
    if (!row) return defaultValue;
    try {
      return JSON.parse(row.value) as T;
    } catch {
      return row.value as unknown as T;
    }
  }

  setSetting<T>(key: string, value: T): void {
    const valStr = typeof value === "string" ? value : JSON.stringify(value);
    this.db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(
      key,
      valStr
    );
  }

  getStats(workspaceId?: string | null): { total: number; unsorted: number; trash: number; synced: number } {
    let wsClause = "";
    const params: any[] = [];
    if (workspaceId !== undefined) {
      if (workspaceId === null) {
        wsClause = " AND workspace_id IS NULL";
      } else {
        wsClause = " AND workspace_id = ?";
        params.push(workspaceId);
      }
    }

    const totalRow = this.db.prepare(`SELECT COUNT(*) as count FROM snippets WHERE deleted_at IS NULL ${wsClause}`).get(...params) as any;
    const unsortedRow = this.db.prepare(`SELECT COUNT(*) as count FROM snippets WHERE deleted_at IS NULL AND (group_id IS NULL OR group_id = '') ${wsClause}`).get(...params) as any;
    const trashRow = this.db.prepare(`SELECT COUNT(*) as count FROM snippets WHERE deleted_at IS NOT NULL ${wsClause}`).get(...params) as any;
    const syncedRow = this.db.prepare(`SELECT COUNT(*) as count FROM snippets WHERE deleted_at IS NULL AND local_only = 0 ${wsClause}`).get(...params) as any;

    return {
      total: totalRow?.count || 0,
      unsorted: unsortedRow?.count || 0,
      trash: trashRow?.count || 0,
      synced: syncedRow?.count || 0,
    };
  }

  close(): void {
    this.db.close();
  }

  private mapSnippetRow(r: any): DesktopSnippet {
    return {
      id: r.id,
      workspaceId: r.workspace_id,
      title: r.title,
      code: r.code,
      language: r.language,
      origin: r.origin,
      contentHash: r.content_hash,
      tags: JSON.parse(r.tags || "[]"),
      groupId: r.group_id,
      pinned: Boolean(r.pinned),
      favorite: Boolean(r.favorite),
      localOnly: Boolean(r.local_only),
      createdAt: Number(r.created_at),
      updatedAt: Number(r.updated_at),
      deletedAt: r.deleted_at ? Number(r.deleted_at) : null,
    };
  }
}
