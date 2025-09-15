// src/routes/chat/[sessionId]/+page.server.ts

import { error, redirect } from '@sveltejs/kit';
import { getChatSession, getChatMessagesWithTree, convertToAIMessages } from '$lib/server/db/chat';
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

  try {
    // Verify the chat session belongs to the current user
    const chatSession = await getChatSession(sessionId, session.user.id);
    
    if (!chatSession) {
      throw error(404, 'Chat session not found or access denied');
    }

    // Get all messages for this session
    const dbMessages = await getChatMessages(sessionId);
    
    // Convert database messages to AI SDK format
    const messages = convertToAIMessages(dbMessages);

    return {
      session: chatSession,
      messages,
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
