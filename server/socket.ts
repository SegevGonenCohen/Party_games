import type { Server } from "socket.io";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export function setupSocket(io: Server): void {
  io.on("connection", (socket) => {
    // Player authenticates with their token
    socket.on("authenticate", async (token: string) => {
      if (!token || typeof token !== "string") return;

      const player = await prisma.player.findUnique({ where: { token } });
      if (player) {
        socket.join(`player:${player.id}`);
        socket.data.playerId = player.id;
      }
    });

    // Admin joins admin room
    socket.on("admin-join", (password: string) => {
      if (password === process.env.ADMIN_PASSWORD) {
        socket.join("admin");
      }
    });

    socket.on("disconnect", () => {
      // Cleanup if needed
    });
  });
}
