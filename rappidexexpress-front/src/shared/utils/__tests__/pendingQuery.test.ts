import assert from "node:assert/strict";
import test from "node:test";
import { clearCompletedQuery, isDuplicateScheduledQuery } from "../pendingQuery";

test("evita somente uma consulta periódica idêntica que ainda está em andamento", () => {
  const pending = { requestId: 1, scope: "city-A:admin" };
  assert.equal(isDuplicateScheduledQuery(pending, "city-A:admin"), true);
  assert.equal(isDuplicateScheduledQuery(pending, "city-B:admin"), false);
  assert.equal(isDuplicateScheduledQuery(pending, "city-A:motoboy"), false);
  assert.equal(isDuplicateScheduledQuery(null, "city-A:admin"), false);
});

test("uma resposta antiga não remove a marcação da consulta mais recente", () => {
  const current = { requestId: 2, scope: "city-B:admin" };
  assert.equal(clearCompletedQuery(current, 1), current);
  assert.equal(clearCompletedQuery(current, 2), null);
  assert.equal(clearCompletedQuery(null, 2), null);
});
