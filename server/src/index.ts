import { login } from './discord';
import { startWebSocketServer } from './websocket';

async function main() {
    if (await login()) startWebSocketServer();
}

main();
