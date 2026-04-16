/**
 * Durable agent memory — backed by Prisma (`Memory` model).
 */

import { prisma } from "@/lib/db";

export async function getMemoriesForUser(userId: string) {
  return prisma.memory.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });
}

export async function createMemoryEntry(
  userId: string,
  content: string,
  embedding: number[],
) {
  return prisma.memory.create({
    data: {
      userId,
      content,
      embedding: JSON.stringify(embedding),
    },
  });
}
