import { expect, it } from "vitest";
import { titleFromCode } from "../src/auto-title.ts";

it.each<[language: string, code: string, title: string]>([
  ["typescript", "export function debounce(fn: Fn, ms: number) {\n  let t: number;\n}", "debounce(fn, ms)"],
  ["typescript", "// Runs `fn` once, `ms` after the last call.\nexport function debounce<T>(fn: T, ms = 200) {}", "Runs `fn` once, `ms` after the last call"],
  ["javascript", "// eslint-disable-next-line\nconst sleep = (ms) => new Promise((r) => setTimeout(r, ms));", "sleep(ms)"],
  ["javascript", "import React from 'react';\n\nexport default function UserCard({ user, onClose }) {\n  return <div>{user.name}</div>;\n}", "UserCard component"],
  ["javascript", "function useDebounce({ value, delay }) {}", "useDebounce(…)"],
  ["javascript", "document.querySelector('#save').addEventListener('click', save);", "document.querySelector('#save').addEventListener('click', save)"],
  ["typescript", "interface User {\n  id: string;\n}", "interface User"],
  ["typescript", "export type Result<T> = { ok: true; value: T } | { ok: false };", "type Result"],
  ["python", "import time\n\ndef retry(fn, *, attempts=5, base=0.5):\n    pass", "retry(…)"],
  ["python", "class Dog(Animal):\n    def bark(self, loud):\n        pass", "class Dog"],
  ["python", "    def bark(self, loud):\n        print('Woof')", "bark(loud)"],
  ["go", "func (r *UserRepo) Find(ctx context.Context, id int) (*User, error) {\n}", "UserRepo.Find()"],
  ["go", "type Person struct {\n  Name string\n}", "struct Person"],
  ["rust", "pub fn area(&self, scale: f64) -> f64 {\n  1.0\n}", "area(scale)"],
  ["java", "public int add(int a, int b) {\n  return a + b;\n}", "add(a, b)"],
  ["c", "static char *trim(char *s, size_t n) {\n  return s;\n}", "trim(s, n)"],
  ["kotlin", "data class Invoice(val id: String)", "class Invoice"],
  ["sql", "SELECT c.name, SUM(o.total) AS revenue\nFROM orders o\nJOIN customers c ON c.id = o.customer_id\nGROUP BY 1;", "Select from orders, customers"],
  ["sql", "with recent as (select * from events where day > now()) select * from recent join users u using (id)", "Select from events, users"],
  ["sql", "CREATE TABLE IF NOT EXISTS sessions (id uuid primary key);", "Create table sessions"],
  ["sql", "-- Top customers by revenue, last 30 days\nSELECT 1;", "Top customers by revenue, last 30 days"],
  ["bash", "docker compose up -d\ndocker ps", "docker compose up -d"],
  ["bash", "#!/usr/bin/env bash\nset -euo pipefail\n\npg_dump \"$DATABASE_URL\" | gzip > backup.sql.gz", "pg_dump \"$DATABASE_URL\" | gzip > backup.sql.gz"],
  ["dockerfile", "FROM node:22-alpine AS build\nWORKDIR /app", "Image from node:22-alpine"],
  ["yaml", "apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: web\nspec:\n  replicas: 3", "Deployment web"],
  ["yaml", "name: CI\non: [push]", "CI"],
  ["yaml", "services:\n  db:\n    image: postgres:16\nvolumes:\n  data:", "services, volumes"],
  ["json", "{\n  \"compilerOptions\": {\n    \"strict\": true\n  },\n  \"include\": [\"src\"]\n}", "compilerOptions, include"],
  ["json", '  "scripts": {\n    "build": "vite build"\n  },\n  "type": "module"', "scripts, type"],
  ["css", ".card:hover {\n  color: red;\n}", ".card:hover"],
  ["markdown", "Intro\n\n## Getting **started**\n", "Getting started"],
  ["graphql", "query GetUser($id: ID!) {\n  user(id: $id) { name }\n}", "query GetUser"],
  ["plaintext", "TypeError: Cannot read properties of undefined (reading 'map')\n    at App (App.js:12:5)", "TypeError: Cannot read properties of undefined (reading 'map')"],
  ["plaintext", "", ""],
])("%s: %j", (language, code, title) => expect(titleFromCode(code, language)).toBe(title));

it("keeps long titles to one readable line, quickly", () => {
  expect(titleFromCode("word ".repeat(60), "plaintext")).toMatch(/^(?:word )+word…$/);
  for (const text of ["(".repeat(20_000), "a ".repeat(10_000), "function a(".repeat(2_000), "const x = (".repeat(2_000), "int a ".repeat(3_300), "- a: ".repeat(4_000), "x{".repeat(10_000), "\n ".repeat(10_000)]) {
    for (const language of ["typescript", "java", "yaml", "css", "sql", "json"]) {
      const start = performance.now();
      titleFromCode(text, language);
      expect(performance.now() - start, `${language} ${text.slice(0, 12)}`).toBeLessThan(300);
    }
  }
});
