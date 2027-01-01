import assert from "node:assert/strict";
import { test } from "node:test";
import { authMethodVisibility } from "../src/lib/auth-methods-display";

test("email-only login has no empty OAuth block or misleading or-divider", () => {
  assert.deepEqual(authMethodVisibility(0, false), {
    showProviders: false,
    showEmailDivider: false,
  });
});

test("configured OAuth or available guests keep an email alternative divider", () => {
  assert.deepEqual(authMethodVisibility(0, true), {
    showProviders: false,
    showEmailDivider: true,
  });
  assert.deepEqual(authMethodVisibility(1, false), {
    showProviders: true,
    showEmailDivider: true,
  });
  assert.deepEqual(authMethodVisibility(2, true), {
    showProviders: true,
    showEmailDivider: true,
  });
});
