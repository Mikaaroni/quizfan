import 'dotenv/config';
import http from 'node:http';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@quiz-platform/shared';
import { createApp, getAllowedOrigins } from './app.js';
import { registerSocketHandlers } from './socket/registerSocketHandlers.js';

const PORT = Number(process.env.PORT || 4000);

const app = createApp();
const server = http.createServer(app);

const io = new Server<ClientToServerEvents, ServerToClientEvents>(server, {
  cors: {
    origin: getAllowedOrigins(),
    credentials: true,
  },
});

registerSocketHandlers(io);

server.listen(PORT, () => {
  console.log(`QuizFun server listening on http://localhost:${PORT}`);
});
