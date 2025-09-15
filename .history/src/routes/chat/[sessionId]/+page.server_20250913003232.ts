// src/routes/chat/[sessionId]/+page.server.ts

import { error, redirect } from '@sveltejs/kit';
import { getChatMessagesWithTree, convertToAIMessages, createChatSession, getChatSession } from '$lib/server/db/chat';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals }) => {
  // Get the current session
  const session = await locals.auth();
  
  if (!session?.user?.id) {
    throw redirect(302, '/login');
  }

  const sessionId = params.sessionId;
  
  if (!sessionId) {
    throw error(400, 'Session ID is required');
  }

  // Handle the special "new" case
  if (sessionId === 'new') {
    try {
      // Create a new chat session for the user
      const newSession = await createChatSession(session.user.id, 'New Chat');
      
      // Redirect to the new session with its actual UUID
      throw redirect(302, `/chat/${newSession.id}`);
    } catch (err) {
      console.error('Error creating new chat session:', err);
      throw error(500, 'Failed to create new chat session');
    }
  }

  try {
    // First, verify the session exists and belongs to the user
    const chatSession = await getChatSession(sessionId, session.user.id);
    
    if (!chatSession) {
      throw error(404, 'Chat session not found or access denied');
    }

    // Get messages with tree structure
    const { messages: dbMessages, messageBranches } = await getChatMessagesWithTree(sessionId, session.user.id);
    
    // Convert database messages to AI SDK format
    const messages = convertToAIMessages(dbMessages);
    
    // Convert Map to serializable object for the client
    const serializedBranches = Object.fromEntries(messageBranches);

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
    console.error('Error loading chat session:', err);
    
    if (err instanceof Error && err.message.includes('not found')) {
      throw error(404, 'Chat session not found');
    }
    
    throw error(500, 'Failed to load chat session');
  }
};
