/**
 * U12 — redacted support pack schema `orvin.diag.v1`.
 * Never put API keys, absolute vault roots, raw local.json, or full socket paths here.
 */
import type { BuildInfo } from '../api/app/types';

export type DiagSchemaVersion = 'orvin.diag.v1';

/** Final probe outcomes in an export (UI may also use `checking` before export). */
export type DiagProbeStatus = 'ok' | 'fail' | 'unset' | 'skipped';

export interface DiagEndpointSnapshot {
  configured: boolean;
  /** Origin + pathname only (see `redactEndpointUrl`). */
  urlRedacted: string | null;
  model: string | null;
  probe: DiagProbeStatus;
  /** Short error class (`timeout`, `connection_refused`, …) — never raw bodies/secrets. */
  errorKind?: string;
}

export interface DiagAiFlags {
  agentAutonomy: string | null;
  agentActuatorEnabled: boolean;
  sandboxEnabled: boolean;
  shellEnable: boolean;
  webAllowPublicFetch: boolean;
  skillsLearningEnabled: boolean;
  delegationEnabled: boolean;
  researchEnabled: boolean;
  connectionMode: string;
  /** Presence only — never the socket path string. */
  localSocketConfigured?: boolean;
}

export interface DiagPack {
  schema: DiagSchemaVersion;
  exportedAt: string;
  app: {
    version: string;
    build: BuildInfo;
  };
  runtime: {
    platform: string;
    language: string;
    /** Shortened UA if provided (optional). */
    userAgent?: string;
  };
  vault: {
    open: boolean;
    name: string | null;
  };
  ai: {
    endpoints: {
      chat: DiagEndpointSnapshot;
      embedding: DiagEndpointSnapshot;
      fast: DiagEndpointSnapshot;
    };
    flags: DiagAiFlags;
  };
  notes?: string[];
}

export type DiagEndpointKey = keyof DiagPack['ai']['endpoints'];

/** Input for a single endpoint before redaction. */
export interface DiagEndpointInput {
  url?: string | null;
  model?: string | null;
  probe: DiagProbeStatus;
  errorKind?: string;
}

export interface BuildDiagPackInput {
  exportedAt?: string | Date;
  version: string;
  build: BuildInfo;
  platform: string;
  language: string;
  userAgent?: string;
  vaultOpen: boolean;
  /** Display name only — never absolute root. */
  vaultName: string | null;
  endpoints: Record<DiagEndpointKey, DiagEndpointInput>;
  flags: DiagAiFlags;
  notes?: string[];
}
