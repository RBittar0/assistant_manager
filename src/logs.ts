import { watchAgentLog } from "./utils/agent-log.js";

/**
 * Segundo terminal — acompanha em tempo real a execução do agente
 * enquanto o operador interage via `npm run chat`.
 */
watchAgentLog();
