import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import { PrismaAdapter } from "@next-auth/prisma-adapter";
import { prisma } from "./prisma";
import { isAdminEmail } from "./admin";
import bcrypt from "bcryptjs";

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma),
  providers: [
    CredentialsProvider({
      name: "Email",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        name: { label: "Name", type: "text" },
        isSignUp: { label: "Sign Up", type: "hidden" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;

        if (credentials.isSignUp === "true") {
          const existing = await prisma.user.findUnique({
            where: { email: credentials.email },
          });

          if (existing) {
            if (existing.hashedPassword) {
              throw new Error("Account already exists. Please sign in.");
            }
            // Passwordless account exists — this is an invited coach.
            // They must claim it via the reset link, not by signing up,
            // so someone else can't race them and take the account.
            throw new Error(
              "This email has a pending invite. Use the invite link your coach sent to set your password.",
            );
          }

          const hashed = await bcrypt.hash(credentials.password, 12);
          const user = await prisma.user.create({
            data: {
              email: credentials.email,
              name: credentials.name || credentials.email.split("@")[0],
              hashedPassword: hashed,
            },
          });
          return { id: user.id, email: user.email, name: user.name };
        }

        const user = await prisma.user.findUnique({
          where: { email: credentials.email },
        });
        if (!user || !user.hashedPassword) return null;

        const valid = await bcrypt.compare(credentials.password, user.hashedPassword);
        if (!valid) return null;

        return { id: user.id, email: user.email, name: user.name };
      },
    }),
    ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? [
          GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          }),
        ]
      : []),
  ],
  session: { strategy: "jwt" },
  callbacks: {
    async jwt({ token, user }) {
      if (user) token.userId = user.id;
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        const u = session.user as { id?: string; isAdmin?: boolean };
        u.id = token.userId as string;
        u.isAdmin = isAdminEmail(session.user.email);
        const dbUser = await prisma.user.findUnique({
          where: { id: token.userId as string },
          select: { name: true },
        });
        if (dbUser) session.user.name = dbUser.name;
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
  },
};
