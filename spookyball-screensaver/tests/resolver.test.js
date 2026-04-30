import { jest } from '@jest/globals';

const getMock = jest.fn();
const setMock = jest.fn();
const requestJiraMock = jest.fn();

jest.unstable_mockModule('@forge/resolver', () => ({
  makeResolver: (handlers) => handlers
}));

jest.unstable_mockModule('@forge/api', () => ({
  default: {
    asUser: () => ({
      requestJira: requestJiraMock
    })
  },
  route: (strings, ...values) =>
    strings.reduce((acc, part, index) => `${acc}${part}${values[index] ?? ''}`, '')
}));

jest.unstable_mockModule('@forge/kvs', () => ({
  kvs: {
    get: getMock,
    set: setMock
  }
}));

const { handler } = await import('../src/index.js');

function permissionResponse(permissions) {
  return {
    json: async () => ({
      permissions
    })
  };
}

describe('resolver', () => {
  beforeEach(() => {
    getMock.mockReset();
    setMock.mockReset();
    requestJiraMock.mockReset();
  });

  test('returns admin defaults and project index', async () => {
    requestJiraMock.mockResolvedValueOnce(
      permissionResponse({
        ADMINISTER: {
          havePermission: true
        }
      })
    );
    getMock
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(['ENG', 'OPS']);

    const result = await handler.getAdminSettings();

    expect(result).toEqual({
      siteSettings: {
        defaultDelaySeconds: 300,
        defaultPreset: 'tunnel',
        defaultQuality: 'high',
        defaultShowHud: true
      },
      configuredProjects: ['ENG', 'OPS']
    });
  });

  test('saveAdminSettings rejects non-admin users', async () => {
    requestJiraMock.mockResolvedValueOnce(
      permissionResponse({
        ADMINISTER: {
          havePermission: false
        }
      })
    );

    await expect(
      handler.saveAdminSettings({
        payload: {
          defaultDelaySeconds: 120
        }
      })
    ).rejects.toThrow('FORBIDDEN');
  });

  test('saveProjectSettings sanitizes overrides and maintains enabled index', async () => {
    requestJiraMock.mockResolvedValueOnce(
      permissionResponse({
        ADMINISTER_PROJECTS: {
          havePermission: true
        }
      })
    );
    getMock
      .mockResolvedValueOnce(['OPS'])
      .mockResolvedValueOnce({
        defaultDelaySeconds: 240,
        defaultPreset: 'spookyball',
        defaultQuality: 'medium',
        defaultShowHud: false
      });

    const result = await handler.saveProjectSettings({
      payload: {
        enabled: true,
        delaySecondsOverride: 15,
        presetOverride: 'wrong',
        qualityOverride: 'high',
        showHudOverride: 1
      },
      context: {
        extension: {
          project: {
            key: 'ENG'
          }
        }
      }
    });

    expect(setMock).toHaveBeenNthCalledWith(1, 'spookyball:project:ENG', {
      enabled: true,
      delaySecondsOverride: 30,
      presetOverride: null,
      qualityOverride: 'high',
      showHudOverride: true
    });
    expect(setMock).toHaveBeenNthCalledWith(2, 'spookyball:projects', ['ENG', 'OPS']);
    expect(result.effectiveSettings).toEqual({
      delaySeconds: 30,
      preset: 'spookyball',
      quality: 'high',
      showHud: true
    });
  });

  test('getRuntimeConfig disables screensaver outside enabled projects', async () => {
    getMock
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(undefined);

    const result = await handler.getRuntimeConfig({
      context: {
        extension: {
          project: {
            key: 'ENG'
          },
          issue: {
            key: 'ENG-14'
          }
        }
      }
    });

    expect(result).toEqual({
      active: false,
      issueKey: 'ENG-14',
      projectKey: 'ENG',
      runtime: {
        delaySeconds: 300,
        preset: 'tunnel',
        quality: 'high',
        showHud: true
      },
      source: {
        siteSettings: {
          defaultDelaySeconds: 300,
          defaultPreset: 'tunnel',
          defaultQuality: 'high',
          defaultShowHud: true
        },
        projectSettings: {
          enabled: false,
          delaySecondsOverride: null,
          presetOverride: null,
          qualityOverride: null,
          showHudOverride: null
        }
      }
    });
  });

  test('healthcheck returns ok', async () => {
    const result = await handler.healthcheck();
    expect(result).toEqual({ ok: true, app: 'spookyball-screensaver-for-jira' });
  });
});
