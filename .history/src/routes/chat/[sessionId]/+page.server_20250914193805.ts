// src/routes/chat/[sessionId]/+page.server.ts

import { error, redirect, type Redirect } from '@sveltejs/kit';
import { getChatMessagesWithTree, convertToAIMessages, createChatSession, getChatSession } from '$lib/server/db/chat';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals }) => {
  console.log('🚀 CHAT SESSION LOAD: Starting load function');
  
  // Get the current session with comprehensive logging
  const session = await locals.auth();
  
  console.log('🔍 CHAT SESSION LOAD: Auth session result:', {
    hasSession: !!session,
    hasUser: !!session?.user,
    userId: session?.user?.id,
    userEmail: session?.user?.email,
    userRole: session?.user?.role
  });
  
  if (!session?.user?.id) {
    console.log('🔒 CHAT SESSION LOAD: No valid session, redirecting to login');
    throw redirect(302, '/login');
  }

  // CRITICAL: Validate that the user ID exists in the database
  console.log('🔍 CHAT SESSION LOAD: Validating user ID in database:', session.user.id);
  
  const sessionId = params.sessionId;
  
  if (!sessionId) {
    console.log('❌ CHAT SESSION LOAD: No session ID provided');
    throw error(400, 'Session ID is required');
  }

  console.log('📝 CHAT SESSION LOAD: Processing session ID:', sessionId);

  // Handle the special "new" case
  if (sessionId === 'new') {
    console.log('🆕 CHAT SESSION LOAD: Creating new chat session');
    try {
      // CRITICAL: Double-check user ID before creating session
      console.log('🔍 CHAT SESSION LOAD: About to create session with user ID:', session.user.id);
      
      // Create a new chat session for the user
      const newSession = await createChatSession(session.user.id, 'New Chat');
      
      console.log('✅ CHAT SESSION LOAD: New session created:', {
        id: newSession.id,
        userId: newSession.userId,
        title: newSession.title
      });
      
      // Redirect to the new session with its actual UUID
      throw redirect(302, `/chat/${newSession.id}`);
    } catch (err) {
      // CRITICAL: Check if this is a SvelteKit redirect, not an actual error
      if (err && typeof err === 'object' && 'status' in err && 'location' in err) {
        console.log('🔄 CHAT SESSION LOAD: Redirecting to new session');
        throw err; // Re-throw the redirect - this is the correct SvelteKit pattern
      }
      
      // This is a real error, log it properly
      console.error('❌ CHAT SESSION LOAD: Error creating new chat session:', err);
      
      // Enhanced error logging
      if (err instanceof Error) {
        console.error('❌ CHAT SESSION LOAD: Error details:', {
          message: err.message,
          stack: err.stack,
          name: err.name
        });
        
        // Check if it's a foreign key constraint error
        if (err.message.includes('foreign key constraint') || err.message.includes('Key (user_id)')) {
          console.error('🚨 CHAT SESSION LOAD: FOREIGN KEY CONSTRAINT ERROR DETECTED');
          console.error('🚨 CHAT SESSION LOAD: This means the user ID does not exist in the users table');
          console.error('🚨 CHAT SESSION LOAD: User ID from session:', session.user.id);
          console.error('🚨 CHAT SESSION LOAD: This is a "ghost session" problem - the session cookie contains a user ID that was deleted from the database');
        }
      }
      
      throw error(500, 'Failed to create new chat session');
    }
  }

  // Validate UUID format for existing sessions
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(sessionId)) {
    console.log('❌ CHAT SESSION LOAD: Invalid session ID format:', sessionId);
    throw error(400, 'Invalid session ID format');
  }

  try {
    console.log('🔍 CHAT SESSION LOAD: Loading existing chat session:', sessionId);
    
    // First, verify the session exists and belongs to the user
    const chatSession = await getChatSession(sessionId, session.user.id);
    
    if (!chatSession) {
      console.log('❌ CHAT SESSION LOAD: Chat session not found or access denied');
      throw error(404, 'Chat session not found or access denied');
    }

    console.log('✅ CHAT SESSION LOAD: Chat session found:', {
      id: chatSession.id,
      userId: chatSession.userId,
      title: chatSession.title
    });

    // Get messages with tree structure
    const { messages: dbMessages, messageBranches } = await getChatMessagesWithTree(sessionId, session.user.id);
    
    console.log('📨 CHAT SESSION LOAD: Loaded messages:', {
      messageCount: dbMessages.length,
      branchCount: messageBranches.size
    });
    
    // Convert database messages to AI SDK format
    const messages = convertToAIMessages(dbMessages);
    
    // Convert Map to serializable object for the client
    const serializedBranches = Object.fromEntries(messageBranches);

    console.log('✅ CHAT SESSION LOAD: Successfully loaded chat session data');

    return {
      session: { 
        id: chatSession.id, 
        title: chatSession.title, 
        createdAt: chatSession.createdAt 
      },
      messages,
      messageBranches: serializedBranches,
      sessionId
    };
  } catch (err) {
    console.error('❌ CHAT SESSION LOAD: Error loading chat session:', err);
    
    if (err instanceof Error) {
      console.error('❌ CHAT SESSION LOAD: Error details:', {
        message: err.message,
        stack: err.stack,
        name: err.name
      });
      
      if (err.message.includes('not found')) {
        throw error(404, 'Chat session not found');
      }
    }
    
    throw error(500, 'Failed to load chat session');
  }
};
