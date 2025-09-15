import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { streamText, convertToCoreMessages } from 'ai';
import { 
  getChatMessage,
  getConversationHistoryForBranch,
  saveChatMessage,
  convertToAIMessages,
  getChatSession
} from '$lib/server/db/chat';
import type { RequestHandler } from '@sveltejs/kit';

export const POST: RequestHandler = async ({ request, locals }: { request: Request; locals: any }) => {
  try {
    // Import environment variables inside the function
    const { GEMINI_API_KEY } = await import('$env/static/private');
    
    // Debug: Log API key status (without exposing the actual key)
    console.log('GEMINI_API_KEY status:', {
      exists: !!GEMINI_API_KEY,
      length: GEMINI_API_KEY?.length || 0,
      startsWith: GEMINI_API_KEY?.substring(0, 10) || 'none'
    });

    // Check if GEMINI_API_KEY is configured
    if (!GEMINI_API_KEY || GEMINI_API_KEY === 'your-gemini-api-key-here') {
      console.log('API key not configured properly');
      return new Response(
        JSON.stringify({ 
          error: 'AI service not configured. Please set up your GEMINI_API_KEY in the .env file.',
          details: 'Contact your administrator to configure the AI service.'
        }),
        { 
          status: 503,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }

    // Authenticate user
    console.log('Authenticating user...');
    const session = await locals.auth();
    console.log('Session status:', {
      exists: !!session,
      hasUser: !!session?.user,
      userId: session?.user?.id || 'none'
    });
    
    if (!session?.user?.id) {
      console.log('Authentication failed - no user ID');
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { 
          status: 401,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }

    const { messageId, newContent, sessionId } = await request.json();

    // Validate input
    if (!messageId || !newContent || !sessionId) {
      return new Response(
        JSON.stringify({ error: 'messageId, newContent, and sessionId are required' }),
        { 
          status: 400,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }

    // Verify the session belongs to the user
    const chatSession = await getChatSession(sessionId, session.user.id);
    if (!chatSession) {
      return new Response(
        JSON.stringify({ error: 'Session not found or access denied' }),
        { 
          status: 404,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }

    // Get the target message to edit
    const targetMessage = await getChatMessage(messageId, session.user.id);
    if (!targetMessage) {
      return new Response(
        JSON.stringify({ error: 'Message not found or access denied' }),
        { 
          status: 404,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }

    // Only allow editing user messages
    if (targetMessage.role !== 'user') {
      return new Response(
        JSON.stringify({ error: 'Can only edit user messages' }),
        { 
          status: 400,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }

    // Create a new user message with the edited content
    // The parentId should be the parent of the original message to create a fork
    console.log('Creating new edited user message...');
    const editedUserMessage = await saveChatMessage(
      sessionId,
      'user',
      newContent,
      undefined, // tokens
      targetMessage.parentId || undefined // Fork from the same parent as the original message
    );

    console.log('Edited user message created:', editedUserMessage.id);

    // Get conversation history up to the point where we forked
    console.log('Getting conversation history for the new branch...');
    const conversationHistory = await getConversationHistoryForBranch(
      sessionId,
      targetMessage.parentId || '', // Get history from the parent
      session.user.id
    );

    // Add the new edited message to the conversation
    const aiMessages = convertToAIMessages(conversationHistory);
    aiMessages.push({
      id: editedUserMessage.id,
      role: 'user',
      content: newContent
    });

    console.log('Conversation history length:', aiMessages.length);

    // System message
    const systemMessage = `You are a helpful AI assistant for an authentication platform. 
    You can help users with:
    - General questions about the platform
    - Technical support and troubleshooting
    - Account management guidance
    - Security best practices
    - Feature explanations
    
    Be professional, helpful, and concise in your responses. 
    If you don't know something specific about the platform, say so and suggest contacting support.`;

    // Convert messages to AI SDK format
    const coreMessages = convertToCoreMessages([
      { role: 'system', content: systemMessage },
      ...aiMessages
    ]);

    console.log('Calling Gemini API with streaming for edited message...');
    
    // Create Google AI provider
    const googleAI = createGoogleGenerativeAI({
      apiKey: GEMINI_API_KEY,
    });
    
    // Create streaming response
    const result = await streamText({
      model: googleAI('gemini-1.5-flash'),
      messages: coreMessages,
      onFinish: async (result) => {
        // Save the new AI response to database as a child of the edited user message
        console.log('AI response for edited message finished, saving to database...');
        try {
          await saveChatMessage(
            sessionId,
            'assistant',
            result.text,
            undefined, // tokens
            editedUserMessage.id // Parent is the edited user message
          );
          console.log('AI response for edited message saved to database');
        } catch (error) {
          console.error('Error saving AI response for edited message to database:', error);
        }
      }
    });

    // Return the streaming response
    return result.toTextStreamResponse({
      headers: {
        'X-Session-ID': sessionId,
        'X-Message-ID': editedUserMessage.id,
        'X-Original-Message-ID': messageId,
        'X-Operation': 'edit'
      }
    });

  } catch (error) {
    console.error('Edit API error:', error);
    console.error('Detailed Error:', error);
    console.error('Error details:', {
      message: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      name: error instanceof Error ? error.name : undefined,
      cause: error instanceof Error ? error.cause : undefined
    });
    
    // Log the full error object for debugging
    if (error && typeof error === 'object') {
      console.error('Full error object:', JSON.stringify(error, null, 2));
    }
    
    return new Response(
      JSON.stringify({ 
        error: 'Failed to edit chat message',
        details: error instanceof Error ? error.message : 'Unknown error',
        type: error instanceof Error ? error.name : 'UnknownError'
      }),
      { 
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  }
};
