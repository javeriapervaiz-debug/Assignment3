import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { streamText, convertToCoreMessages } from 'ai';
import { 
  getChatMessage,
  getConversationHistoryUpToMessage,
  saveChatMessage,
  convertToAIMessages,
  getChatSession
} from '$lib/server/db/chat';
import type { RequestHandler } from '@sveltejs/kit';

export const POST: RequestHandler = async ({ request, locals }: { request: Request; locals: { auth: () => Promise<any> } }) => {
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

    const { sessionId, messageId } = await request.json();

    // Validate input
    if (!sessionId || !messageId) {
      return new Response(
        JSON.stringify({ error: 'sessionId and messageId are required' }),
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

    // Get the target message to regenerate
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

    // Only allow regenerating assistant messages
    if (targetMessage.role !== 'assistant') {
      return new Response(
        JSON.stringify({ error: 'Can only regenerate assistant messages' }),
        { 
          status: 400,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }

    // Get conversation history up to the parent of the target message
    console.log('Getting conversation history up to message...');
    const conversationHistory = await getConversationHistoryUpToMessage(
      sessionId, 
      messageId, 
      session.user.id
    );

    // Convert to AI SDK format
    const aiMessages = convertToAIMessages(conversationHistory);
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

    console.log('Calling Gemini API with streaming for regeneration...');
    
    // Create Google AI provider
    const googleAI = createGoogleGenerativeAI({
      apiKey: GEMINI_API_KEY,
    });
    
    // Create streaming response
    const result = await streamText({
      model: googleAI('gemini-1.5-flash'),
      messages: coreMessages,
      onFinish: async (result) => {
        // Save the new AI response to database with the same parent as the original message
        console.log('Regeneration finished, saving to database...');
        try {
          await saveChatMessage(
            sessionId,
            'assistant',
            result.text,
            undefined, // tokens
            targetMessage.parentId || undefined // Use the same parent as the original message
          );
          console.log('Regenerated AI response saved to database');
        } catch (error) {
          console.error('Error saving regenerated AI response to database:', error);
        }
      }
    });

    // Return the streaming response
    return result.toTextStreamResponse({
      headers: {
        'X-Session-ID': sessionId,
        'X-Message-ID': messageId,
        'X-Operation': 'regenerate'
      }
    });

  } catch (error) {
    console.error('Regenerate API error:', error);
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
        error: 'Failed to regenerate chat response',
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
