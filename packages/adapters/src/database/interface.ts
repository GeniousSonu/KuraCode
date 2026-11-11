import type { HealthCheckResult } from "../common/types.ts";

export interface DBWorkspace {
  id: string;
  name: string;
  ownerId: string;
  createdAt: number;
  isPersonal?: boolean;
  deletedAt?: number | null;
}

export interface DBSnippet {
  id: string;
  workspaceId: string | null;
  userId: string;
  title: string;
  code: string;
  raw: string;
  language: string;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number | null;
}

export interface IDatabaseAdapter {
  createWorkspace(name: string, ownerId: string, isPersonal?: boolean): Promise<DBWorkspace>;
  listWorkspaces(userId: string): Promise<DBWorkspace[]>;
  deleteWorkspace(workspaceId: string, actorId: string): Promise<boolean>;
  restoreWorkspace(workspaceId: string, actorId: string): Promise<boolean>;
  listTrashWorkspaces(userId: string): Promise<DBWorkspace[]>;
  saveSnippet(snippet: DBSnippet): Promise<void>;
  listSnippets(workspaceId: string | null, userId: string): Promise<DBSnippet[]>;
  deleteSnippet(snippetId: string, userId: string): Promise<boolean>;
  checkHealth(): Promise<HealthCheckResult>;
}
