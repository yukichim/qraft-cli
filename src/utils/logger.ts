const isColorEnabled = !process.env["NO_COLOR"];

function colorize(code: string, text: string): string {
  if (!isColorEnabled) return text;
  return `\x1b[${code}m${text}\x1b[0m`;
}

export function info(msg: string): void {
  console.log(colorize("34", `ℹ ${msg}`));
}

export function success(msg: string): void {
  console.log(colorize("32", `✅ ${msg}`));
}

export function warn(msg: string): void {
  console.log(colorize("33", `⚠ ${msg}`));
}

export function error(msg: string): void {
  console.error(colorize("31", `✖ ${msg}`));
}

export function dim(msg: string): string {
  return colorize("90", msg);
}
