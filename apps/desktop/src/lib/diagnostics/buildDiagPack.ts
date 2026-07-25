import { redactEndpointUrl } from './redact';
import type {
  BuildDiagPackInput,
  DiagEndpointInput,
  DiagEndpointSnapshot,
  DiagPack,
} from './types';

function toIso(exportedAt: string | Date | undefined): string {
  if (exportedAt instanceof Date) return exportedAt.toISOString();
  if (typeof exportedAt === 'string' && exportedAt.trim()) return exportedAt;
  return new Date().toISOString();
}

function shortUa(ua: string | undefined): string | undefined {
  if (!ua) return undefined;
  const t = ua.trim();
  if (!t) return undefined;
  return t.length > 120 ? `${t.slice(0, 117)}...` : t;
}

function mapEndpoint(input: DiagEndpointInput): DiagEndpointSnapshot {
  const url = input.url?.trim() || '';
  const configured = Boolean(url);
  const snap: DiagEndpointSnapshot = {
    configured,
    urlRedacted: configured ? redactEndpointUrl(url) : null,
    model: input.model?.trim() ? input.model.trim() : null,
    probe: input.probe,
  };
  if (input.errorKind) snap.errorKind = input.errorKind;
  return snap;
}

/**
 * Pure builder for `orvin.diag.v1`. Does not accept vault root — only name/open.
 */
export function buildDiagPack(input: BuildDiagPackInput): DiagPack {
  const pack: DiagPack = {
    schema: 'orvin.diag.v1',
    exportedAt: toIso(input.exportedAt),
    app: {
      version: input.version,
      build: { ...input.build },
    },
    runtime: {
      platform: input.platform,
      language: input.language,
    },
    vault: {
      open: input.vaultOpen,
      name: input.vaultOpen ? (input.vaultName ?? null) : null,
    },
    ai: {
      endpoints: {
        chat: mapEndpoint(input.endpoints.chat),
        embedding: mapEndpoint(input.endpoints.embedding),
        fast: mapEndpoint(input.endpoints.fast),
      },
      flags: {
        agentAutonomy: input.flags.agentAutonomy,
        agentActuatorEnabled: input.flags.agentActuatorEnabled,
        sandboxEnabled: input.flags.sandboxEnabled,
        shellEnable: input.flags.shellEnable,
        webAllowPublicFetch: input.flags.webAllowPublicFetch,
        skillsLearningEnabled: input.flags.skillsLearningEnabled,
        delegationEnabled: input.flags.delegationEnabled,
        researchEnabled: input.flags.researchEnabled,
        connectionMode: input.flags.connectionMode,
      },
    },
  };

  if (input.flags.localSocketConfigured !== undefined) {
    pack.ai.flags.localSocketConfigured = Boolean(input.flags.localSocketConfigured);
  }

  const ua = shortUa(input.userAgent);
  if (ua) pack.runtime.userAgent = ua;

  if (input.notes && input.notes.length > 0) {
    pack.notes = [...input.notes];
  }

  return pack;
}
