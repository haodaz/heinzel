export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

export interface GateConfig {
  teamCode: string;
  sessionSecret: string;
}

export const MIN_SESSION_SECRET_LENGTH = 32;

/** Reads the team-code settings from .env.local (or the host's environment variables). */
export function readGateConfig(
  env: Readonly<Record<string, string | undefined>> = process.env,
): GateConfig {
  const teamCode = env.TEAM_CODE?.trim();
  const sessionSecret = env.SESSION_SECRET?.trim();
  if (!teamCode) {
    throw new ConfigError("TEAM_CODE is not set");
  }
  if (!sessionSecret || sessionSecret.length < MIN_SESSION_SECRET_LENGTH) {
    throw new ConfigError(`SESSION_SECRET must be at least ${MIN_SESSION_SECRET_LENGTH} characters`);
  }
  return { teamCode, sessionSecret };
}
