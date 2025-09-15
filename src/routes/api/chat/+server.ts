import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { streamText } from 'ai';
import { 
  getOrCreateActiveSession, 
  saveChatMessage, 
  getChatMessages, 
  convertToAIMessages,
  getChatSession
} from '$lib/server/db/chat';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, locals }) => {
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

    const { messages, sessionId } = await request.json();
    
    // Debug: Log received data
    console.log('Received messages:', JSON.stringify(messages, null, 2));
    console.log('Received sessionId:', sessionId);
    console.log('Messages type:', typeof messages);
    console.log('Messages isArray:', Array.isArray(messages));

    // Validate input
    if (!messages || !Array.isArray(messages)) {
      console.error('Invalid messages format:', { messages, sessionId, type: typeof messages });
      return new Response(
        JSON.stringify({ error: 'Invalid messages format' }),
        { 
          status: 400,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }

    // Validate each message in the array
    const validMessages = messages.filter(msg => 
      msg && 
      typeof msg === 'object' && 
      typeof msg.role === 'string' && 
      typeof msg.content === 'string'
    );

    // Filter out empty assistant messages that are placeholders from useChat hook
    const filteredMessages = validMessages.filter(msg => 
      !(msg.role === 'assistant' && msg.content === '')
    );

    console.log('Original messages count:', messages.length);
    console.log('Valid messages count:', validMessages.length);
    console.log('Filtered messages count (after removing empty assistant):', filteredMessages.length);

    if (filteredMessages.length === 0) {
      console.error('No valid messages found in array');
      return new Response(
        JSON.stringify({ error: 'No valid messages found' }),
        { 
          status: 400,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }

    // Get or create chat session
    console.log('Creating/getting chat session...');
    let chatSession;
    if (sessionId) {
      // Try to get existing session
      console.log('Looking for existing session:', sessionId);
      const existingSession = await getChatSession(sessionId, session.user.id);
      if (existingSession) {
        console.log('Found existing session:', existingSession.id);
        chatSession = existingSession;
      } else {
        console.log('Session not found, creating new one');
        chatSession = await getOrCreateActiveSession(session.user.id);
      }
    } else {
      // Create new session
      console.log('No sessionId provided, creating new session');
      chatSession = await getOrCreateActiveSession(session.user.id);
    }
    console.log('Chat session:', {
      id: chatSession.id,
      userId: chatSession.userId,
      title: chatSession.title
    });

    // Get the last user message
    const lastMessage = filteredMessages[filteredMessages.length - 1];
    if (lastMessage?.role === 'user') {
      // Save user message to database
      await saveChatMessage(
        chatSession.id,
        'user',
        lastMessage.content
      );
    }

    // Load previous messages from database if this is a new session
    let allMessages = filteredMessages;
    if (filteredMessages.length === 1) {
      console.log('Loading previous messages from database for session:', chatSession.id);
      const dbMessages = await getChatMessages(chatSession.id);
      console.log('DB messages retrieved:', dbMessages);
      
      // Ensure dbMessages is a valid array before converting
      if (Array.isArray(dbMessages) && dbMessages.length > 0) {
        const previousMessages = convertToAIMessages(dbMessages);
        console.log('Converted previous messages:', previousMessages);
        
        // Ensure previousMessages is a valid array
        if (Array.isArray(previousMessages) && previousMessages.length > 0) {
          allMessages = [...previousMessages, ...filteredMessages];
          console.log('Combined messages with history');
        } else {
          console.warn('convertToAIMessages returned invalid data, using only current messages');
          allMessages = filteredMessages;
        }
      } else {
        console.log('No previous messages found in database, using only current messages');
        allMessages = filteredMessages;
      }
    }

    console.log('Final allMessages before sending to AI:', allMessages);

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

    // Validate allMessages before processing
    if (!Array.isArray(allMessages)) {
      console.error('allMessages is not an array:', allMessages);
      throw new Error('Invalid messages array format');
    }

    // Convert messages to AI SDK format manually to avoid conversion issues
    const coreMessages = [
      { role: 'system' as const, content: systemMessage },
      ...allMessages.map(msg => ({
        role: msg.role as 'user' | 'assistant' | 'system',
        content: String(msg.content)
      }))
    ];
    
    console.log('Core messages created:', JSON.stringify(coreMessages, null, 2));

    console.log('Calling Gemini API with streaming...');
    
    // Create Google AI provider
    const googleAI = createGoogleGenerativeAI({
      apiKey: GEMINI_API_KEY,
    });
    
    // Create streaming response
    const result = await streamText({
      model: googleAI('gemini-1.5-flash'),
      messages: coreMessages,
      onFinish: async (result) => {
        // Save the complete AI response to database after streaming is finished
        console.log('Streaming finished, saving to database...');
        try {
          await saveChatMessage(
            chatSession.id,
            'assistant',
            result.text
          );
          console.log('AI response saved to database');
        } catch (error) {
          console.error('Error saving AI response to database:', error);
        }
      }
    });

    // Return the streaming response
    return result.toTextStreamResponse({
      headers: {
        'X-Session-ID': chatSession.id,
      }
    });

  } catch (error) {
    console.error('Chat API error:', error);
    console.error('Detailed AI Error:', error);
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
        error: 'Failed to process chat request',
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