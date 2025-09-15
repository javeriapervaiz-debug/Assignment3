// src/hooks.server.ts

import { SvelteKitAuth } from '@auth/sveltekit';
import { DrizzleAdapter } from '@auth/drizzle-adapter';
import { db } from '$lib/server/db';
import * as schema from '$lib/server/db/schema';
import Credentials from '@auth/sveltekit/providers/credentials';
import Google from '@auth/sveltekit/providers/google';
import GitHub from '@auth/sveltekit/providers/github';
import bcrypt from 'bcrypt';
import { env } from '$env/dynamic/private';

export const { handle } = SvelteKitAuth({
  // Note: With JWT strategy, we still use the adapter for user/account storage
  // but sessions are managed via JWT tokens
  adapter: DrizzleAdapter(db, {
    usersTable: schema.users,
    accountsTable: schema.accounts,
    sessionsTable: schema.sessions,
    verificationTokensTable: schema.verificationTokens,
  }),
  providers: [
    Google({
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
    }),
    GitHub({
      clientId: env.GITHUB_ID,
      clientSecret: env.GITHUB_SECRET,
    }),
    Credentials({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        console.log('🔐 AUTHORIZE: Starting authentication process');
        
        if (!credentials?.email || !credentials?.password) {
          console.log('❌ AUTHORIZE: Missing credentials');
          return null;
        }

        console.log('🔍 AUTHORIZE: Looking up user with email:', credentials.email);
        
        const user = await db.query.users.findFirst({
          where: (users, { eq }) => eq(users.email, credentials.email as string),
        });
        
        if (!user) {
          console.log('❌ AUTHORIZE: User not found in database');
          return null;
        }
        
        if (!user.hashedPassword) {
          console.log('❌ AUTHORIZE: User has no password (OAuth user)');
          return null;
        }

        console.log('🔍 AUTHORIZE: User found, checking password. User ID:', user.id);
        
        const isPasswordCorrect = await bcrypt.compare(
          credentials.password as string,
          user.hashedPassword
        );
        
        if (isPasswordCorrect) {
          console.log('✅ AUTHORIZE: Password correct, returning user object');
          console.log('📋 AUTHORIZE: User object details:', {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            emailVerified: user.emailVerified
          });
          
          // CRITICAL: Return the complete user object directly from database
          // Ensure the user ID is a string and all fields are present
          return {
            id: String(user.id), // CRITICAL: Ensure ID is string
            email: user.email,
            name: user.name,
            image: user.image,
            role: user.role,
            emailVerified: user.emailVerified,
            createdAt: user.createdAt
          };
        }
        
        console.log('❌ AUTHORIZE: Password incorrect');
        return null;
      },
    }),
  ],

  // --- ENHANCED CALLBACKS WITH COMPREHENSIVE LOGGING ---
  callbacks: {
    // The JWT callback runs first, encoding user data into a token.
    async jwt({ token, user, account }) {
      console.log('🎫 JWT CALLBACK: Starting');
      console.log('🎫 JWT CALLBACK: Token before update:', {
        id: token.id,
        email: token.email,
        name: token.name,
        role: token.role
      });
      console.log('🎫 JWT CALLBACK: User object:', user ? {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role
      } : 'No user object');
      console.log('🎫 JWT CALLBACK: Account:', account ? {
        provider: account.provider,
        type: account.type
      } : 'No account object');

      if (user) {
        console.log('🎫 JWT CALLBACK: Processing new user sign-in');
        // On a new sign-in, the `user` object is available.
        // We add its properties to the token.
        token.id = String(user.id); // CRITICAL: Ensure ID is a string
        token.email = user.email;
        token.name = user.name;
        token.image = user.image;
        token.role = user.role;
        token.emailVerified = user.emailVerified;
        token.createdAt = user.createdAt;
        
        console.log('🎫 JWT CALLBACK: Updated token:', {
          id: token.id,
          email: token.email,
          name: token.name,
          role: token.role
        });
      }
      
      return token;
    },
    
    // The session callback runs next, using the token data to build the session object.
    async session({ session, token }) {
      console.log('👤 SESSION CALLBACK: Starting');
      console.log('👤 SESSION CALLBACK: Token data:', {
        id: token.id,
        email: token.email,
        name: token.name,
        role: token.role
      });
      console.log('👤 SESSION CALLBACK: Session before update:', {
        user: session.user ? {
          id: session.user.id,
          email: session.user.email,
          name: session.user.name
        } : 'No user in session'
      });

      if (token && session.user) {
        // CRITICAL: We take the ID from the token and add it to the session object.
        // This makes the user's ID available everywhere in your app.
        session.user.id = String(token.id); // CRITICAL: Ensure ID is a string
        session.user.name = token.name as string;
        session.user.email = token.email as string;
        session.user.image = token.image as string;
        session.user.role = token.role as 'user' | 'admin';
        session.user.emailVerified = token.emailVerified as Date | null;
        
        console.log('👤 SESSION CALLBACK: Updated session:', {
          user: {
            id: session.user.id,
            email: session.user.email,
            name: session.user.name,
            role: session.user.role
          }
        });
      } else {
        console.log('❌ SESSION CALLBACK: No token or session.user available');
      }
      
      return session;
    },
    
    // Redirect callback to handle successful logins
    async redirect({ url, baseUrl }) {
      console.log('🔄 REDIRECT CALLBACK: URL:', url, 'Base URL:', baseUrl);
      // If the URL is a relative path, make it absolute
      if (url.startsWith('/')) return `${baseUrl}${url}`;
      // If the URL is on the same origin, allow it
      else if (new URL(url).origin === baseUrl) return url;
      // Otherwise, redirect to dashboard
      return `${baseUrl}/dashboard`;
    },
  },

  session: {
    // Use JWT strategy for credentials provider - required in Auth.js v1.10+
    strategy: 'jwt',
  },
  pages: {
    signIn: '/login',
  },
  secret: env.AUTH_SECRET,
  trustHost: true,
});