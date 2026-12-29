import NextAuth from "next-auth";
import { playerAuthOptions } from "@/lib/player-auth";

const handler = playerAuthOptions
  ? NextAuth(playerAuthOptions)
  : () => new Response(null, { status: 404 });

export { handler as GET, handler as POST };
