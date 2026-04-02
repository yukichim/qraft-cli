#!/usr/bin/env node
import { Command } from "commander";
import { registerDomainCommand } from "./commands/domain";
import { registerHealthCommand } from "./commands/health";
import { registerGlossaryCommand } from "./commands/glossary";
import { registerInitCommand } from "./commands/init";
import { registerSpecsCommand } from "./commands/specs";
import { registerTestReportCommand } from "./commands/test-report";
import { registerTraceCommand } from "./commands/trace";
import { registerTemplatesCommand } from "./commands/templates";
import { registerCheckCommand } from "./commands/check";

const program = new Command();

program
  .name("qraft")
  .description("Qraft CLI — AI駆動開発のための仕様・テスト・ドメイン知識管理")
  .version("0.1.0");

registerInitCommand(program);
registerSpecsCommand(program);
registerTestReportCommand(program);
registerGlossaryCommand(program);
registerDomainCommand(program);
registerHealthCommand(program);
registerTraceCommand(program);
registerCheckCommand(program);
registerTemplatesCommand(program);

program.parse();
