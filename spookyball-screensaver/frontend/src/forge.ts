import { invoke } from '@forge/bridge';

export type Preset = 'spookyball' | 'tunnel';
export type Quality = 'low' | 'medium' | 'high';

export type RuntimeSettings = {
  delaySeconds: number;
  preset: Preset;
  quality: Quality;
  showHud: boolean;
};

export type SiteSettings = {
  defaultDelaySeconds: number;
  defaultPreset: Preset;
  defaultQuality: Quality;
  defaultShowHud: boolean;
};

export type ProjectSettings = {
  enabled: boolean;
  delaySecondsOverride: number | null;
  presetOverride: Preset | null;
  qualityOverride: Quality | null;
  showHudOverride: boolean | null;
};

export type AdminSettingsResponse = {
  siteSettings: SiteSettings;
  configuredProjects: string[];
};

export type ProjectSettingsResponse = {
  projectKey: string;
  siteSettings: SiteSettings;
  projectSettings: ProjectSettings;
  effectiveSettings: RuntimeSettings;
};

export type RuntimeConfigResponse =
  | {
      active: false;
      reason: string;
    }
  | {
      active: true;
      projectKey: string;
      issueKey: string | null;
      runtime: RuntimeSettings;
      source: {
        siteSettings: SiteSettings;
        projectSettings: ProjectSettings;
      };
    };

export async function getAdminSettings(): Promise<AdminSettingsResponse> {
  return invoke('getAdminSettings');
}

export async function saveAdminSettings(
  settings: SiteSettings
): Promise<{ ok: boolean; siteSettings: SiteSettings }> {
  return invoke('saveAdminSettings', settings);
}

export async function getProjectSettings(): Promise<ProjectSettingsResponse> {
  return invoke('getProjectSettings');
}

export async function saveProjectSettings(
  settings: ProjectSettings
): Promise<{ ok: boolean; projectKey: string; projectSettings: ProjectSettings; effectiveSettings: RuntimeSettings }> {
  return invoke('saveProjectSettings', settings);
}

export async function getRuntimeConfig(): Promise<RuntimeConfigResponse> {
  return invoke('getRuntimeConfig');
}
