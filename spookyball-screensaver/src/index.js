import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { makeResolver } from '@forge/resolver';

const SITE_SETTINGS_KEY = 'spookyball:site-settings';
const PROJECT_INDEX_KEY = 'spookyball:projects';
const PROJECT_SETTINGS_KEY = (projectKey) => `spookyball:project:${projectKey}`;

const allowedPresets = new Set(['spookyball', 'tunnel']);
const allowedQualities = new Set(['low', 'medium', 'high']);

const defaultSiteSettings = Object.freeze({
  defaultDelaySeconds: 300,
  defaultPreset: 'tunnel',
  defaultQuality: 'high',
  defaultShowHud: true
});

const defaultProjectSettings = Object.freeze({
  enabled: false,
  delaySecondsOverride: null,
  presetOverride: null,
  qualityOverride: null,
  showHudOverride: null
});

function sanitizeInteger(value, fallback, min, max) {
  const parsed = Number.parseInt(String(value), 10);
  if (Number.isNaN(parsed)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, parsed));
}

function sanitizeSiteSettings(payload) {
  return {
    defaultDelaySeconds: sanitizeInteger(payload?.defaultDelaySeconds, 300, 30, 3600),
    defaultPreset: allowedPresets.has(payload?.defaultPreset) ? payload.defaultPreset : 'tunnel',
    defaultQuality: allowedQualities.has(payload?.defaultQuality) ? payload.defaultQuality : 'high',
    defaultShowHud: payload?.defaultShowHud !== false
  };
}

function sanitizeProjectSettings(payload) {
  return {
    enabled: Boolean(payload?.enabled),
    delaySecondsOverride:
      payload?.delaySecondsOverride === null ||
      payload?.delaySecondsOverride === undefined ||
      payload?.delaySecondsOverride === ''
        ? null
        : sanitizeInteger(payload.delaySecondsOverride, 300, 30, 3600),
    presetOverride:
      payload?.presetOverride === null || payload?.presetOverride === undefined || payload?.presetOverride === ''
        ? null
        : allowedPresets.has(payload.presetOverride)
          ? payload.presetOverride
          : null,
    qualityOverride:
      payload?.qualityOverride === null ||
      payload?.qualityOverride === undefined ||
      payload?.qualityOverride === ''
        ? null
        : allowedQualities.has(payload.qualityOverride)
          ? payload.qualityOverride
          : null,
    showHudOverride:
      payload?.showHudOverride === null || payload?.showHudOverride === undefined
        ? null
        : Boolean(payload.showHudOverride)
  };
}

function mergeRuntimeConfig(siteSettings, projectSettings) {
  return {
    delaySeconds: projectSettings.delaySecondsOverride ?? siteSettings.defaultDelaySeconds,
    preset: projectSettings.presetOverride ?? siteSettings.defaultPreset,
    quality: projectSettings.qualityOverride ?? siteSettings.defaultQuality,
    showHud: projectSettings.showHudOverride ?? siteSettings.defaultShowHud
  };
}

async function getSiteSettings() {
  return {
    ...defaultSiteSettings,
    ...((await kvs.get(SITE_SETTINGS_KEY)) ?? {})
  };
}

async function getProjectSettings(projectKey) {
  return {
    ...defaultProjectSettings,
    ...((await kvs.get(PROJECT_SETTINGS_KEY(projectKey))) ?? {})
  };
}

async function assertGlobalAdmin() {
  const response = await api
    .asUser()
    .requestJira(route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
  const body = await response.json();
  const allowed = body?.permissions?.ADMINISTER?.havePermission;
  if (!allowed) {
    throw new Error('FORBIDDEN: Jira admin permission required.');
  }
}

async function assertProjectAdmin(projectKey) {
  const response = await api
    .asUser()
    .requestJira(route`/rest/api/3/mypermissions?projectKey=${projectKey}&permissions=ADMINISTER_PROJECTS`);
  const body = await response.json();
  const allowed = body?.permissions?.ADMINISTER_PROJECTS?.havePermission;
  if (!allowed) {
    throw new Error(`FORBIDDEN: Project admin permission required for ${projectKey}.`);
  }
}

async function updateProjectIndex(projectKey, enabled) {
  const current = new Set((await kvs.get(PROJECT_INDEX_KEY)) ?? []);
  if (enabled) {
    current.add(projectKey);
  } else {
    current.delete(projectKey);
  }
  await kvs.set(PROJECT_INDEX_KEY, [...current].sort());
}

const handlers = {
  getAdminSettings: async () => {
  await assertGlobalAdmin();
  const siteSettings = await getSiteSettings();
  const configuredProjects = (await kvs.get(PROJECT_INDEX_KEY)) ?? [];

  return {
    siteSettings,
    configuredProjects
  };
  },

  saveAdminSettings: async ({ payload }) => {
  await assertGlobalAdmin();
  const siteSettings = sanitizeSiteSettings(payload);
  await kvs.set(SITE_SETTINGS_KEY, siteSettings);
  return {
    ok: true,
    siteSettings
  };
  },

  getProjectSettings: async ({ context }) => {
  const projectKey = context?.extension?.project?.key;
  if (!projectKey) {
    throw new Error('Project context is required.');
  }

  await assertProjectAdmin(projectKey);

  const siteSettings = await getSiteSettings();
  const projectSettings = await getProjectSettings(projectKey);

  return {
    projectKey,
    siteSettings,
    projectSettings,
    effectiveSettings: mergeRuntimeConfig(siteSettings, projectSettings)
  };
  },

  saveProjectSettings: async ({ payload, context }) => {
  const projectKey = context?.extension?.project?.key;
  if (!projectKey) {
    throw new Error('Project context is required.');
  }

  await assertProjectAdmin(projectKey);

  const projectSettings = sanitizeProjectSettings(payload);
  await kvs.set(PROJECT_SETTINGS_KEY(projectKey), projectSettings);
  await updateProjectIndex(projectKey, projectSettings.enabled);

  const siteSettings = await getSiteSettings();

  return {
    ok: true,
    projectKey,
    projectSettings,
    effectiveSettings: mergeRuntimeConfig(siteSettings, projectSettings)
  };
  },

  getRuntimeConfig: async ({ context }) => {
  const projectKey = context?.extension?.project?.key;
  const issueKey = context?.extension?.issue?.key ?? null;
  if (!projectKey) {
    return {
      active: false,
      reason: 'no-project-context'
    };
  }

  const siteSettings = await getSiteSettings();
  const projectSettings = await getProjectSettings(projectKey);
  const runtime = mergeRuntimeConfig(siteSettings, projectSettings);

  return {
    active: projectSettings.enabled,
    projectKey,
    issueKey,
    runtime,
    source: {
      siteSettings,
      projectSettings
    }
  };
  },

  healthcheck: async () => ({
    ok: true,
    app: 'spookyball-screensaver-for-jira'
  })
};

export const handler = makeResolver(handlers);
