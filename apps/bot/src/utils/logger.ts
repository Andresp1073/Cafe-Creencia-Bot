export type LogLevel = "fatal" | "error" | "warn" | "info" | "debug" | "trace" | "silent";

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  silent: 0,
  fatal: 1,
  error: 2,
  warn: 3,
  info: 4,
  debug: 5,
  trace: 6,
};

export interface Logger {
  debug(message: string, meta?: Record<string, unknown>): void;
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
}

const write = (
  level: Exclude<LogLevel, "silent">,
  message: string,
  context: Record<string, unknown>,
  meta?: Record<string, unknown>,
): void => {
  const entry = {
    time: new Date().toISOString(),
    level,
    message,
    ...context,
    ...meta,
  };

  let line: string;
  try {
    line = JSON.stringify(entry);
  } catch {
    line = JSON.stringify({
      time: entry.time,
      level,
      message,
      logError: "No se pudo serializar el contexto del log",
    });
  }

  if (level === "error" || level === "fatal") {
    console.error(line);
    return;
  }

  if (level === "warn") {
    console.warn(line);
    return;
  }

  console.log(line);
};

export const createLogger = (level: LogLevel, context: Record<string, unknown> = {}): Logger => {
  const threshold = LEVEL_WEIGHT[level];

  const shouldWrite = (candidate: Exclude<LogLevel, "silent">): boolean =>
    threshold !== 0 && LEVEL_WEIGHT[candidate] <= threshold;

  return {
    debug(message, meta) {
      if (shouldWrite("debug")) {
        write("debug", message, context, meta);
      }
    },
    info(message, meta) {
      if (shouldWrite("info")) {
        write("info", message, context, meta);
      }
    },
    warn(message, meta) {
      if (shouldWrite("warn")) {
        write("warn", message, context, meta);
      }
    },
    error(message, meta) {
      if (shouldWrite("error")) {
        write("error", message, context, meta);
      }
    },
  };
};
