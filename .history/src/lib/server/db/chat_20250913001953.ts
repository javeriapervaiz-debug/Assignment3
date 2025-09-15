// src/lib/server/db/chat.ts

import { db } from './index';
import { chatSessions, chatMessages, chatAnalytics } from './schema';
import { eq, desc, and, count } from 'drizzle-orm';
import type { CoreMessage } from 'ai';

export interface ChatSession {
  id: string;
  userId: string;
  title: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  parentId?: string | null;
  role: 'user' | 'assistant' | 'system';
  content: string;
  tokens?: number;
  createdAt: Date;
}

export interface ChatAnalytics {
  id: string;
  userId: string;
  sessionId: string;
  messageCount: number;
  totalTokens: number;
  duration?: number;
  createdAt: Date;
}

// Create a new chat session
export async function createChatSession(userId: string, title?: string): Promise<ChatSession> {
  const [session] = await db.insert(chatSessions).values({
    userId,
    title: title || 'New Chat',
    isActive: true
  }).returning();

  return session;
}

// Get user's chat sessions
export async function getUserChatSessions(userId: string, limit: number = 20): Promise<ChatSession[]> {
  return await db
    .select()
    .from(chatSessions)
    .where(and(eq(chatSessions.userId, userId), eq(chatSessions.isActive, true)))
    .orderBy(desc(chatSessions.updatedAt))
    .limit(limit);
}

// Get a specific chat session
export async function getChatSession(sessionId: string, userId: string): Promise<ChatSession | null> {
  const [session] = await db
    .select()
    .from(chatSessions)
    .where(and(eq(chatSessions.id, sessionId), eq(chatSessions.userId, userId)))
    .limit(1);

  return session || null;
}

// Update chat session
export async function updateChatSession(sessionId: string, updates: Partial<ChatSession>): Promise<void> {
  await db
    .update(chatSessions)
    .set({
      ...updates,
      updatedAt: new Date()
    })
    .where(eq(chatSessions.id, sessionId));
}

// Delete chat session (soft delete)
export async function deleteChatSession(sessionId: string, userId: string): Promise<void> {
  await db
    .update(chatSessions)
    .set({ isActive: false })
    .where(and(eq(chatSessions.id, sessionId), eq(chatSessions.userId, userId)));
}

// Save a message to the database
export async function saveChatMessage(
  sessionId: string,
  role: 'user' | 'assistant' | 'system',
  content: string,
  tokens?: number,
  parentId?: string
): Promise<ChatMessage> {
  const [message] = await db.insert(chatMessages).values({
    sessionId,
    role,
    content,
    tokens,
    parentId
  }).returning();

  // Update session's updatedAt timestamp
  await updateChatSession(sessionId, {});

  return message;
}

// Get messages for a chat session
export async function getChatMessages(sessionId: string, limit: number = 50): Promise<ChatMessage[]> {
  return await db
    .select({
      id: chatMessages.id,
      sessionId: chatMessages.sessionId,
      parentId: chatMessages.parentId,
      role: chatMessages.role,
      content: chatMessages.content,
      tokens: chatMessages.tokens,
      createdAt: chatMessages.createdAt
    })
    .from(chatMessages)
    .where(eq(chatMessages.sessionId, sessionId))
    .orderBy(chatMessages.createdAt)
    .limit(limit);
}

// Convert database messages to AI SDK format
export function convertToAIMessages(dbMessages: ChatMessage[]): CoreMessage[] {
  return dbMessages.map(msg => ({
    role: msg.role,
    content: msg.content
  }));
}

// Get or create active session for user
export async function getOrCreateActiveSession(userId: string): Promise<ChatSession> {
  // Try to get the most recent active session
  const [existingSession] = await db
    .select()
    .from(chatSessions)
    .where(and(eq(chatSessions.userId, userId), eq(chatSessions.isActive, true)))
    .orderBy(desc(chatSessions.updatedAt))
    .limit(1);

  if (existingSession) {
    return existingSession;
  }

  // Create new session if none exists
  return await createChatSession(userId);
}

// Save chat analytics
export async function saveChatAnalytics(
  userId: string,
  sessionId: string,
  messageCount: number,
  totalTokens: number,
  duration?: number
): Promise<void> {
  await db.insert(chatAnalytics).values({
    userId,
    sessionId,
    messageCount,
    totalTokens,
    duration
  });
}

// Get user's chat statistics
export async function getUserChatStats(userId: string): Promise<{
  totalSessions: number;
  totalMessages: number;
  totalTokens: number;
  averageSessionDuration: number;
}> {
  const [sessionCount] = await db
    .select({ count: count() })
    .from(chatSessions)
    .where(and(eq(chatSessions.userId, userId), eq(chatSessions.isActive, true)));

  const [messageStats] = await db
    .select({
      totalMessages: count(chatMessages.id),
      totalTokens: count(chatMessages.tokens)
    })
    .from(chatMessages)
    .innerJoin(chatSessions, eq(chatMessages.sessionId, chatSessions.id))
    .where(eq(chatSessions.userId, userId));

  const [durationStats] = await db
    .select({
      avgDuration: count(chatAnalytics.duration)
    })
    .from(chatAnalytics)
    .where(eq(chatAnalytics.userId, userId));

  return {
    totalSessions: sessionCount.count,
    totalMessages: messageStats.totalMessages,
    totalTokens: messageStats.totalTokens,
    averageSessionDuration: durationStats.avgDuration || 0
  };
}

// Clean up old inactive sessions (for maintenance)
export async function cleanupOldSessions(daysOld: number = 30): Promise<void> {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - daysOld);

  await db
    .update(chatSessions)
    .set({ isActive: false })
    .where(and(
      eq(chatSessions.isActive, true),
      // Add date comparison when needed
    ));
}

// Get a specific message by ID
export async function getChatMessage(messageId: string, userId: string): Promise<ChatMessage | null> {
  const [message] = await db
    .select({
      id: chatMessages.id,
      sessionId: chatMessages.sessionId,
      parentId: chatMessages.parentId,
      role: chatMessages.role,
      content: chatMessages.content,
      tokens: chatMessages.tokens,
      createdAt: chatMessages.createdAt
    })
    .from(chatMessages)
    .innerJoin(chatSessions, eq(chatMessages.sessionId, chatSessions.id))
    .where(and(
      eq(chatMessages.id, messageId),
      eq(chatSessions.userId, userId)
    ))
    .limit(1);

  return message || null;
}

// Get conversation history up to a specific message (for regenerating)
export async function getConversationHistoryUpToMessage(
  sessionId: string, 
  messageId: string, 
  userId: string
): Promise<ChatMessage[]> {
  // First, get the target message to find its parent
  const targetMessage = await getChatMessage(messageId, userId);
  if (!targetMessage) {
    throw new Error('Message not found');
  }

  // If the target message has a parent, get history up to that parent
  // Otherwise, get all messages in the session
  const parentId = targetMessage.parentId;
  
  if (parentId) {
    // Get all messages up to and including the parent
    return await db
      .select({
        id: chatMessages.id,
        sessionId: chatMessages.sessionId,
        parentId: chatMessages.parentId,
        role: chatMessages.role,
        content: chatMessages.content,
        tokens: chatMessages.tokens,
        createdAt: chatMessages.createdAt
      })
      .from(chatMessages)
      .where(and(
        eq(chatMessages.sessionId, sessionId),
        // Get messages created before or at the same time as the parent
        // This is a simplified approach - in production you might want more sophisticated ordering
      ))
      .orderBy(chatMessages.createdAt);
  } else {
    // Get all messages in the session
    return await getChatMessages(sessionId);
  }
}

// Get conversation history for a specific branch (for editing)
export async function getConversationHistoryForBranch(
  sessionId: string
): Promise<ChatMessage[]> {
  // Get all messages that are descendants of the parentId
  // This includes the parent and all its children in chronological order
  return await db
    .select({
      id: chatMessages.id,
      sessionId: chatMessages.sessionId,
      parentId: chatMessages.parentId,
      role: chatMessages.role,
      content: chatMessages.content,
      tokens: chatMessages.tokens,
      createdAt: chatMessages.createdAt
    })
    .from(chatMessages)
    .where(and(
      eq(chatMessages.sessionId, sessionId),
      // This is a simplified approach - in production you'd want a recursive query
      // to get the full conversation tree
    ))
    .orderBy(chatMessages.createdAt);
}

// Get the last user message in a session
export async function getLastUserMessage(sessionId: string, userId: string): Promise<ChatMessage | null> {
  const [message] = await db
    .select({
      id: chatMessages.id,
      sessionId: chatMessages.sessionId,
      parentId: chatMessages.parentId,
      role: chatMessages.role,
      content: chatMessages.content,
      tokens: chatMessages.tokens,
      createdAt: chatMessages.createdAt
    })
    .from(chatMessages)
    .innerJoin(chatSessions, eq(chatMessages.sessionId, chatSessions.id))
    .where(and(
      eq(chatMessages.sessionId, sessionId),
      eq(chatSessions.userId, userId),
      eq(chatMessages.role, 'user')
    ))
    .orderBy(desc(chatMessages.createdAt))
    .limit(1);

  return message || null;
}

// Get messages with tree structure for a session
export async function getChatMessagesWithTree(sessionId: string, userId: string): Promise<{
  messages: ChatMessage[];
  messageBranches: Map<string, ChatMessage[]>;
}> {
  // First verify the session belongs to the user
  const session = await getChatSession(sessionId, userId);
  if (!session) {
    throw new Error('Session not found or access denied');
  }

  // Get all messages for this session
  const allMessages = await db
    .select({
      id: chatMessages.id,
      sessionId: chatMessages.sessionId,
      parentId: chatMessages.parentId,
      role: chatMessages.role,
      content: chatMessages.content,
      tokens: chatMessages.tokens,
      createdAt: chatMessages.createdAt
    })
    .from(chatMessages)
    .where(eq(chatMessages.sessionId, sessionId))
    .orderBy(chatMessages.createdAt);

  // Build tree structure
  const messageBranches = new Map<string, ChatMessage[]>();
  const rootMessages: ChatMessage[] = [];
  
  // Group messages by their parent ID
  const messagesByParent = new Map<string | null, ChatMessage[]>();
  
  for (const message of allMessages) {
    const parentId = message.parentId;
    if (!messagesByParent.has(parentId)) {
      messagesByParent.set(parentId, []);
    }
    messagesByParent.get(parentId)!.push(message);
  }
  
  // Build the main conversation thread (messages without parent)
  const mainThread = messagesByParent.get(null) || [];
  
  // For each message that has children, store the branches
  for (const message of mainThread) {
    const children = messagesByParent.get(message.id) || [];
    if (children.length > 0) {
      messageBranches.set(message.id, children);
    }
  }
  
  return {
    messages: mainThread,
    messageBranches
  };
}

// Get a specific branch of messages
export async function getMessageBranch(
  sessionId: string, 
  messageId: string, 
  userId: string
): Promise<ChatMessage[]> {
  // First verify the session belongs to the user
  const session = await getChatSession(sessionId, userId);
  if (!session) {
    throw new Error('Session not found or access denied');
  }

  // Get the target message
  const targetMessage = await getChatMessage(messageId, userId);
  if (!targetMessage) {
    throw new Error('Message not found');
  }

  // Get all messages that are children of this message
  const children = await db
    .select({
      id: chatMessages.id,
      sessionId: chatMessages.sessionId,
      parentId: chatMessages.parentId,
      role: chatMessages.role,
      content: chatMessages.content,
      tokens: chatMessages.tokens,
      createdAt: chatMessages.createdAt
    })
    .from(chatMessages)
    .where(and(
      eq(chatMessages.sessionId, sessionId),
      eq(chatMessages.parentId, messageId)
    ))
    .orderBy(chatMessages.createdAt);

  return children;
}