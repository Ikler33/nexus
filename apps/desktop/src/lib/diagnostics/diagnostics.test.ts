import { describe, expect, it } from 'vitest';

import { buildDiagPack, classifyProbeError, redactEndpointUrl } from './index';
import type { BuildDiagPackInput } from './types';

const baseBuild = {
  version: '0.1.0',
  branch: 'main',
  hash: 'abc1234',
  dirty: false,
};

function baseInput(over: Partial<BuildDiagPackInput> = {}): BuildDiagPackInput {
  return {
    exportedAt: '2026-07-24T12:00:00.000Z',
    version: '0.1.0',
    build: baseBuild,
    platform: 'linux',
    language: 'ru',
    vaultOpen: true,
    vaultName: 'MyVault',
    endpoints: {
      chat: { url: 'http://192.168.0.28:8080/v1', model: 'qwen', probe: 'ok' },
      embedding: { url: 'http://192.168.0.28:8083', model: 'bge', probe: 'ok' },
      fast: { url: null, model: null, probe: 'unset' },
    },
    flags: {
      agentAutonomy: 'confirm',
      agentActuatorEnabled: false,
      sandboxEnabled: false,
      shellEnable: false,
      webAllowPublicFetch: false,
      skillsLearningEnabled: false,
      delegationEnabled: false,
      researchEnabled: false,
      connectionMode: 'embedded',
    },
    ...over,
  };
}

describe('redactEndpointUrl', () => {
  it('keeps origin + pathname and strips query/hash', () => {
    expect(redactEndpointUrl('http://192.168.0.28:8080/v1/models?key=SECRET#frag')).toBe(
      'http://192.168.0.28:8080/v1/models',
    );
  });

  it('strips username/password userinfo', () => {
    expect(redactEndpointUrl('https://user:p%40ss@api.example.com/v1/chat')).toBe(
      'https://api.example.com/v1/chat',
    );
  });

  it('invalid URL → truncated string without ?/#', () => {
    const out = redactEndpointUrl('not a url?token=abc#x');
    expect(out).not.toContain('?');
    expect(out).not.toContain('#');
    expect(out).not.toContain('token=abc');
  });

  it('empty → empty', () => {
    expect(redactEndpointUrl('')).toBe('');
    expect(redactEndpointUrl('   ')).toBe('');
  });
});

describe('classifyProbeError', () => {
  it('maps common failures to short kinds', () => {
    expect(classifyProbeError(new Error('connection refused'))).toBe('connection_refused');
    expect(classifyProbeError('request timed out')).toBe('timeout');
    expect(classifyProbeError('DNS ENOTFOUND')).toBe('dns');
  });

  it('never returns long secret-looking bodies as kind', () => {
    const kind = classifyProbeError('Authorization: Bearer sk-live-SUPERSECRET');
    expect(kind).toBe('error');
    expect(kind).not.toContain('sk-');
  });
});

describe('buildDiagPack', () => {
  it('uses schema orvin.diag.v1 and ISO exportedAt', () => {
    const pack = buildDiagPack(baseInput());
    expect(pack.schema).toBe('orvin.diag.v1');
    expect(pack.exportedAt).toBe('2026-07-24T12:00:00.000Z');
  });

  it('never includes absolute vault root — only name/open', () => {
    const pack = buildDiagPack(
      baseInput({
        vaultOpen: true,
        vaultName: 'Work',
      }),
    );
    const json = JSON.stringify(pack);
    expect(pack.vault).toEqual({ open: true, name: 'Work' });
    expect(json).not.toMatch(/\/home\//);
    expect(json).not.toMatch(/C:\\\\Users/);
    // API shape has no absolute `root` field on vault
    expect('root' in pack.vault).toBe(false);
    expect(json).not.toContain('/var/');
  });

  it('vault closed → name null even if name passed', () => {
    const pack = buildDiagPack(
      baseInput({
        vaultOpen: false,
        vaultName: 'ShouldNotLeak',
      }),
    );
    expect(pack.vault).toEqual({ open: false, name: null });
  });

  it('redacts endpoint urls (query + userinfo)', () => {
    const pack = buildDiagPack(
      baseInput({
        endpoints: {
          chat: {
            url: 'http://alice:secret@192.168.0.28:8080/v1?api_key=xyz',
            model: 'qwen',
            probe: 'ok',
          },
          embedding: { url: null, model: null, probe: 'unset' },
          fast: { url: '', model: null, probe: 'unset' },
        },
      }),
    );
    expect(pack.ai.endpoints.chat.configured).toBe(true);
    expect(pack.ai.endpoints.chat.urlRedacted).toBe('http://192.168.0.28:8080/v1');
    expect(pack.ai.endpoints.chat.urlRedacted).not.toContain('secret');
    expect(pack.ai.endpoints.chat.urlRedacted).not.toContain('api_key');
    expect(pack.ai.endpoints.embedding.configured).toBe(false);
    expect(pack.ai.endpoints.embedding.urlRedacted).toBeNull();
    expect(pack.ai.endpoints.embedding.probe).toBe('unset');
  });

  it('maps flags and connection mode; socket is bool presence only', () => {
    const pack = buildDiagPack(
      baseInput({
        flags: {
          agentAutonomy: 'auto',
          agentActuatorEnabled: true,
          sandboxEnabled: true,
          shellEnable: false,
          webAllowPublicFetch: true,
          skillsLearningEnabled: true,
          delegationEnabled: true,
          researchEnabled: false,
          connectionMode: 'local',
          localSocketConfigured: true,
        },
      }),
    );
    expect(pack.ai.flags.agentAutonomy).toBe('auto');
    expect(pack.ai.flags.agentActuatorEnabled).toBe(true);
    expect(pack.ai.flags.connectionMode).toBe('local');
    expect(pack.ai.flags.localSocketConfigured).toBe(true);
    const json = JSON.stringify(pack);
    expect(json).not.toContain('agentd.sock');
    expect(json).not.toContain('/tmp/');
  });

  it('records unset/skipped probes and optional notes', () => {
    const pack = buildDiagPack(
      baseInput({
        vaultOpen: false,
        vaultName: null,
        endpoints: {
          chat: { probe: 'skipped' },
          embedding: { probe: 'skipped' },
          fast: { probe: 'skipped' },
        },
        notes: ['vault closed → probes skipped'],
      }),
    );
    expect(pack.ai.endpoints.chat.probe).toBe('skipped');
    expect(pack.notes).toEqual(['vault closed → probes skipped']);
  });

  it('includes app build info and short userAgent', () => {
    const pack = buildDiagPack(
      baseInput({
        build: { ...baseBuild, dirty: true, branch: 'fix/u12' },
        userAgent: 'Mozilla/5.0 OrvinTest',
      }),
    );
    expect(pack.app.build.branch).toBe('fix/u12');
    expect(pack.app.build.dirty).toBe(true);
    expect(pack.runtime.userAgent).toBe('Mozilla/5.0 OrvinTest');
  });
});
