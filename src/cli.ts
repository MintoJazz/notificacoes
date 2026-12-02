import { runCli } from './adapters/cli/cli.js';
import { createContainer, loadConfig } from './main.js';

const container = await createContainer(loadConfig());
const code = await runCli(process.argv.slice(2), container.useCases, {
  out: (text) => console.log(text),
  err: (text) => console.error(text),
});
await container.close();
process.exitCode = code;
