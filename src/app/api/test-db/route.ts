import { prisma } from "@/lib/db";

export async function GET() {
  try {
    // Check DB connection first
    const userCount = await prisma.user.count();

    // Create a test user
    const user = await prisma.user.create({
      data: {
        name: "Test User",
      },
    });

    // Add memory
    const memory = await prisma.memory.create({
      data: {
        userId: user.id,
        content: "DB test successful",
        embedding: JSON.stringify([0.1, 0.2, 0.3]),
      },
    });

    const allUsers = await prisma.user.count();
    const allMemories = await prisma.memory.count();

    return Response.json({
      status: "OK ✅",
      initialUserCount: userCount,
      newUser: user,
      memory,
      totalUsers: allUsers,
      totalMemories: allMemories,
    });
  } catch (err: any) {
    return Response.json(
      {
        status: "FAILED ❌",
        error: err.message,
      },
      { status: 500 }
    );
  }
}