import config from './config.js';

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const currentLevel = LEVELS[config.logLevel] ?? LEVELS.info;

export function log(level, event, data = {}) {
  if ((LEVELS[level] ?? LEVELS.info) < currentLevel) return;
  const entry = {
    time: new Date().toISOString(),
    level,
    event,
    ...data
  };
  const line = JSON.stringify(entry);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export const logDebug = (event, data) => log('debug', event, data);
export const logInfo = (event, data) => log('info', event, data);
export const logWarn = (event, data) => log('warn', event, data);
export const logError = (event, data) => log('error', event, data);