// One place for log lines, so tests can stay quiet.

const quiet = process.env.NODE_ENV === 'test' || process.argv.includes('--test');

function write(level, message, details) {
  if (quiet) return;
  const line = { at: new Date().toISOString(), level, message, ...details };
  process.stderr.write(`${JSON.stringify(line)}\n`);
}

export const log = {
  info: (message, details) => write('info', message, details),
  warn: (message, details) => write('warn', message, details),
  error: (message, details) => write('error', message, details),
};
